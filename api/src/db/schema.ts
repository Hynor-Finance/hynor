/**
 * Database schema. Migrations in `drizzle/` are generated from this file
 * (`npm run db:generate`) and applied automatically at boot.
 *
 * Every instant is `timestamptz` in UTC; conversion to the user's zone happens
 * only on screen. Money is `numeric`, never float, read back as strings and
 * computed in fixed point (`portfolio/decimal.ts`) — see `docs/04-dados.md`.
 */

import { sql } from "drizzle-orm";
import {
  jsonb,
  bigint,
  bigserial,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { ASSET_CLASSES } from "../portfolio/csv.ts";
import { INDEXERS, PRODUCTS } from "../portfolio/fixed-income.ts";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stored lowercased; uniqueness is case-insensitive by construction. */
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),

    /** TOTP key, AES-GCM sealed (see `auth/cipher.ts`). Null = 2FA off. */
    totpSecret: text("totp_secret"),
    /** Key shown during enrollment, until the first valid code confirms it. */
    totpPending: text("totp_pending"),
    /** Last TOTP step accepted — anything at or before it is a replay. */
    totpLastStep: bigint("totp_last_step", { mode: "number" }),

    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_key").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie value. The cookie itself is never stored. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
    ip: text("ip"),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

/**
 * Half-finished logins: password accepted, second factor pending.
 * Short-lived and attempt-capped, so a stolen password alone stalls here.
 */
export const loginChallenges = pgTable("login_challenges", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
});

export const recoveryCodes = pgTable(
  "recovery_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [
    index("recovery_codes_user_id_idx").on(table.userId),
    uniqueIndex("recovery_codes_unused_key")
      .on(table.userId, table.codeHash)
      .where(sql`${table.usedAt} is null`),
  ],
);

export type User = typeof users.$inferSelect;

// ------------------------------------------------------------------ portfolio

/**
 * An asset the user has traded. Per user: two installs' users never share a
 * row, and a name typed by one never relabels another's ticker.
 */
export const assets = pgTable(
  "assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Uppercased, fractional-market suffix folded (`PETR4F` → `PETR4`). */
    symbol: text("symbol").notNull(),
    name: text("name").notNull(),
    assetClass: text("asset_class", { enum: ASSET_CLASSES }).notNull(),
    /**
     * Market series that quotes it (`market_series.key`). `null` with
     * `quoteCheckedAt` set: checked, no free source has it — it stays on the
     * last price entered.
     */
    quoteSeries: text("quote_series"),
    quoteCheckedAt: timestamp("quote_checked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("assets_user_symbol_key").on(table.userId, table.symbol)],
);

/** A CSV import, so the whole batch can be undone in one step. */
export const imports = pgTable("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  entryCount: integer("entry_count").notNull(),
  createdAt: createdAt(),
});

/**
 * Entries: buys, sells and splits. **The only source of truth** — positions,
 * average price and realized result are derived from these on every read
 * (`portfolio/ledger.ts`), never stored.
 */
export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Insertion order: tie-breaker for entries of the same date and kind. */
    seq: bigserial("seq", { mode: "number" }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "restrict" }),
    type: text("type", { enum: ["buy", "sell", "split"] }).notNull(),
    /** Trade date. No time: B3 has one session per day. */
    date: date("date", { mode: "string" }).notNull(),
    quantity: numeric("quantity", { precision: 24, scale: 8 }).notNull().default("0"),
    price: numeric("price", { precision: 18, scale: 6 }).notNull().default("0"),
    fees: numeric("fees", { precision: 18, scale: 2 }).notNull().default("0"),
    splitFrom: integer("split_from"),
    splitTo: integer("split_to"),
    importId: uuid("import_id").references(() => imports.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("entries_user_date_idx").on(table.userId, table.date),
    index("entries_asset_idx").on(table.assetId),
    check(
      "entries_shape",
      sql`(${table.type} in ('buy','sell') and ${table.quantity} > 0 and ${table.price} > 0 and ${table.fees} >= 0 and ${table.splitFrom} is null and ${table.splitTo} is null)
       or (${table.type} = 'split' and ${table.splitFrom} > 0 and ${table.splitTo} > 0 and ${table.splitFrom} <> ${table.splitTo})`,
    ),
  ],
);

