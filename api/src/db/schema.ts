/**
 * Database schema. Migrations in `drizzle/` are generated from this file
 * (`npm run db:generate`) and applied automatically at boot.
 *
 * Every instant is `timestamptz` in UTC; conversion to the user's zone happens
 * only on screen. Money is `numeric`, never float, read back as strings and
 * computed in fixed point (`common/decimal.ts`) — see `docs/04-dados.md`.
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
  pgSchema,
  boolean,
} from "drizzle-orm/pg-core";

import {
  ACCOUNT_KINDS,
  CATEGORY_KINDS,
  DEBT_KINDS,
  FREQUENCIES,
  GOAL_KINDS,
  PAYMENT_METHODS,
  RECURRENCE_KINDS,
  IMPORT_FORMATS,
  SOURCES,
  TRANSACTION_KINDS,
  TRANSACTION_STATUSES,
} from "../finance/enums.ts";
import { DEFAULT_PLAN, SUBSCRIPTION_PLANS } from "../billing/plans.ts";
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
    /** Allowed distance from each target, in percentage points, before the deviation is shown. Null = 5. */
    tolerance: integer("tolerance"),
    /** When the person last saved the targets. Null = never confirmed: only the composition is shown. */
    targetsConfirmedAt: timestamp("targets_confirmed_at", { withTimezone: true }),
    /** Terminal watchlist, in the order shown. `null` = never edited (the terminal suggests one). */
    watchlist: jsonb("watchlist").$type<{ symbol: string; assetClass: string }[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("investor_plan_wealth", sql`(${table.wealthTarget} is null) = (${table.wealthDate} is null)`),
    check("investor_plan_tolerance", sql`${table.tolerance} is null or ${table.tolerance} between 1 and 50`),
    check(
      "investor_plan_positive",
      sql`coalesce(${table.passiveIncome}, 1) > 0 and coalesce(${table.wealthTarget}, 1) > 0 and coalesce(${table.monthlyContribution}, 1) > 0`,
    ),
  ],
);

export type InvestorPlan = typeof investorPlans.$inferSelect;

/**
 * A broker cash statement (F4): the evidence that a provento was credited and
 * that money came from outside. Undoing it removes its lines.
 */
export const cashImports = pgTable("cash_imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  broker: text("broker").notNull(),
  filename: text("filename").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  lineCount: integer("line_count").notNull(),
  createdAt: createdAt(),
});

export const cashLines = pgTable(
  "cash_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    importId: uuid("import_id")
      .notNull()
      .references(() => cashImports.id, { onDelete: "cascade" }),
    broker: text("broker").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    description: text("description").notNull(),
    /** Signed: credits positive, debits negative. */
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    /** The bank's own id (OFX FITID) or a hash of the line: the same line twice is one line. */
    externalId: text("external_id").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("cash_lines_external_key").on(table.userId, table.broker, table.externalId),
    index("cash_lines_user_date_idx").on(table.userId, table.date),
  ],
);

/**
 * Permissions that are not the link (F6, REV05 p. 29): each one is checked
 * again every time it is used. `revoked_at` set = off; a new grant clears it.
 */
export const AUTHORIZATION_KINDS = ["assistant", "email-summary"] as const;
export const authorizations = pgTable(
  "authorizations",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: AUTHORIZATION_KINDS }).notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind] })],
);

