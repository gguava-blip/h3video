#!/usr/bin/env bun
/**
 * Step 0 probe: capture the real Magpie MCP tool responses so the client
 * parser can be written against facts instead of guesses.
 *
 * Usage:
 *   bun scripts/probe-magpie.ts --no-generate     # zero spend: tools/list + bad id + bad params
 *   bun scripts/probe-magpie.ts --image           # one 1K image with a data-URL reference
 *   bun scripts/probe-magpie.ts --video 1          # one 1-second video with a data-URL first frame
 *   bun scripts/probe-magpie.ts --abs              # test absolute file paths instead of data URLs
 *
 * Raw responses are written to /tmp/probe-magpie/*.json and the image/video
 * is downloaded under /tmp/probe-magpie/ so identify/ffprobe can run on it.
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MCP = process.env.MAGPIE_MCP_URL ?? "http://127.0.0.1:3425/mcp/magpie/image";
const OUT = "/tmp/probe-magpie";
mkdirSync(OUT, { recursive: true });

const args = new Set(process.argv.slice(2));
const argVal = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

type JsonRpc = { jsonrpc: "2.0"; id?: number; method: string; params?: unknown };

async function rpc(method: string, params: unknown, id = 1): Promise<{ status: number; headers: Headers; body: string; parsed: any }> {
  const res = await fetch(MCP, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params } satisfies JsonRpc),
  });
  const body = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(body); }
  catch { /* maybe SSE */ }
  if (!parsed && body.includes("data:")) {
    for (const line of body.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        try { parsed = JSON.parse(line.slice(5).trim()); break; } catch {}
      }
    }
  }
  return { status: res.status, headers: res.headers, body, parsed };
}

function dump(name: string, data: unknown) {
  const p = join(OUT, name);
  writeFileSync(p, typeof data === "string" ? data : JSON.stringify(data, null, 2));
  console.log(`wrote ${p}`);
}

