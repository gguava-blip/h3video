import { expect, test } from "bun:test";
import { clipReady } from "../src/components/clip/clipReady";
import type { BeatClip, ScriptBeat } from "../shared/project";

test("clipReady false without cast or blocking", () => {
  const beat: ScriptBeat = { id: "b", order: 1, characterNames: ["甲"], place: "", shotSize: "", action: "", dialogue: "", clips: [] };
  const clip: BeatClip = { id: "c", order: 1, action: "△" };
  const project = { artStyle: "赛璐璐", characters: [{ name: "甲", appearance: "短发" }] };
  expect(clipReady(clip, project, beat)).toBe(false);
});

test("clipReady true with cast blocking and character ref", () => {
  const beat: ScriptBeat = { id: "b", order: 1, characterNames: ["甲"], place: "", shotSize: "", action: "", dialogue: "", clips: [] };
  const clip: BeatClip = { id: "c", order: 1, cast: ["甲"], blocking: "甲居中", action: "△" };
  const project = { artStyle: "赛璐璐", characters: [{ name: "甲", appearance: "短发", look: "盘发" }] };
  expect(clipReady(clip, project, beat)).toBe(true);
});

