/**
 * Cash flow ahead: every expected movement until a date, the daily balance it
 * produces, and how much can leave the accounts without breaking anything
 * (section 11 of the spec, "Capacidade de gasto e investimento").
 *
 * Each commitment is counted once:
 * - a pending transaction is its own event;
 * - card purchases never touch the accounts — their invoice does, on its due date;
 * - a recurrence occurrence already realized by a transaction is skipped;
 * - a debt installment already paid (or pending) that month is skipped.
 */

import { addDays, addMonths, diffDays, dayOfMonth, monthStart, type Day } from "./dates.ts";
import { dueDate, invoiceMonthOf, invoices, type CardRow } from "./cards.ts";
import { available, balances, cashDay, effects, type AccountRow, type LedgerRow } from "./ledger.ts";
import { cents, sum, type Cents } from "./money.ts";
import { occurrences, type RecurrenceRow } from "./recurrence.ts";

export type DebtRow = {
  id: string;
  creditor: string;
  installment: string;
  installmentsTotal: number;
  installmentsPaid: number;
  dueDay: number;
  accountId: string | null;
  balance: string;
  closedAt: Date | null;
};

export type EventKind = "pending" | "invoice" | "recurrence" | "debt";
export type EventFlow = "income" | "expense" | "investment" | "transfer";

export type CashEvent = {
  date: Day;
  /** Original date when it was overdue and moved to today. */
  originalDate: Day;
  accountId: string | null;
  /** Signed, from the accounts' point of view. */
  cents: Cents;
  label: string;
  kind: EventKind;
  flow: EventFlow;
  /** Confirmed by the user (pending entry, contract) vs estimated. */
  confirmed: boolean;
  refId: string;
};

export type Snapshot = {
  today: Day;
  accounts: AccountRow[];
  cards: CardRow[];
  rows: LedgerRow[];
  recurrences: RecurrenceRow[];
  debts: DebtRow[];
};

function flowOf(kind: LedgerRow["kind"], signed: Cents): EventFlow {
  if (kind === "investment" || kind === "redemption") return "investment";
  if (kind === "transfer") return "transfer";
  return signed >= 0n ? "income" : "expense";
}

