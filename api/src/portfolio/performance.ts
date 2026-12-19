/**
 * Valuation over time, and the returns derived from it.
 *
 * Pure, like the ledger. The service hands in entries and market series; this
 * module answers "what was the wallet worth each day", "how much did it earn
 * independently of when money went in" (TWR) and "what rate did the money
 * actually get" (TIR/XIRR), next to CDI and Ibovespa over the same days.
 *
 * Money stays in `bigint`. Returns are ratios — `number` is fine for them, the
 * same way the UI's percentages are (docs/04-dados.md, "Métricas").
 */

import { amount, divRound, PRICE, rescale } from "../common/decimal.ts";
import { apply, chronological, type Holding, type LedgerEntry } from "./ledger.ts";

/** Scale of stored market values (`market/sources.ts` → `MARKET`). */
const MARKET = 8;

export type SeriesPoints = { dates: string[]; values: bigint[] };

/** Strings from the database (scale 8) → sorted arrays for binary search. */
export function toSeries(points: { date: string; value: string }[]): SeriesPoints {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return {
    dates: sorted.map((point) => point.date),
    values: sorted.map((point) => {
      const [whole = "0", fraction = ""] = point.value.split(".");
      return BigInt(whole + fraction.padEnd(MARKET, "0").slice(0, MARKET));
    }),
  };
}

