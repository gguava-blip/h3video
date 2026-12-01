import { useCallback, useEffect, useRef, useState } from "react";
import { getProject } from "../api/projects";
import { listJobs } from "../api/jobs";
import type { Job } from "../types/project";

const ACTIVE = new Set([
  "queued",
  "submitting",
  "waiting",
  "downloading",
  "applying",
  "ready",
]);

export function useJobs(projectId: string | undefined, onProjectRefresh?: () => void) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const hadActive = useRef(false);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const j = await listJobs(projectId);
      setJobs(j);
      const active = j.some((x) => ACTIVE.has(x.status));
      if (hadActive.current && !active) {
        onProjectRefresh?.();
      }
      hadActive.current = active;
    } finally {
      setLoading(false);
    }
  }, [projectId, onProjectRefresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!projectId) return;
    const active = jobs.some((x) => ACTIVE.has(x.status));
    if (!active) return;
    const t = window.setInterval(() => void refresh(), 2500);
    return () => clearInterval(t);
  }, [projectId, jobs, refresh]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [refresh]);

  return { jobs, loading, refresh, activeJobs: jobs.filter((j) => ACTIVE.has(j.status)) };
}

export async function reloadProject(projectId: string) {
  return getProject(projectId);
}
