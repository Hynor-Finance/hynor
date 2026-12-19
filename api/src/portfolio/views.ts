/**
 * Ledger → the payloads the dashboard already reads.
 *
 * Each builder returns exactly the shape of a type in the dashboard's
 * `src/types/domain.ts` (`Wallet`, `Portfolio`, `HistorySummary`…), so moving
 * a route from the mock to the API changes no component.
 *
 * Pure, like the ledger: rows in, JSON out.
 */

import { CLASS_AVATAR, CLASS_LABEL, ASSET_CLASSES, type AssetClass } from "./asset-classes.ts";
import { amount, formatFixed, formatTrimmed, MONEY, percent, PRICE, QTY } from "../common/decimal.ts";
import { averagePrice, chronological, replay, valueOf, valueSeries, type Holding, type LedgerEntry } from "./ledger.ts";
import { openLots, redemptionTax, TAX_EXEMPT, type Terms } from "./fixed-income.ts";
import { addDays as addCalendarDays, markPrice, type Mark, type PriceBook } from "./performance.ts";

export type AssetRow = {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  /** Market series behind it, if any (`market_series.key`). */
  quoteSeries?: string | null;
  /** Bank fixed income: the contract its price curve comes from. */
  fixedIncome?: FixedIncomeInfo | null;
};

export type FixedIncomeInfo = Terms & { issuer: string };

/** The contract as the screen shows it, and the tax a redemption today would withhold. */
function fixedIncomeView(info: FixedIncomeInfo | null | undefined, own: EntryRow[], held: bigint, mark: bigint, today: string) {
  if (!info) return null;
  const tax = redemptionTax(info.product, openLots([...own].sort(chronological)), held, mark, today);
  return {
    product: info.product,
    issuer: info.issuer,
    indexer: info.indexer,
    rate: info.rate,
    start: info.start,
    maturity: info.maturity,
    taxExempt: TAX_EXEMPT.has(info.product),
    /** Estimated income tax on a full redemption today. Scale 2. */
    incomeTax: money(tax),
  };
}

/** Splits the source reports, by series key. */
export type SplitEvents = Map<string, { date: string; from: number; to: number }[]>;

/**
 * Prices for a read: the book, the date they are for, and the splits the
 * sources know about. Absent — market data off, or not synced yet — every
 * position is valued at the last price entered, exactly as before quotes.
 */
export type Market = { book: PriceBook; today: string; splits?: SplitEvents };
export type EntryRow = LedgerEntry & { createdAt: Date };

const money = (units: bigint) => formatFixed(units, MONEY);
const price = (units: bigint) => formatTrimmed(units, PRICE, 2);
const quantity = (units: bigint) => formatTrimmed(units, QTY);

function indexAssets(assets: AssetRow[]): Map<string, AssetRow> {
  return new Map(assets.map((asset) => [asset.id, asset]));
}

/** What an entry moved in money: paid on a buy (fees added), received on a sale (fees taken). */
export function entryTotal(entry: LedgerEntry): bigint {
  if (entry.type === "split") return 0n;
  const gross = amount(entry.quantity, entry.price);
  return entry.type === "buy" ? gross + entry.fees : gross - entry.fees;
}

// ------------------------------------------------------------------- wallet

type Valued = {
  holding: Holding;
  asset: AssetRow;
  mark: Mark;
  /** The close before `mark`, for the day's change. Same as `mark` without a quote. */
  previous: bigint;
  value: bigint;
  previousValue: bigint;
};

/** Each open holding at its current price — the quote, or the last one entered. */
function valueHoldings(holdings: Holding[], byId: Map<string, AssetRow>, market?: Market): Valued[] {
  return holdings
    .filter((holding) => holding.quantity > 0n)
    .map((holding) => {
      const asset = byId.get(holding.assetId)!;
      if (!market) {
        const mark: Mark = { price: holding.lastPrice, date: holding.lastPriceDate, source: "last-trade" };
        const value = valueOf(holding);
        return { holding, asset, mark, previous: holding.lastPrice, value, previousValue: value };
      }
      const mark = markPrice(holding, market.book, market.today);
      // The day's change only means something between two closes of the
      // source; a price entered by hand has no "yesterday".
      const previous = mark.source === "quote" ? (market.book.before(holding.assetId, mark.date)?.price ?? mark.price) : mark.price;
      return {
        holding,
        asset,
        mark,
        previous,
        value: amount(holding.quantity, mark.price),
        previousValue: amount(holding.quantity, previous),
      };
    })
    .sort((a, b) => (b.value > a.value ? 1 : b.value < a.value ? -1 : a.asset.symbol.localeCompare(b.asset.symbol)));
}

/**
 * A split the source reports after the first purchase, with no split entered
 * near that date: the quantity is probably wrong from then on, and the
 * valuation with it.
 */
