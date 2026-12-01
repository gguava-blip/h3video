export function BatchBar({
  stillMissing,
  stillTotal,
  stillNeedMeta,
  videoMissing,
  videoTotal,
  busy,
  noArtStyle,
  onStillAll,
  onVideoAll,
}: {
  stillMissing: number;
  stillTotal: number;
  stillNeedMeta: number;
  videoMissing: number;
  videoTotal: number;
  busy: boolean;
  noArtStyle: boolean;
  onStillAll: (regenAll: boolean) => void;
  onVideoAll: (regenAll: boolean) => void;
}) {
  if (stillTotal === 0) return null;
  const stillAllHave = stillMissing === 0;
  const videoAllHave = videoMissing === 0;
  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={busy || noArtStyle}
        onClick={() => onStillAll(stillAllHave)}
      >
        {stillAllHave ? `重出全部场景图（${stillTotal}）` : `补缺场景图（${stillMissing}/${stillTotal}）`}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={busy || noArtStyle || videoTotal === 0}
        onClick={() => onVideoAll(videoAllHave)}
      >
        {videoAllHave
          ? `重出全部视频（${videoTotal} 镜可出片）`
          : `补缺视频（${videoMissing} 镜，共 ${videoTotal} 镜有图可出）`}
      </button>
      {stillNeedMeta > 0 ? (
        <span className="muted-line">另有 {stillNeedMeta} 镜需先补 cast / blocking</span>
      ) : null}
    </div>
  );
}
