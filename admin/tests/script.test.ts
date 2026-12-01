import { expect, test } from "bun:test";
import { numberSource, splitNumberedSource, sliceNumberedByRange } from "../shared/script";

test("numberSource assigns P ids", () => {
  const n = numberSource("第一行\n\n第二行");
  expect(n).toContain("P1|");
  expect(n).toContain("P2|");
});

test("splitNumberedSource keeps small input one chunk", () => {
  const src = "P1| a\nP2| b";
  expect(splitNumberedSource(src, 26)).toEqual([src]);
});

test("sliceNumberedByRange", () => {
  const src = "P1| a\nP2| b\nP5| c";
  expect(sliceNumberedByRange(src, [1, 2])).toBe("P1| a\nP2| b");
  expect(sliceNumberedByRange(src, [5, 5])).toBe("P5| c");
});

test("splitNumberedSource splits by line count", () => {
  const lines = Array.from({ length: 30 }, (_, i) => `P${i + 1}| line`).join("\n");
  const chunks = splitNumberedSource(lines, 10);
  expect(chunks).toHaveLength(3);
  expect(chunks[0].split("\n")).toHaveLength(10);
});

