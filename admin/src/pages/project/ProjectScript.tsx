import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { EpisodeAdaptationLinks } from "../../components/AdaptationSourceLinks";
import { BeatReadView } from "../../components/script/BeatReadView";
import { SourceImportPanel } from "../../components/script/SourceImportPanel";
import { WarningsList } from "../../components/script/WarningsList";
import { useProject } from "../../context/ProjectContext";
import { createEpisode, getProject, setEpisodeSource } from "../../api/projects";
import { enqueueJobs, importFanqie, jobAction } from "../../api/jobs";
import { useJobs } from "../../hooks/useJobs";

export function ProjectScript() {
  const { project, projectId, replaceProject } = useProject();
  const [episodeId, setEpisodeId] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [sourceDirty, setSourceDirty] = useState(false);
  const [newChapterUrl, setNewChapterUrl] = useState("");
  const [showSourceEditor, setShowSourceEditor] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sourceMeta, setSourceMeta] = useState<{
    readerUrl?: string;
    sourceMarkdownPath?: string;
    fanqieChapterId?: string;
  }>({});

  const onRefresh = useCallback(async () => {
    if (!projectId) return;
    replaceProject(await getProject(projectId));
  }, [projectId, replaceProject]);

  const { jobs, activeJobs } = useJobs(projectId ?? undefined, onRefresh);

  const chapters = useMemo(
    () => [...(project?.episodes ?? [])].sort((a, b) => a.index - b.index),
    [project?.episodes],
  );

  const episode = useMemo(
    () => chapters.find((e) => e.id === episodeId),
    [chapters, episodeId],
  );

  const beats = useMemo(
    () => [...(episode?.beats ?? [])].sort((a, b) => a.order - b.order),
    [episode?.beats],
  );

  useEffect(() => {
    if (!chapters.length) {
      setEpisodeId("");
      return;
    }
    setEpisodeId((prev) => (chapters.some((e) => e.id === prev) ? prev : chapters[0].id));
  }, [chapters]);

  useEffect(() => {
    if (!episode || sourceDirty) return;
    setSourceText(episode.sourceText ?? "");
    setSourceMeta({
      readerUrl: episode.readerUrl,
      sourceMarkdownPath: episode.sourceMarkdownPath,
      fanqieChapterId: episode.fanqieChapterId,
    });
  }, [episode?.id, episode?.sourceText, episode?.readerUrl, episode?.sourceMarkdownPath, episode?.fanqieChapterId, sourceDirty]);

  const scriptJobForEp = jobs.find((j) => j.type === "script" && j.episodeId === episodeId);
  const readyScript = jobs.find((j) => j.type === "script" && j.status === "ready" && j.episodeId === episodeId);
  const scriptJobs = jobs.filter((j) => j.type === "script" && (!episodeId || j.episodeId === episodeId));
  const draftWarnings = (readyScript?.output?.warnings as import("../../types/project").ScriptWarning[] | undefined) ?? [];
  const warnings = episode?.scriptWarnings ?? [];
  const clipWarningCodes = new Set([
    "no_clips",
    "few_clips",
    "many_clips",
    "too_many_clips",
    "unknown_cast",
    "dialogue_too_long",
    "dialogue_not_verbatim",
    "no_blocking",
  ]);
  const hasSceneScript = beats.some(
    (b) => Boolean(b.sceneContent?.trim()) || Boolean(b.action?.trim()) || Boolean(b.sceneTitle?.trim()),
  );
  const displayWarnings = (warnings.length ? warnings : draftWarnings).filter((w) => {
    if (w.clipOrder != null || clipWarningCodes.has(w.code)) return false;
    if (w.code === "uncovered_paragraphs" && hasSceneScript) return false;
    return true;
  });

  function shortJobError(err?: string): string {
    if (!err) return "";
    const line = err.split("\n")[0] ?? err;
    return line.length > 120 ? `${line.slice(0, 120)}…` : line;
  }

  if (!project || !projectId) return null;

  async function createFromUrlAndScript() {
    const url = newChapterUrl.trim();
    if (!url) {
      setMsg("请粘贴番茄 reader 链接");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      setMsg("正在拉取原文…");
      const r = await importFanqie(url);
      const idx = chapters.length ? Math.max(...chapters.map((e) => e.index)) + 1 : 1;
      const title = r.title?.trim() || `第 ${idx} 章`;
      let p = await createEpisode(projectId!, {
        title,
        index: idx,
        readerUrl: r.readerUrl,
        sourceMarkdownPath: r.sourceMarkdownPath,
        fanqieChapterId: r.fanqieChapterId,
      });
      const ep = p.episodes.find((e) => e.index === idx) ?? p.episodes[p.episodes.length - 1];
      if (!ep) throw new Error("章节创建失败");
      p = await setEpisodeSource(projectId!, ep.id, r.text, {
        readerUrl: r.readerUrl,
        sourceMarkdownPath: r.sourceMarkdownPath,
        fanqieChapterId: r.fanqieChapterId,
      });
      replaceProject(p);
      setEpisodeId(ep.id);
      setNewChapterUrl("");
      setSourceDirty(false);
      await enqueueJobs(projectId!, [{ type: "script", episodeId: ep.id }]);
      setMsg(`已创建「${title}」、保存原文，并已提交自动转分场任务`);
      await onRefresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveSource() {
    if (!episode) return;
    setBusy(true);
    setMsg(null);
    try {
      const p = await setEpisodeSource(projectId!, episode.id, sourceText, sourceMeta);
      replaceProject(p);
      setSourceDirty(false);
      setMsg("原文已保存");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function runAiScript() {
    if (!episode) return;
    const text = sourceText.trim() || episode.sourceText?.trim();
    if (!text) {
      setMsg("本章没有原文");
      return;
    }
    if (sourceDirty) {
      await saveSource();
    }
    setBusy(true);
    setMsg(null);
    try {
      await enqueueJobs(projectId!, [{ type: "script", episodeId: episode.id }]);
      setMsg("已提交转分场任务");
      await onRefresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function applyReady() {
    if (!readyScript) return;
    setBusy(true);
    try {
      await jobAction(projectId!, readyScript.id, "apply");
      setMsg("分场剧本已应用");
      await onRefresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="script-page">
      <h2 className="section-title">剧本 · 步骤 1</h2>
      <p className="page-desc">番茄链接 → 原文 → 自动转分场剧本（标题 + 正文，不含分镜）。</p>

      {msg ? <div className="alert alert-info">{msg}</div> : null}
      {activeJobs.length > 0 ? (
        <div className="alert alert-info">
          后台任务：{activeJobs.map((j) => `${j.label || j.type}（${j.stage}${j.progress != null ? ` ${j.progress}%` : ""}）`).join("；")}
        </div>
      ) : null}

      <section className="panel" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>① 新建本章（推荐）</h3>
        <p className="page-desc" style={{ marginTop: 0 }}>
          粘贴番茄 reader 链接，系统会拉取原文、建章、保存，并<strong>自动提交转分场</strong>（无旧制作资产时会直接写入分场）。
        </p>
        <div className="row" style={{ alignItems: "end", flexWrap: "wrap", gap: 8 }}>
        <div className="field" style={{ flex: 1, minWidth: 280 }}>
          <label>番茄 chapter 链接</label>
          <input
            value={newChapterUrl}
            onChange={(e) => setNewChapterUrl(e.target.value)}
            placeholder="https://fanqienovel.com/reader/xxxx"
            disabled={busy}
          />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !newChapterUrl.trim()}
          onClick={() => void createFromUrlAndScript()}
        >
          {busy ? "处理中…" : "拉取原文并自动转分场"}
        </button>
        </div>
      </section>

      <section className="panel" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>② 已有章节</h3>
        <div className="row" style={{ flexWrap: "wrap", gap: 12, alignItems: "end" }}>
          <label className="field" style={{ minWidth: 280, marginBottom: 0 }}>
            选择章节
            <select
              value={episodeId}
              onChange={(e) => {
                setEpisodeId(e.target.value);
                setSourceDirty(false);
              }}
              disabled={!chapters.length}
            >
              {chapters.length ? (
                chapters.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    第 {ep.index} 章 · {ep.title}
                  </option>
                ))
              ) : (
                <option value="">暂无章节</option>
              )}
            </select>
          </label>
          {episode && beats.length > 0 ? (
            <Link
              className="btn btn-ghost btn-sm"
              to={`/p/${projectId}/episodes?chapter=${episode.id}&beat=${beats[0].id}`}
            >
              去制作 →
            </Link>
          ) : null}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!episode || busy}
            onClick={() => setShowSourceEditor((v) => !v)}
          >
            {showSourceEditor ? "收起原文编辑" : "编辑本章原文"}
          </button>
        </div>
        {episode ? <EpisodeAdaptationLinks episode={episode} /> : null}
        {showSourceEditor && episode ? (
          <div style={{ marginTop: 16 }}>
            <SourceImportPanel
              fanqieUrl={episode.readerUrl ?? ""}
              onFanqieUrl={() => {}}
              onImportFanqie={async () => {
                if (!episode.readerUrl) return;
                setBusy(true);
                try {
                  const r = await importFanqie(episode.readerUrl);
                  setSourceText(r.text);
                  setSourceMeta({
                    readerUrl: r.readerUrl,
                    sourceMarkdownPath: r.sourceMarkdownPath,
                    fanqieChapterId: r.fanqieChapterId,
                  });
                  setSourceDirty(true);
                  setMsg("已重新拉取原文，请保存后可再转分场");
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
              onUploadMd={(f) => {
                void f.text().then((text) => {
                  setSourceText(text);
                  setSourceDirty(true);
                  setMsg("已加载 .md，请保存");
                });
              }}
              sourceText={sourceText}
              onSourceText={(v) => {
                setSourceText(v);
                setSourceDirty(true);
              }}
              busy={busy}
              onSave={() => void saveSource()}
            />
          </div>
        ) : null}
      </section>

      {episode ? (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>③ 分场剧本</h3>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void runAiScript()}>
              重新转分场
            </button>
            {readyScript ? (
              <>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void applyReady()}>
                  应用草稿
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => void jobAction(projectId!, readyScript.id, "discard").then(onRefresh)}
                >
                  放弃草稿
                </button>
              </>
            ) : null}
          </div>

          {scriptJobForEp && scriptJobForEp.status !== "done" ? (
            <div className="muted-line" style={{ marginTop: 12 }}>
              <strong>转分场任务</strong> · {scriptJobForEp.status}
              {scriptJobForEp.progress != null ? ` · ${scriptJobForEp.progress}%` : ""}
              {scriptJobForEp.status === "failed" && scriptJobForEp.error ? (
                <p className="page-desc" style={{ margin: "4px 0" }}>{shortJobError(scriptJobForEp.error)}</p>
              ) : null}
              {(scriptJobForEp.status === "failed" || scriptJobForEp.status === "unknown") && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void jobAction(projectId!, scriptJobForEp.id, "retry").then(onRefresh)}
                >
                  重试
                </button>
              )}
            </div>
          ) : null}

          {scriptJobs.filter((j) => j.status === "failed").length > 1 ? (
            <p className="page-desc" style={{ marginTop: 8 }}>上方显示本章最近一次任务；历史失败记录可忽略。</p>
          ) : null}

          <WarningsList warnings={displayWarnings} />

          {beats.length > 0 ? (
            <>
              <p className="page-desc" style={{ marginTop: 16, marginBottom: 12 }}>
                共 <strong>{beats.length}</strong> 场
              </p>
              {beats.map((b) => (
                <BeatReadView key={b.id} beat={b} />
              ))}
            </>
          ) : (
            <p className="page-desc" style={{ marginTop: 12 }}>
              本分场剧本尚未生成。请用上方「拉取原文并自动转分场」，或对已有原文点「重新转分场」。
            </p>
          )}
        </section>
      ) : (
        <section className="panel">
          <p className="page-desc">还没有章节，请先在上方粘贴番茄链接创建。</p>
        </section>
      )}
    </div>
  );
}
