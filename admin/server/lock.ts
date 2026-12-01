// Per-project mutex for all writes to project.json / jobs.json.
const locks = new Map<string, Promise<void>>();

export async function withProjectLock<T>(projectId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(projectId) ?? Promise.resolve();
  let resolve!: () => void;
  const next = new Promise<void>((r) => { resolve = r; });
  locks.set(projectId, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    resolve();
    if (locks.get(projectId) === next) locks.delete(projectId);
  }
}
