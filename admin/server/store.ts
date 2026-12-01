import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { PROJECTS_DIR } from "./config";
import { migrateProject } from "./migrate";
import { withProjectLock } from "./lock";
import type {
  BeatClip,
  Character,
  Episode,
  EpisodeShot,
  ScriptBeat,
  Project,
  ProjectMeta,
  ProjectSummary,
  Scene,
} from "../shared/project";
import type { Job } from "../shared/jobs";

function projectPath(id: string) {
  return join(PROJECTS_DIR, id, "project.json");
}

function newId() {
  return crypto.randomUUID();
}

function now() {
  return new Date().toISOString();
}

function emptyProject(meta: ProjectMeta): Project {
  return {
    meta,
    script: "",
    artStyle: "",
    characters: [],
    scenes: [],
    episodes: [],
  };
}

export async function saveProject(project: Project) {
  const dir = join(PROJECTS_DIR, project.meta.id);
  await mkdir(dir, { recursive: true });
  project.meta.updatedAt = now();
  const path = projectPath(project.meta.id);
  const tmp = path + ".tmp";
  await Bun.write(tmp, JSON.stringify(project, null, 2));
  await rename(tmp, path);
}

export async function loadProject(id: string): Promise<Project | null> {
  const file = Bun.file(projectPath(id));
  if (!(await file.exists())) return null;
  const p = (await file.json()) as Project;
  // one-time backup before first migration
  const dir = join(PROJECTS_DIR, id);
  const { readdirSync } = await import("node:fs");
  const hasBak = readdirSync(dir).some((n) => n.startsWith("project.json.bak-"));
  if (!hasBak) {
    const { copyFileSync } = await import("node:fs");
    copyFileSync(projectPath(id), join(dir, `project.json.bak-${new Date().toISOString().replace(/[:.]/g,"-")}`));
  }
  const { project, changed } = migrateProject(p);
  if (changed) await saveProject(project);
  return project;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  await mkdir(PROJECTS_DIR, { recursive: true });
  const names = await readdir(PROJECTS_DIR);
  const out: ProjectSummary[] = [];
  for (const id of names) {
    const p = await loadProject(id);
    if (!p) continue;
    out.push({
      ...p.meta,
      characterCount: p.characters.length,
      characterSheetCount: p.characters.filter((c) => c.refImagePath).length,
      sceneCount: p.episodes.reduce(
        (n, e) => n + (e.beats?.length ?? e.shots.length),
        0,
      ),
      episodeCount: p.episodes.length,
      clipCount: p.episodes.reduce(
        (n, e) => n + (e.beats ?? []).reduce((m, b) => m + (b.clips?.length ?? 0), 0),
        0,
      ),
    });
  }
  out.sort(
    (a, b) =>
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  return out;
}

export async function createProject(input: {
  title: string;
  synopsis?: string;
}): Promise<Project> {
  const t = now();
  const meta: ProjectMeta = {
    id: newId(),
    title: input.title.trim(),
    synopsis: (input.synopsis ?? "").trim(),
    createdAt: t,
    updatedAt: t,
  };
  const project = emptyProject(meta);
  await saveProject(project);
  return project;
}

export async function updateProjectMeta(
  id: string,
  patch: { title?: string; synopsis?: string; artStyle?: string; storyBackground?: string; era?: string },
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  if (patch.title !== undefined) project.meta.title = patch.title.trim();
  if (patch.synopsis !== undefined)
    project.meta.synopsis = patch.synopsis.trim();
  if (patch.artStyle !== undefined) project.artStyle = patch.artStyle.trim();
  if (patch.storyBackground !== undefined) project.storyBackground = patch.storyBackground;
  if (patch.era !== undefined) project.era = patch.era.trim();
  await saveProject(project);
  return project;
}

export async function deleteProject(id: string): Promise<boolean> {
  const dir = join(PROJECTS_DIR, id);
  if (!existsSync(dir)) return false;
  await rm(dir, { recursive: true, force: true });
  return true;
}

export async function setScript(
  id: string,
  content: string,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  project.script = content;
  await saveProject(project);
  return project;
}

export async function addCharacter(
  id: string,
  data: Omit<Character, "id">,
): Promise<{ project: Project; character: Character } | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const character: Character = { ...data, id: newId() };
  project.characters.push(character);
  await saveProject(project);
  return { project, character };
}

