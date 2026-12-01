import { join } from "node:path";
import { MAGPIE_BASE, MAGPIE_MCP_URL, IMAGE_MODEL, VIDEO_MODEL, SCRIPT_MODEL } from "./config";

export type McpResult = {
  isError: boolean;
  meta: Record<string, unknown> | null;
  content: { type: string; text?: string; data?: string; mimeType?: string }[];
  raw: unknown;
};

export async function mcpCall(method: string, params: unknown, id = 1): Promise<McpResult & { status: number }> {
  const res = await fetch(MAGPIE_MCP_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = JSON.parse(text); }
  catch {
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith("data:")) { try { parsed = JSON.parse(line.slice(5).trim()); break; } catch {} }
    }
  }
  const r = parsed?.result ?? {};
  return {
    status: res.status,
    isError: Boolean(r?.isError),
    meta: r?._meta ?? null,
    content: Array.isArray(r?.content) ? r.content : [],
    raw: parsed,
  };
}

export async function mcpTool(name: string, args: Record<string, unknown>): Promise<McpResult & { status: number }> {
  return mcpCall("tools/call", { name, arguments: args });
}

export function extractPendingId(r: McpResult): string | null {
  const m = (r.content.find((c) => c.type === "text")?.text ?? "").match(/generation_result with id "([^"]+)"/);
  return m?.[1] ?? null;
}

export function extractMediaUrl(r: McpResult): string | null {
  const meta = r.meta as any;
  const fromMeta = meta?.["usemagpie.ai/files"]?.[0]?.url;
  if (typeof fromMeta === "string") return fromMeta;
  const text = r.content.find((c) => c.type === "text")?.text ?? "";
  const m = text.match(/http:\/\/127\.0\.0\.1:3425\/(?:mcp\/magpie\/image\/files\/[^\s)]+|v1\/videos\/[^\s)]+\/content)/);
  return m?.[0] ?? null;
}

export async function chat(messages: { role: string; content: string }[], opts?: { maxTokens?: number; temperature?: number; model?: string; timeoutMs?: number }): Promise<string> {
  const timeoutMs = opts?.timeoutMs ?? 600_000;
  const res = await fetch(`${MAGPIE_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Connection: "close" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: opts?.model ?? SCRIPT_MODEL,
      messages,
      max_tokens: opts?.maxTokens ?? 12000,
      temperature: opts?.temperature ?? 0.4,
    }),
  });
  const j = (await res.json()) as any;
  if (!res.ok) throw new Error(JSON.stringify(j));
  const text = j?.choices?.[0]?.message?.content;
  if (!text) throw new Error("empty chat response");
  return text as string;
}

const CHAT_SCRIPT = join(import.meta.dir, "../scripts/run-chat.ts");

/** 长剧本生成：脱离 serve 进程，避免 fetch 挂起；流式 + 空闲超时 */
export async function chatIsolated(
  messages: { role: string; content: string }[],
  opts?: { maxTokens?: number; temperature?: number; model?: string; timeoutMs?: number; idleMs?: number },
): Promise<string> {
  const proc = Bun.spawn([process.execPath, CHAT_SCRIPT], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });
  const wallMs = (opts?.timeoutMs ?? 900_000) + 120_000;
  proc.stdin.write(JSON.stringify({ messages, ...opts }));
  proc.stdin.end();
  const exited = Promise.race([
    proc.exited,
    new Promise<number>((_, rej) => setTimeout(() => {
      try { proc.kill(); } catch {}
      rej(new Error(`chat subprocess wall timeout ${wallMs}ms`));
    }, wallMs)),
  ]);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    exited,
  ]);
  if (code !== 0) throw new Error(stderr || stdout || `chat subprocess exit ${code}`);
  const line = stdout.trim().split("\n").pop() || stdout;
  const parsed = JSON.parse(line) as { ok: boolean; text?: string; error?: unknown };
  if (!parsed.ok || !parsed.text) throw new Error(JSON.stringify(parsed.error ?? parsed));
  return parsed.text;
}

export { IMAGE_MODEL, VIDEO_MODEL, SCRIPT_MODEL, MAGPIE_BASE };
