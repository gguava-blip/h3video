import { useState } from "react";
import { useProject } from "../../context/ProjectContext";
import { studioAssetPreviewUrl } from "../../api";
import { createScene, deleteScene, patchScene } from "../../api/projects";
import type { Scene } from "../../types/project";

const emptyScene = (): Omit<Scene, "id"> => ({
  name: "",
  location: "",
  timeOfDay: "",
  description: "",
  mood: "",
});

export function ProjectScenes() {
  const { project, projectId, replaceProject } = useProject();
  const [form, setForm] = useState(emptyScene());
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!project || !projectId) return null;

  function startEdit(s: Scene) {
    setEditId(s.id);
    setForm({
      name: s.name,
      location: s.location,
      timeOfDay: s.timeOfDay,
      description: s.description,
      mood: s.mood,
      refImagePath: s.refImagePath,
    });
  }

  function cancelEdit() {
    setEditId(null);
    setForm(emptyScene());
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setError(null);
    try {
      const p = editId
        ? await patchScene(projectId!, editId, form)
        : await createScene(projectId!, form);
      replaceProject(p);
      cancelEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onRemove(id: string, name: string) {
    if (!confirm(`删除场景「${name}」？`)) return;
    try {
      replaceProject(await deleteScene(projectId!, id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <h2 className="section-title">场景管理</h2>
      {error ? <div className="alert alert-error">{error}</div> : null}
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>{editId ? "编辑场景" : "添加场景"}</h3>
        <form onSubmit={onSubmit}>
          <div className="row">
            <div className="field">
              <label>场景名</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="field">
              <label>地点</label>
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
          </div>
          <div className="row">
            <div className="field">
              <label>时间</label>
              <input value={form.timeOfDay} onChange={(e) => setForm({ ...form, timeOfDay: e.target.value })} placeholder="清晨 / 夜" />
            </div>
            <div className="field">
              <label>氛围</label>
              <input value={form.mood} onChange={(e) => setForm({ ...form, mood: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>场景描述（生图用）</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <button type="submit" className="btn btn-primary">{editId ? "保存" : "添加"}</button>
          {editId ? (
            <button type="button" className="btn btn-ghost" style={{ marginLeft: 8 }} onClick={cancelEdit}>取消</button>
          ) : null}
        </form>
      </div>
      <div className="panel">
        <ul className="entity-list">
          {project.scenes.map((s) => (
            <li key={s.id}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                {s.refImagePath ? (
                  <img
                    src={studioAssetPreviewUrl(s.refImagePath)}
                    alt={`${s.name} 场景图`}
                    style={{ width: 120, height: 80, objectFit: "cover", borderRadius: 8, flexShrink: 0 }}
                  />
                ) : null}
                <div>
                  <strong>{s.name}</strong>
                  <span className="tag">{[s.location, s.timeOfDay].filter(Boolean).join(" · ")}</span>
                  {s.description ? <p className="muted-line">{s.description}</p> : null}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(s)}>编辑</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void onRemove(s.id, s.name)}>删除</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