export async function updateCharacter(
  id: string,
  cid: string,
  patch: Partial<Omit<Character, "id">>,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const i = project.characters.findIndex((c) => c.id === cid);
  if (i < 0) return null;
  project.characters[i] = { ...project.characters[i], ...patch, id: cid };
  await saveProject(project);
  return project;
}

export async function removeCharacter(
  id: string,
  cid: string,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  project.characters = project.characters.filter((c) => c.id !== cid);
  for (const ep of project.episodes) {
    for (const shot of ep.shots) {
      shot.characterIds = shot.characterIds.filter((x) => x !== cid);
    }
  }
  await saveProject(project);
  return project;
}

export async function addScene(
  id: string,
  data: Omit<Scene, "id">,
): Promise<{ project: Project; scene: Scene } | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const scene: Scene = { ...data, id: newId() };
  project.scenes.push(scene);
  await saveProject(project);
  return { project, scene };
}

export async function updateScene(
  id: string,
  sid: string,
  patch: Partial<Omit<Scene, "id">>,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const i = project.scenes.findIndex((s) => s.id === sid);
  if (i < 0) return null;
  project.scenes[i] = { ...project.scenes[i], ...patch, id: sid };
  await saveProject(project);
  return project;
}

export async function removeScene(
  id: string,
  sid: string,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  project.scenes = project.scenes.filter((s) => s.id !== sid);
  for (const ep of project.episodes) {
    for (const shot of ep.shots) {
      if (shot.sceneId === sid) shot.sceneId = "";
    }
  }
  await saveProject(project);
  return project;
}

export async function addEpisode(
  id: string,
  data: Pick<
    Episode,
    | "title"
    | "logline"
    | "scriptBody"
    | "index"
    | "fanqieChapterId"
    | "readerUrl"
    | "sourceMarkdownPath"
  >,
): Promise<{ project: Project; episode: Episode } | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const episode: Episode = {
    id: newId(),
    index: data.index,
    title: data.title.trim(),
    logline: data.logline.trim(),
    scriptBody: data.scriptBody,
    status: "draft",
    shots: [],
    updatedAt: now(),
    fanqieChapterId: data.fanqieChapterId,
    readerUrl: data.readerUrl,
    sourceMarkdownPath: data.sourceMarkdownPath,
  };
  project.episodes.push(episode);
  project.episodes.sort((a, b) => a.index - b.index);
  await saveProject(project);
  return { project, episode };
}

export async function updateEpisode(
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
      | "sourceHash"
      | "scriptWarnings"
    >
  >,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  const i = project.episodes.findIndex((e) => e.id === eid);
  if (i < 0) return null;
  const ep = project.episodes[i];
  if (patch.title !== undefined) ep.title = patch.title.trim();
  if (patch.logline !== undefined) ep.logline = patch.logline.trim();
  if (patch.scriptBody !== undefined) ep.scriptBody = patch.scriptBody;
  if (patch.status !== undefined) ep.status = patch.status;
  if (patch.index !== undefined) ep.index = patch.index;
  if (patch.shots !== undefined) ep.shots = patch.shots;
  if (patch.beats !== undefined) ep.beats = patch.beats;
  if (patch.fanqieChapterId !== undefined)
    ep.fanqieChapterId = patch.fanqieChapterId;
  if (patch.readerUrl !== undefined) ep.readerUrl = patch.readerUrl;
  if (patch.sourceMarkdownPath !== undefined)
    ep.sourceMarkdownPath = patch.sourceMarkdownPath;
  if (patch.sourceText !== undefined) ep.sourceText = patch.sourceText;
  if (patch.sourceHash !== undefined) ep.sourceHash = patch.sourceHash;
  if (patch.scriptWarnings !== undefined) ep.scriptWarnings = patch.scriptWarnings;
  ep.updatedAt = now();
  project.episodes.sort((a, b) => a.index - b.index);
  await saveProject(project);
  return project;
}

