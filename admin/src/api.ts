export type Provider = "magpie" | "token01";

export type ModelsConfig = {
  image: { magpie: Record<string, string>; token01: Record<string, string> };
  video: { magpie: Record<string, string>; token01: Record<string, string> };
  defaultAspect?: string;
  aspectOptions?: string[];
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

const base = "";

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json() as Promise<T>;
}

export async function health() {
  const res = await fetch(`${base}/api/health`);
  return res.json();
}

export async function fetchModels(): Promise<ModelsConfig> {
  const res = await fetch(`${base}/api/config/models`);
  return res.json();
}

export function fileUrl(path: string) {
  return `${base}${path}`;
}

/** refImagePath / 分镜成片路径 → 可预览 URL */
export function studioAssetPreviewUrl(path: string | undefined) {
  if (!path) return "";
  if (path.startsWith("/api/")) return fileUrl(path);
  if (path.startsWith("assets/studio/images/")) {
    return fileUrl(`/api/files/images/${path.split("/").pop()}`);
  }
  if (path.startsWith("assets/studio/videos/")) {
    return fileUrl(`/api/files/videos/${path.split("/").pop()}`);
  }
  return fileUrl(path);
}

export async function generateImage(opts: {
  prompt: string;
  model: string;
  provider: Provider;
  n?: number;
  size?: string;
}) {
  return post<JobResult>("/api/generate/image", opts);
}

export async function startVideo(opts: {
  prompt: string;
  model: string;
  provider: Provider;
  seconds?: string;
  size?: string;
  imageDataUrl?: string;
}) {
  return post<JobResult>("/api/generate/video", opts);
}

export async function pollVideo(taskId: string, provider: Provider) {
  return post<JobResult>("/api/generate/video/poll", { taskId, provider });
}
