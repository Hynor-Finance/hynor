/**
 * What the Finanças conferência finds (REV05 pp. 10–14, 25): pure, for the
 * tests. The service feeds it what it read and applies the answer through the
 * conferência engine — links it may make on its own, issues for the person.
 *
 * - **Statement behind** (F05): an account that comes from statements, with
 *   something expected after the last covered day → ask for the update.
 * - **Forecast ↔ payment**, only inside covered days: one free entry with the
 *   same amount, same account, within ±5 days → linked (unambiguous, undoable);
 *   several → the person picks; a similar one with another amount → the
 *   difference, with the link as a proposal; none → it did not happen.
 * - **Charges** (A01): equal charges on the same day are kept, both, and shown.
 *   A bill that rose more than 10% over the previous one is shown.
 * Nothing here deletes or merges records by resemblance.
 */

import type { IssueInput } from "../conference/engine.ts";
import { addDays, diffDays, type Day } from "./dates.ts";
import type { LedgerRow } from "./ledger.ts";
import { brl, cents, type Cents } from "./money.ts";
import { eventKey } from "./margin.ts";
import type { CashEvent } from "./projection.ts";
import type { RecurrenceRow } from "./recurrence.ts";

export type CheckRow = LedgerRow & { description: string; externalId: string | null };
export type Period = { start: Day; end: Day };

export type CheckInput = {
  today: Day;
  accounts: { accountId: string; label: string }[];
  /** Live source periods per account (merged). An account with none is kept by hand. */
  periods: ReadonlyMap<string, Period[]>;
  /** Expected movements up to today (`events(snapshot, today)`). */
  due: CashEvent[];
  rows: CheckRow[];
  recurrences: RecurrenceRow[];
  /** Pairs the person undid (`recurrenceId@occurrence|transactionId`): never proposed or linked again. */
  refused?: ReadonlySet<string>;
};

export type AutoLink = { recurrenceId: string; occurrence: Day; transactionId: string };

export type CheckResult = {
  links: AutoLink[];
  /** By scope prefix, so `syncIssues` resolves what is no longer found. */
  issues: Record<"financas:extrato:" | "financas:previsao:" | "financas:auditoria:", IssueInput[]>;
};

const WINDOW_DAYS = 5;
const RAISE_PERCENT = 10n;
const AUDIT_DAYS = 60;

const br = (day: Day) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function words(text: string): Set<string> {
  return new Set(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 4),
  );
}

export function similar(a: string, b: string): boolean {
  const left = words(a);
  for (const word of words(b)) if (left.has(word)) return true;
  return false;
}

function inside(periods: Period[] | undefined, day: Day): boolean {
  return (periods ?? []).some((p) => p.start <= day && day <= p.end);
}

function coveredUntil(periods: Period[] | undefined): Day | null {
  return periods && periods.length > 0 ? periods.map((p) => p.end).sort().at(-1)! : null;
}

/** Signed effect on its account, as the projection sees it. */
function signed(row: CheckRow): Cents {
  const value = cents(row.amount);
  if (row.kind === "income") return value;
  if (row.kind === "expense") return row.negative ? value : -value;
  return 0n;
}

