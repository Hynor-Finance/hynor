/**
 * Investor goals: how far the wallet is from what the person set out to do.
 *
 * Three goals, each measured with what the dashboard already computes —
 * nothing here is a forecast with an assumed return:
 *
 * - **passive income**: the monthly average of the last twelve months of
 *   dividends, against the monthly income wanted;
 * - **wealth by a date**: today's invested value against the target, and the
 *   monthly contribution that would close the gap by then *without counting
 *   any return* — a floor, honest because it promises nothing;
 * - **monthly contribution**: money put in this month, net of withdrawals,
 *   against the amount planned, plus how many of the last twelve months met it.
 *
 * Pure: values in, view out. Money is scale-2 bigint.
 */

import { divRound, formatFixed, MONEY, percent } from "../common/decimal.ts";
import { lastTwelveMonths } from "./dividends.ts";
import type { LedgerEntry } from "./ledger.ts";
import { entryTotal } from "./views.ts";

export type Goals = {
  passiveIncome: bigint | null;
  wealth: { amount: bigint; date: string } | null;
  monthlyContribution: bigint | null;
};

const money = (units: bigint) => formatFixed(units, MONEY);

/** Whole months from `today`'s month to `date`'s, at least one while the date is ahead. */
export function monthsUntil(today: string, date: string): number {
  if (date <= today) return 0;
  const [y1, m1] = today.split("-").map(Number) as [number, number];
  const [y2, m2] = date.split("-").map(Number) as [number, number];
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1));
}

/**
 * Net money put into the wallet per month: purchases (with their costs) minus
 * what sales returned. Moving money from a CDB into stocks nets to nothing;
 * a deposit into a cash account counts, because it is new money invested.
 */
export function netFlows(entries: LedgerEntry[], months: string[]): Map<string, bigint> {
  const flows = new Map(months.map((month) => [month, 0n]));
  for (const entry of entries) {
    const month = entry.date.slice(0, 7);
    if (!flows.has(month) || entry.type === "split") continue;
    const total = entryTotal(entry);
    flows.set(month, flows.get(month)! + (entry.type === "buy" ? total : -total));
  }
  return flows;
}

export function buildGoalProgress(
  goals: Goals,
  input: { today: string; totalValue: bigint; dividendAverage: bigint; dividendsAvailable: boolean; entries: LedgerEntry[] },
) {
  const months = lastTwelveMonths(input.today);
  const flows = netFlows(input.entries, months);
  const thisMonth = flows.get(months.at(-1)!) ?? 0n;
  const average = divRound([...flows.values()].reduce((sum, value) => sum + value, 0n), 12n);

  let wealth = null;
  if (goals.wealth) {
    const missing = goals.wealth.amount > input.totalValue ? goals.wealth.amount - input.totalValue : 0n;
    const monthsLeft = monthsUntil(input.today, goals.wealth.date);
    wealth = {
      target: money(goals.wealth.amount),
      date: goals.wealth.date,
      current: money(input.totalValue),
      missing: money(missing),
      progress: percent(input.totalValue, goals.wealth.amount),
      monthsLeft,
      /** Per month until the date, with no return counted. `null` once the date has passed. */
      neededPerMonth: monthsLeft > 0 ? money(divRound(missing, BigInt(monthsLeft))) : null,
      reached: missing === 0n,
    };
  }

  return {
    passiveIncome:
      goals.passiveIncome === null
        ? null
        : {
            target: money(goals.passiveIncome),
            current: money(input.dividendAverage),
            progress: percent(input.dividendAverage, goals.passiveIncome),
            /** Dividends need market data; without it the average is not zero, it is unknown. */
            available: input.dividendsAvailable,
          },
    wealth,
    monthlyContribution:
      goals.monthlyContribution === null
        ? null
        : {
            target: money(goals.monthlyContribution),
            thisMonth: money(thisMonth),
            progress: percent(thisMonth > 0n ? thisMonth : 0n, goals.monthlyContribution),
            average: money(average),
            /** Months of the last twelve, this one included, that reached the target. */
            monthsMet: [...flows.values()].filter((value) => value >= goals.monthlyContribution!).length,
            months: [...flows].map(([month, value]) => ({ month, value: money(value) })),
          },
  };
}
