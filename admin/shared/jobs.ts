export type JobStatus =
  | "queued"
  | "submitting"
  | "waiting"
  | "downloading"
  | "applying"
  | "done"
  | "ready"       // script draft awaiting apply
  | "failed"
  | "stopped"
  | "unknown"    // interrupted mid-submit, never auto-retry
  | "orphaned";  // target changed after submission

export type JobType = "sheet" | "still" | "video" | "script" | "beat_rewrite" | "beat_generate";

export type JobSpec =
  | { type: "sheet"; characterId: string; fixNote?: string }
  | { type: "still"; episodeId: string; beatId: string; clipId: string; mode?: "auto" | "fix" | "fresh"; fixNote?: string }
  | { type: "video"; episodeId: string; beatId: string; clipId: string; fixNote?: string }
  | { type: "script"; episodeId: string }
  | { type: "beat_rewrite"; episodeId: string; beatId: string; instruction?: string }
  | { type: "beat_generate"; episodeId: string; beatId: string; instruction?: string };

export type Job = {
  id: string;
  projectId: string;
  type: JobType;
  status: JobStatus;
  stage: string;
  label: string;
  episodeId?: string;
  beatId?: string;
  clipId?: string;
  characterId?: string;
  inputHash?: string;
  genId?: string;
  progress?: number;
  error?: string;
  output?: Record<string, unknown>;
  promptPreview?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  retries?: number;
};
