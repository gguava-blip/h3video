import type { AdaptationSource, Episode } from "../types/project";

function SourceRow({
  title,
  readerUrl,
  sourceMarkdownPath,
}: {
  title?: string;
  readerUrl?: string;
  sourceMarkdownPath?: string;
}) {
  if (!readerUrl && !sourceMarkdownPath) return null;
  return (
    <div className="adaptation-links" style={{ marginBottom: 8 }}>
      {title ? <strong style={{ marginRight: 8 }}>{title}</strong> : null}
      {readerUrl ? (
        <a href={readerUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
          番茄原文
        </a>
      ) : null}
      {sourceMarkdownPath ? (
        <span className="list-card-meta" style={{ marginLeft: 8 }} title="仓库内路径">
          本地原文：{sourceMarkdownPath}
        </span>
      ) : null}
    </div>
  );
}

export function ProjectAdaptationLinks({
  sources,
}: {
  sources?: AdaptationSource[];
}) {
  if (!sources?.length) return null;
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>改编溯源</h3>
      {sources.map((s) => (
        <SourceRow
          key={s.fanqieChapterId}
          title={s.title}
          readerUrl={s.readerUrl}
          sourceMarkdownPath={s.sourceMarkdownPath}
        />
      ))}
    </div>
  );
}

export function EpisodeAdaptationLinks({ episode }: { episode: Episode }) {
  return (
    <SourceRow
      title={`第 ${episode.index} 集溯源`}
      readerUrl={episode.readerUrl}
      sourceMarkdownPath={episode.sourceMarkdownPath}
    />
  );
}
