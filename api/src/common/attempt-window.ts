/**
 * Fixed attempt windows. Pure, so the Node test runner can load it without
 * decorators; `attempt-limiter.ts` counts in Postgres per window.
 */

/** Start of the fixed window `now` falls in. */
export function windowStart(now: number, windowMs: number): Date {
  return new Date(Math.floor(now / windowMs) * windowMs);
}