export async function removeEpisode(
  id: string,
  eid: string,
): Promise<Project | null> {
  const project = await loadProject(id);
  if (!project) return null;
  project.episodes = project.episodes.filter((e) => e.id !== eid);
  await saveProject(project);
  return project;
}

export function nextShotOrder(shots: EpisodeShot[]) {
  if (!shots.length) return 1;
  return Math.max(...shots.map((s) => s.order)) + 1;
}

export function newEmptyShot(order: number): EpisodeShot {
  return {
    id: newId(),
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


export async function mutateProject<T>(id: string, fn: (p: Project) => T | Promise<T>): Promise<T> {
  return withProjectLock(id, async () => {
    const p = await loadProject(id);
    if (!p) throw new Error("project not found");
    const r = await fn(p);
    await saveProject(p);
    return r;
  });
}

export async function patchBeat(projectId: string, episodeId: string, beatId: string, patch: Partial<ScriptBeat>): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const ep = p.episodes.find((e) => e.id === episodeId);
    if (!ep) return null;
    const b = (ep.beats ?? []).find((x) => x.id === beatId);
    if (!b) return null;
    // merge only non-asset fields
    const { imagePath, videoPath, clips, ...rest } = patch as any;
    Object.assign(b, rest);
    if (patch.clips) {
      // merge asset fields back from stored clips by id
      const byId = new Map((b.clips ?? []).map((c) => [c.id, c]));
      b.clips = patch.clips.map((nc) => {
        const old = byId.get(nc.id);
        if (!old) return nc;
        return { ...nc, imagePath: old.imagePath, videoPath: old.videoPath, previewPath: old.previewPath, thumbPath: old.thumbPath, posterPath: old.posterPath, frames: old.frames, takes: old.takes, stillInputHash: old.stillInputHash, videoInputHash: old.videoInputHash, stillApprovedAt: old.stillApprovedAt, videoApprovedAt: old.videoApprovedAt };
      });
    }
    await saveProject(p);
    return p;
  });
}

const CLIP_EDIT_KEYS = [
  "shotSize",
  "cast",
  "blocking",
  "motion",
  "seconds",
  "action",
  "dialogue",
  "lines",
  "speaker",
  "stillFixNote",
  "videoFixNote",
  "imagePromptOverride",
  "videoPromptOverride",
  "needsReview",
] as const;

export async function patchClip(
  projectId: string,
  episodeId: string,
  beatId: string,
  clipId: string,
  patch: Partial<import("../shared/project").BeatClip>,
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const ep = p.episodes.find((e) => e.id === episodeId);
    const beat = ep?.beats?.find((b) => b.id === beatId);
    const clip = beat?.clips?.find((c) => c.id === clipId);
    if (!ep || !beat || !clip) return null;
    for (const k of CLIP_EDIT_KEYS) {
      if (patch[k] !== undefined) (clip as Record<string, unknown>)[k] = patch[k];
    }
    ep.updatedAt = now();
    await saveProject(p);
    return p;
  });
}

export async function setEpisodeSource(
  projectId: string,
  episodeId: string,
  sourceText: string,
  opts?: {
    sourceHash?: string;
    readerUrl?: string;
    sourceMarkdownPath?: string;
    fanqieChapterId?: string;
  },
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const ep = p.episodes.find((e) => e.id === episodeId);
    if (!ep) return null;
    ep.sourceText = sourceText;
    if (opts?.sourceHash !== undefined) ep.sourceHash = opts.sourceHash;
    if (opts?.readerUrl !== undefined) ep.readerUrl = opts.readerUrl;
    if (opts?.sourceMarkdownPath !== undefined) ep.sourceMarkdownPath = opts.sourceMarkdownPath;
    if (opts?.fanqieChapterId !== undefined) ep.fanqieChapterId = opts.fanqieChapterId;
    ep.updatedAt = now();
    await saveProject(p);
    return p;
  });
}

