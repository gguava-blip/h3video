import type { Episode, EpisodeShot, Project, ProjectSummary } from "../types/project";

const base = "";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export async function listProjects() {
  return req<ProjectSummary[]>("/api/projects");
}

export async function getProject(id: string) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}`);
}

export async function createProject(title: string, synopsis = "") {
  return req<Project>("/api/projects", {
    method: "POST",
    body: JSON.stringify({ title, synopsis }),
  });
}

export async function updateProjectMeta(
  id: string,
  patch: { title?: string; synopsis?: string; artStyle?: string; storyBackground?: string; era?: string },
) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteProject(id: string) {
  return req<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function saveScript(id: string, content: string) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}/script`, {
    method: "PUT",
    body: JSON.stringify({ content }),
  });
}

export async function createCharacter(
  id: string,
  data: Omit<import("../types/project").Character, "id">,
) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}/characters`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function patchCharacter(
  id: string,
  cid: string,
  patch: Partial<Omit<import("../types/project").Character, "id">>,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/characters/${encodeURIComponent(cid)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

export async function deleteCharacter(id: string, cid: string) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/characters/${encodeURIComponent(cid)}`,
    { method: "DELETE" },
  );
}

export async function createScene(
  id: string,
  data: Omit<import("../types/project").Scene, "id">,
) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}/scenes`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function patchScene(
  id: string,
  sid: string,
  patch: Partial<Omit<import("../types/project").Scene, "id">>,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/scenes/${encodeURIComponent(sid)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

export async function deleteScene(id: string, sid: string) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/scenes/${encodeURIComponent(sid)}`,
    { method: "DELETE" },
  );
}

export async function createEpisode(
  id: string,
  data: Partial<
    Pick<
      Episode,
      "title" | "logline" | "scriptBody" | "index" | "fanqieChapterId" | "readerUrl" | "sourceMarkdownPath"
    >
  >,
) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}/episodes`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function setEpisodeSource(
  id: string,
  eid: string,
  sourceText: string,
  meta?: { sourceHash?: string; readerUrl?: string; sourceMarkdownPath?: string; fanqieChapterId?: string },
) {
  return req<Project>(`/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/source`, {
    method: "PUT",
    body: JSON.stringify({ sourceText, ...meta }),
  });
}

export async function restoreBeatHistory(id: string, eid: string, bid: string, index: number) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/restore-history`,
    { method: "POST", body: JSON.stringify({ index }) },
  );
}

export async function maintainAssets(id: string) {
  return req<{ thumbs: number; frameSets: number }>(
    `/api/projects/${encodeURIComponent(id)}/maintenance/assets`,
    { method: "POST" },
  );
}

export async function patchBeat(
  id: string,
  eid: string,
  bid: string,
  patch: Partial<import("../types/project").ScriptBeat>,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

export async function patchClip(
  id: string,
  eid: string,
  bid: string,
  cid: string,
  patch: Partial<import("../types/project").BeatClip>,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/clips/${encodeURIComponent(cid)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

export async function addClip(
  id: string,
  eid: string,
  bid: string,
  partial?: Partial<import("../types/project").BeatClip>,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/clips`,
    { method: "POST", body: JSON.stringify(partial ?? {}) },
  );
}

export async function deleteClip(id: string, eid: string, bid: string, cid: string) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/clips/${encodeURIComponent(cid)}`,
    { method: "DELETE" },
  );
}

export async function moveClip(
  id: string,
  eid: string,
  bid: string,
  clipId: string,
  direction: "up" | "down",
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/clips/move`,
    { method: "POST", body: JSON.stringify({ clipId, direction }) },
  );
}

export async function restoreClipTake(id: string, eid: string, bid: string, cid: string, takeId: string) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}/beats/${encodeURIComponent(bid)}/clips/${encodeURIComponent(cid)}/restore`,
    { method: "POST", body: JSON.stringify({ takeId }) },
  );
}

export async function patchEpisode(
  id: string,
  eid: string,
  patch: Partial<
    Pick<
      Episode,
      | "title"
      | "logline"
      | "scriptBody"
      | "status"
      | "index"
      | "shots"
      | "beats"
      | "fanqieChapterId"
      | "readerUrl"
      | "sourceMarkdownPath"
      | "sourceText"
      | "scriptWarnings"
    >
  >,
) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
}

export async function deleteEpisode(id: string, eid: string) {
  return req<Project>(
    `/api/projects/${encodeURIComponent(id)}/episodes/${encodeURIComponent(eid)}`,
    { method: "DELETE" },
  );
}

export function newShotId() {
  return crypto.randomUUID();
}

export function emptyShot(order: number): EpisodeShot {
  return {
    id: newShotId(),
    order,
    description: "",
    dialogue: "",
    characterIds: [],
    sceneId: "",
    imagePrompt: "",
    videoPrompt: "",
    imagePath: "",
    videoPath: "",
  };
}
