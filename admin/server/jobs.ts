import { join } from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { PROJECTS_DIR } from "./config";
import type { Job, JobSpec, JobStatus } from "../shared/jobs";
import { loadProject, saveProject } from "./store";
import { withProjectLock } from "./lock";
import { migrateProject } from "./migrate";
import { imageLane, videoLane, chatLane } from "./gate";
import { mcpTool, extractPendingId, extractMediaUrl, chat, chatIsolated } from "./magpie";
import { magickResize, ffprobeDuration } from "./media";
import { assetAbs, assetRel, KIND_DIRS } from "./storage";
import { planSheet, planStill, planVideo, parseDialogue, suggestSeconds } from "../shared/prompts";
import { buildScriptUserMessage, numberSource, extractJson, SCRIPT_SYSTEM_PROMPT, splitNumberedSource, sliceNumberedByRange } from "../shared/script";
import { SCENE_SCRIPT_SYSTEM_PROMPT, buildSceneScriptUserMessage } from "../shared/script-scenes";
import { nextChunkIndex } from "../shared/sse";
import { clipFingerprint } from "./fingerprint";
import { mkdir } from "node:fs/promises";

const jobsByProject = new Map<string, Job[]>();

function jobsPath(projectId: string) { return join(PROJECTS_DIR, projectId, "jobs.json"); }

type ScriptPartial = {
  nextBeatOrder: number;
  beats: any[];
  summaries: string[];
  chunkIndex: number;
  warnings?: any[];
};

function draftDir(projectId: string) { return join(PROJECTS_DIR, projectId, "drafts"); }
function partialPath(projectId: string, jobId: string) { return join(draftDir(projectId), `${jobId}.partial.json`); }
function draftFilePath(projectId: string, jobId: string) { return join(draftDir(projectId), `${jobId}.json`); }

function loadScriptPartial(projectId: string, jobId: string): ScriptPartial | null {
  const p = partialPath(projectId, jobId);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}

function saveScriptPartial(projectId: string, jobId: string, partial: ScriptPartial) {
  const dir = draftDir(projectId);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(partialPath(projectId, jobId), JSON.stringify(partial, null, 2));
}

function shortErr(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const line = raw.split("\n")[0] ?? raw;
  return line.length > 200 ? `${line.slice(0, 200)}…` : line;
}

async function scriptChunkChat(userMsg: string, systemPrompt: string, retries = 2): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await chatLane.run(() =>
        chatIsolated(
          [{ role: "system", content: systemPrompt }, { role: "user", content: userMsg }],
          { maxTokens: 6000, temperature: 0.4, timeoutMs: 900_000, idleMs: 180_000 },
        ),
      );
    } catch (e) {
      last = e;
      if (attempt >= retries) throw e;
    }
  }
  throw last;
}

async function parseScriptChunkText(text: string): Promise<any> {
  try { return extractJson(text); }
  catch {
    const repair = await chatIsolated(
      [
        { role: "system", content: "你上一次输出不是合法 JSON。请只输出合法 JSON 对象，字段必须是 beats/clips，不要 scenes。" },
        { role: "user", content: text },
      ],
      { maxTokens: 6000, temperature: 0.2, timeoutMs: 900_000, idleMs: 180_000 },
    );
    return extractJson(repair);
  }
}

export function loadJobs(projectId: string): Job[] {
  if (jobsByProject.has(projectId)) return jobsByProject.get(projectId)!;
  const p = jobsPath(projectId);
  let jobs: Job[] = [];
  if (existsSync(p)) { try { jobs = JSON.parse(readFileSync(p, "utf8")); } catch { jobs = []; } }
  jobsByProject.set(projectId, jobs);
  return jobs;
}

export async function saveJobs(projectId: string): Promise<void> {
  const jobs = jobsByProject.get(projectId) ?? [];
  const dir = join(PROJECTS_DIR, projectId);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(jobsPath(projectId), JSON.stringify(jobs, null, 2));
}

export function getJobs(projectId: string): Job[] { return loadJobs(projectId); }
export function findJob(projectId: string, jobId: string): Job | undefined {
  return loadJobs(projectId).find((j) => j.id === jobId);
}

function specToFields(spec: JobSpec): Partial<Job> {
  switch (spec.type) {
    case "sheet": return { characterId: spec.characterId, label: `设定图 · ${spec.characterId}` };
    case "still": return { episodeId: spec.episodeId, beatId: spec.beatId, clipId: spec.clipId, label: `场景图 · ${spec.clipId}` };
    case "video": return { episodeId: spec.episodeId, beatId: spec.beatId, clipId: spec.clipId, label: `视频 · ${spec.clipId}` };
    case "script": return { episodeId: spec.episodeId, label: `写剧本 · ${spec.episodeId}` };
    case "beat_rewrite": return { episodeId: spec.episodeId, beatId: spec.beatId, label: `重写本场 · ${spec.beatId}` };
    case "beat_generate": return { episodeId: spec.episodeId, beatId: spec.beatId, label: `生成分镜 · ${spec.beatId}` };
  }
}

export function enqueueJobs(projectId: string, specs: JobSpec[]): { added: Job[]; skipped: JobSpec[] } {
  const jobs = loadJobs(projectId);
  const added: Job[] = [];
  const skipped: JobSpec[] = [];
  for (const spec of specs) {
    const target = (spec as any).clipId ?? (spec as any).characterId ?? (spec as any).beatId ?? (spec as any).episodeId;
    const dup = jobs.find((j) =>
      j.type === spec.type &&
      (((j as any).clipId ?? (j as any).characterId ?? (j as any).beatId ?? (j as any).episodeId) === target) &&
      ["queued", "submitting", "waiting", "downloading", "applying"].includes(j.status));
    if (dup) { skipped.push(spec); continue; }
    const job: Job = {
      id: crypto.randomUUID(),
      projectId,
      type: spec.type,
      status: "queued",
      stage: "queued",
      label: spec.type,
      createdAt: new Date().toISOString(),
      ...specToFields(spec),
    } as Job;
    // store spec for execution
    (job as any)._spec = spec;
    jobs.push(job);
    added.push(job);
  }
  return { added, skipped };
}

