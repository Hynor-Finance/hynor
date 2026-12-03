/**
 * Fixed-window attempt counter. Pure, so the Node test runner can load it
 * without decorators; `attempt-limiter.ts` wraps it for Nest.
 */

type Window = { count: number; resetAt: number };

export class AttemptWindow {
  private readonly windows = new Map<string, Window>();

  /** Counts one attempt; `false` once `limit` attempts happened inside `windowMs`. */
  hit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  }

  sweep(now = Date.now()): void {
    for (const [key, window] of this.windows) if (window.resetAt <= now) this.windows.delete(key);
  }

  get size(): number {
    return this.windows.size;
  }
}
