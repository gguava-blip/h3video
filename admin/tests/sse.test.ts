import { expect, test } from "bun:test";
import { extractSseChunk, nextChunkIndex } from "../shared/sse";

test("extractSseChunk parses delta content", () => {
  const line = 'data: {"choices":[{"delta":{"content":"你好"}}]}';
  expect(extractSseChunk(line).content).toBe("你好");
});

test("extractSseChunk handles DONE", () => {
  expect(extractSseChunk("data: [DONE]").done).toBe(true);
});

test("nextChunkIndex resumes partial", () => {
  expect(nextChunkIndex({ chunkIndex: 3 }, 7)).toBe(3);
  expect(nextChunkIndex({ chunkIndex: 99 }, 7)).toBe(7);
  expect(nextChunkIndex(null, 5)).toBe(0);
});