// ---- execution ----

async function downloadTo(url: string, absPath: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await Bun.write(absPath, buf);
}

async function runSheet(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "sheet" }>;
  const project = await loadProject(job.projectId);
  if (!project) throw new Error("project not found");
  const char = project.characters.find((c) => c.id === spec.characterId);
  if (!char) throw new Error("character not found");
  if (!project.artStyle?.trim()) throw new Error("artStyle 为空，无法生成");

  const hasFace = Boolean(char.faceRefs && char.faceRefs.length);
  const refPath = hasFace ? assetAbs(char.faceRefs![0]) : undefined;
  const plan = planSheet({ artStyle: project.artStyle, name: char.name, appearance: char.appearance, look: char.look, hasFace });

  job.status = "submitting"; job.stage = "submitting"; await saveJobs(job.projectId);

  let genId = job.genId;
  let finalUrl: string | null = null;
  if (!genId) {
    const args: Record<string, unknown> = {
      prompt: plan.prompt,
      model: (await import("./config")).IMAGE_MODEL,
      size: "1536x1024",
      resolution: "2K",
    };
    if (refPath) args.reference_images = [refPath];
    const res = await imageLane.run(() => mcpTool("generate_image", args));
    if (res.isError) throw new Error(res.content.find((c) => c.type === "text")?.text ?? "generate failed");
    genId = extractPendingId(res) ?? undefined;
    finalUrl = extractMediaUrl(res);
    if (genId) job.genId = genId;
  }
  if (!finalUrl && genId) {
    job.status = "waiting"; job.stage = "waiting"; await saveJobs(job.projectId);
    for (let i = 0; i < 60; i++) {
      const pr = await mcpTool("generation_result", { id: genId });
      if (pr.isError) throw new Error(pr.content.find((c) => c.type === "text")?.text ?? "poll failed");
      const u = extractMediaUrl(pr);
      if (u) { finalUrl = u; break; }
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  if (!finalUrl) throw new Error("no image url");

  job.status = "downloading"; job.stage = "downloading"; await saveJobs(job.projectId);
  const slug = project.meta.slug || "proj";
  const name = `${slug}-sheet-${char.id.slice(0, 6)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const absDst = join(KIND_DIRS.images, name);
  await downloadTo(finalUrl, absDst);

  // archive old sheet
  if (char.refImagePath) {
    const oldAbs = assetAbs(char.refImagePath);
    if (existsSync(oldAbs)) {
      const takeName = `${name}.bak`;
      const takeAbs = join(KIND_DIRS.takes, takeName);
      try { await Bun.write(takeAbs, Bun.file(oldAbs)); } catch {}
    }
  }

  await withProjectLock(job.projectId, async () => {
    const p = await loadProject(job.projectId);
    if (!p) return;
    const c = p.characters.find((x) => x.id === char.id);
    if (c) {
      c.refImagePath = `assets/studio/images/${name}`;
      c.sheetInputHash = plan.prompt.slice(0, 64);
    }
    await saveProject(p);
  });

  job.status = "done"; job.stage = "done"; job.output = { path: `assets/studio/images/${name}` }; job.finishedAt = new Date().toISOString();
  await saveJobs(job.projectId);
}

async function runStill(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "still" }>;
  const project = await loadProject(job.projectId);
  if (!project) throw new Error("project not found");
  const ep = project.episodes.find((e) => e.id === spec.episodeId);
  const beat = ep?.beats?.find((b) => b.id === spec.beatId);
  const clip = beat?.clips?.find((c) => c.id === spec.clipId);
  if (!ep || !beat || !clip) throw new Error("clip not found");
  if (!project.artStyle?.trim()) throw new Error("artStyle 为空");

  const castNames = clip.cast ?? [];
  const cast = castNames.map((name) => {
    const ch = project.characters.find((c) => c.name === name);
    return { name, look: ch?.look || ch?.appearance || name };
  });
  const absent = (beat.characterNames ?? []).filter((n) => !castNames.includes(n));
  const fixMode = spec.mode === "fix" || spec.mode === "fresh" ? (spec.mode === "fix") : false;
  const currentStill = fixMode ? clip.imagePath : undefined;
  const plan = planStill({ artStyle: project.artStyle, cast, blocking: clip.blocking || "", absent, fixNote: spec.fixNote, currentStill });

  if (plan.blockers.length) throw new Error(plan.blockers.join("；"));

  job.inputHash = clipFingerprint(clip);
  job.status = "submitting"; job.stage = "submitting"; await saveJobs(job.projectId);

  const refPaths = fixMode && currentStill
    ? [assetAbs(currentStill), ...cast.map((c) => {
        const ch = project.characters.find((x) => x.name === c.name);
        return ch?.refImagePath ? assetAbs(ch.refImagePath) : "";
      }).filter(Boolean)]
    : cast.map((c) => {
        const ch = project.characters.find((x) => x.name === c.name);
        return ch?.refImagePath ? assetAbs(ch.refImagePath) : "";
      }).filter(Boolean);

  let genId = job.genId;
  let finalUrl: string | null = null;
  if (!genId) {
    const args: Record<string, unknown> = {
      prompt: plan.prompt,
      model: (await import("./config")).IMAGE_MODEL,
      size: "9:16",
      resolution: "2K",
      reference_images: refPaths,
    };
    const res = await imageLane.run(() => mcpTool("generate_image", args));
    if (res.isError) throw new Error(res.content.find((c) => c.type === "text")?.text ?? "generate failed");
    genId = extractPendingId(res) ?? undefined;
    finalUrl = extractMediaUrl(res);
    if (genId) job.genId = genId;
  }
  if (!finalUrl && genId) {
    job.status = "waiting"; job.stage = "waiting"; await saveJobs(job.projectId);
    for (let i = 0; i < 60; i++) {
      const pr = await mcpTool("generation_result", { id: genId });
      if (pr.isError) throw new Error(pr.content.find((c) => c.type === "text")?.text ?? "poll failed");
      const u = extractMediaUrl(pr);
      if (u) { finalUrl = u; break; }
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
  if (!finalUrl) throw new Error("no image url");

  job.status = "downloading"; job.stage = "downloading"; await saveJobs(job.projectId);
  const slug = project.meta.slug || "proj";
  const name = `${slug}-ch${ep.index}-beat${beat.order}-shot${clip.order}-${Math.random().toString(36).slice(2, 8)}.png`;
  const absDst = join(KIND_DIRS.images, name);
  await downloadTo(finalUrl, absDst);

  // thumb
  const thumbName = name.replace(/\.png$/, ".jpg");
  const thumbAbs = join(KIND_DIRS.thumbs, thumbName);
  try { await magickResize(absDst, thumbAbs, "360x", 75); } catch {}

  const imageRel = `assets/studio/images/${name}`;
  const thumbRel = `assets/studio/thumbs/${thumbName}`;
  const p0 = await loadProject(job.projectId);
  const clipNow = p0?.episodes.find((e) => e.id === spec.episodeId)?.beats?.find((b) => b.id === spec.beatId)?.clips?.find((c) => c.id === spec.clipId);
  if (!clipNow || (job.inputHash && clipFingerprint(clipNow) !== job.inputHash)) {
    job.status = "orphaned";
    job.stage = "orphaned";
    job.error = clipNow ? "分镜内容已变更，产物未自动挂载" : "分镜已删除";
    job.output = { path: imageRel, thumbPath: thumbRel, episodeId: spec.episodeId, beatId: spec.beatId, clipId: spec.clipId, kind: "still" };
    job.finishedAt = new Date().toISOString();
    await saveJobs(job.projectId);
    return;
  }

  // archive old still + invalidate video
  await withProjectLock(job.projectId, async () => {
    const p = await loadProject(job.projectId);
    if (!p) return;
    const ep2 = p.episodes.find((e) => e.id === spec.episodeId);
    const beat2 = ep2?.beats?.find((b) => b.id === spec.beatId);
    const clip2 = beat2?.clips?.find((c) => c.id === spec.clipId);
    if (!clip2) return;
    if (clip2.imagePath) {
      const oldAbs = assetAbs(clip2.imagePath);
      if (existsSync(oldAbs)) {
        const takeName = `${clip2.imagePath.split("/").pop()!.replace(/\.[^.]+$/, "")}-${Date.now()}.png`;
        const takeAbs = join(KIND_DIRS.takes, takeName);
        try { await Bun.write(takeAbs, Bun.file(oldAbs)); } catch {}
        clip2.takes = clip2.takes ?? [];
        clip2.takes.unshift({ id: crypto.randomUUID(), kind: "still", path: clip2.imagePath, previewPath: clip2.previewPath, thumbPath: clip2.thumbPath, inputHash: clip2.stillInputHash, createdAt: new Date().toISOString(), jobId: job.id, note: spec.fixNote });
        if (clip2.takes.length > 12) clip2.takes = clip2.takes.slice(0, 12);
      }
    }
    // invalidate video pinned to old still
    if (clip2.videoPath) {
      const vAbs = assetAbs(clip2.videoPath);
      if (existsSync(vAbs)) {
        const takeName = `${clip2.videoPath.split("/").pop()!.replace(/\.[^.]+$/, "")}-${Date.now()}.mp4`;
        const takeAbs = join(KIND_DIRS.takes, takeName);
        try { await Bun.write(takeAbs, Bun.file(vAbs)); } catch {}
        clip2.takes = clip2.takes ?? [];
        clip2.takes.unshift({ id: crypto.randomUUID(), kind: "video", path: clip2.videoPath, inputHash: clip2.videoInputHash, createdAt: new Date().toISOString(), jobId: job.id, note: "场景图已更换，视频作废" });
      }
      clip2.videoPath = "";
      clip2.videoSourceStill = "";
      clip2.videoInputHash = undefined;
      clip2.videoApprovedAt = undefined;
    }
    clip2.imagePath = `assets/studio/images/${name}`;
    clip2.previewPath = `assets/studio/thumbs/${thumbName}`;
    clip2.thumbPath = `assets/studio/thumbs/${thumbName}`;
    clip2.stillInputHash = plan.prompt.slice(0, 80);
    clip2.stillApprovedAt = undefined;
    clip2.legacy = false;
    clip2.needsReview = true;
    await saveProject(p);
  });

  job.status = "done"; job.stage = "done"; job.output = { path: `assets/studio/images/${name}` }; job.finishedAt = new Date().toISOString();
  await saveJobs(job.projectId);
}

async function runVideo(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "video" }>;
  const project = await loadProject(job.projectId);
  if (!project) throw new Error("project not found");
  const ep = project.episodes.find((e) => e.id === spec.episodeId);
  const beat = ep?.beats?.find((b) => b.id === spec.beatId);
  const clip = beat?.clips?.find((c) => c.id === spec.clipId);
  if (!ep || !beat || !clip) throw new Error("clip not found");
  if (!clip.imagePath) throw new Error("没有场景图，不能出视频");
  if (!project.artStyle?.trim()) throw new Error("artStyle 为空");

  const castNames = clip.cast ?? [];
  const cast = castNames.map((name) => {
    const ch = project.characters.find((c) => c.name === name);
    return { name, look: ch?.look || ch?.appearance || name };
  });

  const seconds = clip.seconds && clip.seconds >= 4 && clip.seconds <= 15 ? clip.seconds : 6;
  const plan = planVideo({ artStyle: project.artStyle, cast, blocking: clip.blocking || "", motion: clip.motion || "", dialogue: clip.dialogue || "", seconds });

  job.inputHash = clipFingerprint(clip);
  job.status = "submitting"; job.stage = "submitting"; await saveJobs(job.projectId);

  let genId = job.genId;
  if (!genId) {
    const firstFrameName = `${clip.imagePath.split("/").pop()!.replace(/\.[^.]+$/, "")}-${Math.random().toString(36).slice(2, 6)}.jpg`;
    const firstFrameAbs = join(KIND_DIRS.frames, firstFrameName);
    await magickResize(assetAbs(clip.imagePath), firstFrameAbs, "768x1366", 80);
    const refPaths = cast.map((c) => {
      const ch = project.characters.find((x) => x.name === c.name);
      return ch?.refImagePath ? assetAbs(ch.refImagePath) : "";
    }).filter(Boolean);
    const args: Record<string, unknown> = {
      prompt: plan.prompt,
      model: (await import("./config")).VIDEO_MODEL,
      seconds,
      size: "9:16",
      image: firstFrameAbs,
      reference_images: refPaths,
    };
    const res = await videoLane.run(() => mcpTool("generate_video", args));
    if (res.isError) throw new Error(res.content.find((c) => c.type === "text")?.text ?? "generate failed");
    genId = extractPendingId(res) ?? (res.meta as any)?.["usemagpie.ai/pending"];
    if (!genId) throw new Error("no gen id");
    job.genId = genId;
    await saveJobs(job.projectId);
  }

  job.status = "waiting"; job.stage = "waiting"; await saveJobs(job.projectId);

  let finalUrl: string | null = null;
  for (let i = 0; i < 120; i++) {
    // progress
    try {
      const stRes = await fetch(`${(await import("./config")).MAGPIE_BASE}/v1/videos/${encodeURIComponent(genId)}`);
      const st = (await stRes.json()) as any;
      if (typeof st?.progress === "number") { job.progress = st.progress; await saveJobs(job.projectId); }
      if (st?.status === "completed") break;
      if (st?.status === "failed") throw new Error(st?.error?.message ?? "video failed");
    } catch (e) {
      // ignore transient
    }
    const pr = await mcpTool("generation_result", { id: genId });
    if (pr.isError) {
      // may still be pending; check text
      const txt = pr.content.find((c) => c.type === "text")?.text ?? "";
      if (txt.includes("still being made")) {
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      throw new Error(txt || "poll failed");
    }
    const u = extractMediaUrl(pr);
    if (u) { finalUrl = u; break; }
    await new Promise((r) => setTimeout(r, 5000));
  }
  if (!finalUrl) throw new Error("no video url");

  job.status = "downloading"; job.stage = "downloading"; await saveJobs(job.projectId);
  const slug = project.meta.slug || "proj";
  const name = `${slug}-ch${ep.index}-beat${beat.order}-shot${clip.order}-${Math.random().toString(36).slice(2, 8)}.mp4`;
  const absDst = join(KIND_DIRS.videos, name);
  await downloadTo(finalUrl, absDst);

  // QC frames + poster
  const frameBase = name.replace(/\.mp4$/, "");
  const frames = await (await import("./media")).ffmpegFrames(absDst, KIND_DIRS.thumbs, frameBase);
  const posterAbs = frames.length ? frames[1] ?? frames[0] : undefined;

  const dur = await ffprobeDuration(absDst);

  const videoRel = `assets/studio/videos/${name}`;
  const frameRels = frames.map((f) => assetRel(f));
  const p0v = await loadProject(job.projectId);
  const clipNowV = p0v?.episodes.find((e) => e.id === spec.episodeId)?.beats?.find((b) => b.id === spec.beatId)?.clips?.find((c) => c.id === spec.clipId);
  if (!clipNowV || (job.inputHash && clipFingerprint(clipNowV) !== job.inputHash)) {
    job.status = "orphaned";
    job.stage = "orphaned";
    job.error = clipNowV ? "分镜内容已变更，产物未自动挂载" : "分镜已删除";
    job.output = {
      path: videoRel,
      duration: dur,
      frames: frameRels,
      posterPath: posterAbs ? assetRel(posterAbs) : undefined,
      episodeId: spec.episodeId,
      beatId: spec.beatId,
      clipId: spec.clipId,
      kind: "video",
      stillPath: clipNowV?.imagePath,
    };
    job.finishedAt = new Date().toISOString();
    job.progress = 100;
    await saveJobs(job.projectId);
    return;
  }

  // archive old video
  await withProjectLock(job.projectId, async () => {
    const p = await loadProject(job.projectId);
    if (!p) return;
    const ep2 = p.episodes.find((e) => e.id === spec.episodeId);
    const beat2 = ep2?.beats?.find((b) => b.id === spec.beatId);
    const clip2 = beat2?.clips?.find((c) => c.id === spec.clipId);
    if (!clip2) return;
    if (clip2.videoPath) {
      const oldAbs = assetAbs(clip2.videoPath);
      if (existsSync(oldAbs)) {
        const takeName = `${clip2.videoPath.split("/").pop()!.replace(/\.[^.]+$/, "")}-${Date.now()}.mp4`;
        const takeAbs = join(KIND_DIRS.takes, takeName);
        try { await Bun.write(takeAbs, Bun.file(oldAbs)); } catch {}
        clip2.takes = clip2.takes ?? [];
        clip2.takes.unshift({ id: crypto.randomUUID(), kind: "video", path: clip2.videoPath, inputHash: clip2.videoInputHash, duration: dur, createdAt: new Date().toISOString(), jobId: job.id });
      }
    }
    clip2.videoPath = `assets/studio/videos/${name}`;
    clip2.videoSourceStill = clip.imagePath;
    clip2.videoInputHash = plan.prompt.slice(0, 80);
    clip2.videoApprovedAt = undefined;
    clip2.frames = frames.map((f) => assetRel(f));
    if (posterAbs) clip2.posterPath = assetRel(posterAbs);
    await saveProject(p);
  });

  job.status = "done"; job.stage = "done"; job.output = { path: `assets/studio/videos/${name}`, duration: dur }; job.finishedAt = new Date().toISOString();
  job.progress = 100;
  await saveJobs(job.projectId);
}

async function runScript(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "script" }>;
  const project = await loadProject(job.projectId);
  if (!project) throw new Error("project not found");
  const ep = project.episodes.find((e) => e.id === spec.episodeId);
  if (!ep) throw new Error("episode not found");
  if (!ep.sourceText?.trim()) throw new Error("本章没有原文");

  const numbered = numberSource(ep.sourceText);
  const chars = project.characters.map((c) => ({ name: c.name, aliases: c.aliases, appearance: c.appearance, personality: c.personality }));
  const chunks = splitNumberedSource(numbered, 16);

  const restored = loadScriptPartial(job.projectId, job.id);
  let allBeats: any[] = restored?.beats ? [...restored.beats] : [];
  let nextBeatOrder = restored?.nextBeatOrder ?? 1;
  const summaries: string[] = restored?.summaries ? [...restored.summaries] : [];
  const startCi = nextChunkIndex(restored, chunks.length);

  job.status = "submitting"; job.stage = "submitting";
  if (startCi > 0) job.progress = Math.round((startCi / chunks.length) * 85);
  await saveJobs(job.projectId);

  for (let ci = startCi; ci < chunks.length; ci++) {
    const userMsg = buildSceneScriptUserMessage({
      title: ep.title,
      artStyle: project.artStyle || "",
      storyBackground: project.storyBackground,
      era: project.era,
      characters: chars,
      numberedSource: chunks[ci],
      chunkInstruction:
        chunks.length > 1
          ? `本章第 ${ci + 1}/${chunks.length} 段原文；只输出覆盖本段 P 编号的分场（title+content，不要 clips），并与前文衔接。`
          : undefined,
      firstBeatOrder: chunks.length > 1 ? nextBeatOrder : undefined,
      beatSummaries: summaries.length ? summaries : undefined,
    });
    const text = await scriptChunkChat(userMsg, SCENE_SCRIPT_SYSTEM_PROMPT);
    const draft = await parseScriptChunkText(text);
    if (draft.scenes && !(draft.beats?.length)) {
      throw new Error("模型返回了错误格式（scenes），需要 beats 分场结构，请重试");
    }
    const part = (draft.beats ?? []).map((b: any, bi: number) => normalizeSceneOnlyBeat(b, nextBeatOrder + bi));
    nextBeatOrder += part.length;
    summaries.push(...part.map((b: any) => `场${b.order} ${b.sceneTitle || b.place}`));
    allBeats.push(...part);
    saveScriptPartial(job.projectId, job.id, { nextBeatOrder, beats: allBeats, summaries, chunkIndex: ci + 1 });
    job.progress = Math.round(((ci + 1) / chunks.length) * 85);
    await saveJobs(job.projectId);
  }

  job.status = "applying"; job.stage = "applying"; await saveJobs(job.projectId);

  const beats = allBeats.map((b, bi) => ({ ...b, order: bi + 1 }));
  const warnings = validateSceneScript(beats, numbered);

  const dDir = draftDir(job.projectId);
  if (!existsSync(dDir)) mkdirSync(dDir, { recursive: true });
  const draftPath = draftFilePath(job.projectId, job.id);
  writeFileSync(draftPath, JSON.stringify({ beats, warnings }, null, 2));

  const hasAssets = (ep.beats ?? []).some((b) => (b.clips ?? []).some((c) => c.imagePath || c.videoPath));
  if (!hasAssets) {
    await applyScriptDraft(job.projectId, ep.id, beats, warnings);
    job.status = "done"; job.stage = "done";
  } else {
    job.status = "ready"; job.stage = "ready";
  }
  job.output = { draftPath, beatCount: beats.length, warnings };
  job.finishedAt = new Date().toISOString();
  const partialFile = partialPath(job.projectId, job.id);
  if (existsSync(partialFile)) {
    try { unlinkSync(partialFile); } catch {}
  }
  await saveJobs(job.projectId);
}

async function runBeatLlm(
  job: Job,
  spec: { episodeId: string; beatId: string; instruction?: string },
  opts: { archiveClips: boolean; defaultInstruction: string },
): Promise<void> {
  const project = await loadProject(job.projectId);
  if (!project) throw new Error("project not found");
  const ep = project.episodes.find((e) => e.id === spec.episodeId);
  const beat = ep?.beats?.find((b) => b.id === spec.beatId);
  if (!ep || !beat) throw new Error("beat not found");
  if (!ep.sourceText?.trim()) throw new Error("本章没有原文");

  if (opts.archiveClips) {
    beat.history = beat.history ?? [];
    if (beat.clips?.length) beat.history.unshift(JSON.parse(JSON.stringify(beat.clips)));
    if (beat.history.length > 5) beat.history = beat.history.slice(0, 5);
  }

  const numbered = numberSource(ep.sourceText);
  const numberedSlice = sliceNumberedByRange(numbered, beat.sourceRange);
  const chars = project.characters.map((c) => ({ name: c.name, aliases: c.aliases, appearance: c.appearance, personality: c.personality }));
  const summaries = (ep.beats ?? []).map((b) => `场${b.order}：${b.summary || b.action.slice(0, 40)}`);
  const userMsg = buildScriptUserMessage({
    mode: "beat",
    title: ep.title,
    artStyle: project.artStyle || "",
    characters: chars,
    numberedSource: numberedSlice,
    targetBeat: { order: beat.order, currentJson: JSON.stringify({ ...beat, clips: beat.clips ?? [] }, null, 2) },
    instruction: spec.instruction?.trim() || opts.defaultInstruction,
    beatSummaries: summaries,
  });

  job.status = "submitting"; job.stage = "submitting"; await saveJobs(job.projectId);
  const text = await chatLane.run(() =>
    chatIsolated(
      [{ role: "system", content: SCRIPT_SYSTEM_PROMPT }, { role: "user", content: userMsg }],
      { maxTokens: 8000, temperature: 0.4, timeoutMs: 900_000, idleMs: 180_000 },
    ),
  );
  job.status = "applying"; job.stage = "applying"; await saveJobs(job.projectId);

  const draft = await parseScriptChunkText(text);
  const newBeats = (draft.beats ?? []).map((b: any) => normalizeBeat(b, beat.order, project, beat.id));
  const newBeat = newBeats[0];
  if (!newBeat?.clips?.length) throw new Error("模型没有返回分镜");

  const merged = { ...beat, ...newBeat, id: beat.id, order: beat.order, history: beat.history };
  const mergedWarnings = validateScript([merged], project, numbered);

  await withProjectLock(job.projectId, async () => {
    const p = await loadProject(job.projectId);
    if (!p) return;
    const ep2 = p.episodes.find((e) => e.id === spec.episodeId);
    const beat2 = ep2?.beats?.find((b) => b.id === spec.beatId);
    if (!beat2 || !ep2) return;
    beat2.shotSize = merged.shotSize;
    beat2.place = merged.place || beat2.place;
    beat2.characterNames = merged.characterNames?.length ? merged.characterNames : beat2.characterNames;
    beat2.action = merged.action;
    beat2.dialogue = merged.dialogue;
    beat2.scene = merged.scene;
    beat2.summary = merged.summary || beat2.summary;
    if (merged.sourceRange) beat2.sourceRange = merged.sourceRange;
    beat2.clips = mergeClipsKeepAssets(beat2.clips ?? [], merged.clips);
    beat2.history = beat.history;
    ep2.scriptWarnings = (ep2.scriptWarnings ?? []).filter((w) => w.beatOrder !== beat2.order);
    ep2.scriptWarnings.push(...mergedWarnings.map((w) => ({ ...w, beatOrder: beat2.order })));
    await saveProject(p);
  });

  job.status = "done";
  job.stage = "done";
  job.output = { clipCount: newBeat.clips.length };
  job.finishedAt = new Date().toISOString();
  await saveJobs(job.projectId);
}

/** 按镜序合并 LLM 分镜，保留已有 image/video 资产 */
function mergeClipsKeepAssets(oldClips: any[], newClips: any[]): any[] {
  const byOrder = new Map(oldClips.map((c) => [c.order, c]));
  return newClips.map((nc) => {
    const prev = byOrder.get(nc.order);
    if (!prev) return nc;
    return {
      ...nc,
      id: prev.id,
      imagePath: prev.imagePath,
      videoPath: prev.videoPath,
      previewPath: prev.previewPath,
      thumbPath: prev.thumbPath,
      posterPath: prev.posterPath,
      frames: prev.frames,
      takes: prev.takes,
      stillInputHash: prev.stillInputHash,
      videoInputHash: prev.videoInputHash,
      videoSourceStill: prev.videoSourceStill,
    };
  });
}

async function runBeatRewrite(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "beat_rewrite" }>;
  await runBeatLlm(job, spec, {
    archiveClips: true,
    defaultInstruction: "按用户要求重写本场分镜；台词逐字保留原文。",
  });
}

async function runBeatGenerate(job: Job): Promise<void> {
  const spec = (job as any)._spec as Extract<JobSpec, { type: "beat_generate" }>;
  await runBeatLlm(job, spec, {
    archiveClips: true,
    defaultInstruction:
      "本场需要自动分镜脚本：根据给定原文（及 sourceRange）输出一个 beat，内含 4–7 个 clips。每个 clip 必须含 cast、blocking、motion、action（△开头）、lines 或 dialogue，台词逐字来自原文。只输出本场。",
  });
}

function normalizeSceneOnlyBeat(b: any, order: number, existingBeatId?: string): any {
  const sceneTitle = String(b.title ?? b.sceneTitle ?? b.summary ?? b.place ?? `第 ${order} 场`).trim();
  const sceneContent = String(b.content ?? b.sceneContent ?? [b.action, b.dialogue].filter(Boolean).join("\n\n")).trim();
  const place = b.place ?? "";
  const timeOfDay = b.timeOfDay ?? b.scene?.timeOfDay ?? "";
  const charNames = Array.isArray(b.characterNames) ? b.characterNames : [];
  return {
    id: existingBeatId ?? crypto.randomUUID(),
    order,
    shotSize: "",
    place,
    characterNames: charNames,
    action: sceneContent,
    dialogue: "",
    scene: b.scene ?? { name: place, timeOfDay, description: b.scene?.description ?? "", mood: b.scene?.mood ?? "" },
    imagePrompt: "",
    videoPrompt: "",
    imagePath: "",
    videoPath: "",
    summary: b.summary ?? sceneTitle,
    sceneTitle,
    sceneContent,
    sourceRange: Array.isArray(b.sourceRange) && b.sourceRange.length === 2 ? b.sourceRange : undefined,
    clips: [],
  };
}

function validateSceneScript(beats: any[], numbered: string): any[] {
  const warnings: any[] = [];
  const paras = numbered.split("\n").map((l) => l.match(/^P(\d+)\|/)?.[1]).filter(Boolean).map(Number);
  for (const b of beats) {
    if (!b.sceneTitle?.trim()) {
      warnings.push({ level: "warn", beatOrder: b.order, code: "no_scene_title", message: `场${b.order} 缺少分场标题` });
    }
    if (!b.sceneContent?.trim()) {
      warnings.push({ level: "error", beatOrder: b.order, code: "no_scene_content", message: `场${b.order} 缺少分场内容` });
    }
    if (b.clips?.length) {
      warnings.push({ level: "warn", beatOrder: b.order, code: "unexpected_clips", message: `场${b.order} 含分镜数据，剧本阶段应仅有分场` });
    }
  }
  const covered = new Set<number>();
  for (const b of beats) {
    const r = b.sourceRange as [number, number] | undefined;
    if (r?.length === 2) {
      const [lo, hi] = [Math.min(r[0], r[1]), Math.max(r[0], r[1])];
      for (let p = lo; p <= hi; p++) covered.add(p);
    }
  }
  const missing = paras.filter((n) => !covered.has(n));
  if (missing.length) {
    warnings.push({ level: "warn", code: "uncovered_paragraphs", message: `未覆盖的原文段落：${missing.join(", ")}` });
  }
  return warnings;
}

function normalizeBeat(b: any, order: number, project: any, existingBeatId?: string): any {
  const clips = (b.clips ?? []).map((c: any, ci: number) => {
    const dialogue = c.dialogue ?? (Array.isArray(c.lines) ? c.lines.map((l: any) => `${l.speaker}（${l.cue ?? ""}）：${l.text}`).join("\n") : "");
    const lines = Array.isArray(c.lines) ? c.lines : undefined;
    return {
      id: crypto.randomUUID(),
      order: c.order ?? ci + 1,
      shotSize: c.shotSize,
      speaker: c.speaker ?? (lines?.[0]?.speaker ?? ""),
      dialogue,
      lines,
      cast: Array.isArray(c.cast) ? c.cast : undefined,
      blocking: c.blocking,
      motion: c.motion,
      seconds: typeof c.seconds === "number" ? c.seconds : undefined,
      sourceParagraphs: Array.isArray(c.sourceParagraphs) ? c.sourceParagraphs : undefined,
      action: c.action && c.action.startsWith("△") ? c.action : `△ ${c.action ?? ""}`,
      videoPath: "",
      imagePath: "",
      takes: [],
    };
  });
  // derive dialogue summary
  const dialogue = clips.map((c: any) => c.dialogue).filter(Boolean).join("\n");
  const action = clips.map((c: any) => c.action).join("\n");
  const charNames = Array.isArray(b.characterNames) ? b.characterNames : [...new Set(clips.flatMap((c: any) => c.cast ?? []))];
  const scene = b.scene ?? { name: b.place, timeOfDay: "", description: "", mood: "" };
  if (!scene.name) scene.name = b.place;
  return {
    id: existingBeatId ?? crypto.randomUUID(),
    order,
    shotSize: b.shotSize ?? "",
    place: b.place ?? "",
    characterNames: charNames,
    action,
    dialogue,
    scene,
    imagePrompt: "",
    videoPrompt: "",
    imagePath: "",
    videoPath: "",
    summary: b.summary ?? "",
    sourceRange: Array.isArray(b.sourceRange) && b.sourceRange.length === 2 ? b.sourceRange : undefined,
    clips,
  };
}

function validateScript(beats: any[], project: any, numbered: string): any[] {
  const warnings: any[] = [];
  const paras = numbered.split("\n").map((l) => l.match(/^P(\d+)\|/)?.[1]).filter(Boolean);
  const allSource = numbered.replace(/^P\d+\| /gm, "");
  const names = new Set(project.characters.map((c: any) => c.name));
  const aliasMap = new Map<string, string>();
  for (const c of project.characters) for (const a of c.aliases ?? []) aliasMap.set(a, c.name);

  for (const b of beats) {
    const clips = b.clips ?? [];
    if (clips.length === 0) warnings.push({ level: "warn", beatOrder: b.order, code: "no_clips", message: `场${b.order} 没有分镜` });
    if (clips.length >= 10) warnings.push({ level: "error", beatOrder: b.order, code: "too_many_clips", message: `场${b.order} 有 ${clips.length} 个分镜，超过 9` });
    else if (clips.length >= 8) warnings.push({ level: "warn", beatOrder: b.order, code: "many_clips", message: `场${b.order} 有 ${clips.length} 个分镜，建议拆场` });
    if (clips.length > 0 && clips.length < 4) warnings.push({ level: "warn", beatOrder: b.order, code: "few_clips", message: `场${b.order} 只有 ${clips.length} 个分镜` });

    for (const c of clips) {
      for (const nm of c.cast ?? []) {
        const resolved = aliasMap.get(nm) ?? nm;
        if (!names.has(resolved)) warnings.push({ level: "error", beatOrder: b.order, clipOrder: c.order, code: "unknown_cast", message: `场${b.order} 镜${c.order} 出镜人「${nm}」不在人物表` });
      }
      // seconds budget
      const { tooLong, chars } = suggestSeconds(c.dialogue || "", true);
      if (tooLong) warnings.push({ level: "warn", beatOrder: b.order, clipOrder: c.order, code: "dialogue_too_long", message: `场${b.order} 镜${c.order} 台词 ${chars} 字，超出 15 秒预算，建议拆条` });
      // verbatim check
      const parsed = parseDialogue(c.dialogue || "");
      for (const l of parsed) {
        const norm = (s: string) => s.replace(/\s+/g, "");
        const srcNorm = norm(allSource);
        if (l.text && !srcNorm.includes(norm(l.text))) {
          warnings.push({ level: "warn", beatOrder: b.order, clipOrder: c.order, code: "dialogue_not_verbatim", message: `场${b.order} 镜${c.order} 台词「${l.text.slice(0, 20)}…」未在原文中找到` });
        }
      }
      if (!c.blocking) warnings.push({ level: "warn", beatOrder: b.order, clipOrder: c.order, code: "no_blocking", message: `场${b.order} 镜${c.order} 缺少站位` });
    }
  }

  // coverage
  const covered = new Set<number>();
  for (const b of beats) for (const c of b.clips ?? []) for (const p of c.sourceParagraphs ?? []) covered.add(Number(p));
  const missing = paras.map(Number).filter((n) => !covered.has(n));
  if (missing.length) warnings.push({ level: "warn", code: "uncovered_paragraphs", message: `未覆盖的原文段落：${missing.join(", ")}` });

  return warnings;
}

async function applyScriptDraft(projectId: string, episodeId: string, beats: any[], warnings?: any[]): Promise<void> {
  await withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return;
    const ep = p.episodes.find((e) => e.id === episodeId);
    if (!ep) return;
    if (ep.beats?.length) {
      ep.archive = ep.archive ?? [];
      ep.archive.unshift({ beatOrder: 0, clips: ep.beats.flatMap((b) => b.clips ?? []), archivedAt: new Date().toISOString() });
      if (ep.archive.length > 5) ep.archive = ep.archive.slice(0, 5);
    }
    ep.beats = beats;
    if (warnings !== undefined) ep.scriptWarnings = warnings;
    ep.scriptBody = beats
      .map((b) => {
        const title = b.sceneTitle || b.summary || b.place || `场 ${b.order}`;
        const body = b.sceneContent || b.action || "";
        const chars = (b.characterNames ?? []).join("、") || "—";
        const head = `场 ${b.order} · ${title}`;
        const meta = [b.place, b.scene?.timeOfDay].filter(Boolean).join(" · ");
        return [head, meta ? `（${meta}）` : "", `人物：${chars}`, "", body].filter((x, i) => i > 0 || x).join("\n");
      })
      .join("\n\n---\n\n");
    await saveProject(p);
  });
}

export async function applyOrphanAsset(projectId: string, jobId: string): Promise<void> {
  const job = findJob(projectId, jobId);
  if (!job || job.status !== "orphaned") throw new Error("job not orphaned");
  const out = job.output as {
    path?: string;
    thumbPath?: string;
    frames?: string[];
    posterPath?: string;
    duration?: number;
    episodeId?: string;
    beatId?: string;
    clipId?: string;
    kind?: string;
  };
  if (!out.path || !out.episodeId || !out.beatId || !out.clipId) throw new Error("orphan output incomplete");
  const assetPath = out.path;
  await withProjectLock(projectId, async () => {
    const p = await loadProject(projectId);
    if (!p) return;
    const clip = p.episodes.find((e) => e.id === out.episodeId)?.beats?.find((b) => b.id === out.beatId)?.clips?.find((c) => c.id === out.clipId);
    if (!clip) throw new Error("clip not found");
    if (out.kind === "still") {
      clip.imagePath = assetPath;
      if (out.thumbPath) {
        clip.previewPath = out.thumbPath;
        clip.thumbPath = out.thumbPath;
      }
      clip.needsReview = true;
    } else if (out.kind === "video") {
      clip.videoPath = assetPath;
      clip.videoSourceStill = clip.imagePath;
      if (out.frames) clip.frames = out.frames;
      if (out.posterPath) clip.posterPath = out.posterPath;
      clip.needsReview = true;
    } else throw new Error("unknown orphan kind");
    await saveProject(p);
  });
  job.status = "done";
  job.stage = "done";
  job.error = undefined;
  job.finishedAt = new Date().toISOString();
  await saveJobs(projectId);
}

export async function applyDraft(projectId: string, jobId: string): Promise<void> {
  const draftPath = draftFilePath(projectId, jobId);
  if (!existsSync(draftPath)) throw new Error("draft not found");
  const draft = JSON.parse(readFileSync(draftPath, "utf8"));
  const job = findJob(projectId, jobId);
  const episodeId = job?.episodeId;
  if (!episodeId) throw new Error("job has no episode");
  const warnings = draft.warnings ?? job?.output?.warnings;
  await applyScriptDraft(projectId, episodeId, draft.beats, warnings);
  if (job) {
    job.status = "done";
    job.stage = "done";
    job.finishedAt = new Date().toISOString();
    job.output = { ...(job.output ?? {}), warnings, beatCount: draft.beats?.length };
    await saveJobs(projectId);
  }
}

export async function discardDraft(projectId: string, jobId: string): Promise<void> {
  const job = findJob(projectId, jobId);
  if (!job || job.status !== "ready") throw new Error("job not ready");
  for (const p of [draftFilePath(projectId, jobId), partialPath(projectId, jobId)]) {
    if (existsSync(p)) {
      try { unlinkSync(p); } catch {}
    }
  }
  job.status = "stopped";
  job.stage = "stopped";
  job.finishedAt = new Date().toISOString();
  await saveJobs(projectId);
}

// exported for routes
export { applyScriptDraft };

let runnerStarted = false;
const pending = new Set<string>();

export function startJobRunner(): void {
  if (runnerStarted) return;
  runnerStarted = true;
  // resume
  (async () => {
    const { readdir } = await import("node:fs/promises");
    const names = await readdir(PROJECTS_DIR).catch(() => [] as string[]);
    for (const pid of names) {
      const jobs = loadJobs(pid);
      for (const j of jobs) {
        if (j.status === "queued") schedule(j.id, pid);
        else if (j.status === "waiting" && j.genId) schedule(j.id, pid);
      }
    }
  })();
}

function schedule(jobId: string, projectId: string) {
  if (pending.has(jobId)) return;
  pending.add(jobId);
  (async () => {
    const job = findJob(projectId, jobId);
    if (!job) { pending.delete(jobId); return; }
    if (job.status === "queued") job.status = "submitting";
    job.startedAt = job.startedAt ?? new Date().toISOString();
    await saveJobs(projectId).catch(() => {});
    try {
      // reload spec not persisted; reconstruct minimal by type
      (job as any)._spec = reconstructSpec(job);
      switch (job.type) {
        case "sheet": await runSheet(job); break;
        case "still": await runStill(job); break;
        case "video": await runVideo(job); break;
        case "script": await runScript(job); break;
        case "beat_rewrite": await runBeatRewrite(job); break;
        case "beat_generate": await runBeatGenerate(job); break;
      }
    } catch (e) {
      console.error("JOB FAILED", jobId, e);
      job.status = "failed";
      job.stage = "failed";
      job.error = shortErr(e);
      job.finishedAt = new Date().toISOString();
      await saveJobs(projectId).catch(() => {});
    } finally {
      pending.delete(jobId);
    }
  })();
}

function reconstructSpec(job: Job): JobSpec {
  switch (job.type) {
    case "sheet": return { type: "sheet", characterId: job.characterId! };
    case "still": return { type: "still", episodeId: job.episodeId!, beatId: job.beatId!, clipId: job.clipId! };
    case "video": return { type: "video", episodeId: job.episodeId!, beatId: job.beatId!, clipId: job.clipId! };
    case "script": return { type: "script", episodeId: job.episodeId! };
    case "beat_rewrite": return { type: "beat_rewrite", episodeId: job.episodeId!, beatId: job.beatId! };
    case "beat_generate": return { type: "beat_generate", episodeId: job.episodeId!, beatId: job.beatId! };
  }
}

// auto-schedule newly enqueued jobs: hook by overriding enqueueJobs? Instead, routes call scheduleAll.
export function scheduleAll(projectId: string) {
  const jobs = getJobs(projectId);
  for (const j of jobs) {
    if (j.status === "queued" || (j.status === "waiting" && j.genId)) schedule(j.id, projectId);
  }
}

export async function initJobs(): Promise<void> {
  const { readdir } = await import("node:fs/promises");
  const names = await readdir(PROJECTS_DIR).catch(() => [] as string[]);
  for (const pid of names) {
    const jobs = loadJobs(pid);
    let dirty = false;
    for (const j of jobs) {
      if (j.status === "submitting") {
        if (j.type === "script" && existsSync(partialPath(pid, j.id))) {
          j.status = "queued";
          j.stage = "queued";
          j.error = undefined;
        } else {
          j.status = "unknown";
          j.stage = "unknown";
          j.error = j.error ?? "服务重启时中断，请点「重新提交」";
        }
        dirty = true;
      }
    }
    if (dirty) await saveJobs(pid);
  }
  startJobRunner();
}
