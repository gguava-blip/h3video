import type { ScriptBeat } from "./project";

export function synthesizeSceneTitle(beat: ScriptBeat): string {
  if (beat.sceneTitle?.trim()) return beat.sceneTitle.trim();
  if (beat.summary?.trim()) return beat.summary.trim();
  if (beat.place?.trim()) return beat.place.trim();
  return `场 ${beat.order}`;
}

/** 分场正文：优先 sceneContent，否则 action+台词，旧数据从 clips 汇总 */
export function synthesizeSceneContent(beat: ScriptBeat): string {
  if (beat.sceneContent?.trim()) return beat.sceneContent.trim();
  const top = [beat.action, beat.dialogue].filter((s) => s?.trim()).join("\n\n").trim();
  if (top) return top;
  const clips = [...(beat.clips ?? [])].sort((a, b) => a.order - b.order);
  if (!clips.length) return "";
  return clips
    .map((c) => [c.action, c.dialogue].filter((s) => s?.trim()).join("\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

export function backfillBeatSceneFields(beat: ScriptBeat): boolean {
  let changed = false;
  const title = synthesizeSceneTitle(beat);
  const content = synthesizeSceneContent(beat);
  if (!beat.sceneTitle?.trim() && title) {
    beat.sceneTitle = title;
    changed = true;
  }
  if (!beat.sceneContent?.trim() && content) {
    beat.sceneContent = content;
    changed = true;
  }
  return changed;
}
