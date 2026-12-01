import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  createProject,
  deleteProject,
  listProjects,
} from "../api/projects";
import { useProject } from "../context/ProjectContext";
import type { ProjectSummary } from "../types/project";

export function ProjectList() {
  const [items, setItems] = useState<ProjectSummary[]>([]);
  const [title, setTitle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { setProjectId, replaceProject } = useProject();
  const navigate = useNavigate();

  async function reload() {
    setLoading(true);
    setError(null);
    try {
      setItems(await listProjects());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError(null);
    try {
      const p = await createProject(title, synopsis);
      replaceProject(p);
      setTitle("");
      setSynopsis("");
      navigate(`/p/${p.meta.id}/overview`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function openProject(id: string) {
    setProjectId(id);
    navigate(`/p/${id}/overview`);
  }

  async function onDelete(id: string, name: string) {
    if (!confirm(`删除「${name}」？数据不可恢复。`)) return;
    try {
      await deleteProject(id);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <h1 className="page-title">剧集库</h1>
      <p className="page-desc">
        管理多部漫剧：每部剧独立维护剧本、人物、场景与分集创作。
      </p>
      {error ? <div className="alert alert-error">{error}</div> : null}
      <div className="panel">
        <h3 style={{ margin: "0 0 16px" }}>新建剧集</h3>
        <form onSubmit={onCreate}>
          <div className="field">
            <label>剧名</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="如：靓汤小镇"
            />
          </div>
          <div className="field">
            <label>简介</label>
            <textarea
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="一句话梗概…"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={!title.trim()}>
            创建
          </button>
        </form>
      </div>
      <div className="panel">
        <h3 style={{ margin: "0 0 16px" }}>已有剧集</h3>
        {loading ? (
          <p className="page-desc">加载中…</p>
        ) : items.length === 0 ? (
          <p className="page-desc">还没有剧，先在上方创建一个。</p>
        ) : (
          <ul className="list-cards">
            {items.map((p) => (
              <li key={p.id} className="list-card">
                <button
                  type="button"
                  className="list-card-main"
                  onClick={() => openProject(p.id)}
                >
                  <strong>{p.title}</strong>
                  {p.synopsis ? (
                    <span className="list-card-desc">{p.synopsis}</span>
                  ) : null}
                  <span className="list-card-meta">
                    人物 {p.characterCount} · 分场 {p.sceneCount} · 章节{" "}
                    {p.episodeCount}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onDelete(p.id, p.title)}
                >
                  删除
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="page-desc">
        左侧栏会列出下方全部剧集；通用出图出片请用{" "}
        <Link to="/tools">基础能力</Link>。
      </p>
    </>
  );
}
