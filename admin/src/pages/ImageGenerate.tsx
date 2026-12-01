import { useEffect, useMemo, useState } from "react";
import {
  fetchModels,
  fileUrl,
  generateImage,
  type ModelsConfig,
  type Provider,
} from "../api";

export function ImageGenerate() {
  const [models, setModels] = useState<ModelsConfig | null>(null);
  const [provider, setProvider] = useState<Provider>("magpie");
  const [model, setModel] = useState("");
  const [prompt, setPrompt] = useState(
    "中式靓汤广告分镜，俯拍砂锅热气，暖光，无人物特写",
  );
  const [size, setSize] = useState("9:16");
  const [aspectOptions, setAspectOptions] = useState<string[]>([
    "9:16",
    "16:9",
    "1:1",
    "4:3",
    "3:4",
    "3:2",
    "2:3",
    "1024x1536",
    "1536x1024",
    "1024x1024",
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; path?: string } | null>(
    null,
  );

  useEffect(() => {
    fetchModels().then((m) => {
      setModels(m);
      setModel(Object.keys(m.image.magpie)[0] ?? "");
      if (m.defaultAspect) setSize(m.defaultAspect);
      if (m.aspectOptions?.length) setAspectOptions(m.aspectOptions);
    });
  }, []);

  const modelOptions = useMemo(() => {
    if (!models) return [];
    const map = models.image[provider];
    return Object.entries(map).map(([id, label]) => ({ id, label }));
  }, [models, provider]);

  useEffect(() => {
    if (modelOptions.length && !modelOptions.some((o) => o.id === model)) {
      setModel(modelOptions[0].id);
    }
  }, [provider, modelOptions, model]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    setPreview(null);
    try {
      const res = await generateImage({ prompt, model, provider, size });
      if (!res.ok) {
        setError(res.message ?? "生成失败");
        return;
      }
      if (res.outputUrl) {
        setPreview({ url: fileUrl(res.outputUrl), path: res.outputPath });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <h1 className="page-title">图像生成</h1>
      <p className="page-desc">
        Magpie 走订阅额度；token01 需配置环境变量 TOKEN01_API_KEY。
      </p>

      <form className="panel" onSubmit={onSubmit}>
        {error && <div className="alert alert-error">{error}</div>}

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
            token01（默认 gpt-image-2.6）
          </button>
        </div>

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

        <div className="field">
          <label>画幅</label>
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
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="画面主体、构图、光线、风格…"
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? "生成中…" : "生成并保存"}
        </button>
      </form>

      {preview && (
        <div className="preview">
          <img src={preview.url} alt="生成结果" />
          {preview.path && <div className="meta">{preview.path}</div>}
        </div>
      )}
    </>
  );
}
