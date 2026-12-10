/**
 * The API, configured but not listening: `listen.ts` listens on a port (Docker,
 * `npm run dev`), `vercel.ts` hands it requests as a Vercel Function.
 */

import "reflect-metadata";

import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";

import { AppModule } from "./app.module.ts";
import type { Config } from "./config.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export async function createApp(config: Config): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["log", "warn", "error"],
    // Kept next to the parsed JSON: payment webhooks are verified over the exact bytes.
    rawBody: true,
  });

  app.set("trust proxy", config.TRUST_PROXY_HOPS);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cookieParser());
  // 2 MB: room for a CSV of a few thousand trades, sent as JSON.
  app.useBodyParser("json", { limit: "2mb" });

  /**
   * CSRF defense, second layer after `SameSite=Strict`: a state-changing
   * request must come from the dashboard's own origin. Browsers always send
   * `Origin` on cross-site POSTs, so a forged form cannot pass.
   */
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(request.method)) return next();
    const origin = request.get("origin");
    if (origin && origin !== config.appOrigin) {
      response.status(403).type("application/problem+json").json({
        type: "urn:hynor:problem:403",
        title: "Acesso negado",
        status: 403,
        detail: `Origem ${origin} não autorizada. Confira APP_URL no .env.`,
        instance: request.originalUrl.split("?")[0],
      });
      return;
    }
    next();
  });

  app.setGlobalPrefix("api");
  app.enableShutdownHooks();

  return app;
}
