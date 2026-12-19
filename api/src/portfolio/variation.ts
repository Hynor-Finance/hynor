/**
 * Why the wallet changed in a month (REV05 p. 19, "Carteira"): new money,
 * proventos and market, apart. Pure.
 *
 * - The value moves by trades and by prices: `market = end − start − (bought − sold)`.
 *   A purchase paid with cash already at the broker is not new money, so
 *   **new money** comes from the broker cash statement — deposits minus
 *   withdrawals — when it covers the whole month. Without it, it is
 *   estimated from the trades and says so.
 * - Proventos credited are income, outside the wallet's value; the result in
 *   reais is market plus proventos.
 * - The return is time-weighted, so new money does not look like profit.
 * - Days priced by the last trade (no quote) make the market part partial.
 */

import { formatFixed, MONEY } from "../common/decimal.ts";
import { cumulativeTwr, type Day as ValueDay } from "./performance.ts";

const money = (units: bigint) => formatFixed(units, MONEY);

export type Variation = {
  month: string;
  from: string;
  to: string;
  start: string;
  end: string;
  bought: string;
  sold: string;
  newMoney: string;
  newMoneySource: "statement" | "trades";
  /**
   * New money that stayed as cash at the broker (positive) or cash already
   * there that paid for purchases (negative): what closes
   * `start + newMoney − toCash + market = end`.
   */
  toCash: string;
  proventos: string;
  market: string;
  result: string;
  twr: number | null;
  partial: boolean;
};

export function explainMonth(input: {
  month: string;
  days: ValueDay[];
  today: string;
  proventos: bigint;
  /** Deposits minus withdrawals from statements that cover the whole month; null when they do not. */
  statementFlow: bigint | null;
  /** True when some position has no quote and is valued by its last trade. */
  lastTradePriced: boolean;
}): Variation | null {
  const first = `${input.month}-01`;
  const window = input.days.filter((day) => day.date >= first && day.date.slice(0, 7) === input.month && day.date <= input.today);
  if (window.length === 0) return null;
  const before = input.days.filter((day) => day.date < first).at(-1);
  const startValue = before?.value ?? 0n;
  const endValue = window.at(-1)!.value;
  const bought = window.reduce((sum, day) => sum + day.bought, 0n);
  const sold = window.reduce((sum, day) => sum + day.sold, 0n);
  const trades = bought - sold;
  const market = endValue - startValue - trades;
  const newMoney = input.statementFlow ?? trades;
  const toCash = newMoney - trades;
  const twr = cumulativeTwr(window, startValue).at(-1) ?? null;
  return {
    month: input.month,
    from: before?.date ?? window[0]!.date,
    to: window.at(-1)!.date,
    start: money(startValue),
    end: money(endValue),
    bought: money(bought),
    sold: money(sold),
    newMoney: money(newMoney),
    newMoneySource: input.statementFlow === null ? "trades" : "statement",
    toCash: money(toCash),
    proventos: money(input.proventos),
    market: money(market),
    result: money(market + input.proventos),
    twr: Number.isFinite(twr) ? twr : null,
    partial: input.lastTradePriced,
  };
}
