/**
 * Credit cards: which invoice a purchase falls into, how installments spread,
 * and the state of each invoice.
 *
 * Convention: invoice "month M" closes on `closingDay` of M. A purchase on or
 * after the closing day goes to the next invoice. The due date is `dueDay` of
 * M when it comes after the closing day, otherwise of M + 1.
 */

import { addMonths, dayOfMonth, monthStart, parts, type Day } from "./dates.ts";
import type { LedgerRow } from "./ledger.ts";
import { cents, sum, split, type Cents } from "./money.ts";

export type CardRow = {
  id: string;
  name: string;
  limitAmount: string;
  closingDay: number;
  dueDay: number;
  payAccountId: string | null;
  parentId: string | null;
  archivedAt: Date | null;
};

/** First day of the invoice month a purchase on `date` belongs to. */
export function invoiceMonthOf(card: Pick<CardRow, "closingDay">, date: Day): Day {
  const month = monthStart(date);
  return parts(date).day >= card.closingDay ? addMonths(month, 1) : month;
}

export function closingDate(card: Pick<CardRow, "closingDay">, invoiceMonth: Day): Day {
  return dayOfMonth(invoiceMonth, card.closingDay);
}

export function dueDate(card: Pick<CardRow, "closingDay" | "dueDay">, invoiceMonth: Day): Day {
  const month = card.dueDay > card.closingDay ? invoiceMonth : addMonths(invoiceMonth, 1);
  return dayOfMonth(month, card.dueDay);
}

export type Installment = { installment: number; invoiceMonth: Day; amount: Cents };

/** A purchase of `total` in `count` installments: one per invoice, the remainder cents in the first. */
export function installments(card: Pick<CardRow, "closingDay">, date: Day, total: Cents, count: number): Installment[] {
  const first = invoiceMonthOf(card, date);
  return split(total, count).map((amount, index) => ({
    installment: index + 1,
    invoiceMonth: addMonths(first, index),
    amount,
  }));
}

export type InvoiceStatus = "open" | "closed" | "paid" | "partial" | "overdue";

export type Invoice = {
  cardId: string;
  month: Day;
  closingDate: Day;
  dueDate: Day;
  total: Cents;
  paid: Cents;
  remaining: Cents;
  status: InvoiceStatus;
  items: number;
};

/** Signed charge of a card row: purchases add, refunds (negative) subtract. */
export function charge(row: LedgerRow): Cents {
  const value = cents(row.amount);
  return row.negative ? -value : value;
}

export function invoices(card: CardRow, rows: LedgerRow[], today: Day): Invoice[] {
  const byMonth = new Map<Day, { total: Cents; paid: Cents; items: number }>();
  const bucket = (month: Day) => {
    let entry = byMonth.get(month);
    if (!entry) byMonth.set(month, (entry = { total: 0n, paid: 0n, items: 0 }));
    return entry;
  };

  for (const row of rows) {
    if (row.cardId !== card.id || !row.invoiceMonth) continue;
    if (row.kind === "expense") {
      const entry = bucket(row.invoiceMonth);
      entry.total += charge(row);
      entry.items += 1;
    } else if (row.kind === "invoice_payment" && row.status === "paid") {
      bucket(row.invoiceMonth).paid += cents(row.amount);
    }
  }

  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, { total, paid, items }]) => {
      const closing = closingDate(card, month);
      const due = dueDate(card, month);
      const remaining = total - paid > 0n ? total - paid : 0n;
      let status: InvoiceStatus;
      if (total > 0n && remaining === 0n) status = "paid";
      else if (today < closing) status = "open";
      else if (today > due && remaining > 0n) status = paid > 0n ? "partial" : "overdue";
      else status = paid > 0n ? "partial" : "closed";
      return { cardId: card.id, month, closingDate: closing, dueDate: due, total, paid, remaining, status, items };
    });
}

/** Limit used: everything charged and not yet paid, future installments included. */
export function usedLimit(card: CardRow, rows: LedgerRow[], today: Day): Cents {
  return sum(invoices(card, rows, today).map((invoice) => invoice.remaining));
}