export function check(input: CheckInput): CheckResult {
  const result: CheckResult = { links: [], issues: { "financas:extrato:": [], "financas:previsao:": [], "financas:auditoria:": [] } };
  const recurrenceById = new Map(input.recurrences.map((r) => [r.id, r]));
  const labelOf = new Map(input.accounts.map((a) => [a.accountId, a.label]));
  const used = new Set<string>();
  const behind = new Map<string, CashEvent[]>();

  const free = input.rows.filter(
    (row) => row.status === "paid" && !row.recurrenceId && !row.cardId && (row.kind === "income" || row.kind === "expense"),
  );

  for (const event of input.due) {
    if (event.originalDate > input.today || !event.accountId || !labelOf.has(event.accountId)) continue;
    const periods = input.periods.get(event.accountId);
    if (!inside(periods, event.originalDate)) {
      if (periods && periods.length > 0) behind.set(event.accountId, [...(behind.get(event.accountId) ?? []), event]);
      continue;
    }
    if (event.kind !== "recurrence" && event.kind !== "pending") continue;

    const name = event.kind === "recurrence" ? (recurrenceById.get(event.refId)?.description ?? event.label) : event.label;
    const key = `financas:previsao:${eventKey(event)}`;
    const amount = event.cents < 0n ? -event.cents : event.cents;
    const candidates = free.filter(
      (row) =>
        row.accountId === event.accountId &&
        !used.has(row.id) &&
        !input.refused?.has(`${event.refId}@${event.originalDate}|${row.id}`) &&
        (signed(row) < 0n) === (event.cents < 0n) &&
        Math.abs(diffDays(event.originalDate, row.date)) <= WINDOW_DAYS,
    );
    const exact = candidates.filter((row) => cents(row.amount) === amount);

    if (event.kind === "recurrence" && exact.length === 1) {
      used.add(exact[0]!.id);
      result.links.push({ recurrenceId: event.refId, occurrence: event.originalDate, transactionId: exact[0]!.id });
      continue;
    }

    const side = (row: CheckRow) => ({ id: row.id, date: row.date, description: row.description, amount: row.amount });
    const forecast = { name, date: event.originalDate, amount: brl(amount), refId: event.refId, kind: event.kind };
    if (exact.length > 1) {
      result.issues["financas:previsao:"].push({
        module: "financas",
        key,
        kind: "ambiguous",
        severity: "warning",
        title: `${name}: ${exact.length} lançamentos de R$ ${brl(amount)} podem ser este`,
        detail: `Previsto para ${br(event.originalDate)}. Escolha qual é, ou mantenha separados.`,
        subject: `account:${event.accountId}`,
        evidence: { forecast, candidates: exact.map(side) },
        proposal: event.kind === "recurrence" ? { action: "choose-between-similar", effect: { recurrenceId: event.refId, occurrence: event.originalDate, candidates: exact.map((r) => r.id) } } : null,
      });
      continue;
    }

    const alike = candidates.filter((row) => similar(row.description, name));
    if (alike.length > 0) {
      const row = alike.toSorted((a, b) => Math.abs(diffDays(event.originalDate, a.date)) - Math.abs(diffDays(event.originalDate, b.date)))[0]!;
      const real = cents(row.amount);
      const delta = real - amount;
      result.issues["financas:previsao:"].push({
        module: "financas",
        key,
        kind: "difference",
        severity: "warning",
        title: `${name} veio R$ ${brl(delta < 0n ? -delta : delta)} ${delta > 0n ? "acima" : "abaixo"} do previsto`,
        detail: `Previsto R$ ${brl(amount)} para ${br(event.originalDate)}; no extrato, R$ ${brl(real)} em ${br(row.date)} (${row.description}). Confirme se é o mesmo pagamento.`,
        subject: `account:${event.accountId}`,
        evidence: { forecast, candidates: [side(row)] },
        proposal: event.kind === "recurrence" ? { action: "choose-between-similar", effect: { recurrenceId: event.refId, occurrence: event.originalDate, candidates: [row.id] } } : null,
      });
      continue;
    }

    const incoming = event.cents > 0n;
    result.issues["financas:previsao:"].push({
      module: "financas",
      key,
      kind: "missing",
      severity: incoming ? "blocking" : "warning",
      title: incoming
        ? `${name} de R$ ${brl(amount)} não apareceu no extrato`
        : `${name} (R$ ${brl(amount)}) não aparece como paga`,
      detail: incoming
        ? `Era esperado em ${br(event.originalDate)} e o extrato de ${labelOf.get(event.accountId)} já cobre essa data. Ficou fora da margem até chegar.`
        : `Vencia em ${br(event.originalDate)} e o extrato de ${labelOf.get(event.accountId)} já cobre essa data.`,
      subject: `account:${event.accountId}`,
      evidence: { forecast, candidates: candidates.map(side) },
    });
  }

  for (const [accountId, list] of behind) {
    const until = coveredUntil(input.periods.get(accountId))!;
    const first = list.toSorted((a, b) => (a.originalDate < b.originalDate ? -1 : 1))[0]!;
    result.issues["financas:extrato:"].push({
      module: "financas",
      key: `financas:extrato:${accountId}`,
      kind: "statement-behind",
      severity: "warning",
      title: `Atualize o extrato de ${labelOf.get(accountId)}`,
      detail: `Conferido até ${br(until)}. ${list.length === 1 ? "Há 1 movimento previsto" : `Há ${list.length} movimentos previstos`} depois disso, a partir de ${br(first.originalDate)}.`,
      subject: `account:${accountId}`,
      // Only the coverage: a dismissed request stays dismissed until a new statement moves it.
      evidence: { coveredUntil: until },
    });
  }

  // A01: equal charges on the same day, kept and shown.
  const since = addDays(input.today, -AUDIT_DAYS);
  const groups = new Map<string, CheckRow[]>();
  for (const row of input.rows) {
    if (row.kind !== "expense" || row.negative || row.date < since) continue;
    const where = row.cardId ? `card:${row.cardId}` : `account:${row.accountId}`;
    const group = `${where}|${row.date}|${row.amount}`;
    groups.set(group, [...(groups.get(group) ?? []), row]);
  }
  for (const list of groups.values()) {
    if (list.length < 2 || !list.every((row) => similar(row.description, list[0]!.description) || row.description === list[0]!.description)) continue;
    const ids = list.map((row) => row.id).sort();
    const first = list[0]!;
    result.issues["financas:auditoria:"].push({
      module: "financas",
      key: `financas:auditoria:duplicidade:${ids.join(",")}`,
      kind: "duplicate-charge",
      severity: "info",
      title: `${list.length} cobranças iguais de R$ ${brl(cents(first.amount))} em ${br(first.date)}`,
      detail: `${first.description}. As duas continuam lançadas: confirme se são legítimas ou conteste no fornecedor.`,
      subject: first.cardId ? `card:${first.cardId}` : `account:${first.accountId}`,
      evidence: { charges: list.map((row) => ({ id: row.id, description: row.description, amount: row.amount, date: row.date, externalId: row.externalId })) },
    });
  }

  // A bill that rose: the last two payments of the same recurrence.
  const byRecurrence = new Map<string, CheckRow[]>();
  for (const row of input.rows) {
    if (row.kind !== "expense" || !row.recurrenceId || !row.occurrence || row.status !== "paid") continue;
    byRecurrence.set(row.recurrenceId, [...(byRecurrence.get(row.recurrenceId) ?? []), row]);
  }
  for (const [recurrenceId, list] of byRecurrence) {
    if (list.length < 2) continue;
    const [last, previous] = list.toSorted((a, b) => (a.occurrence! < b.occurrence! ? 1 : -1)) as [CheckRow, CheckRow];
    if (last.date < since) continue;
    const before = cents(previous.amount);
    const after = cents(last.amount);
    if (before <= 0n || (after - before) * 100n <= before * RAISE_PERCENT || after - before < 500n) continue;
    const percent = Number(((after - before) * 1000n) / before) / 10;
    const name = recurrenceById.get(recurrenceId)?.description ?? last.description;
    result.issues["financas:auditoria:"].push({
      module: "financas",
      key: `financas:auditoria:reajuste:${recurrenceId}:${last.occurrence}`,
      kind: "price-increase",
      severity: "info",
      title: `${name} subiu ${String(percent).replace(".", ",")}%`,
      detail: `De R$ ${brl(before)} (${br(previous.date)}) para R$ ${brl(after)} (${br(last.date)}). Confira se o reajuste estava previsto.`,
      subject: `account:${last.accountId}`,
      evidence: { previous: { id: previous.id, amount: previous.amount, date: previous.date }, last: { id: last.id, amount: last.amount, date: last.date } },
    });
  }

  return result;
}
