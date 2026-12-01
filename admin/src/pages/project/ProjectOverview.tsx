import { useEffect, useState } from "react";
import { updateProjectMeta } from "../../api/projects";
import { useProject } from "../../context/ProjectContext";

export function ProjectOverview() {
  const { project, projectId, replaceProject } = useProject();
  const [style, setStyle] = useState("");
  const [storyBackground, setStoryBackground] = useState("");
  const [era, setEra] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setStyle(project?.artStyle ?? "");
    setStoryBackground(project?.storyBackground ?? "");
    setEra(project?.era ?? "");
  }, [project?.artStyle, project?.storyBackground, project?.era, projectId]);

  if (!project || !projectId) return null;

  const dirty =
    style.trim() !== (project.artStyle ?? "").trim() ||
    storyBackground !== (project.storyBackground ?? "") ||
    era.trim() !== (project.era ?? "").trim();

  async function saveProjectSettings() {
    setSaving(true);
    setMsg(null);
    try {
      replaceProject(
        await updateProjectMeta(projectId!, { artStyle: style, storyBackground, era }),
      );
      setMsg("项目设定已保存（画风 / 故事背景 / 时代）。");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>步骤 0 · 项目设定</h3>
      <p className="page-desc">画风用于出图出片；故事背景与时代会随「原文转剧本」一并发给 LLM。</p>
      <div className="field">
        <label>画风</label>
        <textarea
          value={style}
          onChange={(e) => {
            setStyle(e.target.value);
            setMsg(null);
          }}
          placeholder="例如：真人实拍，柔和自然光，自然皮肤，浅景深。不是漫画，不要描边。"
          style={{ minHeight: 100 }}
        />
      </div>
      <div className="field">
        <label>故事背景</label>
        <textarea
          value={storyBackground}
          onChange={(e) => {
            setStoryBackground(e.target.value);
            setMsg(null);
          }}
          placeholder="世界观、改编说明、主线前提……可多段。"
          style={{ minHeight: 100 }}
        />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label>时代</label>
        <input
          value={era}
          onChange={(e) => {
            setEra(e.target.value);
            setMsg(null);
          }}
          placeholder="例如：当代都市 / 民国 / 架空近未来"
        />
      </div>
      <button
        type="button"
        className="btn btn-primary"
        disabled={saving || !dirty}
        style={{ marginTop: 12 }}
        onClick={() => void saveProjectSettings()}
      >
        {saving ? "保存中…" : "保存项目设定"}
      </button>
      {msg ? (
        <p className="page-desc" style={{ marginBottom: 0 }}>
          {msg}
        </p>
      ) : null}
    </div>
  );
}
