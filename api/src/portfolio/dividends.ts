/**
 * Proventos: what the wallet received and will receive, from the sources'
 * per-share declarations and the wallet's own entries.
 *
 * Pure. The quantity of each payment is the one held at the end of the
 * data-com — replayed from the entries, so a purchase on that day counts and
 * a sale on it does not. Amounts are exact: quantity (scale 8) × per-share
 * value (scale 8), rounded once to cents.
 *
 * `total` is what reaches the account: JCP has 15% withheld at source, and
 * US dividends 30% (the treaty-less rate for Brazilian residents). Dividends
 * and FII income from the B3 are exempt. Gross and withheld go along, for the
 * income-tax report.
 */

import { b3IsinMatches, dividendSource, MARKET, type DividendKind } from "../market/sources.ts";
import { divRound, formatFixed, formatTrimmed, MONEY, percent } from "../common/decimal.ts";
import { daysBetween, openLots, taxRateBps } from "./fixed-income.ts";
import { chronological, replay } from "./ledger.ts";
import { lastIndexOnOrBefore, type SeriesPoints } from "./performance.ts";
import type { AssetRow, EntryRow } from "./views.ts";

export type DividendRow = {
  sourceKey: string;
  isin: string;
  exDate: string;
  payDate: string | null;
  /** Per share, scale 8, in `currency`. */
  value: string;
  kind: DividendKind;
  currency: string;
  relatedTo: string;
};

/**
 * Regressive tax on a coupon: the coupon per title (scale 8) times the units
 * of each purchase still held, at the bracket of that purchase's age.
 */
function couponTax(own: EntryRow[], perShare: bigint, payDate: string): bigint {
  let tax = 0n;
  for (const lot of openLots([...own].sort(chronological))) {
    const coupon = divRound(lot.quantity * perShare, 10n ** BigInt(8 + MARKET - MONEY));
    tax += divRound(coupon * taxRateBps(daysBetween(lot.date, payDate)), 10_000n);
  }
  return tax;
}

const WITHHOLDING_PERCENT: Record<string, bigint> = { jcp: 15n, usd: 30n };
const money = (units: bigint) => formatFixed(units, MONEY);
const units8 = (value: string) => {
  const [whole = "0", fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(MARKET, "0").slice(0, MARKET));
};

/** `AAAA-MM` of the twelve months ending in `today`'s, oldest first. */
export function lastTwelveMonths(today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 11 + index, 1));
    return date.toISOString().slice(0, 7);
  });
}

/** The date a payment counts on: when it is credited, or the data-com while that is unknown. */
const effectiveDate = (payment: { payDate: string | null; exDate: string }) => payment.payDate ?? payment.exDate;

export function buildDividends(
  assets: AssetRow[],
  entries: EntryRow[],
  rows: DividendRow[],
  today: string,
  usdbrl: SeriesPoints | null,
) {
  // Quantity held at the end of each data-com, per asset. One replay per date.
  const heldOn = new Map<string, Map<string, bigint>>();
  const quantityOn = (assetId: string, date: string) => {
    if (!heldOn.has(date)) {
      const holdings = replay(entries.filter((entry) => entry.date <= date));
      heldOn.set(date, new Map([...holdings].map(([id, holding]) => [id, holding.quantity])));
    }
    return heldOn.get(date)!.get(assetId) ?? 0n;
  };

  const payments = assets.flatMap((asset) => {
    const source = dividendSource(asset.symbol, asset.assetClass);
    if (!source) return [];
    const seen = new Set<string>();

    return rows.flatMap((row) => {
      if (row.sourceKey !== source.key) return [];
      if ((source.provider === "b3-company" || source.provider === "b3-fund") && !b3IsinMatches(asset.symbol, row.isin)) return [];
      // The B3 sometimes lists the same event twice.
      const id = `${asset.id}:${row.isin}:${row.exDate}:${row.payDate ?? ""}:${row.kind}:${row.relatedTo}:${row.value}`;
      if (seen.has(id)) return [];
      seen.add(id);

      const quantity = quantityOn(asset.id, row.exDate);
      if (quantity <= 0n) return [];

      // Per share in reais, scale 8. Dollars by the PTAX of the credit (or the data-com).
      let perShare = units8(row.value);
      const usd = row.currency === "USD";
      if (usd) {
        const index = usdbrl ? lastIndexOnOrBefore(usdbrl, effectiveDate(row)) : -1;
        if (index < 0) return [];
        perShare = divRound(perShare * usdbrl!.values[index]!, 10n ** BigInt(MARKET));
      }

      const gross = divRound(quantity * perShare, 10n ** BigInt(8 + MARKET - MONEY));
      const rate = row.kind === "jcp" ? WITHHOLDING_PERCENT.jcp! : usd ? WITHHOLDING_PERCENT.usd! : 0n;
      // A Tesouro coupon is taxed like the title: each purchase at the rate of its own age.
      const withholding =
        row.kind === "juros"
          ? couponTax(entries.filter((entry) => entry.assetId === asset.id && entry.date <= row.exDate), perShare, row.payDate ?? row.exDate)
          : divRound(gross * rate, 100n);
      const announced = row.payDate ? row.payDate > today : row.exDate > today;

      return [
        {
          id,
          assetId: asset.id,
          symbol: asset.symbol,
          name: asset.name,
          assetClass: asset.assetClass,
          kind: row.kind,
          exDate: row.exDate,
          payDate: row.payDate,
          perShare: formatTrimmed(perShare, MARKET, 2),
          quantity: formatTrimmed(quantity, 8, 0),
          gross: money(gross),
          withholding: money(withholding),
          total: money(gross - withholding),
          totalUnits: gross - withholding,
          currency: usd ? ("USD" as const) : ("BRL" as const),
          status: announced ? ("announced" as const) : ("paid" as const),
        },
      ];
    });
  });

  const months = lastTwelveMonths(today);
  const windowStart = `${months[0]}-01`;
  const inWindow = payments.filter((payment) => payment.status === "announced" || effectiveDate(payment) >= windowStart);
  const paid = inWindow.filter((payment) => payment.status === "paid");

  const byMonth = new Map(months.map((month) => [month, 0n]));
  for (const payment of paid) {
    const month = effectiveDate(payment).slice(0, 7);
    if (byMonth.has(month)) byMonth.set(month, byMonth.get(month)! + payment.totalUnits);
  }
  const total = [...byMonth.values()].reduce((sum, value) => sum + value, 0n);
  const projection = projectMonth(payments, entries, today);

  // Yield on what the open positions cost, not on their market value.
  const cost = [...replay(entries).values()].reduce((sum, holding) => sum + (holding.quantity > 0n ? holding.cost : 0n), 0n);

  const bySymbol = new Map<string, { symbol: string; name: string; assetClass: AssetRow["assetClass"]; total: bigint }>();
  for (const payment of paid) {
    const item = bySymbol.get(payment.assetId) ?? { symbol: payment.symbol, name: payment.name, assetClass: payment.assetClass, total: 0n };
    item.total += payment.totalUnits;
    bySymbol.set(payment.assetId, item);
  }

  return {
    available: true,
    months: [...byMonth].map(([month, value]) =>
      month === projection.month
        ? { month, value: money(value), projected: money(projection.total > value ? projection.total : value), estimated: money(projection.estimated) }
        : { month, value: money(value) },
    ),
    total: money(total),
    average: money(divRound(total, 12n)),
    yieldOnCost: percent(total, cost),
    // Newest first: announced (future) on top, the next one to be paid last among them.
    payments: inWindow
      .sort((a, b) => effectiveDate(b).localeCompare(effectiveDate(a)) || a.symbol.localeCompare(b.symbol))
      .map(({ totalUnits: _units, assetId: _asset, ...payment }) => payment),
    bySymbol: [...bySymbol.values()]
      .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : a.symbol.localeCompare(b.symbol)))
      .map((item) => ({ ...item, total: money(item.total), share: percent(item.total, total) })),
  };
}

