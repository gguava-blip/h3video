import { NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { useProject } from "../context/ProjectContext";
import { useEffect } from "react";

const tabs = [
  { to: "overview", label: "总览" },
  { to: "script", label: "剧本" },
  { to: "characters", label: "人物" },
  { to: "episodes", label: "剧集创作" },
];

export function ProjectLayout() {
  const { projectId: urlProjectId } = useParams<{ projectId: string }>();
  const { project, loading, error, projectId, setProjectId } = useProject();
  const navigate = useNavigate();

  useEffect(() => {
    if (urlProjectId) setProjectId(urlProjectId);
  }, [urlProjectId, setProjectId]);

  useEffect(() => {
    if (!urlProjectId) navigate("/projects", { replace: true });
  }, [urlProjectId, navigate]);

  const activeId = urlProjectId ?? projectId;
  if (!activeId) return null;

  const tabBase = `/p/${activeId}`;

  return (
    <>
      <div className="project-header">
        <div>
          <h1 className="page-title">
            {loading && !project ? "加载中…" : (project?.meta.title ?? "…")}
          </h1>
          {project?.meta.synopsis ? (
            <p className="page-desc">{project.meta.synopsis}</p>
          ) : null}
        </div>
      </div>
      {error ? <div className="alert alert-error">{error}</div> : null}
      <nav className="subnav">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={`${tabBase}/${t.to}`}
            className={({ isActive }) => (isActive ? "active" : "")}
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