/** Index of the last point on or before `date`, or -1. */
export function lastIndexOnOrBefore(series: SeriesPoints, date: string): number {
  let low = 0;
  let high = series.dates.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (series.dates[middle]! <= date) {
      found = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

export type Quote = { price: bigint; date: string };

/**
 * Prices per asset, in reais, as of any date.
 *
 * A dollar quote is converted with the PTAX of the same day or the last one
 * before it. Without a PTAX on or before that day there is no price in reais —
 * `null`, and the wallet falls back to the last price entered.
 */
export class PriceBook {
  private readonly series: Map<string, { points: SeriesPoints; currency: string }>;
  private readonly fx: SeriesPoints | null;

  constructor(series: Map<string, { points: SeriesPoints; currency: string }>, usdbrl: SeriesPoints | null) {
    this.series = series;
    this.fx = usdbrl;
  }

  /** A copy with more series — fixed-income curves priced like quotes. */
  with(extra: Map<string, SeriesPoints>): PriceBook {
    const series = new Map(this.series);
    for (const [assetId, points] of extra) series.set(assetId, { points, currency: "BRL" });
    return new PriceBook(series, this.fx);
  }

  has(assetId: string): boolean {
    return (this.series.get(assetId)?.points.dates.length ?? 0) > 0;
  }

  private at(assetId: string, index: number): Quote | null {
    const entry = this.series.get(assetId);
    if (!entry || index < 0) return null;
    const date = entry.points.dates[index]!;
    let value = entry.points.values[index]!;
    if (entry.currency === "USD") {
      if (!this.fx) return null;
      const fxIndex = lastIndexOnOrBefore(this.fx, date);
      if (fxIndex < 0) return null;
      value = divRound(value * this.fx.values[fxIndex]!, 10n ** BigInt(MARKET));
    } else if (entry.currency !== "BRL") return null;
    return { price: rescale(value, MARKET, PRICE), date };
  }

  /** Close on `date`, or the last one before it. */
  on(assetId: string, date: string): Quote | null {
    const entry = this.series.get(assetId);
    if (!entry) return null;
    return this.at(assetId, lastIndexOnOrBefore(entry.points, date));
  }

  /** The close before the one returned by `on` — for the day's change. */
  before(assetId: string, date: string): Quote | null {
    const entry = this.series.get(assetId);
    if (!entry) return null;
    return this.at(assetId, lastIndexOnOrBefore(entry.points, date) - 1);
  }
}

export type Mark = { price: bigint; date: string; source: "quote" | "last-trade" };

/**
 * The price a holding is worth on `date`: the quote, unless a trade entered
 * for that asset is more recent — a purchase today at 37,10 says more about
 * today than yesterday's close.
 */
export function markPrice(holding: Holding, book: PriceBook | null, date: string): Mark {
  const quote = book?.on(holding.assetId, date);
  if (quote && quote.date >= holding.lastPriceDate) return { ...quote, source: "quote" };
  return { price: holding.lastPrice, date: holding.lastPriceDate, source: "last-trade" };
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export type Day = {
  date: string;
  /** End-of-day value of what is held. Scale 2. */
  value: bigint;
  /** Money that went in that day (purchases, fees included). Scale 2. */
  bought: bigint;
  /** Money that came out (sales, net of fees). Scale 2. */
  sold: bigint;
};

/**
 * Wallet value at the end of every calendar day from the first entry to `to`.
 * Weekends repeat Friday's prices; that is a zero return, not a gap.
 */
export function dailyValues(entries: LedgerEntry[], book: PriceBook | null, to: string): Day[] {
  const sorted = [...entries].sort(chronological);
  if (sorted.length === 0) return [];

  const holdings = new Map<string, Holding>();
  const days: Day[] = [];
  let cursor = 0;

  for (let date = sorted[0]!.date; date <= to; date = addDays(date, 1)) {
    let bought = 0n;
    let sold = 0n;
    while (cursor < sorted.length && sorted[cursor]!.date === date) {
      const entry = sorted[cursor++]!;
      const holding = holdings.get(entry.assetId) ?? {
        assetId: entry.assetId,
        quantity: 0n,
        cost: 0n,
        realized: 0n,
        costExact: 0n,
        realizedExact: 0n,
        lastPrice: 0n,
        lastPriceDate: entry.date,
      };
      apply(holding, entry);
      holdings.set(entry.assetId, holding);
      if (entry.type === "buy") bought += amount(entry.quantity, entry.price) + entry.fees;
      if (entry.type === "sell") sold += amount(entry.quantity, entry.price) - entry.fees;
    }

    let value = 0n;
    for (const holding of holdings.values()) {
      if (holding.quantity > 0n) value += amount(holding.quantity, markPrice(holding, book, date).price);
    }
    days.push({ date, value, bought, sold });
  }
  return days;
}

/**
 * One day's return, time-weighted: purchases count from the start of the
 * day, sales at the end. With that convention the denominator only vanishes
 * when nothing was held and nothing was bought — a day that has no return.
 */
export function dayReturn(previousValue: bigint, day: Day): number {
  const base = previousValue + day.bought;
  if (base <= 0n) return 0;
  return Number(day.value + day.sold) / Number(base) - 1;
}

/** Cumulative TWR after each day of `days` (the first one is the base, at 0). */
export function cumulativeTwr(days: Day[], baseValue: bigint): number[] {
  const out: number[] = [];
  let growth = 1;
  let previous = baseValue;
  for (const day of days) {
    growth *= 1 + dayReturn(previous, day);
    previous = day.value;
    out.push(growth - 1);
  }
  return out;
}

// --------------------------------------------------------------------- XIRR

export type Flow = { date: string; amount: number };

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;

/**
 * Rate that zeroes the flows' net present value — XIRR. The rate is per
 * `basisDays`: 365 gives the spreadsheet's annual figure; the length of the
 * period gives the rate over the period itself, which is what a short window
 * needs — 10% in two days is 1,1^182 per year, a number Newton cannot reach
 * and nobody should read. Newton from 10%, then bisection if Newton leaves
 * the domain or stalls. `null` without a sign change: there is no rate.
 */
export function xirr(flows: Flow[], basisDays = 365): number | null {
  const relevant = flows.filter((flow) => flow.amount !== 0);
  if (!relevant.some((flow) => flow.amount > 0) || !relevant.some((flow) => flow.amount < 0)) return null;
  const origin = relevant.reduce((first, flow) => (flow.date < first ? flow.date : first), relevant[0]!.date);
  const terms = relevant.map((flow) => ({ t: daysBetween(origin, flow.date) / basisDays, amount: flow.amount }));

  const npv = (rate: number) => terms.reduce((sum, term) => sum + term.amount / (1 + rate) ** term.t, 0);
  const slope = (rate: number) =>
    terms.reduce((sum, term) => sum - (term.t * term.amount) / (1 + rate) ** (term.t + 1), 0);

  let rate = 0.1;
  for (let i = 0; i < 50; i++) {
    const value = npv(rate);
    const derivative = slope(rate);
    if (!Number.isFinite(value) || !Number.isFinite(derivative) || derivative === 0) break;
    const next = rate - value / derivative;
    if (!Number.isFinite(next) || next <= -0.999999) break;
    if (Math.abs(next - rate) < 1e-10) return next;
    rate = next;
  }

  let low = -0.999999;
  let high = 100;
  if (Math.sign(npv(low)) === Math.sign(npv(high))) return null;
  for (let i = 0; i < 200; i++) {
    const middle = (low + high) / 2;
    if (Math.sign(npv(middle)) === Math.sign(npv(low))) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

// --------------------------------------------------------------- benchmarks

/** CDI accumulated over the days in `(from, to]`: Π(1 + taxa/100) − 1. */
export function cdiFactorSeries(rates: SeriesPoints, dates: string[]): number[] {
  const out: number[] = [];
  let growth = 1;
  let index = rates.dates.findIndex((date) => date > (dates[0] ?? ""));
  if (index < 0) index = rates.dates.length;
  for (const date of dates.slice(1)) {
    while (index < rates.dates.length && rates.dates[index]! <= date) {
      growth *= 1 + Number(rates.values[index]!) / 10 ** MARKET / 100;
      index++;
    }
    out.push(growth - 1);
  }
  return [0, ...out];
}

/** An index's return from the first date of `dates` to each date, forward-filled. */
export function indexReturnSeries(closes: SeriesPoints, dates: string[]): (number | null)[] {
  const baseIndex = lastIndexOnOrBefore(closes, dates[0] ?? "");
  if (baseIndex < 0) return dates.map(() => null);
  const base = Number(closes.values[baseIndex]!);
  return dates.map((date) => {
    const index = lastIndexOnOrBefore(closes, date);
    return index < 0 ? null : Number(closes.values[index]!) / base - 1;
  });
}

// ------------------------------------------------------------------ periods

export const PERIODS = ["mtd", "ytd", "12m", "all"] as const;
export type Period = (typeof PERIODS)[number];

/**
 * Base date of a period — the close the returns are measured from. Never
 * before the day preceding the first entry: before that there was nothing.
 */
export function periodBase(period: Period, today: string, firstEntry: string): string {
  const inception = addDays(firstEntry, -1);
  const [year, month] = today.split("-").map(Number) as [number, number];
  const candidate =
    period === "mtd"
      ? addDays(`${year}-${String(month).padStart(2, "0")}-01`, -1)
      : period === "ytd"
        ? `${year - 1}-12-31`
        : period === "12m"
          ? `${year - 1}${today.slice(4)}`
          : inception;
  return candidate > inception ? candidate : inception;
}

export type PeriodResult = {
  base: string;
  end: string;
  /** Time-weighted return of the wallet. */
  twr: number;
  /** Money-weighted return, as the rate over the period (not annualized). */
  irr: number | null;
  /** The same TIR per year — only meaningful from one year on. */
  irrAnnual: number | null;
  cdi: number;
  ibovespa: number | null;
  series: { date: string; portfolio: number; cdi: number; ibovespa: number | null }[];
};

/** Keeps at most `limit` points, always the first and the last. */
export function downsample<T>(items: T[], limit: number): T[] {
  if (items.length <= limit) return items;
  const step = (items.length - 1) / (limit - 1);
  return Array.from({ length: limit }, (_, i) => items[Math.round(i * step)]!);
}

/** Cents → reais as a number: XIRR works on ratios, never on stored money. */
const toReais = (cents: bigint) => Number(cents) / 100;

export function periodResult(
  days: Day[],
  period: Period,
  today: string,
  benchmarks: { cdi: SeriesPoints; ibovespa: SeriesPoints },
): PeriodResult | null {
  if (days.length === 0) return null;
  const base = periodBase(period, today, days[0]!.date);
  const baseIndex = days.findIndex((day) => day.date > base) - 1;
  const window = days.filter((day) => day.date > base && day.date <= today);
  if (window.length === 0) return null;

  const baseValue = baseIndex >= 0 ? days[baseIndex]!.value : 0n;
  const twr = cumulativeTwr(window, baseValue);
  const dates = [base, ...window.map((day) => day.date)];
  const cdi = cdiFactorSeries(benchmarks.cdi, dates);
  const ibovespa = indexReturnSeries(benchmarks.ibovespa, dates);

  const end = window.at(-1)!;
  const flows: Flow[] = [];
  if (baseValue > 0n) flows.push({ date: base, amount: -toReais(baseValue) });
  for (const day of window) {
    if (day.bought) flows.push({ date: day.date, amount: -toReais(day.bought) });
    if (day.sold) flows.push({ date: day.date, amount: toReais(day.sold) });
  }
  flows.push({ date: end.date, amount: toReais(end.value) });
  // From the first flow, not the base: money that went in on day 2 of the
  // window earned its rate over the days it was there.
  const span = Math.max(1, daysBetween(flows[0]!.date, end.date));
  const irr = xirr(flows, span);
  const annual = irr === null ? null : (1 + irr) ** (365 / span) - 1;
  const years = span / 365;

  const series = dates.map((date, index) => ({
    date,
    portfolio: index === 0 ? 0 : twr[index - 1]!,
    cdi: cdi[index]!,
    ibovespa: ibovespa[index]!,
  }));

  return {
    base,
    end: end.date,
    twr: twr.at(-1)!,
    irr,
    irrAnnual: years >= 1 ? annual : null,
    cdi: cdi.at(-1)!,
    ibovespa: ibovespa.at(-1) ?? null,
    series: downsample(series, 240),
  };
}
