#!/usr/bin/env bun
/** 在独立进程里调 Magpie chat（默认 SSE 流式），避免 Bun.serve 长 fetch 卡死 */
import { MAGPIE_BASE, SCRIPT_MODEL } from "../server/config";
import { extractSseChunk } from "../shared/sse";

const stdinBuf = await new Response(Bun.stdin.stream()).text();
const input = JSON.parse(stdinBuf || "{}") as {
  messages: { role: string; content: string }[];
  maxTokens?: number;
  temperature?: number;
  model?: string;
  timeoutMs?: number;
  idleMs?: number;
};

const timeoutMs = input.timeoutMs ?? 900_000;
const idleMs = input.idleMs ?? 180_000;
const useStream = (input as { stream?: boolean }).stream !== false;

function fail(message: string, detail?: unknown): never {
  console.error(JSON.stringify({ ok: false, error: message, detail }));
  process.exit(1);
}

const controller = new AbortController();
let timedOut = false;
const overall = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
let idle: ReturnType<typeof setTimeout> | undefined;
function bumpIdle() {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => { timedOut = true; controller.abort(); }, idleMs);
}
bumpIdle();

try {
  const res = await fetch(`${MAGPIE_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Connection: "close" },
    signal: controller.signal,
    body: JSON.stringify({
      model: input.model ?? SCRIPT_MODEL,
      messages: input.messages,
      max_tokens: input.maxTokens ?? 12000,
      temperature: input.temperature ?? 0.4,
      stream: useStream,
    }),
  });

  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    fail(`chat HTTP ${res.status}`, text.slice(0, 500));
  }

  let content = "";
  if (ct.includes("text/event-stream") && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let doneFlag = false;
    while (!doneFlag) {
      const { done, value } = await reader.read();
      if (done) break;
      bumpIdle();
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while (!doneFlag && (nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, "");
        buf = buf.slice(nl + 1);
        const chunk = extractSseChunk(line);
        if (chunk.done) { doneFlag = true; break; }
        if (chunk.content) content += chunk.content;
      }
    }
  } else {
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: unknown };
    content = j?.choices?.[0]?.message?.content ?? "";
    if (!content) fail("empty chat response", j?.error ?? j);
  }

  if (!content) {
    fail(timedOut ? `chat timed out after ${timeoutMs}ms without content` : "empty chat response");
  }
  console.log(JSON.stringify({ ok: true, text: content }));
} catch (e) {
  if (timedOut) fail(`chat timed out (idle ${idleMs}ms / total ${timeoutMs}ms)`, String(e));
  fail(e instanceof Error ? e.message : String(e));
} finally {
  clearTimeout(overall);
  if (idle) clearTimeout(idle);
}
