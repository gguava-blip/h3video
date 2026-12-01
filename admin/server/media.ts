import { spawn } from "node:child_process";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { THUMBS_DIR, FRAMES_DIR } from "./storage";

export function runCmd(cmd: string, args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("close", (code) => resolve({ code: code ?? 0, stdout: out, stderr: err }));
    p.on("error", (e) => resolve({ code: 1, stdout: out, stderr: String(e) }));
  });
}

export async function magickResize(src: string, dst: string, size: string, quality = 80): Promise<void> {
  const r = await runCmd("magick", [src, "-resize", size, "-quality", String(quality), dst]);
  if (r.code !== 0) throw new Error(`magick failed: ${r.stderr}`);
}

export async function magickThumb(src: string, dst: string, width = 360): Promise<void> {
  await magickResize(src, dst, `${width}x`, 75);
}

export async function ffmpegFrames(video: string, outDir: string, base: string): Promise<string[]> {
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  const out: string[] = [];
  const dur = await ffprobeDuration(video);
  const mid = dur > 0.6 ? String(Math.max(0, dur / 2)) : "0.5";
  const specs: { flag: string; val: string; suffix: string }[] = [
    { flag: "-ss", val: "0.3", suffix: "a" },
    { flag: "-ss", val: mid, suffix: "m" },
    { flag: "-sseof", val: "-0.3", suffix: "z" },
  ];
  for (const sp of specs) {
    const dst = join(outDir, `${base}-${sp.suffix}.jpg`);
    const r = await runCmd("ffmpeg", ["-y", sp.flag, sp.val, "-i", video, "-frames:v", "1", "-q:v", "4", dst]);
    if (r.code === 0 && existsSync(dst)) out.push(dst);
  }
  return out;
}

export async function ffprobeDuration(path: string): Promise<number> {
  const r = await runCmd("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path]);
  const n = Number(r.stdout.trim());
  return Number.isFinite(n) ? n : 0;
}

export async function compressRef(src: string, dst: string, maxDim = 1024): Promise<void> {
  await magickResize(src, dst, `${maxDim}x${maxDim}>`, 85);
}

export { THUMBS_DIR, FRAMES_DIR };