/**
 * Contract of a bank fixed-income application (CDB, LCI, LCA, LC). The asset
 * has no quote; its price is the curve these terms describe
 * (`portfolio/fixed-income.ts`), recomputed on every read like the ledger.
 */
export const fixedIncomeTerms = pgTable(
  "fixed_income_terms",
  {
    assetId: uuid("asset_id")
      .primaryKey()
      .references(() => assets.id, { onDelete: "cascade" }),
    product: text("product", { enum: PRODUCTS }).notNull(),
    issuer: text("issuer").notNull(),
    indexer: text("indexer", { enum: INDEXERS }).notNull(),
    /** % of CDI, % a.a. prefixed, or spread over IPCA — see `Terms.rate`. */
    rate: numeric("rate", { precision: 9, scale: 4 }).notNull(),
    /** Application date: PU is R$ 1.000 here. */
    startDate: date("start_date", { mode: "string" }).notNull(),
    maturity: date("maturity", { mode: "string" }),
  },
  (table) => [check("fixed_income_rate", sql`${table.rate} >= 0`)],
);

/**
 * What the investor is aiming at: the target share of each asset class and
 * the three goals (`portfolio/goals.ts`). One row per user, created on the
 * first save. `targets` null = never saved: the dashboard keeps its default.
 */
export const investorPlans = pgTable(
  "investor_plans",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    /** `[{ assetClass, percent }]`, whole percents, as the allocation page edits them. */
    targets: jsonb("targets").$type<{ assetClass: (typeof ASSET_CLASSES)[number]; percent: number }[]>(),
    /** Monthly passive income wanted, BRL. */
    passiveIncome: numeric("passive_income", { precision: 18, scale: 2 }),
    /** Invested value wanted by `wealth_date`. */
    wealthTarget: numeric("wealth_target", { precision: 18, scale: 2 }),
    wealthDate: date("wealth_date", { mode: "string" }),
    /** Contribution planned for every month, BRL. */
    monthlyContribution: numeric("monthly_contribution", { precision: 18, scale: 2 }),
    /** Dashboard layout: widget order, hidden widgets, column widths and heights. Validated on the way in. */
    layout: jsonb("layout").$type<{
      order: string[];
      hidden: string[];
      spans: Partial<Record<"left" | "center" | "right", number>>;
      heights: Record<string, number>;
    }>(),
    /** Terminal watchlist, in the order shown. `null` = never edited (the terminal suggests one). */
    watchlist: jsonb("watchlist").$type<{ symbol: string; assetClass: string }[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("investor_plan_wealth", sql`(${table.wealthTarget} is null) = (${table.wealthDate} is null)`),
    check(
      "investor_plan_positive",
      sql`coalesce(${table.passiveIncome}, 1) > 0 and coalesce(${table.wealthTarget}, 1) > 0 and coalesce(${table.monthlyContribution}, 1) > 0`,
    ),
  ],
);

export type InvestorPlan = typeof investorPlans.$inferSelect;

// ---------------------------------------------------------------- cloud

export const SUBSCRIPTION_PLANS = ["cloud-monthly", "cloud-yearly"] as const;
export const SUBSCRIPTION_STATUSES = ["pending", "active", "past_due", "canceled"] as const;

/**
 * Hynor Cloud subscription, one per account (`docs/12-cloud.md`). Unused in a
 * self-hosted install. `pending` = signed up, never paid. Access follows
 * `billing/access.ts`; a lapsed subscription never deletes data.
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    plan: text("plan", { enum: SUBSCRIPTION_PLANS }).notNull().default("cloud-monthly"),
    status: text("status", { enum: SUBSCRIPTION_STATUSES }).notNull().default("pending"),
    /** Paid until. Null while pending. */
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    provider: text("provider").notNull().default("manual"),
    providerCustomerId: text("provider_customer_id"),
    providerSubscriptionId: text("provider_subscription_id"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("subscriptions_provider_subscription_key").on(table.provider, table.providerSubscriptionId)],
);

export type Subscription = typeof subscriptions.$inferSelect;

