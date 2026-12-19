/**
 * How each transaction moves account balances, and the balances themselves.
 *
 * Pure: takes plain rows, returns cents. The service feeds it what it read.
 */

import type { TransactionKind, TransactionStatus } from "./enums.ts";
import type { Day } from "./dates.ts";
import { cents, type Cents } from "./money.ts";

export type LedgerRow = {
  id: string;
  kind: TransactionKind;
  amount: string;
  negative: boolean;
  accountId: string | null;
  toAccountId: string | null;
  cardId: string | null;
  invoiceMonth: string | null;
  categoryId: string | null;
  date: Day;
  dueDate: Day | null;
  status: TransactionStatus;
  settledOn: Day | null;
  principal: string | null;
  recurrenceId: string | null;
  occurrence: Day | null;
  debtId: string | null;
};

export type AccountRow = {
  id: string;
  openingBalance: string;
  openingDate: Day;
  blocked: string;
  inBudget: boolean;
  inProjection: boolean;
  inNetWorth: boolean;
  archivedAt: Date | null;
};

export type Effect = { accountId: string; cents: Cents };

/**
 * Signed effect on each account. Card purchases touch no account — the
 * invoice payment does, later, once.
 */
export function effects(row: LedgerRow): Effect[] {
  const value = cents(row.amount);
  const out: Effect[] = [];
  const credit = (accountId: string | null, amount: Cents) => {
    if (accountId) out.push({ accountId, cents: amount });
  };

  switch (row.kind) {
    case "income":
    case "redemption":
      credit(row.accountId, value);
      break;
    case "expense":
      if (row.cardId) break;
      // An expense flagged negative is a refund (estorno): money comes back.
      credit(row.accountId, row.negative ? value : -value);
      break;
    case "investment":
    case "invoice_payment":
    case "debt_payment":
      credit(row.accountId, -value);
      break;
    case "transfer":
      credit(row.accountId, -value);
      credit(row.toAccountId, value);
      break;
    case "adjustment":
      credit(row.accountId, row.negative ? -value : value);
      break;
  }
  return out;
}

/** The day money moved (settled) or is expected to move (pending). */
export function cashDay(row: LedgerRow): Day {
  if (row.status === "paid") return row.settledOn ?? row.date;
  return row.dueDate ?? row.date;
}

/** Balance of each account at the end of `asOf`, counting only settled rows. */
export function balances(accounts: AccountRow[], rows: LedgerRow[], asOf: Day): Map<string, Cents> {
  const result = new Map<string, Cents>();
  const opening = new Map<string, Day>();
  for (const account of accounts) {
    result.set(account.id, account.openingDate <= asOf ? cents(account.openingBalance) : 0n);
    opening.set(account.id, account.openingDate);
  }
  for (const row of rows) {
    if (row.status !== "paid") continue;
    const day = cashDay(row);
    if (day > asOf) continue;
    for (const effect of effects(row)) {
      const start = opening.get(effect.accountId);
      // Movements before the opening date are already inside the opening balance.
      if (start === undefined || day < start) continue;
      result.set(effect.accountId, (result.get(effect.accountId) ?? 0n) + effect.cents);
    }
  }
  return result;
}

/** Spendable: balance minus what the bank holds. Overdraft is never money. */
export function available(account: AccountRow, balance: Cents): Cents {
  return balance - cents(account.blocked);
}
