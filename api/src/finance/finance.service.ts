/**
 * Reads and writes of the personal finance module.
 *
 * Every read loads the user's whole ledger and hands it to the pure modules
 * (`ledger`, `cards`, `projection`, `reports`, `plans`). A person's finances
 * are thousands of rows, not millions: one query per table beats a dozen
 * aggregate queries that would each re-implement the attribution rules.
 */

import { randomUUID } from "node:crypto";

import { BadRequestException, Inject, Injectable, NotFoundException, Logger, type OnModuleInit } from "@nestjs/common";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import readXlsxFile from "read-excel-file/node";

import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import {
  accounts,
  budgets,
  cards,
  categories,
  debts,
  financeSettings,
  goalContributions,
  goals,
  financeImports as imports,
  recurrences,
  rules,
  transactions,
  type Transaction,
} from "../db/schema.ts";
import { installments, invoiceMonthOf, invoices, usedLimit } from "./cards.ts";
import { addDays, addMonths, daysInMonth, diffDays, isDay, monthEnd, monthsBetween, monthStart, todayIn, type Day } from "./dates.ts";
import { DEFAULT_CATEGORIES } from "./defaults.ts";
import type { AccountKind, DebtKind, Frequency, GoalKind, PaymentMethod, RecurrenceKind, TransactionKind } from "./enums.ts";
import { matchRule, parseOfx } from "./importer.ts";
import { csvGrid, matchCategory, normalize, parseWorkbook, type Grid } from "./spreadsheet.ts";
import { templateFile } from "./template.ts";
import { balances, cashDay } from "./ledger.ts";
import { brl, cents, decimal, sum, type Cents } from "./money.ts";
import { goalProgress, simulatePrepayment, amortize, simulateSavings } from "./plans.ts";
import { capacity, events, project, type CashEvent, type Snapshot } from "./projection.ts";
import { monthlyCost, nextOccurrence, occurrences, yearlyCost } from "./recurrence.ts";
import {
  averageExpense,
  budgetStatus,
  essentialCost,
  indicators,
  monthTotals,
  rootOf,
  spendByCategory,
  type CategoryRow,
} from "./reports.ts";
import { ConferenceService } from "../conference/conference.service.ts";
import { eventKey, margin, type Margin } from "./margin.ts";
import { check } from "./checks.ts";

type Executor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

/** bigint cents → decimal strings, all the way down. Every bigint leaving here is money. */
export function serialize<T>(value: T): unknown {
  if (typeof value === "bigint") return decimal(value);
  if (Array.isArray(value)) return value.map(serialize);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, serialize(inner)]));
  }
  return value;
}

export const HORIZONS = { "7d": 7, "30d": 30, "3m": 0, "6m": 0, "12m": 0 } as const;
export type Horizon = keyof typeof HORIZONS;

export function horizonDate(today: Day, horizon: Horizon | Day): Day {
  if (isDay(horizon)) return horizon;
  switch (horizon) {
    case "7d":
      return addDays(today, 7);
    case "30d":
      return addDays(today, 30);
    case "3m":
      return addMonths(today, 3);
    case "6m":
      return addMonths(today, 6);
    default:
      return addMonths(today, 12);
  }
}

export type TransactionInput = {
  kind: TransactionKind;
  description: string;
  amount: string;
  negative?: boolean;
  accountId?: string | null;
  toAccountId?: string | null;
  cardId?: string | null;
  categoryId?: string | null;
  payee?: string | null;
  method?: PaymentMethod | null;
  date: Day;
  dueDate?: Day | null;
  status: "paid" | "pending";
  settledOn?: Day | null;
  notes?: string | null;
  tags?: string[];
  installments?: number;
  principal?: string | null;
  debtId?: string | null;
  invoiceMonth?: Day | null;
};

const FORECAST_LINK = "forecast-payment";
const txRef = (id: string) => `financas.transactions:${id}`;
const occurrenceRef = (recurrenceId: string, occurrence: Day) => `financas.recurrences:${recurrenceId}@${occurrence}`;

