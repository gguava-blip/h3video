import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getProject } from "../api/projects";
import type { Project } from "../types/project";

const STORAGE_KEY = "h3studio-current-project-id";

export type ProjectContextValue = {
  projectId: string | null;
  project: Project | null;
  loading: boolean;
  error: string | null;
  setProjectId: (id: string | null) => void;
  refresh: () => Promise<void>;
  replaceProject: (p: Project) => void;
};

const Ctx = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projectId, setProjectIdState] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY),
  );
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setProjectId = useCallback((id: string | null) => {
    setProjectIdState(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  }, []);

  const refresh = useCallback(async () => {
    if (!projectId) {
      setProject(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const p = await getProject(projectId);
      setProject(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const replaceProject = useCallback((p: Project) => {
    setProject(p);
    setProjectIdState(p.meta.id);
    localStorage.setItem(STORAGE_KEY, p.meta.id);
  }, []);

  const value = useMemo(
    () => ({
      projectId,
      project,
      loading,
      error,
      setProjectId,
      refresh,
      replaceProject,
    }),
    [projectId, project, loading, error, setProjectId, refresh, replaceProject],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProject() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useProject outside ProjectProvider");
  return v;
}
