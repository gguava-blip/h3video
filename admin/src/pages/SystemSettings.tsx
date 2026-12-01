import { useEffect, useState } from "react";
import { fetchModels, health } from "../api";
import type { ModelsConfig } from "../api";

export function SystemSettings() {
  const [h, setH] = useState<Record<string, unknown> | null>(null);
  const [models, setModels] = useState<ModelsConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      health(),
      fetchModels(),
      fetch("/api/system/check").then((r) => r.json()).catch(() => null),
    ])
      .then(([healthData, modelsData, check]) => {
        setH({ ...(healthData as Record<string, unknown>), studioCheck: check });
        setModels(modelsData);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <>
      <h1 className="page-title">系统设置</h1>
      <p className="page-desc">
        网关与模型清单由服务端环境变量决定（改配置后需重启 API）。
      </p>
      {err ? <div className="alert alert-error">{err}</div> : null}
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>连接状态</h3>
        <dl className="settings-dl">
          <dt>API</dt>
          <dd>{h?.ok ? "正常" : h ? "异常" : "检测中…"}</dd>
          <dt>Magpie</dt>
          <dd className="mono">{String(h?.magpie ?? "—")}</dd>
          <dt>token01</dt>
          <dd className="mono">{String(h?.token01 ?? "—")}</dd>
          <dt>token01 密钥</dt>
          <dd>{h?.token01Configured ? "已配置" : "未配置（仅 Magpie 可用）"}</dd>
        </dl>
      </div>
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>环境变量（参考）</h3>
        <ul className="settings-list">
          <li>
            <code>MAGPIE_BASE</code> — Magpie 网关，默认 127.0.0.1:3425
          </li>
          <li>
            <code>TOKEN01_BASE</code> — token01 API 根路径
          </li>
          <li>
            <code>TOKEN01_API_KEY</code> 或 <code>OPENAI_API_KEY</code>
          </li>
          <li>
            <code>ADMIN_PORT</code> — 默认 3080
          </li>
        </ul>
      </div>
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>数据目录</h3>
        <ul className="settings-list">
          <li>成片：<code>assets/studio/images</code>、<code>videos</code></li>
          <li>剧集数据：<code>assets/studio/projects/&lt;剧ID&gt;/project.json</code></li>
        </ul>
      </div>
      {h?.studioCheck ? (
        <div className="panel">
          <h3 style={{ margin: "0 0 12px" }}>漫剧环境自检</h3>
          <p className="page-desc" style={{ margin: 0 }}>
            {(h.studioCheck as { ok?: boolean }).ok ? "✓ 全部就绪" : "部分检查未通过"}
          </p>
          <pre className="mono" style={{ fontSize: 12, overflow: "auto" }}>
            {JSON.stringify((h.studioCheck as { checks?: unknown }).checks, null, 2)}
          </pre>
        </div>
      ) : null}
      {models ? (
        <div className="panel">
          <h3 style={{ margin: "0 0 12px" }}>默认画幅</h3>
          <p className="page-desc" style={{ margin: 0 }}>
            {models.defaultAspect ?? "9:16"}（漫剧竖屏）
          </p>
        </div>
      ) : null}
    </>
  );
}
