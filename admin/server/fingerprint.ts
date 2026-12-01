import { createHash } from "node:crypto";
import type { BeatClip } from "../shared/project";

/** 提交 still/video 任务时快照；完成后对不上则 orphaned */
export function clipFingerprint(clip: BeatClip): string {
  const payload = JSON.stringify({
    id: clip.id,
    order: clip.order,
    cast: clip.cast ?? [],
    blocking: (clip.blocking ?? "").trim(),
    motion: (clip.motion ?? "").trim(),
    dialogue: clip.dialogue ?? "",
    action: clip.action ?? "",
    seconds: clip.seconds ?? 0,
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 20);
}
