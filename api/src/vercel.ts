/**
 * The API as a Vercel Function (`vercel.json`, service `api`): a plain Node
 * handler over Nest's Express instance. The app is built once per instance and
 * reused by every request that instance serves (Fluid compute).
 */

import type { IncomingMessage, ServerResponse } from "node:http";

import { createApp } from "./create-app.ts";
import { loadConfig } from "./config.ts";

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

let ready: Promise<Handler> | null = null;

function handler(): Promise<Handler> {
  ready ??= (async () => {
    const app = await createApp(loadConfig());
    await app.init();
    return app.getHttpAdapter().getInstance() as Handler;
  })().catch((error: unknown) => {
    // A failed boot (bad config, database down) is retried by the next request.
    ready = null;
    throw error;
  });
  return ready;
}

export default async function vercel(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const serve = await handler();
  serve(request, response);
}