type PaymentLike = {
  assetId: string;
  exDate: string;
  payDate: string | null;
  kind: DividendKind;
  perShare: string;
  currency: "BRL" | "USD";
  totalUnits: bigint;
};

/**
 * What the current month should pay in all: credited so far, plus announced
 * with a credit this month, plus an estimate for regular monthly payers that
 * have not announced yet.
 *
 * A monthly payer is an asset credited in each of the two previous months —
 * most FIIs, and some stocks. Its estimate repeats the last value per share
 * on today's quantity (net of JCP withholding). Anything else is left out:
 * guessing a quarterly dividend would make the bar promise money that may
 * not come.
 */
export function projectMonth(payments: PaymentLike[], entries: EntryRow[], today: string) {
  const month = today.slice(0, 7);
  const monthOf = (offset: number) => {
    const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1));
    return date.toISOString().slice(0, 7);
  };
  const previous = monthOf(-1);
  const beforePrevious = monthOf(-2);

  let total = 0n;
  const covered = new Set<string>();
  for (const payment of payments) {
    if (effectiveDate(payment).slice(0, 7) !== month) continue;
    total += payment.totalUnits;
    covered.add(payment.assetId);
  }

  const held = new Map([...replay(entries.filter((entry) => entry.date <= today))].map(([id, holding]) => [id, holding.quantity]));
  const lastBy = new Map<string, PaymentLike>();
  const months = new Map<string, Set<string>>();
  for (const payment of payments) {
    const paidMonth = effectiveDate(payment).slice(0, 7);
    if (!months.has(payment.assetId)) months.set(payment.assetId, new Set());
    months.get(payment.assetId)!.add(paidMonth);
    if (paidMonth < month) {
      const current = lastBy.get(payment.assetId);
      if (!current || effectiveDate(payment) > effectiveDate(current)) lastBy.set(payment.assetId, payment);
    }
  }

  let estimated = 0n;
  for (const [assetId, last] of lastBy) {
    if (covered.has(assetId)) continue;
    const seen = months.get(assetId)!;
    if (!seen.has(previous) || !seen.has(beforePrevious)) continue;
    const quantity = held.get(assetId) ?? 0n;
    if (quantity <= 0n || last.currency === "USD") continue;
    const gross = divRound(quantity * units8(last.perShare), 10n ** BigInt(8 + MARKET - MONEY));
    const withholding = last.kind === "jcp" ? divRound(gross * WITHHOLDING_PERCENT.jcp!, 100n) : 0n;
    estimated += gross - withholding;
  }

  return { month, total: total + estimated, estimated };
}

/** Market data off: the same shape, empty, saying why. */
export function emptyDividends(today: string, reason: "off") {
  return {
    available: false,
    reason,
    months: lastTwelveMonths(today).map((month) => ({ month, value: "0.00" })),
    total: "0.00",
    average: "0.00",
    yieldOnCost: 0,
    payments: [],
    bySymbol: [],
  };
}
