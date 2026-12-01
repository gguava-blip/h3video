import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { OUTPUT_DIR, IMAGE_MODEL } from "./config";
import { imageLane } from "./gate";
import { mcpTool, extractPendingId, extractMediaUrl } from "./magpie";

export type Provider = "magpie";

export type ImageJobInput = {
  prompt: string;
  model: string;
  provider: Provider;
  n?: number;
  size?: string;
};

export type VideoJobInput = {
  prompt: string;
  model: string;
  provider: Provider;
  seconds?: string;
  size?: string;
  imageDataUrl?: string;
};

export type JobResult = {
  ok: boolean;
  jobId: string;
  outputPath?: string;
  outputUrl?: string;
  message?: string;
  status?: string;
  progress?: number;
  provider?: Provider;
};

function slug(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function ensureOut() {
  await mkdir(join(OUTPUT_DIR, "images"), { recursive: true });
  await mkdir(join(OUTPUT_DIR, "videos"), { recursive: true });
}

async function downloadTo(url: string, absPath: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await Bun.write(absPath, buf);
}

export async function generateImage(input: ImageJobInput): Promise<JobResult> {
  const jobId = slug();
  await ensureOut();
  const useMcp = input.model.includes("grok-imagine") || input.model.includes("grok/grok");
  if (useMcp) {
    try {
      const args: Record<string, unknown> = {
        prompt: input.prompt,
        model: input.model || IMAGE_MODEL,
        size: input.size?.includes("x") ? input.size : input.size || "9:16",
        resolution: "2K",
      };
      const res = await imageLane.run(() => mcpTool("generate_image", args));
      if (res.isError) return { ok: false, jobId, message: res.content.find((c) => c.type === "text")?.text ?? "generate failed" };
      const genId = extractPendingId(res);
      let finalUrl = extractMediaUrl(res);
      if (!finalUrl && genId) {
        for (let i = 0; i < 45; i++) {
          const pr = await mcpTool("generation_result", { id: genId });
          const u = extractMediaUrl(pr);
          if (u) { finalUrl = u; break; }
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      if (!finalUrl) return { ok: false, jobId, message: "no image url" };
      const filename = `${jobId}.jpg`;
      const absPath = join(OUTPUT_DIR, "images", filename);
      await downloadTo(finalUrl, absPath);
      return {
        ok: true,
        jobId,
        outputPath: `assets/studio/images/${filename}`,
        outputUrl: `/api/files/images/${filename}`,
        provider: "magpie",
      };
    } catch (e) {
      return { ok: false, jobId, message: e instanceof Error ? e.message : String(e) };
    }
  }
  return { ok: false, jobId, message: "请选用 Grok Imagine 模型" };
}

export async function createVideo(_input: VideoJobInput): Promise<JobResult> {
  return { ok: false, jobId: slug(), message: "视频生成已迁移到任务队列（剧集创作页）" };
}

export async function pollMagpieVideo(_taskId: string): Promise<JobResult> {
  return { ok: false, jobId: _taskId, message: "已迁移到任务队列" };
}

export async function pollToken01Video(_taskId: string): Promise<JobResult> {
  return { ok: false, jobId: _taskId, message: "token01 已移除" };
}
