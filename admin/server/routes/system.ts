import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { MAGPIE_BASE, MAGPIE_MCP_URL, FANQIE_VENV, FANQIE_DL_DIR, FANQIE_SCRIPT } from "../config";
import { mcpCall } from "../magpie";
import { KIND_DIRS } from "../storage";

export async function handleSystemApi(req: Request, path: string): Promise<Response | null> {
  if (path !== "/api/system/check" || req.method !== "GET") return null;
  const checks: Record<string, unknown> = {};

  // magpie gateway
  try {
    const r = await fetch(`${MAGPIE_BASE}/`, { signal: AbortSignal.timeout(5000) });
    checks.magpieGateway = { ok: r.ok, url: MAGPIE_BASE };
  } catch (e) {
    checks.magpieGateway = { ok: false, error: String(e) };
  }

  // MCP image server
  try {
    const r = await mcpCall("tools/list", {}, 1);
    checks.mcpImage = { ok: !r.isError, tools: r.content.length ? "ok" : "none" };
    // capture tool names via raw
  } catch (e) {
    checks.mcpImage = { ok: false, error: String(e) };
  }
  // tool names
  try {
    const res = await fetch(MAGPIE_MCP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      signal: AbortSignal.timeout(5000),
    });
    const t = await res.text();
    let parsed: any = null;
    try { parsed = JSON.parse(t); } catch {}
    checks.mcpTools = parsed?.result?.tools?.map((x: any) => x.name) ?? [];
  } catch (e) {
    checks.mcpTools = [];
  }

  // binaries
  for (const bin of ["magick", "ffmpeg", "ffprobe"]) {
    try {
      const out = execSync(`${bin} -version 2>&1 | head -1`, { encoding: "utf8", timeout: 5000 });
      checks[bin] = { ok: true, version: out.trim().slice(0, 80) };
    } catch (e) {
      checks[bin] = { ok: false };
    }
  }

  // fanqie decoder
  checks.fanqieDecoder = {
    ok: existsSync(FANQIE_SCRIPT) && existsSync(FANQIE_VENV + "/bin/python") && existsSync(FANQIE_DL_DIR + "/downloader.py"),
    script: FANQIE_SCRIPT,
    venv: FANQIE_VENV,
    dlDir: FANQIE_DL_DIR,
  };

  // dirs writable
  const dirs: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(KIND_DIRS)) dirs[k] = existsSync(v);
  checks.dirs = dirs;

  const ok = Boolean((checks.magpieGateway as any)?.ok) && Boolean((checks.mcpImage as any)?.ok) &&
    (checks.magick as any)?.ok && (checks.ffmpeg as any)?.ok;
  return Response.json({ ok, checks });
}
