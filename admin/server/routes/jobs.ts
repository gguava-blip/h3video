import { enqueueJobs, getJobs, findJob, scheduleAll, saveJobs, applyDraft, applyOrphanAsset, discardDraft } from "../jobs";
import { loadProject } from "../store";
import { planSheet, planStill, planVideo, suggestSeconds } from "../../shared/prompts";
import type { JobSpec } from "../../shared/jobs";

export async function handleJobsApi(req: Request, path: string): Promise<Response | null> {
  let m = path.match(/^\/api\/projects\/([^/]+)\/jobs$/);
  if (m) {
    const projectId = decodeURIComponent(m[1]);
    if (req.method === "GET") {
      const url = new URL(req.url);
      const status = url.searchParams.get("status");
      const jobs = getJobs(projectId);
      const filtered = status === "active"
        ? jobs.filter((j) => !["done", "failed", "stopped", "unknown", "orphaned", "ready"].includes(j.status))
        : jobs;
      return Response.json(filtered);
    }
    if (req.method === "POST") {
      const body = (await req.json()) as { jobs?: any[] };
      const specs = Array.isArray(body.jobs) ? body.jobs : [];
      const { added, skipped } = enqueueJobs(projectId, specs as any);
      await saveJobs(projectId);
      scheduleAll(projectId);
      return Response.json({ jobs: added, skipped }, { status: 201 });
    }
    if (req.method === "DELETE") {
      const jobs = getJobs(projectId);
      const keep = jobs.filter((j) => !["done", "failed", "stopped", "orphaned", "ready"].includes(j.status));
      // replace in place
      jobs.length = 0;
      jobs.push(...keep);
      await saveJobs(projectId);
      return Response.json({ ok: true, remaining: jobs.length });
    }
  }

  m = path.match(/^\/api\/projects\/([^/]+)\/jobs\/preview$/);
  if (m && req.method === "POST") {
    const projectId = decodeURIComponent(m[1]);
    const body = (await req.json()) as { jobs?: JobSpec[] };
    const specs = Array.isArray(body.jobs) ? body.jobs : [];
    const project = await loadProject(projectId);
    if (!project) return Response.json({ message: "not found" }, { status: 404 });
    const plans: { spec: JobSpec; prompt: string; blockers: string[] }[] = [];
    for (const spec of specs) {
      if (spec.type === "sheet") {
        const ch = project.characters.find((c) => c.id === spec.characterId);
        if (!ch) {
          plans.push({ spec, prompt: "", blockers: ["人物不存在"] });
          continue;
        }
        const hasFace = Boolean(ch.faceRefs?.length);
        const p = planSheet({ artStyle: project.artStyle || "", name: ch.name, appearance: ch.appearance, look: ch.look, hasFace });
        plans.push({ spec, prompt: p.prompt, blockers: p.blockers });
      } else if (spec.type === "still" || spec.type === "video") {
        const ep = project.episodes.find((e) => e.id === spec.episodeId);
        const beat = ep?.beats?.find((b) => b.id === spec.beatId);
        const clip = beat?.clips?.find((c) => c.id === spec.clipId);
        if (!beat || !clip) {
          plans.push({ spec, prompt: "", blockers: ["分镜不存在"] });
          continue;
        }
        const castNames = clip.cast ?? [];
        const cast = castNames.map((name) => {
          const ch = project.characters.find((c) => c.name === name);
          return { name, look: ch?.look || ch?.appearance || name };
        });
        const absent = (beat.characterNames ?? []).filter((n) => !castNames.includes(n));
        if (spec.type === "still") {
          const fixMode = Boolean(spec.fixNote);
          const p = planStill({
            artStyle: project.artStyle || "",
            cast,
            blocking: clip.blocking || "",
            absent,
            fixNote: spec.fixNote,
            currentStill: fixMode ? clip.imagePath : undefined,
          });
          plans.push({ spec, prompt: p.prompt, blockers: p.blockers });
        } else {
          const sec = clip.seconds ?? suggestSeconds(clip.dialogue || "", true).seconds;
          const p = planVideo({
            artStyle: project.artStyle || "",
            cast,
            blocking: clip.blocking || "",
            motion: clip.motion || "",
            dialogue: clip.dialogue || "",
            seconds: sec,
          });
          plans.push({ spec, prompt: p.prompt, blockers: p.blockers });
        }
      } else {
        plans.push({ spec, prompt: "", blockers: [] });
      }
    }
    return Response.json({ plans });
  }

  m = path.match(/^\/api\/projects\/([^/]+)\/jobs\/([^/]+)\/(stop|retry|apply|adopt|discard)$/);
  if (m && req.method === "POST") {
    const projectId = decodeURIComponent(m[1]);
    const jobId = decodeURIComponent(m[2]);
    const action = m[3];
    const job = findJob(projectId, jobId);
    if (!job) return Response.json({ message: "not found" }, { status: 404 });
    if (action === "stop") {
      if (job.status === "waiting" || job.status === "queued") job.status = "stopped";
      job.stage = "stopped";
    } else if (action === "retry") {
      job.status = "queued";
      job.stage = "queued";
      job.error = undefined;
      job.finishedAt = undefined;
      if (job.type !== "script") job.progress = 0;
    }
    if (action === "apply") {
      try { await applyDraft(projectId, jobId); }
      catch (e) { return Response.json({ message: e instanceof Error ? e.message : String(e) }, { status: 400 }); }
    }
    if (action === "discard") {
      try { await discardDraft(projectId, jobId); }
      catch (e) { return Response.json({ message: e instanceof Error ? e.message : String(e) }, { status: 400 }); }
    }
    if (action === "adopt") {
      try { await applyOrphanAsset(projectId, jobId); }
      catch (e) { return Response.json({ message: e instanceof Error ? e.message : String(e) }, { status: 400 }); }
    }
    await saveJobs(projectId);
    if (action === "retry") scheduleAll(projectId);
    return Response.json(job);
  }

  return null;
}
