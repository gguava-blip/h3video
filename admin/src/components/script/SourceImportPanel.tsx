export function SourceImportPanel({
  fanqieUrl,
  onFanqieUrl,
  onImportFanqie,
  onUploadMd,
  sourceText,
  onSourceText,
  busy,
  onSave,
}: {
  fanqieUrl: string;
  onFanqieUrl: (v: string) => void;
  onImportFanqie: () => void;
  onUploadMd: (f: File) => void;
  sourceText: string;
  onSourceText: (v: string) => void;
  busy: boolean;
  onSave: () => void;
}) {
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>本章原文</h3>
      <div className="row" style={{ alignItems: "end" }}>
        <input className="field" placeholder="番茄 reader 链接" value={fanqieUrl} onChange={(e) => onFanqieUrl(e.target.value)} />
        <button type="button" className="btn btn-ghost" disabled={busy || !fanqieUrl.trim()} onClick={onImportFanqie}>
          拉取番茄
        </button>
        <label className="btn btn-ghost">
          上传 .md
          <input
            type="file"
            accept=".md,text/markdown,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadMd(f);
            }}
          />
        </label>
      </div>
      <textarea
        className="script-chapter-textarea"
        value={sourceText}
        onChange={(e) => onSourceText(e.target.value)}
        placeholder="粘贴小说正文"
      />
      <p className="page-desc">字数约 {sourceText.replace(/\s/g, "").length}</p>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={onSave}>
        保存为本章原文
      </button>
    </div>
  );
}
