import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchModels,
  fileUrl,
  pollVideo,
  startVideo,
  type ModelsConfig,
  type Provider,
} from "../api";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("读取文件失败"));
    r.readAsDataURL(file);
  });
}

export function VideoGenerate() {
  const [models, setModels] = useState<ModelsConfig | null>(null);
  const [provider, setProvider] = useState<Provider>("magpie");
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState(
    "靓汤广告镜头：砂锅下料特写，蒸汽上升，慢推，电影光",
  );
  const [seconds, setSeconds] = useState("8");
  const [size, setSize] = useState("9:16");
  const [aspectOptions, setAspectOptions] = useState<string[]>([
    "9:16",
    "16:9",
    "1:1",
    "4:3",
    "3:4",
    "3:2",
    "2:3",
    "1280x720",
    "1080P",
  ]);
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | undefined>();
  const [preview, setPreview] = useState<{ url: string; path?: string } | null>(
    null,
  );
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchModels().then((m) => {
      setModels(m);
      setModel(Object.keys(m.video.magpie)[0] ?? "");
      if (m.defaultAspect) setSize(m.defaultAspect);
      if (m.aspectOptions?.length) {
        setAspectOptions([...m.aspectOptions, "1080P"]);
      }
    });
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const modelOptions = useMemo(() => {
    if (!models) return [];
    return Object.entries(models.video[provider]).map(([id, label]) => ({
      id,
      label,
    }));
  }, [models, provider]);

  useEffect(() => {
    if (modelOptions.length && !modelOptions.some((o) => o.id === model)) {
      setModel(modelOptions[0].id);
    }
  }, [provider, modelOptions, model]);

  async function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageDataUrl(await readFileAsDataUrl(file));
  }

  function stopPoll() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  function beginPoll(id: string, prov: Provider) {
    stopPoll();
    pollRef.current = setInterval(async () => {
      try {
        const res = await pollVideo(id, prov);
        setStatus(res.status ?? "—");
        setProgress(res.progress);
        if (!res.ok && res.message) {
          setError(res.message);
          stopPoll();
          setLoading(false);
          return;
        }
        if (res.outputUrl) {
          stopPoll();
          setLoading(false);
          setPreview({ url: fileUrl(res.outputUrl), path: res.outputPath });
          setStatus("completed");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        stopPoll();
        setLoading(false);
      }
    }, 4000);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPreview(null);
    setTaskId(null);
    setStatus(null);
    setProgress(undefined);
    stopPoll();
    setLoading(true);

    try {
      const res = await startVideo({
        prompt,
        model,
        provider,
        seconds: provider === "magpie" ? seconds : undefined,
        size,
        imageDataUrl,
      });
      if (!res.ok) {
        setError(res.message ?? "提交失败");
        setLoading(false);
        return;
      }
      setTaskId(res.jobId);
      setStatus(res.status ?? "queued");
      beginPoll(res.jobId, provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="page-title">视频生成</h1>
      <p className="page-desc">
        提交后自动每 4 秒轮询；完成后从服务端写入 assets/studio/videos。
      </p>

      <form className="panel" onSubmit={onSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        {taskId && !preview && (
          <div className="alert alert-info">
            任务 {taskId.slice(0, 40)}… 状态：{status ?? "—"}
            {progress != null && ` · ${progress}%`}
            <div className="progress-bar">
              <div
                style={{
                  width: `${Math.min(100, progress ?? (loading ? 30 : 0))}%`,
                }}
              />
            </div>
          </div>
        )}

        <div className="provider-tabs">
          <button
            type="button"
            className={provider === "magpie" ? "active" : ""}
            onClick={() => setProvider("magpie")}
          >
            Magpie / Grok
          </button>
          <button
            type="button"
            className={provider === "token01" ? "active" : ""}
            onClick={() => setProvider("token01")}
          >
            token01 / MiniMax
          </button>
        </div>

        <div className="row">
          <div className="field">
            <label>模型</label>
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {modelOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          {provider === "magpie" && (
            <div className="field">
              <label>时长（秒）</label>
              <select value={seconds} onChange={(e) => setSeconds(e.target.value)}>
                {["5", "8", "10", "15"].map((s) => (
                  <option key={s} value={s}>
                    {s}s
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="field">
          <label>画幅（默认 9:16）</label>
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            {aspectOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>提示词</label>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </div>

        <div className="field">
          <label>首帧参考图（可选）</label>
          <input type="file" accept="image/*" onChange={onPickImage} />
          {imageDataUrl && (
            <p style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
              已选图，将作为图生视频输入
            </p>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? "生成中…" : "提交视频任务"}
        </button>
        {loading && (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ marginLeft: 12 }}
            onClick={() => {
              stopPoll();
              setLoading(false);
            }}
          >
            停止轮询
          </button>
        )}
      </form>

      {preview && (
        <div className="preview">
          <video src={preview.url} controls />
          {preview.path && <div className="meta">{preview.path}</div>}
        </div>
      )}
    </>
  );
}