function pendingSplit(asset: AssetRow, entries: EntryRow[], market?: Market) {
  const events = asset.quoteSeries ? market?.splits?.get(asset.quoteSeries) : undefined;
  if (!events?.length) return null;
  const own = entries.filter((entry) => entry.assetId === asset.id);
  const first = own.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), "9999-12-31");
  const recorded = own.filter((entry) => entry.type === "split").map((entry) => entry.date);
  const missing = events.find(
    (event) =>
      event.date > first &&
      !recorded.some((date) => date >= addCalendarDays(event.date, -7) && date <= addCalendarDays(event.date, 7)),
  );
  return missing ? { date: missing.date, from: missing.from, to: missing.to } : null;
}

export function buildWallet(assets: AssetRow[], entries: EntryRow[], market?: Market) {
  const byId = indexAssets(assets);
  const holdings = [...replay(entries).values()];
  const priced = valueHoldings(holdings, byId, market);

  const total = priced.reduce((sum, item) => sum + item.value, 0n);
  const invested = priced.reduce((sum, item) => sum + item.holding.cost, 0n);
  const realized = holdings.reduce((sum, holding) => sum + holding.realized, 0n);
  const previousTotal = priced.reduce((sum, item) => sum + item.previousValue, 0n);

  const positions = priced.map(({ holding, asset, mark, previous, value }) => ({
    id: asset.id,
    symbol: asset.symbol,
    name: asset.name,
    assetClass: asset.assetClass,
    quantity: quantity(holding.quantity),
    averagePrice: price(averagePrice(holding)),
    lastPrice: price(mark.price),
    previousClose: price(previous),
    dailyChangePercent: percent(mark.price - previous, previous),
    value: money(value),
    cost: money(holding.cost),
    profit: money(value - holding.cost),
    profitPercent: percent(value - holding.cost, holding.cost),
    share: percent(value, total),
    avatar: CLASS_AVATAR[asset.assetClass],
    priceDate: mark.date,
    priceSource: mark.source,
    pendingSplit: pendingSplit(asset, entries, market),
    fixedIncome: fixedIncomeView(
      asset.fixedIncome,
      entries.filter((entry) => entry.assetId === asset.id),
      holding.quantity,
      mark.price,
      market?.today ?? mark.date,
    ),
  }));

  const groups = ASSET_CLASSES.flatMap((assetClass) => {
    const members = priced.filter((item) => item.asset.assetClass === assetClass);
    if (members.length === 0) return [];
    const value = members.reduce((sum, item) => sum + item.value, 0n);
    const cost = members.reduce((sum, item) => sum + item.holding.cost, 0n);
    const previousValue = members.reduce((sum, item) => sum + item.previousValue, 0n);
    return [
      {
        assetClass,
        label: CLASS_LABEL[assetClass],
        count: members.length,
        value: money(value),
        cost: money(cost),
        profit: money(value - cost),
        profitPercent: percent(value - cost, cost),
        dailyChangePercent: percent(value - previousValue, previousValue),
        share: percent(value, total),
      },
    ];
  });

  const quoted = positions.filter((position) => position.priceSource === "quote").length;
  return {
    totalValue: money(total),
    investedValue: money(invested),
    profit: money(total - invested),
    profitPercent: percent(total - invested, invested),
    realizedProfit: money(realized),
    dailyChange: money(total - previousTotal),
    dailyChangePercent: percent(total - previousTotal, previousTotal),
    // Without a cash account, `null` hides the row instead of showing R$ 0,00.
    cash: priced.some((item) => item.asset.assetClass === "cash")
      ? money(priced.filter((item) => item.asset.assetClass === "cash").reduce((sum, item) => sum + item.value, 0n))
      : null,
    priceSource:
      positions.length > 0 && quoted === positions.length
        ? ("quotes" as const)
        : quoted > 0
          ? ("mixed" as const)
          : ("last-trade" as const),
    positions,
    groups,
  };
}

/**
 * The home card. The sparkline is the wallet's value over the last months —
 * from the daily valuation when quotes exist, from the trade dates otherwise.
 */
export function buildPortfolio(assets: AssetRow[], entries: EntryRow[], market?: Market, daily?: { value: bigint }[]) {
  const wallet = buildWallet(assets, entries, market);
  const series = daily?.length ? daily : valueSeries(entries).slice(-16);

  return {
    totalValue: wallet.totalValue,
    returnPercent: wallet.profitPercent,
    returnLabel: "Resultado desde o primeiro aporte",
    sparkline: series.map((point) => money(point.value)),
    allocation: wallet.groups.map(({ assetClass, label, share, value }) => ({ assetClass, label, share, value })),
  };
}