function toDataUrl(path: string): string {
  const buf = readFileSync(path);
  const ext = path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${ext};base64,${buf.toString("base64")}`;
}

async function main() {
  console.log("MCP endpoint:", MCP);

  // 1. initialize (record whether a session id is handed out)
  const init = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "probe-magpie", version: "0" },
  });
  dump("01-initialize.json", { status: init.status, headers: Object.fromEntries(init.headers.entries()), parsed: init.parsed });
  const sid = init.headers.get("mcp-session-id");
  console.log("initialize status", init.status, "session-id:", sid);

  // 2. notifications/initialized (best effort)
  await fetch(MCP, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(sid ? { "Mcp-Session-Id": sid } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  }).catch(() => {});

  // 3. tools/list (zero cost)
  const list = await rpc("tools/list", {}, 2);
  dump("02-tools-list.json", list.parsed ?? list.body);
  const toolNames = (list.parsed?.result?.tools ?? []).map((t: any) => t.name);
  console.log("tools:", toolNames);

  // 4. generation_result on a bogus id (zero cost) - both with and without session id
  const bogus = await rpc("tools/call", { name: "generation_result", arguments: { id: "img_doesnotexist_probe" } }, 3);
  dump("03-generation-result-bogus.json", bogus.parsed ?? bogus.body);

  // 5. bad params (zero cost): seconds 99 must be rejected
  const badParams = await rpc("tools/call", { name: "generate_video", arguments: { prompt: "probe", seconds: 99, size: "9:16" } }, 4);
  dump("04-bad-params.json", badParams.parsed ?? badParams.body);

  // 6. unknown argument name (zero cost) - confirm it is ignored, not rejected
  const unknownArg = await rpc("tools/call", { name: "generate_image", arguments: { prompt: "probe", nope_param: 1, size: "256x256" } }, 5);
  dump("05-unknown-arg.json", unknownArg.parsed ?? unknownArg.body);

  if (args.has("--no-generate")) {
    console.log("done (--no-generate).");
    return;
  }

  // 7. one real image (paid). reference as data URL by default.
  const refPath = "/home/guava/Projects/h3video/assets/studio/images/yyt-jinyu-turnaround.jpg";
  const useAbs = args.has("--abs");
  const ref = useAbs ? refPath : toDataUrl(refPath);
  const imgCall = await rpc("tools/call", {
    name: "generate_image",
    arguments: {
      prompt: "probe image: a single plain red square on white background, no text",
      model: "grok/grok-imagine-image",
      size: "1024x1024",
      resolution: "1K",
      reference_images: [ref],
    },
  }, 6);
  dump("06-generate-image.json", imgCall.parsed ?? imgCall.body);
  const imgText = imgCall.parsed?.result?.content?.find((c: any) => c.type === "text")?.text ?? "";
  console.log("image text:\n", imgText.slice(0, 600));

  // Extract URL and pending id
  const imgUrlMatch = imgText.match(/http:\/\/127\.0\.0\.1:3425\/mcp\/magpie\/image\/files\/[^\s)]+/);
  const pendingIdMatch = imgText.match(/generation_result with id "([^"]+)"/);
  const genId = pendingIdMatch?.[1];
  dump("06a-extracted.json", { imgUrl: imgUrlMatch?.[0], genId, isError: imgCall.parsed?.result?.isError });

  // If pending, poll generation_result
  if (genId) {
    console.log("image pending, polling generation_result:", genId);
    const poll = await rpc("tools/call", { name: "generation_result", arguments: { id: genId } }, 7);
    dump("07-generation-result-image.json", poll.parsed ?? poll.body);
    const pollText = poll.parsed?.result?.content?.find((c: any) => c.type === "text")?.text ?? "";
    console.log("poll text:\n", pollText.slice(0, 600));
  }

  // Download the image URL if we have one
  const finalImgUrl = imgUrlMatch?.[0];
  if (finalImgUrl) {
    const dl = await fetch(finalImgUrl);
    const buf = Buffer.from(await dl.arrayBuffer());
    writeFileSync(join(OUT, "probe-image.jpg"), buf);
    console.log("downloaded image", buf.byteLength, "bytes, content-type", dl.headers.get("content-type"));
  }

  if (args.has("--video")) {
    const secs = Number(argVal("--video") ?? "1");
    const framePath = "/tmp/yyt-b4jpg/shot01.jpg";
    const useAbsFrame = args.has("--abs");
    const frame = useAbsFrame ? framePath : toDataUrl(framePath);
    const vidCall = await rpc("tools/call", {
      name: "generate_video",
      arguments: {
        prompt: "probe video: hold still, no motion, 1 second",
        model: "grok/grok-imagine-video-1.5",
        seconds: secs,
        size: "9:16",
        image: frame,
        reference_images: [ref],
      },
    }, 8);
    dump("08-generate-video.json", vidCall.parsed ?? vidCall.body);
    const vidText = vidCall.parsed?.result?.content?.find((c: any) => c.type === "text")?.text ?? "";
    console.log("video text:\n", vidText.slice(0, 600));
    const vidUrlMatch = vidText.match(/http:\/\/127\.0\.0\.1:3425\/v1\/videos\/[^\s)]+\/content/);
    const vidIdMatch = vidText.match(/generation_result with id "([^"]+)"/);
    const vidGenId = vidIdMatch?.[1];
    dump("08a-extracted.json", { vidUrl: vidUrlMatch?.[0], vidGenId, isError: vidCall.parsed?.result?.isError });
    if (vidGenId) {
      console.log("video pending, polling generation_result:", vidGenId);
      const vpoll = await rpc("tools/call", { name: "generation_result", arguments: { id: vidGenId } }, 9);
      dump("09-generation-result-video.json", vpoll.parsed ?? vpoll.body);
      const vpollText = vpoll.parsed?.result?.content?.find((c: any) => c.type === "text")?.text ?? "";
      console.log("video poll text:\n", vpollText.slice(0, 600));
      // also check /v1/videos/<id> for progress
      const taskId = vidGenId;
      const st = await fetch(`http://127.0.0.1:3425/v1/videos/${encodeURIComponent(taskId)}`);
      dump("09b-video-status.json", await st.json());
    }
    const finalVidUrl = vidUrlMatch?.[0];
    if (finalVidUrl) {
      const dl = await fetch(finalVidUrl);
      const buf = Buffer.from(await dl.arrayBuffer());
      writeFileSync(join(OUT, "probe-video.mp4"), buf);
      console.log("downloaded video", buf.byteLength, "bytes, content-type", dl.headers.get("content-type"));
    }
  }

  console.log("probe done. outputs in", OUT);
}

main().catch((e) => { console.error(e); process.exit(1); });