/** Everything expected to move money from `today` to `horizon`, inclusive. */
export function events(snapshot: Snapshot, horizon: Day): CashEvent[] {
  const { today } = snapshot;
  const out: CashEvent[] = [];
  const projected = new Set(snapshot.accounts.filter((a) => a.inProjection && !a.archivedAt).map((a) => a.id));
  const at = (day: Day) => (day < today ? today : day);

  // 1. Pending transactions with an account.
  for (const row of snapshot.rows) {
    if (row.status !== "pending" || row.cardId) continue;
    const day = cashDay(row);
    if (day > horizon) continue;
    for (const effect of effects(row)) {
      if (!projected.has(effect.accountId)) continue;
      out.push({
        date: at(day),
        originalDate: day,
        accountId: effect.accountId,
        cents: effect.cents,
        label: `${row.kind}:${row.id}`,
        kind: "pending",
        flow: flowOf(row.kind, effect.cents),
        confirmed: true,
        refId: row.id,
      });
    }
  }

  // 2. Recurrences not yet realized. Card ones are gathered into invoices.
  const realized = new Set(
    snapshot.rows.filter((r) => r.recurrenceId && r.occurrence).map((r) => `${r.recurrenceId}:${r.occurrence}`),
  );
  const cardExtra = new Map<string, Cents>(); // `${cardId}:${invoiceMonth}` → cents
  const cardsById = new Map(snapshot.cards.map((card) => [card.id, card]));
  for (const rec of snapshot.recurrences) {
    // Unrealized occurrences from the start of this month still count: they are late, not gone.
    for (const day of occurrences(rec, monthStart(today), horizon)) {
      if (realized.has(`${rec.id}:${day}`)) continue;
      const value = cents(rec.amount);
      const card = rec.cardId ? cardsById.get(rec.cardId) : undefined;
      if (card && rec.kind === "expense") {
        const key = `${card.id}:${invoiceMonthOf(card, day)}`;
        cardExtra.set(key, (cardExtra.get(key) ?? 0n) + value);
        continue;
      }
      if (rec.accountId && !projected.has(rec.accountId)) continue;
      const signed = rec.kind === "income" ? value : -value;
      out.push({
        date: at(day),
        originalDate: day,
        accountId: rec.accountId,
        cents: signed,
        label: rec.description,
        kind: "recurrence",
        flow: rec.kind === "investment" ? "investment" : rec.kind,
        confirmed: !rec.estimated,
        refId: rec.id,
      });
    }
  }

  // 3. Card invoices still to pay, plus recurring charges not yet on them.
  for (const card of snapshot.cards) {
    if (card.archivedAt) continue;
    const remaining = new Map<Day, Cents>();
    for (const invoice of invoices(card, snapshot.rows, today)) {
      if (invoice.remaining > 0n) remaining.set(invoice.month, invoice.remaining);
    }
    for (const [key, value] of cardExtra) {
      const [cardId, month] = key.split(":") as [string, Day];
      if (cardId === card.id) remaining.set(month, (remaining.get(month) ?? 0n) + value);
    }
    for (const [month, value] of remaining) {
      const due = dueDate(card, month);
      if (due > horizon) continue;
      const accountId = card.payAccountId && projected.has(card.payAccountId) ? card.payAccountId : null;
      out.push({
        date: at(due),
        originalDate: due,
        accountId,
        cents: -value,
        label: card.name,
        kind: "invoice",
        flow: "expense",
        confirmed: true,
        refId: `${card.id}:${month}`,
      });
    }
  }

  // 4. Debt installments not yet registered for their month.
  for (const debt of snapshot.debts) {
    if (debt.closedAt) continue;
    let left = debt.installmentsTotal - debt.installmentsPaid;
    const registered = new Set(
      snapshot.rows.filter((r) => r.debtId === debt.id).map((r) => monthStart(cashDay(r))),
    );
    for (let month = monthStart(today); left > 0 && month <= horizon; month = addMonths(month, 1)) {
      if (registered.has(month)) continue;
      const due = dayOfMonth(month, debt.dueDay);
      if (due > horizon) break;
      left -= 1;
      out.push({
        date: at(due),
        originalDate: due,
        accountId: debt.accountId && projected.has(debt.accountId) ? debt.accountId : null,
        cents: -cents(debt.installment),
        label: debt.creditor,
        kind: "debt",
        flow: "expense",
        confirmed: true,
        refId: debt.id,
      });
    }
  }

  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export type ProjectionPoint = { date: Day; balance: Cents };

export type Projection = {
  start: Cents;
  points: ProjectionPoint[];
  end: Cents;
  lowest: ProjectionPoint;
  /** First day the total goes below zero. */
  shortfall: Day | null;
  /** Accounts that go negative on their own while the total is fine: they need a transfer. */
  accountShortfalls: { accountId: string; date: Day; balance: Cents }[];
};

export function startingBalances(snapshot: Snapshot): Map<string, Cents> {
  const accounts = snapshot.accounts.filter((a) => a.inProjection && !a.archivedAt);
  const bal = balances(accounts, snapshot.rows, snapshot.today);
  const out = new Map<string, Cents>();
  for (const account of accounts) out.set(account.id, available(account, bal.get(account.id) ?? 0n));
  return out;
}

export function project(
  snapshot: Snapshot,
  horizon: Day,
  options: { includeIncome: boolean; extra?: CashEvent[]; only?: CashEvent[] } = { includeIncome: true },
): Projection {
  const start = startingBalances(snapshot);
  // `only`: the events already chosen by the caller (`margin.ts`), instead of every expected one.
  const list = [...(options.only ?? events(snapshot, horizon)), ...(options.extra ?? [])]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .filter(
    (event) => options.includeIncome || event.cents < 0n || event.kind === "pending",
  );
  const perAccount = new Map(start);
  let total = sum(start.values());
  const startTotal = total;
  const points: ProjectionPoint[] = [];
  const accountShortfalls: Projection["accountShortfalls"] = [];
  const flagged = new Set<string>();
  let index = 0;
  const days = Math.max(0, diffDays(snapshot.today, horizon));
  let lowest: ProjectionPoint = { date: snapshot.today, balance: total };
  let shortfall: Day | null = null;

  const apply = (event: CashEvent) => {
    total += event.cents;
    if (event.accountId) perAccount.set(event.accountId, (perAccount.get(event.accountId) ?? 0n) + event.cents);
  };
  for (let offset = 0; offset <= days; offset += 1) {
    const day = addDays(snapshot.today, offset);
    const today: CashEvent[] = [];
    while (index < list.length && list[index]!.date <= day) today.push(list[index++]!);
    // The order inside a day is unknown: outflows first, so the lowest point is never hidden by a salary
    // that may land in the afternoon (spec REV05, p. 12, "Controles").
    for (const event of today) if (event.cents < 0n) apply(event);
    if (total < lowest.balance) lowest = { date: day, balance: total };
    if (total < 0n && !shortfall) shortfall = day;
    for (const event of today) if (event.cents >= 0n) apply(event);
    points.push({ date: day, balance: total });
    if (total < lowest.balance) lowest = { date: day, balance: total };
    if (total < 0n && !shortfall) shortfall = day;
    for (const [accountId, balance] of perAccount) {
      if (balance < 0n && total >= 0n && !flagged.has(accountId)) {
        flagged.add(accountId);
        accountShortfalls.push({ accountId, date: day, balance });
      }
    }
  }

  return { start: startTotal, points, end: total, lowest, shortfall, accountShortfalls };
}

export type Capacity = {
  horizon: Day;
  includeIncome: boolean;
  availableToday: Cents;
  pendingExpenses: Cents;
  invoices: Cents;
  scheduledInvestments: Cents;
  expectedIncome: Cents;
  protectedMinimum: Cents;
  /** Lowest daily margin: what can leave today without breaking any later day. */
  capacity: Cents;
  /** Set when the margin goes negative: how much is missing, and when. */
  deficit: { amount: Cents; date: Day } | null;
};

/**
 * Money free to invest (and, the same base, to spend) until `horizon`.
 * Lowest of `balance(day) − protected minimum` over every day, today included.
 */
export function capacity(snapshot: Snapshot, horizon: Day, protectedMinimum: Cents, includeIncome: boolean): Capacity {
  const list = events(snapshot, horizon);
  const projection = project(snapshot, horizon, { includeIncome });
  const pick = (test: (event: CashEvent) => boolean) => sum(list.filter(test).map((event) => event.cents));

  const margin = projection.lowest.balance - protectedMinimum;
  return {
    horizon,
    includeIncome,
    availableToday: projection.start,
    pendingExpenses: -pick((e) => e.cents < 0n && e.kind !== "invoice" && e.flow !== "investment"),
    invoices: -pick((e) => e.kind === "invoice"),
    scheduledInvestments: -pick((e) => e.cents < 0n && e.flow === "investment"),
    // Pending entries the user already typed always count; the rest only in the scenario with income.
    expectedIncome: pick((e) => e.cents > 0n && (includeIncome || e.kind === "pending")),
    protectedMinimum,
    capacity: margin > 0n ? margin : 0n,
    deficit: margin < 0n ? { amount: -margin, date: projection.lowest.date } : null,
  };
}
