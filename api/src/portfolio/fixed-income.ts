/**
 * Bank fixed income: CDB, LCI, LCA and LC priced on the curve.
 *
 * These have no market quote. What they are worth on a day follows from the
 * contract — the rate and its indexer — and from public series (CDI, IPCA).
 * This module turns a contract into a **unit price series** (PU), starting at
 * `PU_START` on the application date. The service hands that series to the
 * `PriceBook` as if it were a quote, so wallet, performance, TWR and TIR treat
 * a CDB exactly like a stock: no second valuation path.
 *
 * One application = one asset. Each has its own start date, so its own PU; an
 * application of R$ 5.000 is 5 units at R$ 1.000.
 *
 * Pure: no database, no clock. Factors are `number` (they are ratios, like the
 * returns in `performance.ts`); the PU that comes out is fixed point.
 */

import { divRound, MONEY, PRICE, QTY } from "./decimal.ts";
import { addDays, lastIndexOnOrBefore, type SeriesPoints } from "./performance.ts";

export const PRODUCTS = ["cdb", "lci", "lca", "lc"] as const;
export type Product = (typeof PRODUCTS)[number];

export const INDEXERS = ["cdi", "pre", "ipca"] as const;
export type Indexer = (typeof INDEXERS)[number];

export const PRODUCT_LABEL: Record<Product, string> = { cdb: "CDB", lci: "LCI", lca: "LCA", lc: "LC" };

/** LCI and LCA are exempt for individuals. */
export const TAX_EXEMPT: ReadonlySet<Product> = new Set(["lci", "lca"]);

/** Unit price on the application date: R$ 1.000,00 (scale 6). */
export const PU_START = 1_000_000_000n;

export type Terms = {
  product: Product;
  indexer: Indexer;
  /**
   * Percent, as the contract states it:
   * - `cdi`: share of CDI (`110` = 110% do CDI);
   * - `pre`: yearly rate (`12.5` = 12,5% a.a.);
   * - `ipca`: yearly spread over IPCA (`6` = IPCA + 6% a.a.).
   */
  rate: number;
  /** Application date, `AAAA-MM-DD`. PU is `PU_START` here. */
  start: string;
  /** Maturity: the curve stops here. `null` = no maturity informed. */
  maturity: string | null;
};

const MARKET = 8;
const toNumber = (value: bigint) => Number(value) / 10 ** MARKET;

const isWeekday = (date: string) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6;
};

