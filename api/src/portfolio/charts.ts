/**
 * Series for the charts: the wallet's value over a range, and its return next
 * to CDI and Ibovespa. Pure; the service fetches, this shapes.
 *
 * Shapes match the dashboard's `PerformanceSeries` and `BenchmarkComparison`.
 */

import { amount, formatFixed, MONEY, PRICE, rescale } from "../common/decimal.ts";
import { replay, type Holding } from "./ledger.ts";
import { addDays, downsample, markPrice, periodResult, type Day, type Period, type PriceBook, type SeriesPoints } from "./performance.ts";
import type { EntryRow } from "./views.ts";

const MARKET = 8;
const money = (units: bigint) => formatFixed(units, MONEY);
/** A ratio as percentage points with two decimals — what the UI prints. */
const pct = (ratio: number | null) => (ratio === null || !Number.isFinite(ratio) ? null : Math.round(ratio * 10_000) / 100);
/** Noon UTC: the same calendar day on every screen of the Americas and Europe. */
const noon = (date: string) => `${date}T12:00:00.000Z`;

export type DailyRange = "1m" | "1y" | "all";
export type IntradayRange = "1d" | "7d";

export function buildDailyPerformance(days: Day[], range: DailyRange, today: string) {
  const start = range === "1m" ? addDays(today, -30) : range === "1y" ? addDays(today, -365) : "";
  const points = days.filter((day) => day.date >= start && day.date <= today);
  return {
    range,
    points: downsample(points, 400).map((day) => ({ at: noon(day.date), value: money(day.value) })),
  };
}

type Candle = { at: number; value: bigint };
export type IntradayInput = {
  /** Candles per asset id, scale 8, in the asset's currency. */
  candles: Map<string, { currency: string; points: { at: number; value: string }[] }>;
  /** USD→BRL candles, scale 8. */
  fx: { at: number; value: string }[];
};

const toUnits = (value: string) => {
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(MARKET, "0").slice(0, MARKET));
};

/** Last candle at or before `at`, by binary search over sorted candles. */
function lastAt(candles: Candle[], at: number): bigint | null {
  let low = 0;
  let high = candles.length - 1;
  let found: bigint | null = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (candles[middle]!.at <= at) {
      found = candles[middle]!.value;
      low = middle + 1;
    } else high = middle - 1;
  }
  return found;
}

/**
 * The wallet minute by minute over the last session (1D) or week (7D).
 *
 * Each asset moves with its own candles; before its first candle, and for
 * assets without a source, it holds the price it had at the start. Holdings
 * are those of each candle's day, so a purchase on Wednesday shows up on
 * Wednesday, not across the whole week.
 */
export function buildIntradayPerformance(
  entries: EntryRow[],
  book: PriceBook,
  input: IntradayInput,
  range: IntradayRange,
  dateOf: (ms: number) => string,
  fallbackFx: bigint | null,
) {
  const series = new Map<string, { currency: string; candles: Candle[] }>();
  for (const [assetId, data] of input.candles) {
    const candles = data.points.map((point) => ({ at: point.at, value: toUnits(point.value) })).sort((a, b) => a.at - b.at);
    if (candles.length) series.set(assetId, { currency: data.currency, candles });
  }
  const fx = input.fx.map((point) => ({ at: point.at, value: toUnits(point.value) })).sort((a, b) => a.at - b.at);

  const times = [...new Set([...series.values()].flatMap((item) => item.candles.map((candle) => candle.at)))].sort((a, b) => a - b);
  if (times.length < 2) return null;

  const holdingsByDate = new Map<string, Holding[]>();
  const holdingsOn = (date: string) => {
    if (!holdingsByDate.has(date)) {
      const open = [...replay(entries.filter((entry) => entry.date <= date)).values()].filter((holding) => holding.quantity > 0n);
      holdingsByDate.set(date, open);
    }
    return holdingsByDate.get(date)!;
  };

  const points = times.map((at) => {
    const date = dateOf(at);
    let value = 0n;
    for (const holding of holdingsOn(date)) {
      const own = series.get(holding.assetId);
      const candle = own ? lastAt(own.candles, at) : null;
      let unitPrice: bigint;
      if (candle === null) {
        // Before its first candle, or no source: the price it had the day before.
        unitPrice = markPrice(holding, book, addDays(date, -1)).price;
      } else if (own!.currency === "USD") {
        const rate = lastAt(fx, at) ?? fallbackFx;
        if (rate === null) {
          unitPrice = markPrice(holding, book, date).price;
        } else {
          unitPrice = rescale((candle * rate) / 10n ** BigInt(MARKET), MARKET, PRICE);
        }
      } else {
        unitPrice = rescale(candle, MARKET, PRICE);
      }
      value += amount(holding.quantity, unitPrice);
    }
    return { at: new Date(at).toISOString(), value: money(value) };
  });

  return { range, points: downsample(points, range === "1d" ? 120 : 200) };
}

/** The wallet against CDI and Ibovespa over a period, in percentage points. */
export function buildBenchmarks(
  days: Day[],
  period: Period,
  today: string,
  benchmarks: { cdi: SeriesPoints; ibovespa: SeriesPoints },
) {
  const result = periodResult(days, period, today, benchmarks);
  if (!result) return { period, available: false as const };

  const hasCdi = benchmarks.cdi.dates.some((date) => date > result.base && date <= result.end);
  const twr = pct(result.twr);
  const cdi = hasCdi ? pct(result.cdi) : null;
  return {
    period,
    available: true as const,
    base: result.base,
    end: result.end,
    portfolio: { twr, irr: pct(result.irr), irrAnnual: pct(result.irrAnnual) },
    cdi,
    ibovespa: pct(result.ibovespa),
    /**
     * How much of the CDI the wallet delivered — the number Brazilian investors
     * compare. Not below 0.1 p.p. of CDI: two days into a month, a 0.25% dip
     * is "−485% of the CDI", which says nothing.
     */
    percentOfCdi: cdi !== null && result.cdi >= 0.001 ? Math.round((result.twr / result.cdi) * 1000) / 10 : null,
    series: result.series.map((point) => ({
      date: point.date,
      portfolio: pct(point.portfolio)!,
      cdi: hasCdi ? pct(point.cdi) : null,
      ibovespa: pct(point.ibovespa),
    })),
  };
}
