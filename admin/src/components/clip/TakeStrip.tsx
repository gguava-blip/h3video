import { restoreClipTake } from "../../api/projects";
import type { ClipTake } from "../../types/project";

export function TakeStrip({
  takes,
  projectId,
  episodeId,
  beatId,
  clipId,
  onRestored,
}: {
  takes?: ClipTake[];
  projectId: string;
  episodeId: string;
  beatId: string;
  clipId: string;
  onRestored: () => void;
}) {
  if (!takes?.length) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <strong className="page-desc">历史版本</strong>
      <ul className="entity-list">
        {takes.map((t) => (
          <li key={t.id}>
            {t.kind} · {t.note || t.path.split("/").pop()}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void restoreClipTake(projectId, episodeId, beatId, clipId, t.id).then(onRestored)}
            >
              恢复
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