const daysInMonth = (date: string) => {
  const [year, month] = date.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

/**
 * Business days. The CDI series has exactly one point per business day, so
 * where it covers the date it *is* the calendar — holidays included. Past its
 * last point (today, before the BCB publishes) or with no CDI at all
 * (`MARKET_DATA=off`), weekdays stand in.
 */
function businessDay(cdi: SeriesPoints | null): (date: string) => boolean {
  if (!cdi || cdi.dates.length === 0) return isWeekday;
  const set = new Set(cdi.dates);
  const last = cdi.dates.at(-1)!;
  const first = cdi.dates[0]!;
  return (date) => (date >= first && date <= last ? set.has(date) : isWeekday(date));
}

export type CurveInputs = {
  /** CDI, % per business day (`bcb:12`). */
  cdi: SeriesPoints | null;
  /** IPCA, % per month, dated the 1st (`bcb:433`). */
  ipca: SeriesPoints | null;
};

/**
 * Can this contract be priced with what is available? A CDI-linked title
 * without the CDI series would sit at its principal and look like a 0% return
 * — better to say nothing and keep the last trade price.
 */
export function canPrice(terms: Terms, inputs: CurveInputs): boolean {
  if (terms.indexer === "cdi") return (inputs.cdi?.dates.length ?? 0) > 0;
  if (terms.indexer === "ipca") return (inputs.ipca?.dates.length ?? 0) > 0;
  return true;
}

/**
 * Growth of one day — the day that *starts* on `date`. A title applied on D
 * earns D's rate and is worth it at the end of D+1, the convention of the
 * CDI itself (the rate published for D is D → next business day).
 */
function dayFactor(terms: Terms, date: string, inputs: CurveInputs, isBusiness: (date: string) => boolean): number {
  let factor = 1;
  const business = isBusiness(date);

  if (terms.indexer === "cdi") {
    if (!business || !inputs.cdi) return 1;
    // Within the series a business day has its own rate (the calendar comes
    // from it). Past the last published one, that last rate repeats: the BCB
    // publishes the day after, and without this the PU would lag a day.
    const index = lastIndexOnOrBefore(inputs.cdi, date);
    if (index < 0) return 1;
    factor *= 1 + (toNumber(inputs.cdi.values[index]!) / 100) * (terms.rate / 100);
    return factor;
  }

  if (business) factor *= (1 + terms.rate / 100) ** (1 / 252);

  if (terms.indexer === "ipca" && inputs.ipca) {
    // Monthly IPCA spread over the month's calendar days. ANBIMA uses business
    // days and a projected IPCA for the open month; the difference shows up
    // in cents, and the last published month stands in for the projection.
    const month = `${date.slice(0, 7)}-01`;
    const index = lastIndexOnOrBefore(inputs.ipca, month);
    if (index >= 0) factor *= (1 + toNumber(inputs.ipca.values[index]!) / 100) ** (1 / daysInMonth(date));
  }
  return factor;
}

/**
 * PU at the end of every calendar day from `terms.start` to `to` (or the
 * maturity, whichever comes first). Weekends repeat Friday — a zero return,
 * not a gap, same as `dailyValues`.
 *
 * The values are scale 8 (the `PriceBook`'s market scale), BRL.
 */
export function puSeries(terms: Terms, inputs: CurveInputs, to: string): SeriesPoints {
  const end = terms.maturity && terms.maturity < to ? terms.maturity : to;
  const isBusiness = businessDay(inputs.cdi);
  const dates: string[] = [];
  const values: bigint[] = [];
  let growth = 1;

  for (let date = terms.start; date <= end; date = addDays(date, 1)) {
    if (date > terms.start) growth *= dayFactor(terms, addDays(date, -1), inputs, isBusiness);
    dates.push(date);
    // R$ 1.000 at scale 8 is 10¹¹: growth × 10¹¹ keeps every digit a double has.
    values.push(BigInt(Math.round(growth * 1e11)));
  }
  return { dates, values };
}

/** PU on `date` (scale 6), from a series built by `puSeries`. */
export function puOn(series: SeriesPoints, date: string): bigint | null {
  const index = lastIndexOnOrBefore(series, date);
  return index < 0 ? null : divRound(series.values[index]!, 10n ** BigInt(MARKET - PRICE));
}

// ------------------------------------------------------------------- tax

/**
 * Regressive income tax on fixed income, by days held:
 * up to 180 → 22,5%; 181–360 → 20%; 361–720 → 17,5%; more → 15%.
 * Returned as basis points so the arithmetic stays in integers.
 */
export function taxRateBps(daysHeld: number): bigint {
  if (daysHeld <= 180) return 2250n;
  if (daysHeld <= 360) return 2000n;
  if (daysHeld <= 720) return 1750n;
  return 1500n;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * Tax withheld on a gain (scale 2) after `daysHeld`. Zero on a loss and on
 * LCI/LCA. IOF (first 30 days) is not modelled: it is rare in practice and
 * the broker's note says the exact amount, which the person can correct.
 */
export function incomeTax(product: Product, gain: bigint, daysHeld: number): bigint {
  if (TAX_EXEMPT.has(product) || gain <= 0n) return 0n;
  return divRound(gain * taxRateBps(daysHeld), 10_000n);
}

/**
 * Units bought with `amount` reais at `PU_START`: exact, because R$ 1.000
 * divides any cent amount within scale 8 (R$ 0,01 = 0,00001 unit).
 */
export function unitsFor(amount: bigint): bigint {
  // amount scale 2 → units scale 8: amount × 10⁶ / 1000 (PU_START in reais).
  return (amount * 10n ** BigInt(QTY - MONEY)) / 1000n;
}

/** Display name: `CDB Banco Inter · 110% do CDI · 2027`. */
export function titleName(product: Product, issuer: string, indexer: Indexer, rate: number, maturity: string | null): string {
  const rateText = rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const yield_ =
    indexer === "cdi" ? `${rateText}% do CDI` : indexer === "pre" ? `${rateText}% a.a.` : `IPCA + ${rateText}%`;
  return [`${PRODUCT_LABEL[product]} ${issuer}`, yield_, maturity?.slice(0, 4)].filter(Boolean).join(" · ");
}
