// Minimal SSE line helpers for the Magpie chat stream, shared by the
// run-chat subprocess and unit tests.

export type SseChunk = { content?: string; done?: boolean };

/** Parse one already-trimmed SSE `data:` payload line. */
export function extractSseChunk(line: string): SseChunk {
  if (!line.startsWith("data:")) return {};
  const data = line.slice(5).trim();
  if (!data) return {};
  if (data === "[DONE]") return { done: true };
  try {
    const j = JSON.parse(data);
    const delta = j?.choices?.[0]?.delta;
    if (typeof delta?.content === "string" && delta.content) return { content: delta.content };
    return {};
  } catch {
    return {};
  }
}

/** Where to resume a chunked script run given a persisted partial state. */
export function nextChunkIndex(
  partial: { chunkIndex?: number } | null | undefined,
  chunkCount: number,
): number {
  const i = partial?.chunkIndex ?? 0;
  if (!Number.isFinite(i) || i < 0) return 0;
  return Math.min(i, chunkCount);
}