export type Asset = typeof assets.$inferSelect;
export type Entry = typeof entries.$inferSelect;
export type FixedIncomeTerms = typeof fixedIncomeTerms.$inferSelect;

// --------------------------------------------------------------------- market

/**
 * A price or rate series from a free source. **Shared by every user**: a
 * PETR4 close is public, and fetching it once per install is enough.
 */
export const marketSeries = pgTable("market_series", {
  /** `yahoo:PETR4.SA`, `coingecko:bitcoin`, `bcb:12`, `cvm:<CNPJ>` (fund quota), `tesouro:IPCA-2035`. */
  key: text("key").primaryKey(),
  provider: text("provider", { enum: ["yahoo", "coingecko", "bcb", "cvm", "tesouro"] }).notNull(),
  remoteId: text("remote_id").notNull(),
  currency: text("currency").notNull().default("BRL"),
  status: text("status", { enum: ["ok", "unavailable", "error"] }).notNull().default("ok"),
  /** Last date stored — the next sync starts a few days before it. */
  lastDate: date("last_date", { mode: "string" }),
  /**
   * Earliest date ever asked for. A series younger than the oldest purchase
   * (an IPO after it) never has closes that far back; without this, every
   * sync would ask for the whole history again.
   */
  coveredFrom: date("covered_from", { mode: "string" }),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  error: text("error"),
  createdAt: createdAt(),
});

/** Daily closes (rates, for CDI). Un-adjusted for splits — see `market/sources.ts`. */
export const marketQuotes = pgTable(
  "market_quotes",
  {
    seriesKey: text("series_key")
      .notNull()
      .references(() => marketSeries.key, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    value: numeric("value", { precision: 24, scale: 8 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.seriesKey, table.date] })],
);

/** Splits the source reports — to warn about one nobody entered. */
export const marketSplits = pgTable(
  "market_splits",
  {
    seriesKey: text("series_key")
      .notNull()
      .references(() => marketSeries.key, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    splitFrom: integer("split_from").notNull(),
    splitTo: integer("split_to").notNull(),
  },
  (table) => [primaryKey({ columns: [table.seriesKey, table.date] })],
);


/**
 * Where distributions were last fetched from: a B3 company or fund
 * (`b3-company:ITSA`, `b3-fund:MXRF`) or a US listing (`yahoo:AAPL`, filled
 * by the price sync). Shared — the data is public.
 */
export const dividendSources = pgTable("dividend_sources", {
  key: text("key").primaryKey(),
  status: text("status", { enum: ["ok", "unavailable", "error"] }).notNull().default("ok"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  error: text("error"),
});

/**
 * Cash distributions per share, as declared. Each fetch replaces a source's
 * rows from the oldest date it returned on: the B3 revises announced values,
 * and the list it serves is the truth for that window.
 */
export const marketDividends = pgTable(
  "market_dividends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceKey: text("source_key")
      .notNull()
      .references(() => dividendSources.key, { onDelete: "cascade" }),
    /** ISIN on the B3; empty for Yahoo, whose series is one share class. */
    isin: text("isin").notNull().default(""),
    exDate: date("ex_date", { mode: "string" }).notNull(),
    payDate: date("pay_date", { mode: "string" }),
    value: numeric("value", { precision: 24, scale: 8 }).notNull(),
    kind: text("kind", { enum: ["dividendo", "jcp", "rendimento", "juros"] }).notNull(),
    currency: text("currency").notNull().default("BRL"),
    relatedTo: text("related_to").notNull().default(""),
  },
  (table) => [index("market_dividends_source_date").on(table.sourceKey, table.exDate)],
);

// ------------------------------------------------------------ coordination
//
// Shared by every API instance. Self-hosted runs one process and could keep
// these in memory; on Vercel each request may land on a different instance,
// so the database is the only place they all see (`docs/12-cloud.md`).

/**
 * Who ran a background job last. An instance runs a job only if it manages to
 * move `started_at` forward past the job's interval — one atomic UPDATE, so
 * two instances never both win.
 */
export const jobLeases = pgTable("job_leases", {
  name: text("name").primaryKey(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
});

/** Attempts per target (e-mail, account) and fixed window, for `AttemptLimiter`. */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);
