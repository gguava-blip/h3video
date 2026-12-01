import { NavLink, useLocation } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { health } from "../api";
import { listProjects } from "../api/projects";
import { useProject } from "../context/ProjectContext";
import type { ProjectSummary } from "../types/project";

export function Layout({ children }: { children: React.ReactNode }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const location = useLocation();
  const mainFluid = /\/script(\/|$)/.test(location.pathname);
  const { setProjectId } = useProject();

  const loadProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      setProjects(await listProjects());
    } catch {
      setProjects([]);
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    health()
      .then((h) => setOk(Boolean((h as { ok?: boolean }).ok)))
      .catch(() => setOk(false));
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects, location.pathname]);

  function openProject(id: string) {
    setProjectId(id);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink to="/projects" className="brand brand-link">
          H3 Studio
          <span>漫剧工作流管理</span>
        </NavLink>

        <nav className="nav nav-main">
          <div className="nav-section">
            <div className="nav-section-head">
              <NavLink to="/projects" className="nav-section-title">
                剧集库
              </NavLink>
              <span className="nav-section-badge">
                {projectsLoading ? "…" : projects.length}
              </span>
            </div>
            <div className="nav-projects">
              {projectsLoading && projects.length === 0 ? (
                <span className="nav-projects-empty">加载中…</span>
              ) : projects.length === 0 ? (
                <span className="nav-projects-empty">暂无剧集</span>
              ) : (
                projects.map((p) => (
                  <NavLink
                    key={p.id}
                    to={`/p/${p.id}`}
                    end={false}
                    className={({ isActive }) =>
                      `nav-project-link${isActive ? " active" : ""}`
                    }
                    onClick={() => openProject(p.id)}
                    title={p.synopsis || p.title}
                  >
                    <span className="nav-project-name">{p.title}</span>
                    <span className="nav-project-meta">{p.episodeCount} 集</span>
                  </NavLink>
                ))
              )}
            </div>
          </div>
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/tools" className={({ isActive }) => (isActive ? "active" : "")}>
            基础能力
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => (isActive ? "active" : "")}>
            系统设置
          </NavLink>
          <div className="status-pill">
            <span
              className="status-dot"
              style={{
                background:
                  ok === null ? "#666" : ok ? "var(--success)" : "#c44",
              }}
            />
            API {ok ? "已连接" : ok === null ? "检测中…" : "未连接"}
          </div>
        </div>
      </aside>
      <main className={`main${mainFluid ? " main--fluid" : ""}`}>{children}</main>
    </div>
  );
}