/** The monthly report (p. 27), one row per version: a new version only when the content changes. */
export const monthlyReports = pgTable(
  "monthly_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    version: integer("version").notNull(),
    status: text("status", { enum: ["preview", "closed"] }).notNull(),
    content: jsonb("content").notNull(),
    contentHash: text("content_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("monthly_reports_version_key").on(table.userId, table.period, table.version),
    check("monthly_reports_period_format", sql`${table.period} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
);

/**
 * One delivery per report period and channel (S03): the unique key is the
 * guarantee against a second send, and it is also the provider's idempotency
 * key, so a retry after a crash between "sent" and "recorded" is harmless.
 */
export const reportDeliveries = pgTable(
  "report_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reportId: uuid("report_id")
      .notNull()
      .references(() => monthlyReports.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    channel: text("channel", { enum: ["email"] }).notNull(),
    status: text("status", { enum: ["queued", "sending", "sent", "canceled", "failed"] }).notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    providerId: text("provider_id"),
    error: text("error"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("report_deliveries_once_key").on(table.userId, table.period, table.channel)],
);

/**
 * Deletion requests and their fulfilment (p. 29), kept after the account is
 * gone. No name, e-mail or data: only an HMAC of the user id, so a repeated
 * request can be recognised, and what was kept and why.
 */
export const accountDeletions = pgTable("account_deletions", {
  id: uuid("id").primaryKey().defaultRandom(),
  subjectHash: text("subject_hash").notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  retained: jsonb("retained").notNull().default([]),
});

/**
 * The optional link between Finanças and Investimentos (F5). One row per
 * user; `disabled_at` set = off, joint calculations suspended, history kept.
 */
export const productLinks = pgTable("product_links", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  enabledAt: timestamp("enabled_at", { withTimezone: true }).notNull().defaultNow(),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
});

/** A provento the person confirmed by hand: identified as manual, with the amount received. */
export const dividendConfirmations = pgTable(
  "dividend_confirmations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("dividend_confirmations_event_key").on(table.userId, table.eventId),
    check("dividend_confirmations_amount", sql`${table.amount} >= 0`),
  ],
);


// ================================================================== financas
// Hynor Finanças: tabelas no schema Postgres `financas`, separadas das do
// módulo de investimentos (schema `public`). Mesma regra de dono e RLS.

const financas = pgSchema("financas");
// ------------------------------------------------------------------ finance

const money = (name: string) => numeric(name, { precision: 18, scale: 2 });
const owner = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

/**
 * Where money sits. The balance is never stored: it is `opening_balance` plus
 * every settled transaction since `opening_date` (`finance/balances.ts`), so a
 * corrected entry fixes the balance everywhere at once.
 */
export const accounts = financas.table("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ACCOUNT_KINDS }).notNull(),
  institution: text("institution"),
  holder: text("holder"),
  openingBalance: money("opening_balance").notNull().default("0"),
  openingDate: date("opening_date", { mode: "string" }).notNull(),
  source: text("source", { enum: SOURCES }).notNull().default("manual"),
  /** Blocked by the bank (judicial hold, pending deposit): never spendable. */
  blocked: money("blocked").notNull().default("0"),
  /** Overdraft limit. Shown, never counted as available money. */
  overdraftLimit: money("overdraft_limit").notNull().default("0"),
  inBudget: boolean("in_budget").notNull().default(true),
  inProjection: boolean("in_projection").notNull().default(true),
  inNetWorth: boolean("in_net_worth").notNull().default(true),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Two levels: a category, and subcategories pointing at it. */
export const categories = financas.table(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    name: text("name").notNull(),
    kind: text("kind", { enum: CATEGORY_KINDS }).notNull(),
    parentId: uuid("parent_id"),
    /** Essential cost of living (rent, groceries, health) vs discretionary. */
    essential: boolean("essential").notNull().default(false),
    /** Fixed (same every month) vs variable. */
    fixed: boolean("fixed").notNull().default(false),
    /** Passive income (interest, rent, dividends) vs active income (salary). */
    passive: boolean("passive").notNull().default(false),
    /** Index into the categorical palette (`--color-series-N`). */
    color: integer("color").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [index("categories_user_idx").on(table.userId)],
);

/**
 * A credit card. An additional card points at its main card through
 * `parent_id` and shares its limit.
 */
export const cards = financas.table("cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  name: text("name").notNull(),
  institution: text("institution"),
  limitAmount: money("limit_amount").notNull().default("0"),
  closingDay: integer("closing_day").notNull(),
  dueDay: integer("due_day").notNull(),
  /** Account that usually pays the invoice: used by the cash projection. */
  payAccountId: uuid("pay_account_id").references(() => accounts.id, { onDelete: "set null" }),
  parentId: uuid("parent_id"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** A file import, so the whole batch can be undone in one step. */
export const financeImports = financas.table("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  fileName: text("file_name").notNull(),
  format: text("format", { enum: IMPORT_FORMATS }).notNull(),
  rows: integer("rows").notNull(),
  createdAt: createdAt(),
});

/** Repeating commitment: salary, rent, subscription, planned contribution. */
export const recurrences = financas.table("recurrences", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  kind: text("kind", { enum: RECURRENCE_KINDS }).notNull(),
  description: text("description").notNull(),
  amount: money("amount").notNull(),
  /** The amount is a guess (power bill), not a contract (rent). */
  estimated: boolean("estimated").notNull().default(false),
  categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  cardId: uuid("card_id").references(() => cards.id, { onDelete: "set null" }),
  method: text("method", { enum: PAYMENT_METHODS }),
  frequency: text("frequency", { enum: FREQUENCIES }).notNull().default("monthly"),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }),
  subscription: boolean("subscription").notNull().default(false),
  autoDebit: boolean("auto_debit").notNull().default(false),
  /** Days before the due date to remind. Null = no reminder. */
  remindDays: integer("remind_days"),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const debts = financas.table("debts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  creditor: text("creditor").notNull(),
  kind: text("kind", { enum: DEBT_KINDS }).notNull(),
  /** Outstanding principal as of `balance_date`. */
  balance: money("balance").notNull(),
  balanceDate: date("balance_date", { mode: "string" }).notNull(),
  /** Monthly rate, percent (1.99 = 1,99% a.m.). */
  monthlyRate: numeric("monthly_rate", { precision: 9, scale: 4 }),
  /** CET per year, percent, when the contract states it. */
  cet: numeric("cet", { precision: 9, scale: 4 }),
  installment: money("installment").notNull(),
  installmentsTotal: integer("installments_total").notNull(),
  installmentsPaid: integer("installments_paid").notNull().default(0),
  dueDay: integer("due_day").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/**
 * Every movement of money, and every card purchase installment.
 *
 * `amount` is always positive; the direction comes from `kind` (and from
 * `account_id` / `to_account_id` for transfers). Card purchases carry
 * `card_id` and `invoice_month` instead of touching an account; a purchase in
 * N installments is N rows sharing `purchase_id`.
 */
export const transactions = financas.table(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    kind: text("kind", { enum: TRANSACTION_KINDS }).notNull(),
    description: text("description").notNull(),
    amount: money("amount").notNull(),
    /** Adjustments only: the sign of the correction. */
    negative: boolean("negative").notNull().default(false),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "cascade" }),
    /** Transfers only: the receiving account. */
    toAccountId: uuid("to_account_id").references(() => accounts.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").references(() => cards.id, { onDelete: "cascade" }),
    /** First day of the invoice month this row belongs to (card rows and invoice payments). */
    invoiceMonth: date("invoice_month", { mode: "string" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    payee: text("payee"),
    method: text("method", { enum: PAYMENT_METHODS }),
    /** Competence date: when the fact happened (purchase day, salary month). */
    date: date("date", { mode: "string" }).notNull(),
    /** When it is (or was) due. Pending rows sort and project by it. */
    dueDate: date("due_date", { mode: "string" }),
    status: text("status", { enum: TRANSACTION_STATUSES }).notNull().default("paid"),
    /** Settlement date: when the money actually moved. */
    settledOn: date("settled_on", { mode: "string" }),
    notes: text("notes"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    source: text("source", { enum: SOURCES }).notNull().default("manual"),
    /** Bank's id (OFX FITID) or a content hash: re-importing never duplicates. */
    externalId: text("external_id"),
    importId: uuid("import_id").references(() => financeImports.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id"),
    installment: integer("installment"),
    installments: integer("installments"),
    recurrenceId: uuid("recurrence_id").references(() => recurrences.id, { onDelete: "set null" }),
    /** Which occurrence of the recurrence this realizes. */
    occurrence: date("occurrence", { mode: "string" }),
    debtId: uuid("debt_id").references(() => debts.id, { onDelete: "set null" }),
    /** Debt payments: part of `amount` that amortized principal. The rest is interest and fees. */
    principal: money("principal"),
    goalId: uuid("goal_id"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("transactions_user_date_idx").on(table.userId, table.date),
    index("transactions_account_idx").on(table.accountId),
    index("transactions_card_invoice_idx").on(table.cardId, table.invoiceMonth),
    uniqueIndex("transactions_external_key")
      .on(table.userId, table.accountId, table.externalId)
      .where(sql`${table.externalId} is not null`),
    uniqueIndex("transactions_occurrence_key")
      .on(table.recurrenceId, table.occurrence)
      .where(sql`${table.recurrenceId} is not null`),
    check("transactions_amount_positive", sql`${table.amount} > 0`),
  ],
);

/** Monthly limit per category (null category = overall limit). */
export const budgets = financas.table(
  "budgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: owner(),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "cascade" }),
    amount: money("amount").notNull(),
    /** Unused balance carries over to the next month. */
    rollover: boolean("rollover").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("budgets_user_category_key").on(table.userId, table.categoryId),
    check("budgets_amount_positive", sql`${table.amount} > 0`),
  ],
);

export const goals = financas.table("goals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  kind: text("kind", { enum: GOAL_KINDS }).notNull().default("goal"),
  name: text("name").notNull(),
  /** Null for the emergency reserve: its target is months × essential cost. */
  target: money("target"),
  targetDate: date("target_date", { mode: "string" }),
  /** Emergency reserve only: months of essential expenses to cover. */
  months: integer("months"),
  priority: integer("priority").notNull().default(2),
  monthlyContribution: money("monthly_contribution"),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Money set aside for a goal. Signed: a withdrawal is negative. */
export const goalContributions = financas.table("goal_contributions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  date: date("date", { mode: "string" }).notNull(),
  amount: money("amount").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

/** Categorization rules: a description containing `pattern` gets `category_id`. */
export const rules = financas.table("rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: owner(),
  pattern: text("pattern").notNull(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

/** One row per user: preferences the calculations depend on. */
export const financeSettings = financas.table("finance_settings", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  /** Minimum that must stay in the accounts at all times (spending/investing capacity). */
  protectedMinimum: money("protected_minimum").notNull().default("0"),
  /** Months averaged for the cost of living. */
  costWindow: integer("cost_window").notNull().default(3),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Account = typeof accounts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Card = typeof cards.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Recurrence = typeof recurrences.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type GoalContribution = typeof goalContributions.$inferSelect;
export type Debt = typeof debts.$inferSelect;
export type Rule = typeof rules.$inferSelect;
export type FinanceSettings = typeof financeSettings.$inferSelect;

// ---------------------------------------------------------------- cloud

export { SUBSCRIPTION_PLANS } from "../billing/plans.ts";
export const SUBSCRIPTION_STATUSES = ["pending", "active", "past_due", "canceled"] as const;

/**
 * The account's subscription, one per account (`docs/investimentos/12-cloud.md`).
 * `pending` = signed up, never paid. Access follows
 * `billing/access.ts`; a lapsed subscription never deletes data.
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    plan: text("plan", { enum: SUBSCRIPTION_PLANS }).notNull().default(DEFAULT_PLAN),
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

// ----------------------------------------------------------------- workspaces

export const WORKSPACE_KINDS = ["personal", "business"] as const;
export const WORKSPACE_ROLES = ["owner", "admin", "member"] as const;

/**
 * Whose data: a person (`personal`) or a company (`business`, F9+).
 *
 * The personal space has **the same id as its user**, so every Personal table
 * keyed by `user_id` is already keyed by the personal space, and its RLS
 * policy (`user_id = hynor_tenant()`) stays as it is. Business tables carry
 * `workspace_id` and the policy `workspace_id = ANY (hynor_workspaces())`
 * (`docs/espacos.md`).
 */
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: WORKSPACE_KINDS }).notNull(),
    name: text("name").notNull(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("workspaces_owner_idx").on(table.ownerUserId),
    check("workspaces_personal_is_owner", sql`${table.kind} <> 'personal' OR ${table.id} = ${table.ownerUserId}`),
  ],
);

/** Who may open a space. A personal space has exactly its owner. */
export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: WORKSPACE_ROLES }).notNull().default("member"),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.userId] }), index("workspace_members_user_idx").on(table.userId)],
);

export type Workspace = typeof workspaces.$inferSelect;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;

// ---------------------------------------------------------------- conferência

/**
 * The conferência engine (`docs/conferencia.md`), shared by every product.
 * Keyed by workspace, not by user: Business reuses it as it is.
 */
const conferencia = pgSchema("conferencia");

const workspace = () =>
  uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id, { onDelete: "cascade" });

export const CONFERENCE_MODULES = ["financas", "investimentos"] as const;
export const SOURCE_KINDS = ["import", "manual", "open_finance"] as const;
export const ISSUE_SEVERITIES = ["blocking", "warning", "info"] as const;
export const ISSUE_STATUSES = ["open", "deferred", "resolved", "dismissed"] as const;
export const ACTORS = ["user", "hynor"] as const;

/** Where data came from and which days it covers. Never deleted while it backs a closing: withdrawn instead. */
export const conferenceSources = conferencia.table(
  "sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspace(),
    module: text("module", { enum: CONFERENCE_MODULES }).notNull(),
    /** What the source is about: `account:<uuid>`, `card:<uuid>`, `portfolio`. */
    subject: text("subject").notNull(),
    kind: text("kind", { enum: SOURCE_KINDS }).notNull(),
    label: text("label").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    /** The same file imported twice has the same fingerprint: one source, not two. */
    fingerprint: text("fingerprint").notNull(),
    /** The product record behind it: `financas.imports:<uuid>`. */
    ref: text("ref"),
    createdAt: createdAt(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("sources_fingerprint_key").on(table.workspaceId, table.module, table.fingerprint),
    index("sources_subject_idx").on(table.workspaceId, table.module, table.subject),
    check("sources_period_order", sql`${table.periodStart} <= ${table.periodEnd}`),
  ],
);

/**
 * The queue of what needs a look. `key` makes raising idempotent: a routine
 * that runs twice finds the same issue, never a second one.
 */
export const conferenceIssues = conferencia.table(
  "issues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspace(),
    module: text("module", { enum: CONFERENCE_MODULES }).notNull(),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    severity: text("severity", { enum: ISSUE_SEVERITIES }).notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    subject: text("subject"),
    /** The records side by side, as the routine saw them. */
    evidence: jsonb("evidence").notNull().default({}),
    evidenceHash: text("evidence_hash").notNull(),
    /** A `confirm`-level action waiting for the person, with its effect. */
    proposal: jsonb("proposal"),
    status: text("status", { enum: ISSUE_STATUSES }).notNull().default("open"),
    deferredUntil: date("deferred_until"),
    resolution: text("resolution"),
    resolvedBy: text("resolved_by", { enum: ACTORS }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("issues_key").on(table.workspaceId, table.key),
    index("issues_status_idx").on(table.workspaceId, table.status),
  ],
);

/** Two records that are the same thing (payment ↔ forecast, card bill ↔ bank debit). Undone, never deleted. */
export const conferenceLinks = conferencia.table(
  "links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspace(),
    module: text("module", { enum: CONFERENCE_MODULES }).notNull(),
    kind: text("kind").notNull(),
    leftRef: text("left_ref").notNull(),
    rightRef: text("right_ref").notNull(),
    origin: text("origin", { enum: ["automatic", "user"] }).notNull(),
    ruleVersion: text("rule_version").notNull(),
    note: text("note"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("links_active_key")
      .on(table.workspaceId, table.kind, table.leftRef, table.rightRef)
      .where(sql`${table.active}`),
    index("links_left_idx").on(table.workspaceId, table.leftRef),
    index("links_right_idx").on(table.workspaceId, table.rightRef),
  ],
);

/**
 * A period's result, versioned. A late file makes version n+1 with what
 * changed; the same inputs again make nothing (`input_hash`).
 */
export const conferenceClosings = conferencia.table(
  "closings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspace(),
    module: text("module", { enum: CONFERENCE_MODULES }).notNull(),
    /** `2026-12`. */
    period: text("period").notNull(),
    version: integer("version").notNull(),
    /** `closed`: every source covers the period and nothing blocking is open. Else a preview. */
    status: text("status", { enum: ["preview", "closed"] }).notNull(),
    cutoff: date("cutoff").notNull(),
    ruleVersion: text("rule_version").notNull(),
    inputHash: text("input_hash").notNull(),
    totals: jsonb("totals").notNull(),
    coverage: jsonb("coverage").notNull(),
    missing: jsonb("missing").notNull().default([]),
    changes: jsonb("changes").notNull().default([]),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("closings_version_key").on(table.workspaceId, table.module, table.period, table.version),
    check("closings_period_format", sql`${table.period} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
);

/** One row per routine and input: the same input never runs (or notifies) twice. */
export const conferenceRuns = conferencia.table(
  "runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: workspace(),
    routine: text("routine").notNull(),
    trigger: text("trigger", { enum: ["import", "schedule", "issue", "manual"] }).notNull(),
    inputHash: text("input_hash").notNull(),
    status: text("status", { enum: ["running", "done", "failed"] }).notNull().default("running"),
    result: jsonb("result"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("runs_input_key").on(table.workspaceId, table.routine, table.inputHash)],
);

/** Append-only: RLS allows reading and inserting, never changing or deleting a row. */
export const auditEvents = conferencia.table(
  "audit_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    workspaceId: workspace(),
    actor: text("actor", { enum: ACTORS }).notNull(),
    actorUserId: uuid("actor_user_id"),
    action: text("action").notNull(),
    subject: text("subject"),
    before: jsonb("before"),
    after: jsonb("after"),
    ruleVersion: text("rule_version"),
    createdAt: createdAt(),
  },
  (table) => [index("audit_events_workspace_idx").on(table.workspaceId, table.createdAt)],
);

export type ConferenceSource = typeof conferenceSources.$inferSelect;
export type ConferenceIssue = typeof conferenceIssues.$inferSelect;
export type ConferenceLink = typeof conferenceLinks.$inferSelect;
export type ConferenceClosing = typeof conferenceClosings.$inferSelect;
export type AuditEvent = typeof auditEvents.$inferSelect;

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

export const INTEREST_PRODUCTS = ["personal", "business"] as const;

/**
 * Interest from the institutional site (F7, REV05 p. 51): the Personal beta
 * list and Business pre-registration. Purpose stated on the form; nothing
 * else is done with the e-mail. One row per e-mail and product.
 */
export const interestSignups = pgTable(
  "interest_signups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name"),
    product: text("product", { enum: INTEREST_PRODUCTS }).notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("interest_signups_once_key").on(table.email, table.product)],
);
