import { expect, test } from "bun:test";
import { clipFingerprint } from "../server/fingerprint";
import type { BeatClip } from "../shared/project";

function baseClip(over: Partial<BeatClip> = {}): BeatClip {
  return {
    id: "c1",
    order: 1,
    cast: ["甲"],
    blocking: "甲在左",
    action: "△ 抬手",
    dialogue: "",
    ...over,
  };
}

test("clipFingerprint stable for same payload", () => {
  const a = clipFingerprint(baseClip());
  const b = clipFingerprint(baseClip());
  expect(a).toBe(b);
  expect(a).toHaveLength(20);
});

test("clipFingerprint changes when cast changes", () => {
  expect(clipFingerprint(baseClip())).not.toBe(clipFingerprint(baseClip({ cast: ["乙"] })));
});

