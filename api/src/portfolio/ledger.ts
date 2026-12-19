/**
 * The ledger: positions derived from entries.
 *
 * **Entries are the only source of truth** (docs/04-dados.md). Quantity,
 * average price and realized result are never stored — they are recomputed
 * from the full list, deterministically, so replaying the history always
 * yields the same state, and deleting a wrong entry fixes everything after it.
 *
 * Pure: no database, no clock. The service feeds it rows, the tests feed it
 * literals.
 */

import { amount, divRound, MONEY, PRICE, QTY, rescale } from "../common/decimal.ts";

/**
 * Internal scale for cost and result: quantity × price, exact. Rounding the
 * cost removed by each sale to the cent would nudge the average price of what
 * is left (1751,225 → 1751,23); carried at this scale, it does not move.
 */
export const EXACT = QTY + PRICE;

export type EntryKind = "buy" | "sell" | "split";

export type LedgerEntry = {
  id: string;
  assetId: string;
  type: EntryKind;
  /** `AAAA-MM-DD`. */
  date: string;
  /** Scale 8. Zero for splits. */
  quantity: bigint;
  /** Scale 6. Zero for splits. */
  price: bigint;
  /** Scale 2. */
  fees: bigint;
  /** Splits only: `from` old shares become `to` new ones (1→2 split, 10→1 reverse). */
  splitFrom?: number;
  splitTo?: number;
  /** Tie-breaker for the same date and kind: insertion order. */
  seq: number;
};

export type Holding = {
  assetId: string;
  /** Scale 8. */
  quantity: bigint;
  /** What the current quantity cost, fees included. Scale 2, rounded from `costExact`. */
  cost: bigint;
  /** Result of every sale so far: proceeds minus the cost of what was sold. Scale 2. */
  realized: bigint;
  /** The same two, at `EXACT` scale — what the arithmetic runs on. */
  costExact: bigint;
  realizedExact: bigint;
  /** Last traded price, split-adjusted. The valuation until quotes exist. Scale 6. */
  lastPrice: bigint;
  lastPriceDate: string;
};

export class LedgerError extends Error {
  readonly entry: LedgerEntry;
  /** Quantity held right before the offending entry. Scale 8. */
  readonly held: bigint;

  constructor(entry: LedgerEntry, held: bigint) {
    super(`Sale of more than held (${entry.id}).`);
    this.entry = entry;
    this.held = held;
  }
}

/**
 * Same-day order: a split takes effect at the open (trades that day are
 * already post-split), then purchases, then sales — so a day trade recorded
 * sale-first still nets to zero instead of failing as an oversell.
 */
const KIND_ORDER: Record<EntryKind, number> = { split: 0, buy: 1, sell: 2 };

export function chronological(a: LedgerEntry, b: LedgerEntry): number {
  return a.date.localeCompare(b.date) || KIND_ORDER[a.type] - KIND_ORDER[b.type] || a.seq - b.seq;
}

function emptyHolding(assetId: string, date: string): Holding {
  return { assetId, quantity: 0n, cost: 0n, realized: 0n, costExact: 0n, realizedExact: 0n, lastPrice: 0n, lastPriceDate: date };
}

const exact = (money: bigint) => rescale(money, MONEY, EXACT);

function settle(holding: Holding): void {
  holding.cost = rescale(holding.costExact, EXACT, MONEY);
  holding.realized = rescale(holding.realizedExact, EXACT, MONEY);
}

/** One entry applied to one holding. Mutates; throws `LedgerError` on oversell. */
export function apply(holding: Holding, entry: LedgerEntry): void {
  applyExact(holding, entry);
  settle(holding);
}

function applyExact(holding: Holding, entry: LedgerEntry): void {
  switch (entry.type) {
    case "buy":
      holding.quantity += entry.quantity;
      // What was actually paid, in cents, as the brokerage note shows it.
      holding.costExact += exact(amount(entry.quantity, entry.price) + entry.fees);
      holding.lastPrice = entry.price;
      holding.lastPriceDate = entry.date;
      return;

    case "sell": {
      if (entry.quantity > holding.quantity) throw new LedgerError(entry, holding.quantity);
      // Proportional cost leaves the average price untouched — selling does
      // not change what the rest cost. Selling everything takes the exact
      // remainder, so no rounding cent is left behind on a closed position.
      const soldCost =
        entry.quantity === holding.quantity
          ? holding.costExact
          : divRound(holding.costExact * entry.quantity, holding.quantity);
      const proceeds = exact(amount(entry.quantity, entry.price) - entry.fees);
      holding.realizedExact += proceeds - soldCost;
      holding.costExact -= soldCost;
      holding.quantity -= entry.quantity;
      holding.lastPrice = entry.price;
      holding.lastPriceDate = entry.date;
      return;
    }

    case "split": {
      const from = BigInt(entry.splitFrom ?? 1);
      const to = BigInt(entry.splitTo ?? 1);
      // Rounded down: a fraction that does not exist after a reverse split is
      // sold by the broker, and that sale is its own entry.
      holding.quantity = (holding.quantity * to) / from;
      holding.lastPrice = divRound(holding.lastPrice * from, to);
      return;
    }
  }
}

/** Replays every entry. Holdings come back keyed by asset, including closed ones. */
export function replay(entries: LedgerEntry[]): Map<string, Holding> {
  const holdings = new Map<string, Holding>();
  for (const entry of [...entries].sort(chronological)) {
    const holding = holdings.get(entry.assetId) ?? emptyHolding(entry.assetId, entry.date);
    apply(holding, entry);
    holdings.set(entry.assetId, holding);
  }
  return holdings;
}

/** Current value at the last known price. Scale 2. */
export function valueOf(holding: Holding): bigint {
  return amount(holding.quantity, holding.lastPrice);
}

/** Average cost per unit, scale 6. Zero for an empty position. */
export function averagePrice(holding: Holding): bigint {
  if (holding.quantity === 0n) return 0n;
  // cost (scale 14) → price (scale 6) per unit (scale 8).
  return divRound(holding.costExact * 10n ** BigInt(PRICE + QTY - EXACT), holding.quantity);
}

/**
 * Portfolio value after each distinct trade date, priced at the last trade
 * known on that date. The home card's sparkline until real quotes exist.
 */
export function valueSeries(entries: LedgerEntry[]): { date: string; value: bigint }[] {
  const holdings = new Map<string, Holding>();
  const series: { date: string; value: bigint }[] = [];

  for (const entry of [...entries].sort(chronological)) {
    const holding = holdings.get(entry.assetId) ?? emptyHolding(entry.assetId, entry.date);
    apply(holding, entry);
    holdings.set(entry.assetId, holding);

    const total = [...holdings.values()].reduce((sum, item) => sum + valueOf(item), 0n);
    const last = series.at(-1);
    if (last?.date === entry.date) last.value = total;
    else series.push({ date: entry.date, value: total });
  }
  return series;
}
