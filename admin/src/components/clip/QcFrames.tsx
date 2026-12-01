import { studioAssetPreviewUrl } from "../../api";

export function QcFrames({ frames }: { frames?: string[] }) {
  if (!frames?.length) return null;
  return (
    <div className="row" style={{ gap: 8 }}>
      {frames.map((f) => (
        <img key={f} src={studioAssetPreviewUrl(f)} alt="抽帧" style={{ width: 120, borderRadius: 4 }} />
      ))}
    </div>
  );
}
