/**
 * Environment, validated once at boot.
 *
 * A bad value stops the process with a message that says which variable to
 * fix — not surface later as a 500 on the login screen.
 */

import { z } from "zod";

/** Compose passes an unset variable as "": treat it as absent. */
const blankAsAbsent = (value: unknown) => (value === "" ? undefined : value);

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
   * Banco Central). `off` is for development offline: positions keep the
   * last price entered, and CDI/Ibovespa comparisons are unavailable.
   */
  MARKET_DATA: z.enum(["on", "off"], "MARKET_DATA deve ser on ou off.").default("on"),

  /**
   * `none` is the local edition: no plans, every module open (the default, so
   * a fresh install just works). The Cloud sets `manual` (activated from the
   * CLI) or `stripe` (`docs/12-cloud.md`, "Stripe").
   */
  BILLING_PROVIDER: z.enum(["none", "manual", "stripe"], "BILLING_PROVIDER deve ser none, manual ou stripe.")
    // On Vercel (the Cloud) an unset value must never open everything.
    .default(process.env.VERCEL ? "manual" : "none"),

  /** Restricted key (`rk_…`) with only the permissions listed in `docs/12-cloud.md`. */
  STRIPE_API_KEY: z.preprocess(
    blankAsAbsent,
    z
      .string()
      .regex(/^(rk|sk)_(test|live)_/, "STRIPE_API_KEY deve começar com rk_ (chave restrita) ou sk_.")
      .optional(),
  ),
  /**
   * Vercel Cron sends it as `Authorization: Bearer …` to `/api/market/cron`.
   * Without it the route refuses every call.
   */
  CRON_SECRET: z.preprocess(blankAsAbsent, z.string().min(16, "CRON_SECRET precisa de pelo menos 16 caracteres.").optional()),

  /**
   * The assistant (F6). Without a key it still answers, with the standard
   * message built from the validated numbers (`assistant/guard.ts`).
   */
  ANTHROPIC_API_KEY: z.preprocess(blankAsAbsent, z.string().min(20).optional()),
  ASSISTANT_MODEL: z.string().default("claude-opus-5-5"),
  /** Monthly summary by e-mail (Resend). Without both, reports stay in the app and deliveries wait. */
  RESEND_API_KEY: z.preprocess(blankAsAbsent, z.string().startsWith("re_", "RESEND_API_KEY deve começar com re_.").optional()),
  MAIL_FROM: z.preprocess(blankAsAbsent, z.string().min(3).optional()),
  /** Only for tests against a local fake; production uses Resend's own address. */
  MAIL_API_URL: z.url().default("https://api.resend.com"),

  /** Signing secret of the webhook endpoint (`whsec_…`). */
  STRIPE_WEBHOOK_SECRET: z.preprocess(
    blankAsAbsent,
    z.string().startsWith("whsec_", "STRIPE_WEBHOOK_SECRET deve começar com whsec_.").optional(),
  ),
});

export type Config = z.infer<typeof schema> & {
  appOrigin: string;
  secureCookies: boolean;
  /**
   * Running as a Vercel Function: no process outlives a request for long, so
   * nothing may hang on in-process timers (`market.service.ts`).
   */
  serverless: boolean;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // `HYNOR_DATABASE_URL` first: on Neon the integration's own role has
  // BYPASSRLS, so the Cloud connects as a role of its own (`docs/12-cloud.md`).
  // Then the direct connection the integration sets: the pooled one (PgBouncer,
  // transaction mode) may run two statements of the same checkout on different
  // server connections, splitting `app.user_id` from the query it scopes.
  const databaseUrl = env.HYNOR_DATABASE_URL || env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  const parsed = schema.safeParse({ ...env, DATABASE_URL: databaseUrl });

  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`Configuração inválida no .env:\n${lines.join("\n")}`);
  }

  const appUrl = new URL(parsed.data.APP_URL);
  // Sessions never travel over plain http, except in development on localhost.
  if (appUrl.protocol !== "https:" && appUrl.hostname !== "localhost") {
    throw new Error("Configuração inválida no .env:\n  - APP_URL: o endereço precisa ser https:// (http só em localhost)");
  }
  if (/-pooler\./.test(new URL(parsed.data.DATABASE_URL).hostname)) {
    throw new Error(
      "Configuração inválida no .env:\n  - DATABASE_URL: use a conexão direta, não a do pooler " +
        "(defina DATABASE_URL_UNPOOLED). Ver docs/12-cloud.md.",
    );
  }
  if (parsed.data.BILLING_PROVIDER === "stripe") {
    const missing = (["STRIPE_API_KEY", "STRIPE_WEBHOOK_SECRET"] as const).filter((key) => !parsed.data[key]);
    if (missing.length > 0) {
      const lines = missing.map((key) => `  - ${key}: obrigatória com BILLING_PROVIDER=stripe`);
      throw new Error(`Configuração inválida no .env:\n${lines.join("\n")}`);
    }
  }
  return {
    ...parsed.data,
    appOrigin: appUrl.origin,
    // Browsers drop `Secure` cookies on plain http — except on localhost.
    secureCookies: appUrl.protocol === "https:",
    serverless: Boolean(env.VERCEL),
  };
}

export const CONFIG = Symbol("CONFIG");
