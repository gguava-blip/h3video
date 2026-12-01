import { join, resolve, relative } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { PROJECT_ROOT, OUTPUT_DIR } from "./config";

export const STUDIO_ROOT = OUTPUT_DIR; // assets/studio
export const UPLOADS_DIR = join(STUDIO_ROOT, "uploads");
export const REFS_DIR = join(STUDIO_ROOT, "refs");
export const THUMBS_DIR = join(STUDIO_ROOT, "thumbs");
export const FRAMES_DIR = join(STUDIO_ROOT, "frames");
export const TAKES_DIR = join(STUDIO_ROOT, "takes");

for (const d of [UPLOADS_DIR, REFS_DIR, THUMBS_DIR, FRAMES_DIR, TAKES_DIR]) {
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
}

export function assetAbs(rel: string): string {
  return join(PROJECT_ROOT, rel);
}

export function assetRel(abs: string): string {
  return relative(PROJECT_ROOT, abs);
}

export function isInside(root: string, p: string): boolean {
  const r = resolve(root);
  const a = resolve(p);
  const rel = relative(r, a);
  return rel === "" || (!rel.startsWith("..") && !rel.includes("\0"));
}

export const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json",
  ".txt": "text/plain",
  ".md": "text/markdown",
};

export function mimeFor(name: string): string {
  const i = name.lastIndexOf(".");
  const ext = i >= 0 ? name.slice(i).toLowerCase() : "";
  return MIME[ext] ?? "application/octet-stream";
}

export const KIND_DIRS: Record<string, string> = {
  images: join(STUDIO_ROOT, "images"),
  videos: join(STUDIO_ROOT, "videos"),
  thumbs: THUMBS_DIR,
  frames: FRAMES_DIR,
  takes: TAKES_DIR,
  uploads: UPLOADS_DIR,
  refs: REFS_DIR,
};
