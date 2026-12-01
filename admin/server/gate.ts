// Simple concurrency + spacing gates per lane.
export class Lane {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private maxConcurrent: number, private minGapMs: number) {}
  private lastStart = 0;
  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    const wait = Math.max(0, this.minGapMs - (Date.now() - this.lastStart));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastStart = Date.now();
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.release();
    }
  }
  private acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) return Promise.resolve();
    return new Promise((resolve) => { this.queue.push(resolve); });
  }
  private release() {
    const next = this.queue.shift();
    if (next) next();
  }
}

export const imageLane = new Lane(2, 700);
export const videoLane = new Lane(2, 1100);
export const chatLane = new Lane(1, 0);
