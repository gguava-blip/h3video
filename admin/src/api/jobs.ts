import type { Job, JobSpec } from "../types/project";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export async function listJobs(projectId: string, activeOnly = false) {
  const q = activeOnly ? "?status=active" : "";
  return req<Job[]>(`/api/projects/${encodeURIComponent(projectId)}/jobs${q}`);
}

export async function enqueueJobs(projectId: string, jobs: JobSpec[]) {
  return req<{ jobs: Job[]; skipped: JobSpec[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/jobs`,
    { method: "POST", body: JSON.stringify({ jobs }) },
  );
}

export async function previewJobs(projectId: string, jobs: JobSpec[]) {
  return req<{ plans: { spec: JobSpec; prompt: string; blockers: string[] }[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/jobs/preview`,
    { method: "POST", body: JSON.stringify({ jobs }) },
  );
}

export async function jobAction(
  projectId: string,
  jobId: string,
  action: "stop" | "retry" | "apply" | "adopt" | "discard",
) {
  return req<Job>(
    `/api/projects/${encodeURIComponent(projectId)}/jobs/${encodeURIComponent(jobId)}/${action}`,
    { method: "POST" },
  );
}

export async function importFanqie(url: string) {
  return req<{
    title: string;
    text: string;
    readerUrl?: string;
    sourceMarkdownPath?: string;
    fanqieChapterId?: string;
  }>("/api/import/fanqie", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function uploadProjectFile(projectId: string, file: File, kind: "face" | "source" = "face") {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("purpose", kind);
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/uploads`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? res.statusText);
  }
  return res.json() as Promise<{ path: string; url: string }>;
}