@Injectable()
export class FinanceService implements OnModuleInit {
  private readonly logger = new Logger("Finanças");
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
  ) {}

  /** Undoing a forecast ↔ payment link gives the occurrence back to the forecast. */
  onModuleInit(): void {
    this.conference.onUndo(FORECAST_LINK, async (tx, link) => {
      const id = link.leftRef.slice("financas.transactions:".length);
      await tx.update(transactions).set({ recurrenceId: null, occurrence: null, updatedAt: new Date() }).where(eq(transactions.id, id));
    });
  }

  today(): Day {
    return todayIn(this.config.APP_TIMEZONE);
  }

  // ----------------------------------------------------------------- loading

  private async load(userId: string, executor: Executor = this.db) {
    const [accountRows, cardRows, categoryRows, rows, recurrenceRows, debtRows, budgetRows, goalRows, contributionRows, settings] =
      await Promise.all([
        executor.select().from(accounts).where(eq(accounts.userId, userId)).orderBy(asc(accounts.createdAt)),
        executor.select().from(cards).where(eq(cards.userId, userId)).orderBy(asc(cards.createdAt)),
        executor.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.name)),
        executor.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(desc(transactions.date), desc(transactions.createdAt)),
        executor.select().from(recurrences).where(eq(recurrences.userId, userId)).orderBy(asc(recurrences.description)),
        executor.select().from(debts).where(eq(debts.userId, userId)).orderBy(asc(debts.createdAt)),
        executor.select().from(budgets).where(eq(budgets.userId, userId)),
        executor.select().from(goals).where(eq(goals.userId, userId)).orderBy(asc(goals.priority), asc(goals.createdAt)),
        executor.select().from(goalContributions).where(eq(goalContributions.userId, userId)).orderBy(desc(goalContributions.date)),
        executor.select().from(financeSettings).where(eq(financeSettings.userId, userId)),
      ]);
    const today = this.today();
    const categoryMap = new Map<string, CategoryRow>(categoryRows.map((c) => [c.id, c]));
    const snapshot: Snapshot = {
      today,
      accounts: accountRows,
      cards: cardRows,
      rows,
      recurrences: recurrenceRows.filter((r) => !r.canceledAt),
      debts: debtRows,
    };
    return {
      today,
      accountRows,
      cardRows,
      categoryRows,
      categoryMap,
      rows,
      recurrenceRows,
      debtRows,
      budgetRows,
      goalRows,
      contributionRows,
      settings: settings[0] ?? { protectedMinimum: "0", costWindow: 3 },
      snapshot,
    };
  }

  private async ensureCategories(userId: string): Promise<void> {
    const [{ count } = { count: 0 }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(categories)
      .where(eq(categories.userId, userId));
    if (count > 0) return;
    await this.db.transaction(async (tx) => {
      let color = 0;
      for (const seed of DEFAULT_CATEGORIES) {
        const [parent] = await tx
          .insert(categories)
          .values({
            userId,
            name: seed.name,
            kind: seed.kind,
            essential: seed.essential ?? false,
            fixed: seed.fixed ?? false,
            passive: seed.passive ?? false,
            color: color++ % 8,
          })
          .returning({ id: categories.id, color: categories.color });
        if (seed.children?.length) {
          await tx.insert(categories).values(
            seed.children.map((name) => ({
              userId,
              name,
              kind: seed.kind,
              parentId: parent!.id,
              essential: seed.essential ?? false,
              fixed: seed.fixed ?? false,
              passive: seed.passive ?? false,
              color: parent!.color,
            })),
          );
        }
      }
    });
  }

  // --------------------------------------------------------------- overview

  async overview(userId: string) {
    await this.ensureCategories(userId);
    const data = await this.load(userId);
    const { today, snapshot } = data;
    const month = monthStart(today);
    const horizon = monthEnd(addMonths(today, 1));
    const protectedMinimum = cents(data.settings.protectedMinimum);
    const withIncome = capacity(snapshot, horizon, protectedMinimum, true);
    const withoutIncome = capacity(snapshot, horizon, protectedMinimum, false);
    const totals = monthTotals(data.rows, data.categoryMap, month);
    const previous = monthTotals(data.rows, data.categoryMap, addMonths(month, -1));
    const budget = budgetStatus(data.budgetRows, data.rows, data.categoryMap, month, today);
    const projection = project(snapshot, addDays(today, 30), { includeIncome: true });
    const spend = spendByCategory(data.rows, data.categoryMap, month);
    const discretionary = this.discretionaryRemaining(data, budget);
    const daysLeft = diffDays(today, monthEnd(today)) + 1;

    return serialize({
      today,
      month,
      available: withIncome.availableToday,
      income: totals.income,
      expense: totals.expense,
      result: totals.income - totals.expense,
      previous: { income: previous.income, expense: previous.expense },
      capacity: { withIncome, withoutIncome },
      spending: {
        // Free to spend and free to invest share one base (spec, section 11).
        free: discretionary === null ? withoutIncome.capacity : (discretionary < withoutIncome.capacity ? (discretionary > 0n ? discretionary : 0n) : withoutIncome.capacity),
        budgetRemaining: discretionary,
        dailyAllowance:
          discretionary === null ? null : discretionary > 0n ? discretionary / BigInt(daysLeft) : 0n,
        daysLeft,
      },
      projection: { points: projection.points, lowest: projection.lowest, shortfall: projection.shortfall, end: projection.end },
      upcoming: this.describeEvents(data, events(snapshot, addDays(today, 30))).slice(0, 8),
      categories: [...spend.values()]
        .map((entry) => ({ ...entry, total: entry.spent + entry.pending, ...this.categoryLabel(data.categoryMap, entry.categoryId) }))
        .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : 0)),
      budgets: budget.map((status) => ({ ...status, ...this.categoryLabel(data.categoryMap, status.categoryId) })),
      recent: data.rows.slice(0, 8).map((row) => this.describeTransaction(data, row)),
      alerts: this.alerts(data, budget, projection.shortfall),
      empty: data.accountRows.length === 0,
    });
  }

  private discretionaryRemaining(data: Awaited<ReturnType<FinanceService["load"]>>, budget: ReturnType<typeof budgetStatus>): Cents | null {
    const discretionary = budget.filter((status) => {
      if (status.categoryId === null) return false;
      const category = data.categoryMap.get(status.categoryId);
      return category && !category.essential;
    });
    if (discretionary.length === 0) return null;
    return sum(discretionary.map((status) => status.remaining));
  }

  private categoryLabel(map: Map<string, CategoryRow>, id: string | null) {
    const category = id ? map.get(id) : undefined;
    const parent = category?.parentId ? map.get(category.parentId) : undefined;
    return {
      categoryName: category ? (parent ? `${parent.name} › ${category.name}` : category.name) : "Sem categoria",
      color: category?.color ?? 7,
    };
  }

  private describeTransaction(data: Awaited<ReturnType<FinanceService["load"]>>, row: Transaction) {
    const account = data.accountRows.find((a) => a.id === row.accountId);
    const to = data.accountRows.find((a) => a.id === row.toAccountId);
    const card = data.cardRows.find((c) => c.id === row.cardId);
    return {
      ...row,
      ...this.categoryLabel(data.categoryMap, row.categoryId),
      accountName: account?.name ?? null,
      toAccountName: to?.name ?? null,
      cardName: card?.name ?? null,
    };
  }

  private describeEvents(data: Awaited<ReturnType<FinanceService["load"]>>, list: CashEvent[]) {
    return list.map((event) => {
      let label = event.label;
      if (event.kind === "pending") {
        const row = data.rows.find((r) => r.id === event.refId);
        label = row?.description ?? label;
      } else if (event.kind === "invoice") label = `Fatura ${event.label}`;
      else if (event.kind === "debt") label = `Parcela ${event.label}`;
      const account = data.accountRows.find((a) => a.id === event.accountId);
      return { ...event, label, accountName: account?.name ?? null, overdue: event.originalDate < data.today };
    });
  }

  private alerts(data: Awaited<ReturnType<FinanceService["load"]>>, budget: ReturnType<typeof budgetStatus>, shortfall: Day | null) {
    const out: { id: string; level: "danger" | "warning" | "info"; title: string; detail: string; href: string }[] = [];
    if (shortfall) {
      out.push({
        id: `shortfall:${shortfall}`,
        level: "danger",
        title: "Risco de saldo negativo",
        detail: `Pelos compromissos previstos, o saldo total fica negativo em ${br(shortfall)}.`,
        href: "/agenda",
      });
    }
    const projection = project(data.snapshot, addDays(data.today, 30), { includeIncome: true });
    for (const item of projection.accountShortfalls) {
      const account = data.accountRows.find((a) => a.id === item.accountId);
      out.push({
        id: `account-shortfall:${item.accountId}:${item.date}`,
        level: "warning",
        title: `Transferência necessária para ${account?.name ?? "uma conta"}`,
        detail: `O saldo total cobre os pagamentos, mas esta conta fica negativa em ${br(item.date)}.`,
        href: "/agenda",
      });
    }
    for (const status of budget) {
      if (!status.atRisk) continue;
      const { categoryName } = this.categoryLabel(data.categoryMap, status.categoryId);
      const over = status.remaining < 0n;
      out.push({
        id: `budget:${status.budgetId}:${monthStart(data.today)}:${over ? "over" : "risk"}`,
        level: over ? "danger" : "warning",
        title: over ? `Orçamento de ${categoryName} excedido` : `Orçamento de ${categoryName} em risco`,
        detail: over
          ? `Gasto de R$ ${brl(status.spent + status.pending)} para um limite de R$ ${brl(status.planned + status.carried)}.`
          : `No ritmo atual, o mês fecha em R$ ${brl(status.forecast)} para um limite de R$ ${brl(status.planned + status.carried)}.`,
        href: "/planejamento",
      });
    }
    for (const event of events(data.snapshot, addDays(data.today, 3))) {
      if (event.cents >= 0n) continue;
      const overdue = event.originalDate < data.today;
      const [described] = this.describeEvents(data, [event]);
      out.push({
        id: `due:${event.kind}:${event.refId}:${event.originalDate}`,
        level: overdue ? "danger" : "info",
        title: overdue ? `${described!.label} vencido` : `${described!.label} vence em breve`,
        detail: `R$ ${brl(-event.cents)} · ${overdue ? "venceu" : "vence"} em ${br(event.originalDate)}.`,
        href: "/agenda",
      });
    }
    return out;
  }

  // ------------------------------------------------------------ conferência

  /** Accounts that enter the projection: the perimeter of every conferência in Finanças. */
  private scope(data: Awaited<ReturnType<FinanceService["load"]>>) {
    return data.accountRows
      .filter((a) => a.inProjection && !a.archivedAt)
      .map((a) => ({ subject: `account:${a.id}`, label: a.name, accountId: a.id }));
  }

  /** Per account, up to which day this month the statements back the balance. */
  async coverage(userId: string) {
    const data = await this.load(userId);
    const range = { start: monthStart(data.today), end: data.today };
    return this.conference.coverage(userId, "financas", range, this.scope(data));
  }

  /**
   * The margin (`margin.ts`): with the person's floor, the late income left
   * out, and the coverage it rests on. A scenario changes only the answer.
   */
  async margin(userId: string, input: { horizon?: Horizon | Day; scenario?: MarginScenarioInput } = {}) {
    const data = await this.load(userId);
    const horizon = horizonDate(data.today, input.horizon ?? monthEnd(addMonths(data.today, 1)));
    const periods = await this.conference.sourcePeriods(userId, "financas");
    const isCovered = (accountId: string, day: Day) =>
      (periods.get(`account:${accountId}`) ?? []).some((p) => p.start <= day && day <= p.end);
    const floor = cents(data.settings.protectedMinimum);
    const base = margin(data.snapshot, { horizon, floor, isCovered });
    const scope = this.scope(data);
    const coverage = await this.conference.coverage(userId, "financas", { start: monthStart(data.today), end: data.today }, scope);
    const describe = (result: Margin) => ({
      ...result,
      excluded: result.excluded.map((item) => {
        const event = events(data.snapshot, horizon).find((e) => eventKey(e) === item.key);
        const [described] = event ? this.describeEvents(data, [event]) : [];
        return { ...item, label: described?.label ?? item.label, accountName: described?.accountName ?? null };
      }),
    });
    const scenario = input.scenario;
    const simulated = scenario
      ? margin(data.snapshot, {
          horizon,
          floor,
          isCovered,
          scenario: {
            exclude: scenario.exclude,
            include: scenario.include,
            floor: scenario.floor === undefined ? undefined : cents(scenario.floor),
            extra: (scenario.extra ?? []).map((item, index) => ({
              date: item.date < data.today ? data.today : item.date,
              originalDate: item.date,
              accountId: item.accountId ?? null,
              cents: cents(item.amount) * (item.negative ? -1n : 1n),
              label: item.label || "Simulação",
              kind: "pending" as const,
              flow: item.negative ? ("expense" as const) : ("income" as const),
              confirmed: false,
              refId: `simulacao-${index}`,
            })),
          },
        })
      : null;
    return serialize({
      base: describe(base),
      scenario: simulated ? describe(simulated) : null,
      coverage,
      upcoming: this.describeEvents(data, events(data.snapshot, horizon)).map((e) => ({ ...e, key: eventKey(e) })),
    });
  }

  /** Accumulation simulation (REV05 P02): a calculation only, nothing is saved. */
  simulateSavings(input: { initial: string; monthly: string; months: number; monthlyRate?: string | null }) {
    return serialize(simulateSavings(cents(input.initial), cents(input.monthly), input.months, input.monthlyRate ?? null));
  }

  /**
   * The Finanças conferência (`checks.ts`): links what is unambiguous, keeps
   * the queue of issues in step, turns recurring patterns into proposals and
   * closes the months. Once per input (`runOnce`): the same data again does
   * nothing and notifies nobody.
   */
  async conferir(userId: string, trigger: "import" | "manual" = "manual") {
    const data = await this.load(userId);
    const scope = this.scope(data);
    const periods = await this.conference.sourcePeriods(userId, "financas");
    const byAccount = new Map(scope.map((s) => [s.accountId, periods.get(s.subject) ?? []]));
    const undone = await this.conference.links(userId, { module: "financas", active: false });
    const refused = new Set(
      undone
        .filter((link) => link.kind === FORECAST_LINK && link.origin === "automatic")
        .map((link) => `${link.rightRef.slice("financas.recurrences:".length)}|${link.leftRef.slice("financas.transactions:".length)}`),
    );
    const suggestions = await this.suggestions(userId);
    const input = {
      today: data.today,
      scope: scope.map((s) => s.accountId),
      periods: [...byAccount.entries()],
      rows: data.rows.map((r) => [r.id, r.amount, r.status, r.date, r.recurrenceId, r.occurrence, r.accountId, r.cardId, r.kind]),
      recurrences: data.recurrenceRows.map((r) => [r.id, r.amount, r.startDate, r.endDate, r.canceledAt, r.accountId]),
      refused: [...refused].sort(),
      suggestions: suggestions.map((s) => [s.key, s.amount, s.months, s.frequency]),
    };
    const { result } = await this.conference.runOnce(userId, "financas.conferir", trigger, input, async () => {
      const found = check({
        today: data.today,
        accounts: scope,
        periods: byAccount,
        due: events(data.snapshot, data.today),
        rows: data.rows,
        recurrences: data.snapshot.recurrences,
        refused,
      });
      return this.db.transaction(async (tx) => {
        let linked = 0;
        for (const link of found.links) {
          const updated = await tx
            .update(transactions)
            .set({ recurrenceId: link.recurrenceId, occurrence: link.occurrence, updatedAt: new Date() })
            .where(and(eq(transactions.id, link.transactionId), eq(transactions.userId, userId), isNull(transactions.recurrenceId)))
            .returning({ id: transactions.id });
          if (updated.length === 0) continue;
          await this.conference.link(
            userId,
            { module: "financas", kind: FORECAST_LINK, leftRef: txRef(link.transactionId), rightRef: occurrenceRef(link.recurrenceId, link.occurrence) },
            { actor: "hynor" },
            tx,
          );
          linked += 1;
        }
        let opened = 0;
        let resolved = 0;
        for (const [prefix, issues] of Object.entries(found.issues)) {
          const sync = await this.conference.syncIssues(userId, prefix, issues, tx);
          opened += sync.opened;
          resolved += sync.resolved;
        }
        const proposals = suggestions.map((s) => ({
          module: "financas" as const,
          key: `financas:sugestao:${s.key}`,
          kind: "recurrence-suggestion",
          severity: "info" as const,
          title: `${s.description} parece ${s.frequency === "yearly" ? "anual" : s.frequency === "weekly" ? "semanal" : "mensal"}`,
          detail: `Visto em ${s.months} ${s.frequency === "yearly" ? "anos" : "meses"}, último de R$ ${brl(cents(s.amount))}. Quer prever os próximos?`,
          subject: s.accountId ? `account:${s.accountId}` : s.cardId ? `card:${s.cardId}` : null,
          evidence: { amount: s.amount, months: s.months, frequency: s.frequency },
          proposal: {
            action: "accept-recurrence" as const,
            effect: {
              kind: s.kind,
              description: s.description,
              amount: s.amount,
              frequency: s.frequency,
              startDate: s.startDate,
              categoryId: s.categoryId,
              accountId: s.accountId,
              cardId: s.cardId,
            },
          },
        }));
        const sync = await this.conference.syncIssues(userId, "financas:sugestao:", proposals, tx);
        opened += sync.opened;
        resolved += sync.resolved;
        return { linked, opened, resolved };
      });
    });
    await this.closeMonths(userId);
    return result;
  }

  /**
   * After an import (or its undo): run the conferência. A failure here never
   * undoes the import — the next look at the conferência runs it again.
   */
  async afterImport(userId: string): Promise<void> {
    try {
      await this.conferir(userId, "import");
    } catch (error) {
      this.logger.warn(`Conferência depois da importação falhou: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** The previous month closes (or stays a preview); the current one is always a preview. */
  async closeMonths(userId: string) {
    const data = await this.load(userId);
    const scope = this.scope(data).map(({ subject, label }) => ({ subject, label }));
    const out = [];
    for (const month of [addMonths(monthStart(data.today), -1), monthStart(data.today)]) {
      const totals = monthTotals(data.rows, data.categoryMap, month);
      const inMonth = data.rows.filter((r) => monthStart(r.date) === month || (r.invoiceMonth && monthStart(r.invoiceMonth) === month));
      if (inMonth.length === 0) continue;
      const current = month === monthStart(data.today);
      const { closing } = await this.conference.close(userId, {
        module: "financas",
        period: month.slice(0, 7),
        totals: {
          receitas: decimal(totals.income),
          despesas: decimal(totals.expense),
          resultado: decimal(totals.income - totals.expense),
          aportes: decimal(totals.investedOut),
          resgates: decimal(totals.redeemed),
          pendentes: decimal(totals.pendingExpense),
        },
        inputs: inMonth.map((r) => [r.id, r.amount, r.status, r.date, r.kind, r.categoryId]).sort(),
        // The month still running is never complete: its expected scope makes it a preview.
        expected: current ? [...scope, { subject: "periodo:em-andamento", label: "Mês em andamento" }] : scope,
      });
      out.push(closing);
    }
    return out;
  }

  /** What the conferência page shows: the queue, the coverage and the closings. */
  async conferencia(userId: string) {
    const summary = await this.conferir(userId, "manual");
    // After the routine: the margin already sees what it linked.
    const [issues, closings, links, margin] = await Promise.all([
      this.conference.issues(userId, { module: "financas" }),
      this.conference.closings(userId, { module: "financas" }),
      this.conference.links(userId, { module: "financas", active: true }),
      this.margin(userId),
    ]);
    const data = await this.load(userId);
    const rowById = new Map(data.rows.map((r) => [r.id, r]));
    const recurrenceName = new Map(data.recurrenceRows.map((r) => [r.id, r.description]));
    const described = links.slice(0, 50).map((link) => {
      if (link.kind !== FORECAST_LINK) return { ...link, title: null };
      const row = rowById.get(link.leftRef.slice("financas.transactions:".length));
      const [recurrenceId, occurrence] = link.rightRef.slice("financas.recurrences:".length).split("@");
      const name = recurrenceName.get(recurrenceId!) ?? "Previsão";
      return {
        ...link,
        title: row ? `${name} de ${br(occurrence!).slice(0, 5)} ↔ ${row.description}, R$ ${brl(cents(row.amount))} em ${br(row.date).slice(0, 5)}` : name,
      };
    });
    return serialize({ summary, issues, closings: closings.slice(0, 24), links: described, ...(margin as object) });
  }

  /**
   * The person links a forecast to a payment (the confirmation of
   * `choose-between-similar`). Resolves the issue that asked for it.
   */
  async linkForecast(userId: string, input: { recurrenceId: string; occurrence: Day; transactionId: string; issueId?: string | null }) {
    return this.db.transaction(async (tx) => {
      const [rec] = await tx.select().from(recurrences).where(and(eq(recurrences.id, input.recurrenceId), eq(recurrences.userId, userId)));
      if (!rec) throw new NotFoundException("Previsão não encontrada.");
      const updated = await tx
        .update(transactions)
        .set({ recurrenceId: input.recurrenceId, occurrence: input.occurrence, updatedAt: new Date() })
        .where(and(eq(transactions.id, input.transactionId), eq(transactions.userId, userId), isNull(transactions.recurrenceId)))
        .returning({ id: transactions.id });
      if (updated.length === 0) throw new NotFoundException("Lançamento não encontrado ou já vinculado.");
      const link = await this.conference.link(
        userId,
        { module: "financas", kind: FORECAST_LINK, leftRef: txRef(input.transactionId), rightRef: occurrenceRef(input.recurrenceId, input.occurrence) },
        { actor: "user", userId },
        tx,
      );
      return serialize(link);
    }).then(async (link) => {
      if (input.issueId) await this.conference.decide(userId, input.issueId, { action: "resolve" }, { actor: "user", userId }, "Vinculado.");
      return link;
    });
  }

  /** Accepts an issue's proposal: a suggested recurrence becomes a forecast; a candidate becomes the link. */
  async acceptProposal(userId: string, issueId: string, input: { transactionId?: string | null }) {
    const [issue] = (await this.conference.issues(userId, { module: "financas", status: "all" })).filter((i) => i.id === issueId);
    if (!issue?.proposal) throw new NotFoundException("Esta pendência não tem proposta.");
    const proposal = issue.proposal as { action: string; effect: Record<string, unknown> };
    if (proposal.action === "accept-recurrence") {
      const effect = proposal.effect as unknown as RecurrenceInput;
      const created = await this.createRecurrence(userId, effect);
      await this.conference.decide(userId, issue.id, { action: "resolve" }, { actor: "user", userId }, "Previsão criada.");
      return created;
    }
    if (proposal.action === "choose-between-similar") {
      const effect = proposal.effect as { recurrenceId: string; occurrence: Day; candidates: string[] };
      const transactionId = input.transactionId ?? (effect.candidates.length === 1 ? effect.candidates[0] : null);
      if (!transactionId || !effect.candidates.includes(transactionId)) throw new BadRequestException("Escolha um dos lançamentos sugeridos.");
      return this.linkForecast(userId, { recurrenceId: effect.recurrenceId, occurrence: effect.occurrence, transactionId, issueId: issue.id });
    }
    throw new BadRequestException("Proposta desconhecida.");
  }

  // ---------------------------------------------------------------- accounts

  async accounts(userId: string) {
    const data = await this.load(userId);
    const bal = balances(data.accountRows, data.rows, data.today);
    return serialize(
      data.accountRows.map((account) => {
        const balance = bal.get(account.id) ?? 0n;
        const last = data.rows.find((r) => r.accountId === account.id || r.toAccountId === account.id);
        return {
          ...account,
          balance,
          available: balance - cents(account.blocked),
          lastActivity: last ? cashDay(last) : null,
          lastUpdate: last ? last.updatedAt : account.createdAt,
        };
      }),
    );
  }

  async createAccount(userId: string, input: AccountInput) {
    const [row] = await this.db.insert(accounts).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async updateAccount(userId: string, id: string, input: Partial<AccountInput> & { archived?: boolean }) {
    const { archived, ...rest } = input;
    const values: Partial<typeof accounts.$inferInsert> = { ...rest };
    if (archived !== undefined) values.archivedAt = archived ? new Date() : null;
    const [row] = await this.db.update(accounts).set(values).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).returning();
    if (!row) throw new NotFoundException("Conta não encontrada.");
    return serialize(row);
  }

  async deleteAccount(userId: string, id: string) {
    const [used] = await this.db.select({ id: transactions.id }).from(transactions).where(and(eq(transactions.userId, userId), eq(transactions.accountId, id))).limit(1);
    if (used) throw new BadRequestException("A conta tem lançamentos. Arquive em vez de excluir, para não perder o histórico.");
    await this.db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
    return { ok: true };
  }

  /** Bank says `reported`; the ledger says otherwise: record the difference with a reason. */
  async reconcile(userId: string, id: string, input: { reported: string; date: Day; reason: string }) {
    const data = await this.load(userId);
    const account = data.accountRows.find((a) => a.id === id);
    if (!account) throw new NotFoundException("Conta não encontrada.");
    const calculated = balances([account], data.rows, input.date).get(id) ?? 0n;
    const diff = cents(input.reported) - calculated;
    if (diff === 0n) return serialize({ calculated, reported: cents(input.reported), adjustment: 0n });
    await this.db.insert(transactions).values({
      userId,
      kind: "adjustment",
      description: `Ajuste de conciliação: ${input.reason}`,
      amount: decimal(diff < 0n ? -diff : diff),
      negative: diff < 0n,
      accountId: id,
      date: input.date,
      settledOn: input.date,
      status: "paid",
      notes: input.reason,
    });
    return serialize({ calculated, reported: cents(input.reported), adjustment: diff });
  }

  // ------------------------------------------------------------------- cards

  async cards(userId: string) {
    const data = await this.load(userId);
    return serialize(
      data.cardRows.map((card) => {
        const list = invoices(card, data.rows, data.today);
        const parent = card.parentId ? data.cardRows.find((c) => c.id === card.parentId) : undefined;
        const shared = parent ?? card;
        const family = data.cardRows.filter((c) => c.id === shared.id || c.parentId === shared.id);
        const used = sum(family.map((c) => usedLimit(c, data.rows, data.today)));
        const limit = cents(shared.limitAmount);
        const current = invoiceMonthOf(card, data.today);
        return {
          ...card,
          parentName: parent?.name ?? null,
          used,
          available: limit - used,
          limit,
          currentMonth: current,
          invoices: list.filter((i) => i.month >= addMonths(current, -6)).slice(0, 14),
          payAccountName: data.accountRows.find((a) => a.id === card.payAccountId)?.name ?? null,
        };
      }),
    );
  }

  async createCard(userId: string, input: CardInput) {
    const [row] = await this.db.insert(cards).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async updateCard(userId: string, id: string, input: Partial<CardInput> & { archived?: boolean }) {
    const { archived, ...rest } = input;
    const values: Partial<typeof cards.$inferInsert> = { ...rest };
    if (archived !== undefined) values.archivedAt = archived ? new Date() : null;
    const [row] = await this.db.update(cards).set(values).where(and(eq(cards.id, id), eq(cards.userId, userId))).returning();
    if (!row) throw new NotFoundException("Cartão não encontrado.");
    return serialize(row);
  }

  async payInvoice(userId: string, cardId: string, input: { month: Day; amount: string; accountId: string; date: Day }) {
    const [card] = await this.db.select().from(cards).where(and(eq(cards.id, cardId), eq(cards.userId, userId)));
    if (!card) throw new NotFoundException("Cartão não encontrado.");
    const [row] = await this.db
      .insert(transactions)
      .values({
        userId,
        kind: "invoice_payment",
        description: `Pagamento da fatura ${card.name}`,
        amount: input.amount,
        accountId: input.accountId,
        cardId,
        invoiceMonth: monthStart(input.month),
        date: input.date,
        settledOn: input.date,
        status: "paid",
        method: "boleto",
      })
      .returning();
    return serialize(row);
  }

  // -------------------------------------------------------------- categories

  async categories(userId: string) {
    await this.ensureCategories(userId);
    const rows = await this.db.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.name));
    return serialize(rows);
  }

  async createCategory(userId: string, input: CategoryInput) {
    if (input.parentId) {
      const [parent] = await this.db.select().from(categories).where(and(eq(categories.id, input.parentId), eq(categories.userId, userId)));
      if (!parent || parent.parentId) throw new BadRequestException("A categoria-mãe precisa ser uma categoria principal.");
    }
    const [row] = await this.db.insert(categories).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async updateCategory(userId: string, id: string, input: Partial<CategoryInput> & { archived?: boolean }) {
    const { archived, ...rest } = input;
    const values: Partial<typeof categories.$inferInsert> = { ...rest };
    if (archived !== undefined) values.archivedAt = archived ? new Date() : null;
    const [row] = await this.db.update(categories).set(values).where(and(eq(categories.id, id), eq(categories.userId, userId))).returning();
    if (!row) throw new NotFoundException("Categoria não encontrada.");
    return serialize(row);
  }

  // ------------------------------------------------------------ transactions

  async transactions(userId: string, filter: TransactionFilter) {
    const data = await this.load(userId);
    const needle = filter.q?.trim().toLowerCase();
    const list = data.rows.filter((row) => {
      if (filter.from && row.date < filter.from) return false;
      if (filter.to && row.date > filter.to) return false;
      if (filter.accountId && row.accountId !== filter.accountId && row.toAccountId !== filter.accountId) return false;
      if (filter.cardId && row.cardId !== filter.cardId) return false;
      if (filter.categoryId && row.categoryId !== filter.categoryId && rootOf(data.categoryMap, row.categoryId) !== filter.categoryId) return false;
      if (filter.kind && row.kind !== filter.kind) return false;
      if (filter.status && row.status !== filter.status) return false;
      if (filter.source && row.source !== filter.source) return false;
      if (filter.invoiceMonth && row.invoiceMonth !== filter.invoiceMonth) return false;
      if (needle && !`${row.description} ${row.payee ?? ""} ${row.notes ?? ""} ${row.tags.join(" ")}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    return serialize(list.slice(0, filter.limit ?? 500).map((row) => this.describeTransaction(data, row)));
  }

  async createTransaction(userId: string, input: TransactionInput) {
    const values = this.normalizeTransaction(input);
    if (input.cardId && input.kind === "expense") {
      const [card] = await this.db.select().from(cards).where(and(eq(cards.id, input.cardId), eq(cards.userId, userId)));
      if (!card) throw new NotFoundException("Cartão não encontrado.");
      const count = Math.max(1, input.installments ?? 1);
      const purchaseId = randomUUID();
      const parts = installments(card, input.date, cents(input.amount), count);
      const rows = await this.db
        .insert(transactions)
        .values(
          parts.map((part) => ({
            ...values,
            userId,
            accountId: null,
            amount: decimal(part.amount),
            invoiceMonth: input.invoiceMonth && count === 1 ? monthStart(input.invoiceMonth) : part.invoiceMonth,
            purchaseId: count > 1 ? purchaseId : null,
            installment: count > 1 ? part.installment : null,
            installments: count > 1 ? count : null,
            // A card purchase is settled by the invoice, not by itself.
            status: "paid" as const,
            settledOn: null,
          })),
        )
        .returning();
      return serialize(rows);
    }
    const [row] = await this.db.insert(transactions).values({ ...values, userId }).returning();
    if (row?.debtId && row.kind === "debt_payment") await this.applyDebtPayment(userId, row.debtId, row.principal);
    return serialize([row]);
  }

  private normalizeTransaction(input: TransactionInput) {
    if (input.kind === "transfer") {
      if (!input.accountId || !input.toAccountId) throw new BadRequestException("Escolha a conta de origem e a de destino.");
      if (input.accountId === input.toAccountId) throw new BadRequestException("Origem e destino precisam ser contas diferentes.");
    } else if (input.kind !== "expense" || !input.cardId) {
      if (!input.accountId) throw new BadRequestException("Escolha a conta.");
    }
    if (input.principal && cents(input.principal) > cents(input.amount)) {
      throw new BadRequestException("A amortização não pode passar do valor pago.");
    }
    return {
      kind: input.kind,
      description: input.description,
      amount: input.amount,
      negative: input.negative ?? false,
      accountId: input.cardId && input.kind === "expense" ? null : (input.accountId ?? null),
      toAccountId: input.kind === "transfer" ? (input.toAccountId ?? null) : null,
      cardId: input.cardId ?? null,
      categoryId: ["income", "expense", "debt_payment"].includes(input.kind) ? (input.categoryId ?? null) : null,
      payee: input.payee ?? null,
      method: input.cardId ? ("credit" as const) : (input.method ?? null),
      date: input.date,
      dueDate: input.dueDate ?? null,
      status: input.status,
      settledOn: input.status === "paid" ? (input.settledOn ?? input.date) : null,
      notes: input.notes ?? null,
      tags: input.tags ?? [],
      principal: input.kind === "debt_payment" ? (input.principal ?? null) : null,
      debtId: input.kind === "debt_payment" ? (input.debtId ?? null) : null,
      invoiceMonth: input.kind === "invoice_payment" && input.invoiceMonth ? monthStart(input.invoiceMonth) : null,
    };
  }

  /**
   * Edits keep what the user added (category, notes, tags) unless the edit
   * changes it. Card installments: amount and card stay as split; the rest
   * applies to every installment of the purchase when `all` is set.
   */
  async updateTransaction(userId: string, id: string, input: Partial<TransactionInput>, all: boolean) {
    const [current] = await this.db.select().from(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
    if (!current) throw new NotFoundException("Lançamento não encontrado.");
    const merged = { ...current, ...input } as TransactionInput & Transaction;
    const normalized = this.normalizeTransaction({
      ...merged,
      tags: merged.tags ?? [],
      settledOn: input.status === "paid" && current.status === "pending" && !input.settledOn ? (input.date ?? this.today()) : merged.settledOn,
    });
    const values: Partial<typeof transactions.$inferInsert> = { ...normalized, updatedAt: new Date() };
    if (current.cardId && current.kind === "expense") {
      delete values.status;
      delete values.settledOn;
      if (current.purchaseId && all) {
        delete values.amount;
        delete values.date;
        delete values.invoiceMonth;
        await this.db.update(transactions).set(values).where(and(eq(transactions.purchaseId, current.purchaseId), eq(transactions.userId, userId)));
        return { ok: true };
      }
      values.invoiceMonth = input.invoiceMonth ? monthStart(input.invoiceMonth) : current.invoiceMonth;
    }
    const [row] = await this.db.update(transactions).set(values).where(eq(transactions.id, id)).returning();
    return serialize(row);
  }

  async deleteTransaction(userId: string, id: string, all: boolean) {
    const [current] = await this.db.select().from(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
    if (!current) throw new NotFoundException("Lançamento não encontrado.");
    if (all && current.purchaseId) {
      await this.db.delete(transactions).where(and(eq(transactions.purchaseId, current.purchaseId), eq(transactions.userId, userId)));
    } else {
      await this.db.delete(transactions).where(eq(transactions.id, id));
    }
    return { ok: true };
  }

  async bulk(userId: string, input: { ids: string[]; categoryId?: string | null; status?: "paid"; remove?: boolean }) {
    const scope = and(eq(transactions.userId, userId), inArray(transactions.id, input.ids));
    if (input.remove) {
      await this.db.delete(transactions).where(scope);
      return { ok: true, count: input.ids.length };
    }
    const values: Partial<typeof transactions.$inferInsert> = { updatedAt: new Date() };
    if (input.categoryId !== undefined) values.categoryId = input.categoryId;
    if (input.status === "paid") {
      values.status = "paid";
      values.settledOn = sql`coalesce(${transactions.settledOn}, ${transactions.dueDate}, ${transactions.date})` as unknown as string;
    }
    await this.db.update(transactions).set(values).where(scope);
    return { ok: true, count: input.ids.length };
  }

  async exportCsv(userId: string, filter: TransactionFilter) {
    const list = (await this.transactions(userId, { ...filter, limit: 100_000 })) as ReturnType<FinanceService["describeTransaction"]>[];
    const header = ["data", "descricao", "tipo", "valor", "conta", "cartao", "categoria", "situacao", "vencimento", "liquidacao", "fatura", "parcela", "favorecido", "forma", "etiquetas", "observacoes", "origem"];
    const esc = (value: unknown) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const lines = list.map((row) =>
      [
        row.date,
        row.description,
        row.kind,
        (row.negative ? "-" : "") + String(row.amount).replace(".", ","),
        row.accountName,
        row.cardName,
        row.categoryName,
        row.status,
        row.dueDate,
        row.settledOn,
        row.invoiceMonth?.slice(0, 7),
        row.installment ? `${row.installment}/${row.installments}` : "",
        row.payee,
        row.method,
        row.tags.join(","),
        row.notes,
        row.source,
      ]
        .map(esc)
        .join(";"),
    );
    return { fileName: `hynor-financas-lancamentos-${this.today()}.csv`, content: "\uFEFF" + [header.join(";"), ...lines].join("\n") };
  }

  // ----------------------------------------------------------------- imports

  /**
   * Reads a file without saving anything. OFX is a bank statement; XLSX and
   * CSV follow the platform format (`spreadsheet.ts`). Every row comes back
   * with its direction, whether it was already imported, manual entries it
   * may be, and a category: the one written in the sheet, else a rule, else
   * the one this description got last time.
   */
  async previewImport(userId: string, input: { accountId: string; fileName: string; content: string; encoding?: "text" | "base64" }) {
    await this.ensureCategories(userId);
    const data = await this.load(userId);
    if (!data.accountRows.some((a) => a.id === input.accountId)) throw new NotFoundException("Conta não encontrada.");
    const name = input.fileName.toLowerCase();
    if (/\.(xls|ods|numbers)$/.test(name)) {
      throw new BadRequestException("Formato não suportado. Salve a planilha como .xlsx (Excel) ou .csv e importe de novo.");
    }

    type Row = { sheet: string | null; date: Day; description: string; amount: string; externalId: string; status: "paid" | "pending"; categoryName: string | null; notes: string | null };
    let format: "ofx" | "csv" | "xlsx";
    let rows: Row[];
    let errors: string[];
    let sheets: { name: string; rows: number; income: string; expense: string }[] = [];
    if (name.endsWith(".ofx") || /<OFX>/i.test(input.content.slice(0, 2000))) {
      format = "ofx";
      const parsed = parseOfx(input.encoding === "base64" ? Buffer.from(input.content, "base64").toString("latin1") : input.content, input.accountId);
      rows = parsed.rows.map((row) => ({ ...row, sheet: null, status: "paid", categoryName: null, notes: null }));
      errors = parsed.errors;
    } else {
      let grids: { sheet: string; data: Grid }[];
      if (name.endsWith(".xlsx")) {
        format = "xlsx";
        try {
          // Numbers stay text: money never passes through a float on its way in.
          grids = await readXlsxFile(Buffer.from(input.content, "base64"), { parseNumber: (value: string) => value });
        } catch {
          throw new BadRequestException("Não consegui ler a planilha. Confira se o arquivo é .xlsx e não está protegido por senha.");
        }
      } else {
        format = "csv";
        grids = [{ sheet: "", data: csvGrid(input.content) }];
      }
      const parsed = parseWorkbook(grids, input.accountId);
      rows = parsed.rows;
      errors = parsed.errors;
      sheets = parsed.sheets;
    }

    const ruleRows = await this.db.select().from(rules).where(eq(rules.userId, userId));
    const existingIds = new Set(data.rows.filter((r) => r.accountId === input.accountId && r.externalId).map((r) => r.externalId));
    const manual = data.rows.filter((r) => r.accountId === input.accountId && !r.externalId);
    const categoryList = [...data.categoryMap.values()];
    // What each description was categorized as most recently, per direction.
    const learned = new Map<string, string>();
    for (const row of [...data.rows].sort((a, b) => (a.date < b.date ? -1 : 1))) {
      if (!row.categoryId || (row.kind !== "income" && row.kind !== "expense")) continue;
      learned.set(`${row.kind}|${normalize(row.description)}`, row.categoryId);
    }
    const newCategories = new Map<string, { name: string; kind: "income" | "expense" }>();

    return serialize({
      format,
      errors,
      sheets,
      rows: rows.map((row) => {
        const negative = row.amount.startsWith("-");
        const kind = negative ? ("expense" as const) : ("income" as const);
        const amount = negative ? row.amount.slice(1) : row.amount;
        // Possible matches: a manual entry with the same value within 3 days, same direction.
        const matches = manual.filter(
          (m) => m.amount === amount && Math.abs(diffDays(m.date, row.date)) <= 3 && (m.kind === "income" || m.kind === "redemption") === !negative,
        );
        let categoryId: string | null = null;
        let categorySource: "sheet" | "rule" | "history" | null = null;
        let newCategory: string | null = null;
        if (row.categoryName) {
          categoryId = matchCategory(row.categoryName, kind, categoryList);
          if (categoryId) categorySource = "sheet";
          else {
            newCategory = row.categoryName.split(/>|›/).map((part) => part.trim()).filter(Boolean).join(" > ");
            newCategories.set(`${kind}|${normalize(newCategory)}`, { name: newCategory, kind });
          }
        }
        if (!categoryId && !newCategory) {
          categoryId = matchRule(row.description, ruleRows);
          if (categoryId) categorySource = "rule";
          else {
            categoryId = learned.get(`${kind}|${normalize(row.description)}`) ?? null;
            if (categoryId) categorySource = "history";
          }
        }
        return {
          ...row,
          kind,
          value: amount,
          duplicate: existingIds.has(row.externalId),
          matches: matches.map((m) => ({ id: m.id, description: m.description, date: m.date })),
          categoryId,
          categorySource,
          newCategory,
        };
      }),
      newCategories: [...newCategories.values()],
    });
  }

  async commitImport(
    userId: string,
    input: {
      accountId: string;
      fileName: string;
      format: "csv" | "ofx" | "xlsx";
      rows: {
        date: Day;
        description: string;
        amount: string;
        externalId: string;
        categoryId: string | null;
        newCategory?: string | null;
        status?: "paid" | "pending";
        notes?: string | null;
        matchId?: string | null;
      }[];
      rules?: { pattern: string; categoryId: string }[];
      period?: { start: Day; end: Day } | null;
    },
  ) {
    await this.ensureCategories(userId);
    const data = await this.load(userId);
    if (!data.accountRows.some((a) => a.id === input.accountId)) throw new NotFoundException("Conta não encontrada.");
    return this.db.transaction(async (tx) => {
      const [batch] = await tx
        .insert(imports)
        .values({ userId, accountId: input.accountId, fileName: input.fileName, format: input.format, rows: input.rows.length })
        .returning();

      // Categories written in the sheet that do not exist yet: "Pai > Filho" creates both levels as needed.
      const known = [...data.categoryMap.values()].map((c) => ({ id: c.id, name: c.name, kind: c.kind, parentId: c.parentId }));
      const created = new Map<string, string>();
      const ensureCategory = async (path: string, kind: "income" | "expense"): Promise<string> => {
        const key = `${kind}|${normalize(path)}`;
        const cached = created.get(key);
        if (cached) return cached;
        const existing = matchCategory(path, kind, known);
        if (existing) return existing;
        const parts = path.split(">").map((part) => part.trim()).filter(Boolean);
        let parentId: string | null = null;
        if (parts.length > 1) parentId = await ensureCategory(parts[0]!, kind);
        const leaf = parts.at(-1)!;
        const [row] = await tx.insert(categories).values({ userId, name: leaf.slice(0, 50), kind, parentId }).returning();
        known.push({ id: row!.id, name: row!.name, kind, parentId });
        created.set(key, row!.id);
        return row!.id;
      };

      let inserted = 0;
      let linked = 0;
      for (const row of input.rows) {
        const negative = row.amount.startsWith("-");
        const kind = negative ? "expense" : "income";
        const amount = negative ? row.amount.slice(1) : row.amount;
        if (row.matchId) {
          // Reconcile with the manual entry: keep its category, notes and splits; take the file's id.
          await tx
            .update(transactions)
            .set({ externalId: row.externalId, status: "paid", settledOn: row.date, updatedAt: new Date() })
            .where(and(eq(transactions.id, row.matchId), eq(transactions.userId, userId)));
          linked += 1;
          continue;
        }
        const categoryId = row.categoryId ?? (row.newCategory ? await ensureCategory(row.newCategory, kind) : null);
        const pending = row.status === "pending";
        const result = await tx
          .insert(transactions)
          .values({
            userId,
            kind,
            description: row.description,
            amount,
            accountId: input.accountId,
            categoryId,
            date: row.date,
            dueDate: pending ? row.date : null,
            settledOn: pending ? null : row.date,
            status: pending ? "pending" : "paid",
            notes: row.notes ?? null,
            source: input.format,
            externalId: row.externalId,
            importId: batch!.id,
          })
          .onConflictDoNothing()
          .returning({ id: transactions.id });
        inserted += result.length;
      }

      // "Lembrar": the categories chosen here become rules for the next files.
      let rulesCreated = 0;
      for (const rule of input.rules ?? []) {
        const pattern = rule.pattern.trim();
        if (!pattern) continue;
        const exists = await tx.select({ id: rules.id }).from(rules).where(and(eq(rules.userId, userId), eq(rules.pattern, pattern)));
        if (exists.length > 0) continue;
        await tx.insert(rules).values({ userId, pattern, categoryId: rule.categoryId });
        rulesCreated += 1;
      }
      // Conferência: the account is covered for the days the file spans. The
      // same file again is the same source, not a second one.
      const dates = input.rows.map((row) => row.date).sort();
      const account = data.accountRows.find((a) => a.id === input.accountId)!;
      const period = input.period ?? { start: dates[0]!, end: dates.at(-1)! };
      let repeated = false;
      let importId = batch!.id;
      if (dates.length > 0) {
        const recorded = await this.conference.recordSource(
          userId,
          {
            module: "financas",
            subject: `account:${input.accountId}`,
            kind: "import",
            label: account.name,
            period,
            content: input.rows.map((row) => [row.date, row.amount, row.externalId]).sort(),
            ref: `financas.imports:${batch!.id}`,
          },
          { actor: "user", userId },
          tx,
        );
        repeated = recorded.repeated;
        // The same file again changed nothing: no empty batch left behind; the answer points at the original.
        const original = recorded.source.ref?.startsWith("financas.imports:") ? recorded.source.ref.slice("financas.imports:".length) : null;
        if (repeated && inserted === 0 && linked === 0 && original) {
          await tx.delete(imports).where(eq(imports.id, batch!.id));
          importId = original;
        }
      }
      return {
        importId,
        created: inserted,
        linked,
        skipped: input.rows.length - inserted - linked,
        categoriesCreated: created.size,
        rulesCreated,
        repeated,
      };
    });
  }

  templateFile() {
    return templateFile();
  }

  async imports(userId: string) {
    return serialize(await this.db.select().from(imports).where(eq(imports.userId, userId)).orderBy(desc(imports.createdAt)));
  }

  async undoImport(userId: string, id: string) {
    await this.db.transaction(async (tx) => {
      await tx.delete(imports).where(and(eq(imports.id, id), eq(imports.userId, userId)));
      await this.conference.withdrawSource(userId, `financas.imports:${id}`, { actor: "user", userId }, tx);
    });
    return { ok: true };
  }

  // ------------------------------------------------------------- recurrences

  async recurrences(userId: string) {
    const data = await this.load(userId);
    return serialize(
      data.recurrenceRows.map((rec) => {
        const realized = data.rows.filter((r) => r.recurrenceId === rec.id).sort((a, b) => (a.date < b.date ? 1 : -1));
        const last = realized[0];
        return {
          ...rec,
          ...this.categoryLabel(data.categoryMap, rec.categoryId),
          accountName: data.accountRows.find((a) => a.id === rec.accountId)?.name ?? null,
          cardName: data.cardRows.find((c) => c.id === rec.cardId)?.name ?? null,
          next: nextOccurrence(rec, data.today),
          monthly: monthlyCost(rec),
          yearly: yearlyCost(rec),
          lastAmount: last?.amount ?? null,
          // Charged more than planned: a price increase or a duplicate worth checking.
          increased: last ? cents(last.amount) > cents(rec.amount) : false,
        };
      }),
    );
  }

  async createRecurrence(userId: string, input: RecurrenceInput) {
    const [row] = await this.db.insert(recurrences).values({ userId, ...input }).returning();
    return serialize(row);
  }

  /**
   * `from` set: change "this and the next ones" — the old series ends the day
   * before, a new one starts on `from`, and the realized history stays where it is.
   */
  async updateRecurrence(userId: string, id: string, input: Partial<RecurrenceInput>, from?: Day) {
    const [current] = await this.db.select().from(recurrences).where(and(eq(recurrences.id, id), eq(recurrences.userId, userId)));
    if (!current) throw new NotFoundException("Recorrência não encontrada.");
    if (from && from > current.startDate) {
      return this.db.transaction(async (tx) => {
        await tx.update(recurrences).set({ endDate: addDays(from, -1) }).where(eq(recurrences.id, id));
        const { id: _old, createdAt: _c, canceledAt: _x, ...rest } = current;
        const [row] = await tx.insert(recurrences).values({ ...rest, ...input, startDate: from, userId }).returning();
        return serialize(row);
      });
    }
    const [row] = await this.db.update(recurrences).set(input).where(eq(recurrences.id, id)).returning();
    return serialize(row);
  }

  async cancelRecurrence(userId: string, id: string) {
    await this.db.update(recurrences).set({ canceledAt: new Date() }).where(and(eq(recurrences.id, id), eq(recurrences.userId, userId)));
    return { ok: true };
  }

  /** Turns one occurrence into a real transaction, which removes it from the forecast. */
  async realize(userId: string, id: string, input: { occurrence: Day; amount?: string; date?: Day; status?: "paid" | "pending"; accountId?: string | null }) {
    const [rec] = await this.db.select().from(recurrences).where(and(eq(recurrences.id, id), eq(recurrences.userId, userId)));
    if (!rec) throw new NotFoundException("Recorrência não encontrada.");
    const kind: TransactionKind = rec.kind;
    const created = await this.createTransaction(userId, {
      kind,
      description: rec.description,
      amount: input.amount ?? rec.amount,
      accountId: input.accountId ?? rec.accountId,
      cardId: rec.kind === "expense" ? rec.cardId : null,
      categoryId: rec.categoryId,
      method: rec.autoDebit ? "auto_debit" : rec.method,
      date: input.date ?? input.occurrence,
      dueDate: input.occurrence,
      status: input.status ?? "paid",
    });
    const rows = created as { id: string }[];
    await this.db
      .update(transactions)
      .set({ recurrenceId: rec.id, occurrence: input.occurrence, source: "recurrence" })
      .where(inArray(transactions.id, rows.map((r) => r.id)));
    return created;
  }

  /** Suggest recurrences: same description and similar amount in at least 3 of the last 4 months. */
  async suggestions(userId: string) {
    const data = await this.load(userId);
    const since = addMonths(monthStart(data.today), -4);
    // Yearly bills (IPVA, IPTU, annual plans) need more than a year of history.
    const yearlySince = addMonths(monthStart(data.today), -14);
    const known = new Set(data.recurrenceRows.map((r) => r.description.toLowerCase()));
    const groups = new Map<string, Transaction[]>();
    for (const row of data.rows) {
      if (row.date < yearlySince || (row.kind !== "expense" && row.kind !== "income") || row.recurrenceId || row.purchaseId) continue;
      const key = `${row.kind}:${row.description.toLowerCase().replace(/\d+/g, "").trim()}`;
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }
    const out = [];
    for (const [key, all] of groups) {
      const latestOverall = [...all].sort((a, b) => (a.date < b.date ? 1 : -1))[0]!;
      // Seasonality: one a year, about twelve months apart, the last within the past year.
      const yearly = [...new Set(all.map((r) => monthStart(r.date)))].sort();
      if (
        yearly.length >= 2 &&
        yearly.every((month, i) => i === 0 || (monthsBetween(yearly[i - 1]!, month) >= 11 && monthsBetween(yearly[i - 1]!, month) <= 13)) &&
        !known.has(latestOverall.description.toLowerCase())
      ) {
        const nextDate = addMonths(latestOverall.date, 12);
        out.push({
          key,
          kind: latestOverall.kind,
          description: latestOverall.description,
          amount: latestOverall.amount,
          day: Number(latestOverall.date.slice(8, 10)),
          frequency: "yearly" as const,
          startDate: nextDate,
          categoryId: latestOverall.categoryId,
          accountId: latestOverall.accountId,
          cardId: latestOverall.cardId,
          months: yearly.length,
        });
        continue;
      }
      const list = all.filter((r) => r.date >= since);
      const months = new Set(list.map((r) => monthStart(r.date)));
      if (months.size < 3) continue;
      // The latest entry speaks for the bill: today's price, today's due day.
      const latest = [...list].sort((a, b) => (a.date < b.date ? 1 : -1))[0]!;
      const description = latest.description;
      if (known.has(description.toLowerCase())) continue;
      // Several a month (every Saturday) is weekly, not monthly.
      const frequency = list.length / months.size >= 3 ? ("weekly" as const) : ("monthly" as const);
      const day = Number(latest.date.slice(8, 10));
      // Starts after the last one already registered, so this month is not counted twice.
      const base = monthStart(latest.date) >= monthStart(data.today) ? addMonths(monthStart(data.today), 1) : monthStart(data.today);
      const startDate =
        frequency === "weekly"
          ? addDays(latest.date, 7)
          : `${base.slice(0, 8)}${String(Math.min(day, daysInMonth(Number(base.slice(0, 4)), Number(base.slice(5, 7))))).padStart(2, "0")}`;
      out.push({
        key,
        kind: latest.kind,
        description,
        amount: latest.amount,
        day,
        frequency,
        startDate,
        categoryId: latest.categoryId,
        accountId: latest.accountId,
        cardId: latest.cardId,
        months: months.size,
      });
    }
    return out;
  }

  // ------------------------------------------------------------------ agenda

  async agenda(userId: string, from: Day, to: Day) {
    const data = await this.load(userId);
    type Item = {
      id: string;
      date: Day;
      label: string;
      amount: Cents;
      direction: "in" | "out";
      kind: "transaction" | "recurrence" | "invoice" | "debt";
      status: "paid" | "pending" | "overdue" | "auto";
      refId: string;
      occurrence?: Day;
      estimated?: boolean;
      accountName?: string | null;
    };
    const items: Item[] = [];
    // Real entries with a due date in the window.
    for (const row of data.rows) {
      if (row.cardId && row.kind === "expense") continue;
      const day = row.dueDate ?? row.date;
      if (day < from || day > to) continue;
      if (!row.dueDate && row.status === "paid" && !row.recurrenceId) continue;
      const inflow = row.kind === "income" || row.kind === "redemption";
      items.push({
        id: `t:${row.id}`,
        date: day,
        label: row.description,
        amount: cents(row.amount),
        direction: inflow ? "in" : "out",
        kind: "transaction",
        status: row.status === "paid" ? "paid" : day < data.today ? "overdue" : row.method === "auto_debit" ? "auto" : "pending",
        refId: row.id,
        accountName: data.accountRows.find((a) => a.id === row.accountId)?.name ?? null,
      });
    }
    const realized = new Set(data.rows.filter((r) => r.recurrenceId).map((r) => `${r.recurrenceId}:${r.occurrence}`));
    for (const rec of data.recurrenceRows) {
      for (const day of occurrences(rec, from, to)) {
        if (realized.has(`${rec.id}:${day}`)) continue;
        items.push({
          id: `r:${rec.id}:${day}`,
          date: day,
          label: rec.description,
          amount: cents(rec.amount),
          direction: rec.kind === "income" ? "in" : "out",
          kind: "recurrence",
          status: day < data.today ? "overdue" : rec.autoDebit ? "auto" : "pending",
          refId: rec.id,
          occurrence: day,
          estimated: rec.estimated,
          accountName: data.accountRows.find((a) => a.id === rec.accountId)?.name ?? data.cardRows.find((c) => c.id === rec.cardId)?.name ?? null,
        });
      }
    }
    for (const card of data.cardRows) {
      for (const invoice of invoices(card, data.rows, data.today)) {
        if (invoice.dueDate < from || invoice.dueDate > to || invoice.total <= 0n) continue;
        items.push({
          id: `i:${card.id}:${invoice.month}`,
          date: invoice.dueDate,
          label: `Fatura ${card.name}`,
          amount: invoice.status === "paid" ? invoice.total : invoice.remaining,
          direction: "out",
          kind: "invoice",
          status: invoice.status === "paid" ? "paid" : invoice.status === "overdue" ? "overdue" : "pending",
          refId: card.id,
          occurrence: invoice.month,
          accountName: data.accountRows.find((a) => a.id === card.payAccountId)?.name ?? null,
        });
      }
    }
    const debtEvents = events({ ...data.snapshot, today: from < data.today ? data.today : from }, to).filter((e) => e.kind === "debt");
    for (const event of debtEvents) {
      items.push({
        id: `d:${event.refId}:${event.originalDate}`,
        date: event.originalDate,
        label: `Parcela ${event.label}`,
        amount: -event.cents,
        direction: "out",
        kind: "debt",
        status: event.originalDate < data.today ? "overdue" : "pending",
        refId: event.refId,
      });
    }
    items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const subs = data.recurrenceRows.filter((r) => r.subscription && !r.canceledAt);
    return serialize({
      today: data.today,
      items,
      totals: {
        in: sum(items.filter((i) => i.direction === "in" && i.status !== "paid").map((i) => i.amount)),
        out: sum(items.filter((i) => i.direction === "out" && i.status !== "paid").map((i) => i.amount)),
        overdue: sum(items.filter((i) => i.status === "overdue" && i.direction === "out").map((i) => i.amount)),
      },
      subscriptions: {
        monthly: sum(subs.map(monthlyCost)),
        yearly: sum(subs.map(yearlyCost)),
        count: subs.length,
        renewals: subs
          .map((rec) => ({ id: rec.id, description: rec.description, next: nextOccurrence(rec, data.today), amount: rec.amount }))
          .filter((r) => r.next && r.next <= addDays(data.today, 15)),
      },
    });
  }

  // ---------------------------------------------------------------- cashflow

  async cashflow(userId: string, horizon: Horizon | Day, includeIncome: boolean, adjustments: Adjustment[] = []) {
    const data = await this.load(userId);
    const end = horizonDate(data.today, horizon);
    const extra: CashEvent[] = adjustments.map((adj, index) => ({
      date: adj.date < data.today ? data.today : adj.date,
      originalDate: adj.date,
      accountId: adj.accountId ?? null,
      cents: cents(adj.amount) * (adj.negative ? -1n : 1n),
      label: adj.label || "Simulação",
      kind: "pending",
      flow: adj.negative ? "expense" : "income",
      confirmed: false,
      refId: `sim:${index}`,
    }));
    const protectedMinimum = cents(data.settings.protectedMinimum);
    const delayed = adjustments.find((a) => a.delayIncomeDays)?.delayIncomeDays ?? 0;
    const snapshot: Snapshot = delayed
      ? {
          ...data.snapshot,
          recurrences: data.snapshot.recurrences.map((r) => (r.kind === "income" ? { ...r, startDate: addDays(r.startDate, delayed) } : r)),
        }
      : data.snapshot;
    const projection = project(snapshot, end, { includeIncome, extra });
    const base = adjustments.length ? project(data.snapshot, end, { includeIncome }) : null;
    const list = this.describeEvents(data, [...events(snapshot, end), ...extra].sort((a, b) => (a.date < b.date ? -1 : 1)));
    return serialize({
      today: data.today,
      horizon: end,
      includeIncome,
      projection,
      baseline: base ? base.points : null,
      capacity: capacity(snapshot, end, protectedMinimum, includeIncome),
      events: list,
      accounts: projection.accountShortfalls.map((item) => ({ ...item, name: data.accountRows.find((a) => a.id === item.accountId)?.name ?? "" })),
    });
  }

  // ----------------------------------------------------------------- budgets

  async budgets(userId: string, month: Day) {
    await this.ensureCategories(userId);
    const data = await this.load(userId);
    const status = budgetStatus(data.budgetRows, data.rows, data.categoryMap, monthStart(month), data.today);
    const budgeted = new Set(data.budgetRows.map((b) => b.categoryId));
    // Spend no budget covers, grouped by root: a leaf is covered by its own
    // budget or by its parent's, so a "Mercado" limit hides that spend from
    // "Alimentação" here instead of counting it twice.
    const uncovered = new Map<string | null, { spent: bigint; pending: bigint }>();
    for (const entry of spendByCategory(data.rows, data.categoryMap, monthStart(month), undefined, "leaf").values()) {
      const parentId = entry.categoryId ? (data.categoryMap.get(entry.categoryId)?.parentId ?? null) : null;
      if (budgeted.has(entry.categoryId) || (parentId && budgeted.has(parentId))) continue;
      const root = parentId ?? entry.categoryId;
      const acc = uncovered.get(root) ?? { spent: 0n, pending: 0n };
      uncovered.set(root, { spent: acc.spent + entry.spent, pending: acc.pending + entry.pending });
    }
    const daysLeft = monthStart(month) === monthStart(data.today) ? diffDays(data.today, monthEnd(data.today)) + 1 : null;
    return serialize({
      month: monthStart(month),
      daysLeft,
      items: status.map((s) => {
        const category = s.categoryId ? data.categoryMap.get(s.categoryId) : undefined;
        return {
          ...s,
          ...this.categoryLabel(data.categoryMap, s.categoryId),
          essential: category?.essential ?? false,
          fixed: category?.fixed ?? false,
          rollover: data.budgetRows.find((b) => b.id === s.budgetId)?.rollover ?? false,
          dailyAllowance: daysLeft && s.remaining > 0n ? s.remaining / BigInt(daysLeft) : null,
        };
      }),
      unbudgeted: [...uncovered.entries()].map(([categoryId, entry]) => ({
        categoryId,
        spent: entry.spent,
        pending: entry.pending,
        total: entry.spent + entry.pending,
        ...this.categoryLabel(data.categoryMap, categoryId),
      })),
    });
  }

  async upsertBudget(userId: string, input: { categoryId: string | null; amount: string; rollover: boolean }) {
    const existing = await this.db
      .select()
      .from(budgets)
      .where(and(eq(budgets.userId, userId), input.categoryId ? eq(budgets.categoryId, input.categoryId) : isNull(budgets.categoryId)));
    if (existing[0]) {
      const [row] = await this.db.update(budgets).set({ amount: input.amount, rollover: input.rollover }).where(eq(budgets.id, existing[0].id)).returning();
      return serialize(row);
    }
    const [row] = await this.db.insert(budgets).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async deleteBudget(userId: string, id: string) {
    await this.db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, userId)));
    return { ok: true };
  }

  /** Move limit from one category to another this month: lowers one, raises the other. */
  async moveBudget(userId: string, input: { fromId: string; toId: string; amount: string }) {
    return this.db.transaction(async (tx) => {
      const rows = await tx.select().from(budgets).where(and(eq(budgets.userId, userId), inArray(budgets.id, [input.fromId, input.toId])));
      const from = rows.find((r) => r.id === input.fromId);
      const to = rows.find((r) => r.id === input.toId);
      if (!from || !to) throw new NotFoundException("Orçamento não encontrado.");
      const value = cents(input.amount);
      if (value >= cents(from.amount)) throw new BadRequestException("O valor precisa ser menor que o limite de origem.");
      await tx.update(budgets).set({ amount: decimal(cents(from.amount) - value) }).where(eq(budgets.id, from.id));
      await tx.update(budgets).set({ amount: decimal(cents(to.amount) + value) }).where(eq(budgets.id, to.id));
      return { ok: true };
    });
  }

  // ------------------------------------------------------------------- goals

  async goals(userId: string) {
    const data = await this.load(userId);
    const essential = essentialCost(data.rows, data.categoryMap, data.today, data.settings.costWindow);
    const allocated = sum(data.contributionRows.map((c) => cents(c.amount)));
    const bal = balances(data.accountRows.filter((a) => !a.archivedAt), data.rows, data.today);
    const cash = sum(data.accountRows.filter((a) => !a.archivedAt).map((a) => (bal.get(a.id) ?? 0n) - cents(a.blocked)));
    return serialize({
      essentialAverage: essential.average,
      essentialMonths: essential.months,
      allocated,
      // Money set aside for goals can't exceed what the accounts hold: no real double funding.
      unallocated: cash - allocated,
      items: data.goalRows.map((goal) => {
        const contributions = data.contributionRows.filter((c) => c.goalId === goal.id);
        const target = goal.kind === "emergency" ? essential.average * BigInt(goal.months ?? 6) : goal.target ? cents(goal.target) : null;
        const progress = goalProgress({
          target,
          targetDate: goal.targetDate,
          monthlyContribution: goal.monthlyContribution ? cents(goal.monthlyContribution) : null,
          contributions,
          today: data.today,
        });
        return {
          ...goal,
          progress,
          coveredMonths:
            goal.kind === "emergency" && essential.average > 0n ? Number((progress.saved * 10n) / essential.average) / 10 : null,
          contributions: contributions.slice(0, 12),
        };
      }),
    });
  }

  async createGoal(userId: string, input: GoalInput) {
    if (input.kind === "emergency") {
      const [existing] = await this.db.select({ id: goals.id }).from(goals).where(and(eq(goals.userId, userId), eq(goals.kind, "emergency")));
      if (existing) throw new BadRequestException("Já existe uma reserva de emergência. Ajuste a que está cadastrada.");
    }
    const [row] = await this.db.insert(goals).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async updateGoal(userId: string, id: string, input: Partial<GoalInput> & { paused?: boolean; completed?: boolean }) {
    const { paused, completed, ...rest } = input;
    const values: Partial<typeof goals.$inferInsert> = { ...rest };
    if (paused !== undefined) values.pausedAt = paused ? new Date() : null;
    if (completed !== undefined) values.completedAt = completed ? new Date() : null;
    const [row] = await this.db.update(goals).set(values).where(and(eq(goals.id, id), eq(goals.userId, userId))).returning();
    if (!row) throw new NotFoundException("Meta não encontrada.");
    return serialize(row);
  }

  async deleteGoal(userId: string, id: string) {
    await this.db.delete(goals).where(and(eq(goals.id, id), eq(goals.userId, userId)));
    return { ok: true };
  }

  async contribute(userId: string, goalId: string, input: { date: Day; amount: string; negative: boolean; note?: string | null }) {
    const data = await this.goals(userId) as { unallocated: string; items: { id: string; progress: { saved: string } }[] };
    const goal = data.items.find((g) => g.id === goalId);
    if (!goal) throw new NotFoundException("Meta não encontrada.");
    const value = cents(input.amount);
    if (!input.negative && value > cents(data.unallocated)) {
      throw new BadRequestException("Esse valor já está reservado para outras metas ou não está nas contas.");
    }
    if (input.negative && value > cents(goal.progress.saved)) throw new BadRequestException("A retirada passa do que a meta acumulou.");
    const [row] = await this.db
      .insert(goalContributions)
      .values({ userId, goalId, date: input.date, amount: input.negative ? `-${input.amount}` : input.amount, note: input.note ?? null })
      .returning();
    return serialize(row);
  }

  // ------------------------------------------------------------------- debts

  async debts(userId: string) {
    const data = await this.load(userId);
    const income = monthTotals(data.rows, data.categoryMap, monthStart(data.today)).income;
    const lastIncome = income > 0n ? income : monthTotals(data.rows, data.categoryMap, addMonths(monthStart(data.today), -1)).income;
    const open = data.debtRows.filter((d) => !d.closedAt);
    const monthly = sum(open.map((d) => cents(d.installment)));
    return serialize({
      total: sum(open.map((d) => cents(d.balance))),
      monthly,
      incomeShare: lastIncome > 0n ? Number((monthly * 10_000n) / lastIncome) / 100 : null,
      items: data.debtRows.map((debt) => {
        const payments = data.rows.filter((r) => r.debtId === debt.id);
        const overdue = events(data.snapshot, data.today).filter((e) => e.kind === "debt" && e.refId === debt.id && e.originalDate < data.today);
        return {
          ...debt,
          accountName: data.accountRows.find((a) => a.id === debt.accountId)?.name ?? null,
          remaining: debt.installmentsTotal - debt.installmentsPaid,
          plan: amortize(cents(debt.balance), cents(debt.installment), debt.monthlyRate),
          overdue: overdue.length,
          payments: payments.slice(0, 12).map((p) => ({ id: p.id, date: p.date, amount: p.amount, principal: p.principal, status: p.status })),
        };
      }),
    });
  }

  async createDebt(userId: string, input: DebtInput) {
    const [row] = await this.db.insert(debts).values({ userId, ...input }).returning();
    return serialize(row);
  }

  async updateDebt(userId: string, id: string, input: Partial<DebtInput> & { closed?: boolean }) {
    const { closed, ...rest } = input;
    const values: Partial<typeof debts.$inferInsert> = { ...rest };
    if (closed !== undefined) values.closedAt = closed ? new Date() : null;
    const [row] = await this.db.update(debts).set(values).where(and(eq(debts.id, id), eq(debts.userId, userId))).returning();
    if (!row) throw new NotFoundException("Dívida não encontrada.");
    return serialize(row);
  }

  async deleteDebt(userId: string, id: string) {
    await this.db.delete(debts).where(and(eq(debts.id, id), eq(debts.userId, userId)));
    return { ok: true };
  }

  /** The liability goes down by the principal only; interest and fees are expense. */
  private async applyDebtPayment(userId: string, debtId: string, principal: string | null) {
    const [debt] = await this.db.select().from(debts).where(and(eq(debts.id, debtId), eq(debts.userId, userId)));
    if (!debt) return;
    const left = cents(debt.balance) - cents(principal);
    await this.db
      .update(debts)
      .set({
        balance: decimal(left > 0n ? left : 0n),
        installmentsPaid: Math.min(debt.installmentsTotal, debt.installmentsPaid + 1),
        closedAt: left <= 0n ? new Date() : null,
      })
      .where(eq(debts.id, debtId));
  }

  async simulateDebt(userId: string, id: string, extra: string) {
    const [debt] = await this.db.select().from(debts).where(and(eq(debts.id, id), eq(debts.userId, userId)));
    if (!debt) throw new NotFoundException("Dívida não encontrada.");
    return serialize(simulatePrepayment(cents(debt.balance), cents(debt.installment), debt.monthlyRate, cents(extra)));
  }

  // ----------------------------------------------------------------- reports

  async reports(userId: string, month: Day) {
    await this.ensureCategories(userId);
    const data = await this.load(userId);
    const target = monthStart(month);
    const totals = monthTotals(data.rows, data.categoryMap, target);
    const previousTotals = monthTotals(data.rows, data.categoryMap, addMonths(target, -1));
    const essential = essentialCost(data.rows, data.categoryMap, target, data.settings.costWindow);
    const end = monthEnd(target) < data.today ? monthEnd(target) : data.today;
    const startDay = addDays(target, -1);
    const worth = (day: Day) => {
      const live = data.accountRows.filter((a) => a.inNetWorth);
      const bal = balances(live, data.rows, day);
      const cash = sum(live.map((a) => bal.get(a.id) ?? 0n));
      const cardDebt = sum(data.cardRows.map((c) => usedLimit(c, data.rows.filter((r) => r.date <= day), day)));
      const loans = sum(data.debtRows.filter((d) => !d.closedAt).map((d) => cents(d.balance)));
      return { cash, cardDebt, loans, net: cash - cardDebt - loans };
    };
    const now = worth(end);
    const before = worth(startDay);
    const cashVariation = (() => {
      const live = data.accountRows.filter((a) => a.inBudget);
      const a = balances(live, data.rows, end);
      const b = balances(live, data.rows, startDay);
      return sum(live.map((acc) => (a.get(acc.id) ?? 0n) - (b.get(acc.id) ?? 0n)));
    })();
    const reserveGoal = data.goalRows.find((g) => g.kind === "emergency");
    const reserve = reserveGoal ? sum(data.contributionRows.filter((c) => c.goalId === reserveGoal.id).map((c) => cents(c.amount))) : 0n;
    const availableBal = balances(data.accountRows.filter((a) => !a.archivedAt), data.rows, end);
    const available = sum(data.accountRows.filter((a) => !a.archivedAt).map((a) => (availableBal.get(a.id) ?? 0n) - cents(a.blocked)));

    const series = Array.from({ length: 12 }, (_, index) => {
      const m = addMonths(target, index - 11);
      const t = monthTotals(data.rows, data.categoryMap, m);
      return { month: m, income: t.income, expense: t.expense, result: t.income - t.expense, invested: t.investedOut - t.redeemed };
    });
    const spend = spendByCategory(data.rows, data.categoryMap, target);
    const prevSpend = spendByCategory(data.rows, data.categoryMap, addMonths(target, -1));
    const categoriesOut = [...spend.values()]
      .map((entry) => {
        const prev = prevSpend.get(entry.categoryId);
        const total = entry.spent + entry.pending;
        const prevTotal = prev ? prev.spent + prev.pending : 0n;
        return { ...entry, total, previous: prevTotal, ...this.categoryLabel(data.categoryMap, entry.categoryId) };
      })
      .sort((a, b) => (b.total > a.total ? 1 : -1));

    // Monthly closing: next month's commitments and loose ends.
    const nextStart = addMonths(target, 1);
    const nextEvents = events({ ...data.snapshot, today: nextStart > data.today ? nextStart : data.today }, monthEnd(nextStart)).filter((e) => e.cents < 0n);
    const unreconciled = data.rows.filter((r) => r.status === "pending" && (r.dueDate ?? r.date) < data.today).length;
    const uncategorized = data.rows.filter((r) => (r.kind === "expense" || r.kind === "income") && !r.categoryId && budgetMonthOf(r) === target).length;
    const goalsData = (await this.goals(userId)) as { items: { name: string; progress: { percent: number | null } }[] };

    return serialize({
      month: target,
      complete: monthEnd(target) < data.today,
      totals,
      previous: previousTotals,
      averageExpense: averageExpense(data.rows, data.categoryMap, target, 3),
      indicators: indicators({
        totals,
        costOfLiving: averageExpense(data.rows, data.categoryMap, target, data.settings.costWindow),
        essentialAverage: essential.average,
        reserve,
        available,
        cashVariation,
        netWorth: now.net,
        netWorthStart: before.net > 0n ? before.net : null,
      }),
      netWorth: now,
      series,
      categories: categoriesOut,
      // Categories that grew more than 20% against the previous month.
      increases: categoriesOut.filter((c) => c.previous > 0n && c.total * 100n > c.previous * 120n).slice(0, 5),
      closing: {
        nextMonth: nextStart,
        commitments: sum(nextEvents.map((e) => -e.cents)),
        commitmentsCount: nextEvents.length,
        unreconciled,
        uncategorized,
        goals: goalsData.items.map((g) => ({ name: g.name, percent: g.progress.percent })),
      },
    });
  }

  // ------------------------------------------------------------------ backup

  /** Everything the account holds, as JSON (spec 15: export the data). */
  async backup(userId: string) {
    const data = await this.load(userId);
    const [ruleRows, importRows] = await Promise.all([
      this.db.select().from(rules).where(eq(rules.userId, userId)),
      this.db.select().from(imports).where(eq(imports.userId, userId)),
    ]);
    return serialize({
      format: "hynor-financas-backup",
      version: 1,
      exportedAt: new Date(),
      accounts: data.accountRows,
      cards: data.cardRows,
      categories: data.categoryRows,
      transactions: data.rows,
      recurrences: data.recurrenceRows,
      budgets: data.budgetRows,
      goals: data.goalRows,
      goalContributions: data.contributionRows,
      debts: data.debtRows,
      rules: ruleRows,
      imports: importRows,
      settings: data.settings,
    });
  }

  // ---------------------------------------------------------------- settings

  async settings(userId: string) {
    const [row] = await this.db.select().from(financeSettings).where(eq(financeSettings.userId, userId));
    return serialize(row ?? { protectedMinimum: "0.00", costWindow: 3 });
  }

  async saveSettings(userId: string, input: { protectedMinimum: string; costWindow: number }) {
    const [row] = await this.db
      .insert(financeSettings)
      .values({ userId, ...input })
      .onConflictDoUpdate({ target: financeSettings.userId, set: { ...input, updatedAt: new Date() } })
      .returning();
    return serialize(row);
  }

  // ------------------------------------------------------------------- rules

  async rules(userId: string) {
    const data = await this.load(userId);
    const rows = await this.db.select().from(rules).where(eq(rules.userId, userId)).orderBy(asc(rules.pattern));
    return serialize(rows.map((rule) => ({ ...rule, ...this.categoryLabel(data.categoryMap, rule.categoryId) })));
  }

  async createRule(userId: string, input: { pattern: string; categoryId: string; apply: boolean }) {
    const [row] = await this.db.insert(rules).values({ userId, pattern: input.pattern, categoryId: input.categoryId }).returning();
    let applied = 0;
    if (input.apply) {
      const pending = await this.db
        .select({ id: transactions.id, description: transactions.description })
        .from(transactions)
        .where(and(eq(transactions.userId, userId), isNull(transactions.categoryId), inArray(transactions.kind, ["income", "expense"])));
      const ids = pending.filter((t) => matchRule(t.description, [{ pattern: input.pattern, categoryId: input.categoryId }])).map((t) => t.id);
      if (ids.length) await this.db.update(transactions).set({ categoryId: input.categoryId }).where(inArray(transactions.id, ids));
      applied = ids.length;
    }
    return serialize({ ...row, applied });
  }

  async deleteRule(userId: string, id: string) {
    await this.db.delete(rules).where(and(eq(rules.id, id), eq(rules.userId, userId)));
    return { ok: true };
  }
}

function budgetMonthOf(row: Transaction): Day {
  return row.cardId && row.invoiceMonth ? row.invoiceMonth : monthStart(row.date);
}

function br(day: Day): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}


export type AccountInput = {
  name: string;
  kind: AccountKind;
  institution?: string | null;
  holder?: string | null;
  openingBalance: string;
  openingDate: Day;
  blocked?: string;
  overdraftLimit?: string;
  inBudget?: boolean;
  inProjection?: boolean;
  inNetWorth?: boolean;
};

export type CardInput = {
  name: string;
  institution?: string | null;
  limitAmount: string;
  closingDay: number;
  dueDay: number;
  payAccountId?: string | null;
  parentId?: string | null;
};

export type CategoryInput = {
  name: string;
  kind: "income" | "expense";
  parentId?: string | null;
  essential?: boolean;
  fixed?: boolean;
  passive?: boolean;
  color?: number;
};

export type RecurrenceInput = {
  kind: RecurrenceKind;
  description: string;
  amount: string;
  estimated?: boolean;
  categoryId?: string | null;
  accountId?: string | null;
  cardId?: string | null;
  method?: PaymentMethod | null;
  frequency: Frequency;
  startDate: Day;
  endDate?: Day | null;
  subscription?: boolean;
  autoDebit?: boolean;
  remindDays?: number | null;
};

export type GoalInput = {
  kind: GoalKind;
  name: string;
  target?: string | null;
  targetDate?: Day | null;
  months?: number | null;
  priority?: number;
  monthlyContribution?: string | null;
};

export type DebtInput = {
  creditor: string;
  kind: DebtKind;
  balance: string;
  balanceDate: Day;
  monthlyRate?: string | null;
  cet?: string | null;
  installment: string;
  installmentsTotal: number;
  installmentsPaid?: number;
  dueDay: number;
  accountId?: string | null;
};

export type TransactionFilter = {
  from?: Day;
  to?: Day;
  accountId?: string;
  cardId?: string;
  categoryId?: string;
  kind?: TransactionKind;
  status?: "paid" | "pending";
  source?: string;
  invoiceMonth?: Day;
  q?: string;
  limit?: number;
};

export type MarginScenarioInput = {
  exclude?: string[];
  include?: string[];
  floor?: string;
  extra?: { date: Day; amount: string; negative: boolean; label?: string; accountId?: string | null }[];
};

export type Adjustment = {
  date: Day;
  amount: string;
  negative: boolean;
  label?: string;
  accountId?: string | null;
  delayIncomeDays?: number;
};
