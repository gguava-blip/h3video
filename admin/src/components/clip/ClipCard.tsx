import { useEffect, useState } from "react";
import { studioAssetPreviewUrl } from "../../api";
import { deleteClip, moveClip, patchClip } from "../../api/projects";
import { previewJobs } from "../../api/jobs";
import { suggestSeconds } from "../../../shared/prompts";
import type { BeatClip, JobSpec, Project, ScriptBeat } from "../../types/project";
import { clipReady } from "./clipReady";
import { QcFrames } from "./QcFrames";
import { TakeStrip } from "./TakeStrip";

export function ClipCard({
  clip,
  beat,
  project,
  projectId,
  chapterId,
  beatId,
  disabled,
  onStill,
  onVideo,
  onRefresh,
}: {
  clip: BeatClip;
  beat: ScriptBeat;
  project: Project;
  projectId: string;
  chapterId: string;
  beatId: string;
  disabled: boolean;
  onStill: (fix: boolean) => void;
  onVideo: () => void;
  onRefresh: () => void;
}) {
  const [local, setLocal] = useState(clip);
  const [promptPreview, setPromptPreview] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => setLocal(clip), [clip]);

  const ready = clipReady(local, project, beat);
  const castOptions = [
    ...new Set([
      ...(beat.characterNames ?? []),
      ...project.characters.map((c) => c.name),
    ]),
  ];
  const img = local.thumbPath || local.previewPath || local.imagePath;
  const staleVideo = Boolean(
    local.videoPath && local.videoSourceStill && local.videoSourceStill !== local.imagePath,
  );
  const { seconds } = suggestSeconds(local.dialogue || "", true);

  async function save() {
    await patchClip(projectId, chapterId, beatId, clip.id, {
      cast: local.cast,
      blocking: local.blocking,
      motion: local.motion,
      seconds: local.seconds,
      stillFixNote: local.stillFixNote,
      videoFixNote: local.videoFixNote,
      action: local.action,
      dialogue: local.dialogue,
    });
    onRefresh();
  }

  async function loadPrompt(kind: "still" | "video") {
    const spec: JobSpec =
      kind === "still"
        ? {
            type: "still",
            episodeId: chapterId,
            beatId,
            clipId: clip.id,
            fixNote: local.stillFixNote,
            mode: local.stillFixNote ? "fix" : undefined,
          }
        : { type: "video", episodeId: chapterId, beatId, clipId: clip.id, fixNote: local.videoFixNote };
    const { plans } = await previewJobs(projectId, [spec]);
    const p = plans[0];
    setPromptPreview(p ? (p.blockers.length ? `阻断：${p.blockers.join("；")}\n\n${p.prompt}` : p.prompt) : null);
    setShowPrompt(true);
  }

  return (
    <div className="scene-video-card" style={{ marginTop: 16, padding: 12, border: "1px solid var(--border, #333)" }}>
      <strong>镜 {local.order}</strong>
      {!ready ? (
        <span className="tag">
          {local.legacy ? "旧分镜：请补 cast/blocking，或在剧本页重写本场" : "需补全 cast / blocking"}
        </span>
      ) : null}
      {staleVideo ? <span className="tag">视频需重做</span> : null}
      {local.action ? <p className="muted-line">{local.action}</p> : null}
      {local.dialogue ? (
        <p className="muted-line" style={{ whiteSpace: "pre-wrap" }}>
          {local.dialogue}
        </p>
      ) : null}
      {img ? (
        <a href={studioAssetPreviewUrl(local.imagePath || img)} target="_blank" rel="noreferrer">
          <img src={studioAssetPreviewUrl(img)} alt="" style={{ maxHeight: 280, borderRadius: 8 }} />
        </a>
      ) : (
        <p className="page-desc">暂无场景图</p>
      )}
      <QcFrames frames={local.frames} />
      {local.videoPath ? (
        <video src={studioAssetPreviewUrl(local.videoPath)} controls playsInline className="scene-video-player" />
      ) : null}
      <div className="field">
        <label>出镜人 cast（顺序=参考图）</label>
        <input
          list={`cast-dl-${clip.id}`}
          value={(local.cast ?? []).join("、")}
          onChange={(e) =>
            setLocal({
              ...local,
              cast: e.target.value.split(/[、,，]/).map((s) => s.trim()).filter(Boolean),
            })
          }
        />
        <datalist id={`cast-dl-${clip.id}`}>
          {castOptions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
          {castOptions.map((n) => {
            const on = (local.cast ?? []).includes(n);
            return (
              <button
                key={n}
                type="button"
                className={`btn btn-sm ${on ? "btn-primary" : "btn-ghost"}`}
                onClick={() => {
                  const cur = local.cast ?? [];
                  const next = on ? cur.filter((x) => x !== n) : [...cur, n];
                  setLocal({ ...local, cast: next });
                }}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>
      <div className="field">
        <label>站位 blocking</label>
        <textarea value={local.blocking ?? ""} onChange={(e) => setLocal({ ...local, blocking: e.target.value })} />
      </div>
      <div className="field">
        <label>运动 motion</label>
        <input value={local.motion ?? ""} onChange={(e) => setLocal({ ...local, motion: e.target.value })} />
      </div>
      <div className="field">
        <label>时长秒</label>
        <input
          type="number"
          value={local.seconds ?? seconds}
          onChange={(e) => setLocal({ ...local, seconds: Number(e.target.value) })}
        />
      </div>
      <div className="field">
        <label>纠正场景图</label>
        <input value={local.stillFixNote ?? ""} onChange={(e) => setLocal({ ...local, stillFixNote: e.target.value })} />
      </div>
      <div className="field">
        <label>纠正视频（提示）</label>
        <input value={local.videoFixNote ?? ""} onChange={(e) => setLocal({ ...local, videoFixNote: e.target.value })} />
      </div>
      {showPrompt && promptPreview ? (
        <pre className="mono" style={{ fontSize: 11, maxHeight: 120, overflow: "auto" }}>
          {promptPreview}
        </pre>
      ) : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => void save()}>
          保存本镜
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => void loadPrompt("still")}>
          预览场景提示词
        </button>
        <button type="button" className="btn btn-primary btn-sm" disabled={disabled || !ready} onClick={() => onStill(false)}>
          生成场景图
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled || !ready || !local.imagePath}
          onClick={() => onStill(true)}
        >
          纠正重出
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={disabled || !ready || !local.imagePath}
          onClick={onVideo}
        >
          生成视频
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled}
          onClick={() => void moveClip(projectId, chapterId, beatId, clip.id, "up").then(onRefresh)}
        >
          上移
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled}
          onClick={() => void moveClip(projectId, chapterId, beatId, clip.id, "down").then(onRefresh)}
        >
          下移
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled}
          onClick={() => {
            if (!confirm("删除这一镜？")) return;
            void deleteClip(projectId, chapterId, beatId, clip.id).then(onRefresh);
          }}
        >
          删除
        </button>
      </div>
      <TakeStrip
        takes={local.takes}
        projectId={projectId}
        episodeId={chapterId}
        beatId={beatId}
        clipId={clip.id}
        onRestored={onRefresh}
      />
    </div>
  );
}
