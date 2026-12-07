/**
 * Environment, validated once at boot.
 *
 * A self-hosted install is configured by someone editing `.env` by hand, so a
 * bad value has to stop the process with a message that says which line to
 * fix — not surface later as a 500 on the login screen.
 */

import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

  APP_SECRET: z
    .string()
    .min(32, "APP_SECRET precisa de pelo menos 32 caracteres. Gere com: openssl rand -hex 32")
    .refine((value) => !/^(change-?me|troque)/i.test(value), {
      message: "APP_SECRET ainda está com o valor de exemplo. Gere com: openssl rand -hex 32",
    }),

  /** Public address of the dashboard. Origin checks and cookie flags derive from it. */
  APP_URL: z.url().default("http://localhost:3000"),

  API_PORT: z.coerce.number().int().positive().default(4000),

  /**
   * Proxy hops in front of the API, for the client IP used in rate limiting.
   * Default 1: the Next server, which forwards every `/api` request.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),

  SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  /**
   * The install's calendar: what "today" is for trade dates and the activity
   * heatmap. A trade at 22:00 in São Paulo is already tomorrow in UTC.
   */
  APP_TIMEZONE: z
    .string()
    .default("America/Sao_Paulo")
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }, "APP_TIMEZONE não é um fuso válido (ex.: America/Sao_Paulo)."),

  /**
   * Quotes and benchmarks from the free sources (Yahoo Finance, CoinGecko,
   * Banco Central). `off` makes the install fully offline: positions keep the
   * last price entered, and CDI/Ibovespa comparisons are unavailable.
   */
  MARKET_DATA: z.enum(["on", "off"], "MARKET_DATA deve ser on ou off.").default("on"),

  /**
   * `self-hosted`: one owner per install, created at `/configurar`.
   * `cloud`: open sign-up, one subscription per account, tenant isolation
   * enforced by the database too (`docs/12-cloud.md`).
   */
  HYNOR_EDITION: z.enum(["self-hosted", "cloud"], "HYNOR_EDITION deve ser self-hosted ou cloud.").default("self-hosted"),

  /** Payment provider for Cloud subscriptions. Only `manual` (activated from the CLI) exists for now. */
  BILLING_PROVIDER: z.enum(["manual"], "BILLING_PROVIDER deve ser manual.").default("manual"),
});

export type Config = z.infer<typeof schema> & {
  appOrigin: string;
  secureCookies: boolean;
  cloud: boolean;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);

  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Configuração inválida no .env:\n${lines.join("\n")}`);
  }

  const appUrl = new URL(parsed.data.APP_URL);
  const cloud = parsed.data.HYNOR_EDITION === "cloud";
  // Paying customers' sessions never travel over plain http.
  if (cloud && appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
    throw new Error("Configuração inválida no .env:\n  - APP_URL: no Cloud o endereço precisa ser https://");
  }
  return {
    ...parsed.data,
    appOrigin: appUrl.origin,
    // Browsers drop `Secure` cookies on plain http — except on localhost.
    // Deriving the flag from the URL keeps LAN installs over http working.
    secureCookies: appUrl.protocol === "https:",
    cloud,
  };
}

export const CONFIG = Symbol("CONFIG");
