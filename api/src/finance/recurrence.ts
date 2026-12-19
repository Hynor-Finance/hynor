/** Occurrences of a repeating commitment, and what it costs per month and per year. */

import { addDays, addMonths, parts, type Day } from "./dates.ts";
import type { Frequency, RecurrenceKind } from "./enums.ts";
import { cents, divRound, type Cents } from "./money.ts";

export type RecurrenceRow = {
  id: string;
  kind: RecurrenceKind;
  description: string;
  amount: string;
  estimated: boolean;
  categoryId: string | null;
  accountId: string | null;
  cardId: string | null;
  frequency: Frequency;
  startDate: Day;
  endDate: Day | null;
  subscription: boolean;
  autoDebit: boolean;
  canceledAt: Date | null;
};

/** Dates of the recurrence within `[from, to]`, inclusive. */
export function occurrences(rec: Pick<RecurrenceRow, "frequency" | "startDate" | "endDate" | "canceledAt">, from: Day, to: Day): Day[] {
  if (rec.canceledAt) return [];
  const end = rec.endDate && rec.endDate < to ? rec.endDate : to;
  const out: Day[] = [];
  const anchor = parts(rec.startDate).day;
  for (let index = 0, day = rec.startDate; day <= end && index < 2_000; index += 1) {
    if (day >= from) out.push(day);
    day =
      rec.frequency === "weekly"
        ? addDays(rec.startDate, 7 * (index + 1))
        : addMonths(rec.startDate, rec.frequency === "monthly" ? index + 1 : 12 * (index + 1), anchor);
  }
  return out;
}

/** Monthly equivalent: weekly × 52 / 12, yearly / 12. */
export function monthlyCost(rec: Pick<RecurrenceRow, "frequency" | "amount">): Cents {
  const value = cents(rec.amount);
  if (rec.frequency === "monthly") return value;
  if (rec.frequency === "weekly") return divRound(value * 52n, 12n);
  return divRound(value, 12n);
}

export function yearlyCost(rec: Pick<RecurrenceRow, "frequency" | "amount">): Cents {
  const value = cents(rec.amount);
  if (rec.frequency === "monthly") return value * 12n;
  if (rec.frequency === "weekly") return value * 52n;
  return value;
}

export function nextOccurrence(rec: RecurrenceRow, today: Day): Day | null {
  return occurrences(rec, today, addMonths(today, 13))[0] ?? null;
}