export function buildCatalog(assets: AssetRow[], entries: EntryRow[], market?: Market) {
  const holdings = replay(entries);
  return [...assets]
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map((asset) => ({
      id: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      assetClass: asset.assetClass,
      // The form suggests this as the price of a new entry: today's quote beats an old trade.
      lastPrice: price(
        holdings.has(asset.id)
          ? market
            ? markPrice(holdings.get(asset.id)!, market.book, market.today).price
            : holdings.get(asset.id)!.lastPrice
          : 0n,
      ),
      avatar: CLASS_AVATAR[asset.assetClass],
      /** What is held now — the entry form uses it to warn before an oversell. */
      quantity: quantity(holdings.get(asset.id)?.quantity ?? 0n),
      /** Bank fixed income is redeemed by value, not traded by quantity and price. */
      fixedIncome: asset.fixedIncome ? { product: asset.fixedIncome.product, maturity: asset.fixedIncome.maturity } : null,
    }));
}

// ------------------------------------------------------------------ entries

export function entryView(entry: EntryRow, asset: AssetRow) {
  return {
    id: entry.id,
    type: entry.type,
    symbol: asset.symbol,
    assetClass: asset.assetClass,
    date: entry.date,
    quantity: quantity(entry.quantity),
    price: price(entry.price),
    fees: money(entry.fees),
    ratio: entry.type === "split" ? { from: entry.splitFrom!, to: entry.splitTo! } : null,
  };
}

/** Most recent first: date, then insertion. */
function newestFirst(a: EntryRow, b: EntryRow): number {
  return b.date.localeCompare(a.date) || b.seq - a.seq;
}

export function buildEntries(assets: AssetRow[], entries: EntryRow[]) {
  const byId = indexAssets(assets);
  return [...entries].sort(newestFirst).map((entry) => entryView(entry, byId.get(entry.assetId)!));
}

export function buildHistory(assets: AssetRow[], entries: EntryRow[]) {
  const byId = indexAssets(assets);
  const sorted = [...entries].sort(newestFirst);

  const sum = (type: "buy" | "sell") =>
    sorted.filter((entry) => entry.type === type).reduce((total, entry) => total + entryTotal(entry), 0n);

  return {
    invested: money(sum("buy")),
    divested: money(sum("sell")),
    fees: money(sorted.reduce((total, entry) => total + entry.fees, 0n)),
    transactions: sorted.map((entry) => {
      const asset = byId.get(entry.assetId)!;
      return { ...entryView(entry, asset), name: asset.name, total: money(entryTotal(entry)) };
    }),
  };
}

export function buildRecentActivity(assets: AssetRow[], entries: EntryRow[], limit: number) {
  const byId = indexAssets(assets);
  const VERB = { buy: "Compra", sell: "Venda" } as const;

  // Operations only — buys and sales, newest trade first. Splits change the
  // count, not the wallet, and have their own place in the history table.
  return entries
    .filter((entry): entry is EntryRow & { type: "buy" | "sell" } => entry.type === "buy" || entry.type === "sell")
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime() || b.seq - a.seq)
    .slice(0, limit)
    .map((entry) => {
      const asset = byId.get(entry.assetId)!;
      return {
        id: entry.id,
        symbol: asset.symbol,
        type: entry.type,
        description: `${VERB[entry.type]} · ${asset.name}`,
        quantity: quantity(entry.quantity),
        price: price(entry.price),
        // What the operation moved, fees included — unsigned: the type says the direction.
        amount: money(entryTotal(entry)),
        // Trade date; `occurredAt` is when it was recorded.
        date: entry.date,
        occurredAt: entry.createdAt.toISOString(),
        // The client fetches the logo by class and ticker.
        assetClass: asset.assetClass,
        avatar: CLASS_AVATAR[asset.assetClass],
      };
    });
}

// ---------------------------------------------------------------- heatmap

const ROWS = 7;
/** A year of weeks: the card shows as many of the latest as fit its width. */
const COLUMNS = 53;
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Density of trades over the last 371 days (53 weeks), ending today, column
 * by column. Levels grow by doubling (1, 2–3, 4–7…):
 * a day with 40 trades should not flatten every day with two.
 */
export function buildTradingActivity(entries: EntryRow[], today: string) {
  const total = ROWS * COLUMNS;
  const first = addDays(today, -(total - 1));
  const counts = new Map<string, number>();
  for (const entry of entries) {
    if (entry.type !== "split" && entry.date >= first && entry.date <= today) {
      counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1);
    }
  }

  const days = [];
  const monthLabels: { label: string; column: number }[] = [];
  let previousMonth = -1;

  for (let index = 0; index < total; index++) {
    const date = addDays(first, index);
    const trades = counts.get(date) ?? 0;
    const level = trades === 0 ? 0 : Math.min(6, 1 + Math.floor(Math.log2(trades)));
    // Noon UTC: the same calendar day in every timezone of the Americas and Europe.
    days.push({ date: `${date}T12:00:00.000Z`, trades, level });

    const month = Number(date.slice(5, 7)) - 1;
    if (index % ROWS === 0 && month !== previousMonth) {
      previousMonth = month;
      monthLabels.push({ label: MONTHS[month]!, column: Math.floor(index / ROWS) });
    }
  }

  return { rows: ROWS, columns: COLUMNS, days, monthLabels };
}

