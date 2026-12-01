import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadProject, saveProject } from "./store";
import { assetAbs, assetRel, KIND_DIRS } from "./storage";
import { magickThumb, ffmpegFrames } from "./media";

const ASSET_CLIP_KEYS = [
  "previewPath",
  "thumbPath",
  "posterPath",
  "frames",
  "videoSourceStill",
  "stillInputHash",
  "videoInputHash",
  "takes",
] as const;

function keepClipAssets<T extends Record<string, unknown>>(next: T, prev: Record<string, unknown>): T {
  const out = { ...next };
  for (const k of ASSET_CLIP_KEYS) {
    if (prev[k] !== undefined && prev[k] !== "" && (out[k] === undefined || out[k] === "" || (k === "frames" && Array.isArray(out[k]) && !(out[k] as unknown[]).length))) {
      (out as Record<string, unknown>)[k] = prev[k];
    }
  }
  if (prev.imagePath) (out as Record<string, unknown>).imagePath = prev.imagePath;
  if (prev.videoPath) (out as Record<string, unknown>).videoPath = prev.videoPath;
  return out;
}

export async function maintainProjectAssets(projectId: string): Promise<{ thumbs: number; frameSets: number }> {
  const p = await loadProject(projectId);
  if (!p) throw new Error("project not found");
  let thumbs = 0;
  let frameSets = 0;
  for (const ep of p.episodes) {
    for (const beat of ep.beats ?? []) {
      for (const clip of beat.clips ?? []) {
        if (clip.imagePath && !clip.thumbPath) {
          const abs = assetAbs(clip.imagePath);
          if (existsSync(abs)) {
            const thumbName = clip.imagePath.split("/").pop()!.replace(/\.[^.]+$/, ".jpg");
            const thumbAbs = join(KIND_DIRS.thumbs, thumbName);
            try {
              await magickThumb(abs, thumbAbs);
              clip.thumbPath = assetRel(thumbAbs);
              clip.previewPath = clip.thumbPath;
              thumbs++;
            } catch {}
          }
        }
        if (clip.videoPath && (!clip.frames?.length)) {
          const abs = assetAbs(clip.videoPath);
          if (existsSync(abs)) {
            const base = clip.videoPath.split("/").pop()!.replace(/\.mp4$/, "");
            const frames = await ffmpegFrames(abs, KIND_DIRS.thumbs, base);
            if (frames.length) {
              clip.frames = frames.map((f) => assetRel(f));
              clip.posterPath = assetRel(frames[1] ?? frames[0]);
              frameSets++;
            }
          }
        }
      }
    }
  }
  await saveProject(p);
  return { thumbs, frameSets };
}

export { keepClipAssets };