export async function restoreBeatHistory(
  projectId: string,
  episodeId: string,
  beatId: string,
  historyIndex: number,
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const beat = p.episodes.find((e) => e.id === episodeId)?.beats?.find((b) => b.id === beatId);
    const version = beat?.history?.[historyIndex];
    if (!beat || !version?.length) return null;
    beat.history = beat.history ?? [];
    if (beat.clips?.length) beat.history.unshift(JSON.parse(JSON.stringify(beat.clips)));
    if (beat.history.length > 5) beat.history = beat.history.slice(0, 5);
    const { keepClipAssets } = await import("./maintenance");
    const byId = new Map((beat.clips ?? []).map((c) => [c.id, c]));
    beat.clips = version.map((nc) => {
      const old = byId.get(nc.id);
      return old ? keepClipAssets(nc, old) : nc;
    });
    await saveProject(p);
    return p;
  });
}

function emptyClip(order: number, partial?: Partial<BeatClip>): BeatClip {
  const id = partial?.id ?? newId();
  return {
    speaker: partial?.speaker ?? "",
    dialogue: partial?.dialogue ?? "",
    videoPath: "",
    videoPrompt: "",
    imagePath: "",
    takes: [],
    ...partial,
    id,
    order,
  };
}

function sortClips(beat: ScriptBeat) {
  beat.clips = [...(beat.clips ?? [])].sort((a, b) => a.order - b.order);
  beat.clips.forEach((c, i) => { c.order = i + 1; });
}

export async function addClip(
  projectId: string,
  episodeId: string,
  beatId: string,
  partial?: Partial<BeatClip>,
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const beat = p.episodes.find((e) => e.id === episodeId)?.beats?.find((b) => b.id === beatId);
    if (!beat) return null;
    const order = (beat.clips?.length ?? 0) + 1;
    beat.clips = [...(beat.clips ?? []), emptyClip(order, partial)];
    await saveProject(p);
    return p;
  });
}

export async function deleteClip(
  projectId: string,
  episodeId: string,
  beatId: string,
  clipId: string,
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const beat = p.episodes.find((e) => e.id === episodeId)?.beats?.find((b) => b.id === beatId);
    if (!beat?.clips) return null;
    beat.clips = beat.clips.filter((c) => c.id !== clipId);
    sortClips(beat);
    await saveProject(p);
    return p;
  });
}

export async function moveClip(
  projectId: string,
  episodeId: string,
  beatId: string,
  clipId: string,
  direction: "up" | "down",
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const beat = p.episodes.find((e) => e.id === episodeId)?.beats?.find((b) => b.id === beatId);
    const clips = beat?.clips;
    if (!clips?.length) return null;
    const i = clips.findIndex((c) => c.id === clipId);
    if (i < 0) return null;
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= clips.length) return p;
    [clips[i], clips[j]] = [clips[j], clips[i]];
    sortClips(beat!);
    await saveProject(p);
    return p;
  });
}

export async function restoreClipTake(
  projectId: string,
  episodeId: string,
  beatId: string,
  clipId: string,
  takeId: string,
): Promise<Project | null> {
  return withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return null;
    const clip = p.episodes
      .find((e) => e.id === episodeId)?.beats?.find((b) => b.id === beatId)?.clips?.find((c) => c.id === clipId);
    if (!clip?.takes?.length) return null;
    const take = clip.takes.find((t) => t.id === takeId);
    if (!take) return null;
    if (take.kind === "still" && take.path) {
      if (clip.imagePath) {
        clip.takes.unshift({
          id: newId(),
          kind: "still",
          path: clip.imagePath,
          previewPath: clip.previewPath,
          thumbPath: clip.thumbPath,
          createdAt: now(),
          note: "恢复前",
        });
      }
      clip.imagePath = take.path;
      if (take.previewPath) clip.previewPath = take.previewPath;
      if (take.thumbPath) clip.thumbPath = take.thumbPath;
      if (clip.videoPath && clip.videoSourceStill !== take.path) {
        clip.videoPath = "";
        clip.videoSourceStill = "";
      }
    } else if (take.kind === "video" && take.path) {
      if (clip.videoPath) {
        clip.takes.unshift({
          id: newId(),
          kind: "video",
          path: clip.videoPath,
          duration: take.duration,
          createdAt: now(),
          note: "恢复前",
        });
      }
      clip.videoPath = take.path;
      clip.videoSourceStill = clip.imagePath;
    }
    if (clip.takes.length > 12) clip.takes = clip.takes.slice(0, 12);
    await saveProject(p);
    return p;
  });
}
