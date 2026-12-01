import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EpisodeAdaptationLinks } from "../../components/AdaptationSourceLinks";
import { BatchBar } from "../../components/clip/BatchBar";
import { ClipCard } from "../../components/clip/ClipCard";
import { clipReady } from "../../components/clip/clipReady";
import { useProject } from "../../context/ProjectContext";
import { addClip, createEpisode, deleteEpisode, getProject } from "../../api/projects";
import { enqueueJobs, jobAction } from "../../api/jobs";
import { useJobs } from "../../hooks/useJobs";
import { suggestSeconds } from "../../../shared/prompts";
import type { BeatClip } from "../../types/project";

export function ProjectEpisodes() {
  const { project, projectId, replaceProject } = useProject();
  const [params, setParams] = useSearchParams();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onRefresh = useCallback(async () => {
    if (!projectId) return;
    replaceProject(await getProject(projectId));
  }, [projectId, replaceProject]);

  const { jobs, activeJobs } = useJobs(projectId ?? undefined, onRefresh);
  const orphanJobs = jobs.filter((j) => j.status === "orphaned");

  const chapters = useMemo(
    () => [...(project?.episodes ?? [])].sort((a, b) => a.index - b.index),
    [project?.episodes],
  );

  const chapterId = params.get("chapter") ?? "";
  const beatId = params.get("beat") ?? "";
  const chapter = chapters.find((e) => e.id === chapterId) ?? chapters[0];
  const beats = useMemo(
    () => [...(chapter?.beats ?? [])].sort((a, b) => a.order - b.order),
    [chapter?.beats],
  );
  const beat = beats.find((b) => b.id === beatId) ?? beats[0];

  useEffect(() => {
    if (!chapter) return;
    const next = new URLSearchParams(params);
    if (!next.get("chapter")) {
      next.set("chapter", chapter.id);
      const first = beats[0];
      if (first) next.set("beat", first.id);
      setParams(next, { replace: true });
    }
  }, [chapter?.id, beats, params, setParams]);

  if (!project || !projectId) return null;

  const noArtStyle = !project.artStyle?.trim();

  function selectChapter(id: string) {
    const ep = chapters.find((e) => e.id === id);
    const first = [...(ep?.beats ?? [])].sort((a, b) => a.order - b.order)[0];
    const next = new URLSearchParams();
    next.set("chapter", id);
    if (first) next.set("beat", first.id);
    setParams(next);
  }

  function selectBeat(id: string) {
    const next = new URLSearchParams(params);
    if (chapter) next.set("chapter", chapter.id);
    next.set("beat", id);
    setParams(next);
  }

  async function addEpisode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const p = await createEpisode(projectId!, { title: title || undefined });
      replaceProject(p);
      setTitle("");
      const ep = p.episodes[p.episodes.length - 1];
      if (ep) selectChapter(ep.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onRemove() {
    if (!chapter) return;
    if (!confirm(`删除「${chapter.title}」？`)) return;
    try {
      replaceProject(await deleteEpisode(projectId!, chapter.id));
      setParams(new URLSearchParams(), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function batchStill(regenAll: boolean) {
    if (!chapter || !beat?.clips?.length) return;
    const readyClips = beat.clips.filter((c) => clipReady(c, project!, beat));
    const targets = regenAll ? readyClips : readyClips.filter((c) => !c.imagePath);
    if (!targets.length) {
      setMsg(regenAll ? "没有可生成的分镜（需填写 cast 与 blocking）" : "无缺图分镜");
      return;
    }
    if (regenAll && !confirm(`将重出本场全部 ${targets.length} 张场景图，会消耗额度，继续？`)) return;
    if (!regenAll && !confirm(`为本场 ${targets.length} 个缺图分镜生成场景图？`)) return;
    const jobs = targets.map((c) => ({
      type: "still" as const,
      episodeId: chapter.id,
      beatId: beat.id,
      clipId: c.id,
      mode: c.stillFixNote ? ("fix" as const) : undefined,
      fixNote: c.stillFixNote,
    }));
    setBusy(true);
    try {
      const { skipped } = await enqueueJobs(projectId!, jobs);
      setMsg(skipped.length ? `已提交 ${jobs.length - skipped.length} 个，跳过 ${skipped.length} 个排队中` : `已提交 ${jobs.length} 个场景图任务`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function batchVideo(regenAll: boolean) {
    if (!chapter || !beat?.clips?.length) return;
    const ready = beat.clips.filter((c) => c.imagePath && clipReady(c, project!, beat));
    const targets = regenAll ? ready : ready.filter((c) => !c.videoPath);
    if (!targets.length) {
      setMsg(regenAll ? "请先有场景图且补全分镜字段" : "无缺片分镜");
      return;
    }
    const secs = targets.reduce((s, c) => s + (c.seconds ?? suggestSeconds(c.dialogue || "", true).seconds), 0);
    if (regenAll && !confirm(`将重出本场全部 ${targets.length} 条视频，会消耗额度，继续？`)) return;
    if (!regenAll && !confirm(`为 ${targets.length} 个分镜生成视频，合计约 ${secs} 秒？`)) return;
    setBusy(true);
    try {
      await enqueueJobs(
        projectId!,
        targets.map((c) => ({
          type: "video" as const,
          episodeId: chapter.id,
          beatId: beat.id,
          clipId: c.id,
          fixNote: c.videoFixNote,
        })),
      );
      setMsg(`已提交 ${targets.length} 个视频任务`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function generateBeatClips() {
    if (!chapter || !beat) return;
    if (!chapter.sourceText?.trim()) {
      setMsg("请先在剧本页保存本章原文");
      return;
    }
    const label = clips.length ? "重新生成本场分镜脚本（LLM）" : "自动生成本场分镜脚本（LLM）";
    if (!confirm(`${label}？`)) return;
    setBusy(true);
    try {
      await enqueueJobs(projectId!, [
        { type: "beat_generate", episodeId: chapter.id, beatId: beat.id },
      ]);
      setMsg("已提交分镜脚本生成任务");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function generateAllMissingBeats() {
    if (!chapter) return;
    if (!chapter.sourceText?.trim()) {
      setMsg("请先在剧本页保存本章原文");
      return;
    }
    const missing = (chapter.beats ?? []).filter((b) => !(b.clips?.length));
    if (!missing.length) {
      setMsg("本场均有分镜；单场内可点「重新生成分镜脚本」");
      return;
    }
    if (!confirm(`为本章 ${missing.length} 个空场自动生成 LLM 分镜？`)) return;
    setBusy(true);
    try {
      await enqueueJobs(
        projectId!,
        missing.map((b) => ({ type: "beat_generate" as const, episodeId: chapter.id, beatId: b.id })),
      );
      setMsg(`已提交 ${missing.length} 个分镜生成任务`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function oneJob(
    clip: BeatClip,
    kind: "still" | "video",
    opts?: { fix?: boolean; fixNote?: string },
  ) {
    if (!chapter || !beat) return;
    setBusy(true);
    try {
      if (kind === "still") {
        await enqueueJobs(projectId!, [
          {
            type: "still",
            episodeId: chapter.id,
            beatId: beat.id,
            clipId: clip.id,
            mode: opts?.fix ? "fix" : undefined,
            fixNote: opts?.fixNote ?? clip.stillFixNote,
          },
        ]);
      } else {
        await enqueueJobs(projectId!, [
          {
            type: "video",
            episodeId: chapter.id,
            beatId: beat.id,
            clipId: clip.id,
            fixNote: opts?.fixNote ?? clip.videoFixNote,
          },
        ]);
      }
      setMsg("已提交任务");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const clips = [...(beat?.clips ?? [])].sort((a, b) => a.order - b.order);
  const readyClips = beat ? clips.filter((c) => clipReady(c, project, beat)) : [];
  const stillMissing = readyClips.filter((c) => !c.imagePath).length;
  const videoCapable = readyClips.filter((c) => c.imagePath);
  const videoMissing = videoCapable.filter((c) => !c.videoPath).length;
  const stillNeedMeta = clips.length - readyClips.length;

  return (
    <>
      <h2 className="section-title">剧集创作</h2>
      <p className="page-desc">选章节与分场；每镜先生场景图，再出视频。</p>
      {noArtStyle ? <div className="alert alert-error">画风未设置，无法生成。</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}
      {msg ? <div className="alert alert-info">{msg}</div> : null}
      {activeJobs.length > 0 ? (
        <div className="alert alert-info">任务：{activeJobs.map((j) => `${j.label} ${j.stage}`).join("；")}</div>
      ) : null}
      {orphanJobs.length > 0 ? (
        <div className="alert alert-error">
          脱节产物：
          {orphanJobs.map((j) => (
            <span key={j.id} style={{ marginRight: 8 }}>
              {j.label} — {j.error}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void jobAction(projectId!, j.id, "adopt").then(onRefresh)}>
                强制采纳
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div className="row" style={{ alignItems: "end", marginBottom: 16, flexWrap: "wrap" }}>
        <div className="field" style={{ marginBottom: 0, minWidth: 280 }}>
          <label>章节</label>
          <select value={chapter?.id ?? ""} onChange={(e) => selectChapter(e.target.value)} disabled={!chapters.length}>
            {chapters.map((ep) => (
              <option key={ep.id} value={ep.id}>
                第 {ep.index} 章 · {ep.title}（{ep.beats?.length ?? 0} 场）
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: 0, minWidth: 320 }}>
          <label>分场</label>
          <select value={beat?.id ?? ""} onChange={(e) => selectBeat(e.target.value)} disabled={!beats.length}>
            {beats.map((b) => (
              <option key={b.id} value={b.id}>
                场 {b.order} · {b.place || "—"} · {b.characterNames.join("、")}
              </option>
            ))}
          </select>
        </div>
        {beat ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={() => void generateBeatClips()}
            >
              {clips.length ? "重新生成分镜脚本（LLM）" : "自动生成分镜脚本（LLM）"}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busy}
              onClick={() => void generateAllMissingBeats()}
            >
              空场批量生成分镜
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={busy}
              onClick={() => void addClip(projectId!, chapter!.id, beat.id).then(onRefresh)}
            >
              ＋ 手动添加分镜
            </button>
            <BatchBar
              stillMissing={stillMissing}
              stillTotal={readyClips.length}
              stillNeedMeta={stillNeedMeta}
              videoMissing={videoMissing}
              videoTotal={videoCapable.length}
              busy={busy}
              noArtStyle={noArtStyle}
              onStillAll={(all) => void batchStill(all)}
              onVideoAll={(all) => void batchVideo(all)}
            />
          </>
        ) : null}
        {chapter ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void onRemove()}>
            删除本章
          </button>
        ) : null}
      </div>

      {chapter && beat ? (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}>
            第 {chapter.index} 章 · {chapter.title} · 场 {beat.order} · {beat.place}
          </h3>
          <EpisodeAdaptationLinks episode={chapter} />
          {beat.summary ? <p className="page-desc">{beat.summary}</p> : null}
          {!clips.length ? (
            <p className="page-desc">
              本场还没有分镜。点「自动生成分镜脚本（LLM）」，或在剧本页「AI 写本章剧本」。
            </p>
          ) : (
            clips.map((clip) => (
              <ClipCard
                key={clip.id}
                clip={clip}
                beat={beat}
                project={project}
                disabled={busy || noArtStyle}
                projectId={projectId!}
                chapterId={chapter.id}
                beatId={beat.id}
                onStill={(fix) => void oneJob(clip, "still", { fix })}
                onVideo={() => void oneJob(clip, "video")}
                onRefresh={onRefresh}
              />
            ))
          )}
        </div>
      ) : null}

      <div className="panel">
        <form onSubmit={(e) => void addEpisode(e)} className="inline-form">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="新一集标题" />
          <button type="submit" className="btn btn-primary">
            新建一集
          </button>
        </form>
      </div>
    </>
  );
}
