import { useCallback, useState } from "react";
import { useProject } from "../../context/ProjectContext";
import { studioAssetPreviewUrl } from "../../api";
import { createCharacter, deleteCharacter, getProject, patchCharacter } from "../../api/projects";
import { enqueueJobs, uploadProjectFile } from "../../api/jobs";
import { useJobs } from "../../hooks/useJobs";
import type { Character } from "../../types/project";

const emptyChar = (): Omit<Character, "id"> => ({
  name: "",
  role: "",
  appearance: "",
  personality: "",
  notes: "",
  aliases: [],
  slug: "",
  look: "",
  faceRefs: [],
});

export function ProjectCharacters() {
  const { project, projectId, replaceProject } = useProject();
  const [form, setForm] = useState(emptyChar());
  const [editId, setEditId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onRefresh = useCallback(async () => {
    if (!projectId) return;
    replaceProject(await getProject(projectId));
  }, [projectId, replaceProject]);

  const { activeJobs } = useJobs(projectId ?? undefined, onRefresh);

  if (!project || !projectId) return null;

  const noArtStyle = !project.artStyle?.trim();

  function startEdit(c: Character) {
    setEditId(c.id);
    setForm({
      name: c.name,
      role: c.role,
      appearance: c.appearance,
      personality: c.personality,
      notes: c.notes,
      refImagePath: c.refImagePath,
      aliases: c.aliases ?? [],
      slug: c.slug ?? "",
      look: c.look ?? "",
      faceRefs: c.faceRefs ?? [],
    });
  }

  function cancelEdit() {
    setEditId(null);
    setForm(emptyChar());
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setError(null);
    try {
      const p = editId
        ? await patchCharacter(projectId!, editId, {
            ...form,
            aliases: splitAliases(String((form as { aliases?: string[] | string }).aliases ?? form.aliases)),
          })
        : await createCharacter(projectId!, {
            ...form,
            aliases: splitAliases(String((form as { aliases?: string[] | string }).aliases ?? [])),
          });
      replaceProject(p);
      cancelEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onRemove(id: string, name: string) {
    if (!confirm(`删除人物「${name}」？`)) return;
    try {
      replaceProject(await deleteCharacter(projectId!, id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function addFaceRef(file: File) {
    setBusy(true);
    try {
      const { path } = await uploadProjectFile(projectId!, file, "face");
      setForm((f) => ({ ...f, faceRefs: [...(f.faceRefs ?? []), path].slice(0, 3) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function genSheet(characterId: string) {
    if (noArtStyle) {
      setError("请先在项目概览填写画风");
      return;
    }
    setBusy(true);
    try {
      await enqueueJobs(projectId!, [{ type: "sheet", characterId }]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="section-title">人物管理</h2>
      {noArtStyle ? (
        <div className="alert alert-error">画风为空，无法生成设定图。请在项目概览设置画风。</div>
      ) : null}
      {activeJobs.length > 0 ? (
        <div className="alert alert-info">生成中：{activeJobs.map((j) => j.label).join("；")}</div>
      ) : null}
      {error ? <div className="alert alert-error">{error}</div> : null}
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>{editId ? "编辑人物" : "添加人物"}</h3>
        <form onSubmit={onSubmit}>
          <div className="row">
            <div className="field">
              <label>姓名</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="field">
              <label>代号 slug</label>
              <input value={form.slug ?? ""} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
            </div>
            <div className="field">
              <label>身份</label>
              <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>别名（逗号分隔，映射聊天 ID）</label>
            <input
              value={aliasStr(form.aliases)}
              onChange={(e) => setForm({ ...form, aliases: splitAliases(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>识别特征 look（出图站位用）</label>
            <input value={form.look ?? ""} onChange={(e) => setForm({ ...form, look: e.target.value })} />
          </div>
          <div className="field">
            <label>外貌（设定图造型）</label>
            <textarea value={form.appearance} onChange={(e) => setForm({ ...form, appearance: e.target.value })} />
          </div>
          <div className="field">
            <label>性格</label>
            <input value={form.personality} onChange={(e) => setForm({ ...form, personality: e.target.value })} />
          </div>
          <div className="field">
            <label>备注</label>
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="field">
            <label>脸照（1–3 张）</label>
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {(form.faceRefs ?? []).map((p) => (
                <img key={p} src={studioAssetPreviewUrl(p)} alt="脸照" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8 }} />
              ))}
              <label className="btn btn-ghost btn-sm">
                上传
                <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void addFaceRef(f);
                }} />
              </label>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary">{editId ? "保存" : "添加"}</button>
            {editId ? <button type="button" className="btn btn-ghost" onClick={cancelEdit}>取消</button> : null}
          </div>
        </form>
      </div>
      <div className="panel">
        <h3 style={{ margin: "0 0 12px" }}>人物列表 ({project.characters.length})</h3>
        <ul className="entity-list">
          {project.characters.map((c) => (
            <li key={c.id}>
              <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                {c.refImagePath ? (
                  <img
                    src={studioAssetPreviewUrl(c.refImagePath)}
                    alt={`${c.name} 设定图`}
                    style={{ width: 160, height: 100, objectFit: "cover", borderRadius: 8, flexShrink: 0 }}
                  />
                ) : null}
                <div>
                  <strong>{c.name}</strong>
                  {c.role ? <span className="tag">{c.role}</span> : null}
                  {c.look ? <p className="muted-line">look: {c.look}</p> : null}
                  {c.aliases?.length ? <p className="muted-line">别名: {c.aliases.join("、")}</p> : null}
                  {c.appearance ? <p className="muted-line">{c.appearance}</p> : null}
                  {c.faceRefs?.length ? (
                    <div style={{ display: "flex", gap: 4 }}>
                      {c.faceRefs.map((p) => (
                        <img key={p} src={studioAssetPreviewUrl(p)} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 4 }} />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy || noArtStyle} onClick={() => void genSheet(c.id)}>
                  生成设定图
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>编辑</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void onRemove(c.id, c.name)}>删除</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function aliasStr(aliases?: string[]) {
  return (aliases ?? []).join("、");
}

function splitAliases(s: string): string[] {
  return s.split(/[,，、]/).map((x) => x.trim()).filter(Boolean);
}
