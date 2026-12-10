/**
 * Work that should finish after the response is sent. In a long-lived process
 * (self-hosted) the promise just runs on. On Vercel the instance may be frozen
 * once the response is out; `waitUntil` keeps it alive until the promise
 * settles, within the function's maximum duration.
 */

import { waitUntil } from "@vercel/functions";

export function background(task: Promise<unknown>): void {
  const settled = task.catch(() => undefined);
  if (process.env.VERCEL) waitUntil(settled);
}
