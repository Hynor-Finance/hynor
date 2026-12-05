/**
 * Free market data, parsed.
 *
 * Three sources, none with a key (docs/04-dados.md): Yahoo Finance for B3 and
 * US listings and the Ibovespa, CoinGecko for crypto in reais, and the Banco
 * Central SGS for CDI and the PTAX dollar. Everything here is pure — JSON in,
 * decimal strings out — so the formats are pinned by tests on captured
 * responses, and a source changing shape fails a test, not a wallet.
 *
 * Values leave as decimal strings at scale 8. The sources send floats
 * (`36.77000045776367`); they are rounded once, here, and never touched by
 * float arithmetic again.
 */

import { divRound, formatFixed, parseFixed, rescale } from "../portfolio/decimal.ts";
import type { AssetClass } from "../portfolio/asset-classes.ts";
import { guessAssetClass } from "../portfolio/csv.ts";
import { parseTitle, titleKey } from "../common/tesouro-titles.ts";
import { normalizeCnpj } from "../common/cnpj.ts";

/** Scale of every stored market value: prices, index points, rates, FX. */
export const MARKET = 8;

export type Point = { date: string; value: string };
export type IntradayPoint = { at: number; value: string };
export type Split = { date: string; from: number; to: number };

/** `juros`: a Tesouro Direto coupon — taxed by the age of each purchase, not at a flat rate. */
export const DIVIDEND_KINDS = ["dividendo", "jcp", "rendimento", "juros"] as const;
export type DividendKind = (typeof DIVIDEND_KINDS)[number];

/** A cash distribution per share, as the source declared it. */
export type DividendEvent = {
  /** Which share class it belongs to: the ISIN on the B3, the ticker elsewhere. */
  isin: string;
  /** Data-com: last day holding the asset entitles to it. */
  exDate: string;
  /** Credit date; `null` when the source has not set or does not publish one. */
  payDate: string | null;
  /** Per share, scale 8, in the asset's currency. */
  value: string;
  kind: DividendKind;
  /** "4º Trimestre/2026" — tells apart two events on the same dates. */
  relatedTo: string;
};

export class SourceError extends Error {
  /** `true` when the source said the symbol does not exist — not worth retrying. */
  readonly notFound: boolean;

  constructor(message: string, notFound = false) {
    super(message);
    this.notFound = notFound;
  }
}

/**
 * A float from a source → decimal string, scale 8. `null` for gaps.
 *
 * `digits` is the precision the source quotes in: Yahoo sends 41.83000183 for
 * a price that traded at 41,83 and says `priceHint: 2`. Rounding there drops
 * the float noise instead of storing it.
 */
export function fromFloat(value: unknown, digits = MARKET): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const rounded = value.toFixed(Math.min(MARKET, Math.max(0, digits)));
  const [whole, fraction = ""] = rounded.split(".");
  return `${whole}.${fraction.padEnd(MARKET, "0")}`;
}

/** Yahoo's precision for the symbol; 4 when it does not say — never less than cents. */
const yahooDigits = (meta: { priceHint?: number } | undefined) => Math.max(2, meta?.priceHint ?? 4);

/** Unix seconds → calendar date where the exchange is (`gmtoffset` in seconds). */
export function exchangeDate(unixSeconds: number, gmtOffsetSeconds: number): string {
  return new Date((unixSeconds + gmtOffsetSeconds) * 1000).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------- Yahoo

type YahooChart = {
  chart?: {
    result?:
      | {
          meta?: {
            currency?: string;
            gmtoffset?: number;
            priceHint?: number;
            regularMarketPrice?: number;
            regularMarketTime?: number;
            chartPreviousClose?: number;
          };
          timestamp?: number[];
          indicators?: { quote?: { close?: (number | null)[] }[] };
          events?: {
            splits?: Record<string, { date: number; numerator: number; denominator: number }>;
            dividends?: Record<string, { date: number; amount: number }>;
          };
        }[]
      | null;
    error?: { code?: string; description?: string } | null;
  };
};

export type YahooSeries = {
  currency: string;
  points: Point[];
  splits: Split[];
  /** Ex-dates and amounts, un-adjusted like the closes. Pay dates are not published. */
  dividends: DividendEvent[];
};

function yahooResult(json: unknown) {
  const chart = (json as YahooChart)?.chart;
  const result = chart?.result?.[0];
  if (!result) {
    const code = chart?.error?.code ?? "";
    throw new SourceError(chart?.error?.description ?? "Resposta do Yahoo sem dados.", /not found/i.test(code));
  }
  return result;
}

/**
 * Daily candles, **un-adjusted for splits**.
 *
 * Yahoo's `close` is already divided by every later split: Apple closed at
 * 499,23 on 2020-08-28, and the chart says 124,81. The wallet records splits
 * as entries — the quantity before the event is the old one — so it needs the
 * price that was actually traded. Multiplying back by the later splits'
 * ratios restores it; the split list covers the whole window up to today,
 * which is every split that could have adjusted a close in it.
 */
export function parseYahooDaily(json: unknown): YahooSeries {
  const result = yahooResult(json);
  const offset = result.meta?.gmtoffset ?? 0;
  const digits = yahooDigits(result.meta);
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const splits: Split[] = Object.values(result.events?.splits ?? {})
    .map((split) => ({
      date: exchangeDate(split.date, offset),
      from: Math.round(split.denominator),
      to: Math.round(split.numerator),
    }))
    .filter((split) => split.from > 0 && split.to > 0 && split.from !== split.to)
    .sort((a, b) => a.date.localeCompare(b.date));

  const byDate = new Map<string, string>();
  (result.timestamp ?? []).forEach((time, index) => {
    const close = fromFloat(closes[index], digits);
    if (!close) return;
    const date = exchangeDate(time, offset);
    let units = parseFixed(close, MARKET);
    for (const split of splits) if (split.date > date) units = divRound(units * BigInt(split.to), BigInt(split.from));
    // Later candles of the same day win: the last one is the latest price.
    byDate.set(date, formatFixed(units, MARKET));
  });

  // Same adjustment as the closes: Apple paid US$ 0,82 in May 2020, the chart says 0,205.
  const dividends: DividendEvent[] = Object.values(result.events?.dividends ?? {}).flatMap((event) => {
    const amount = fromFloat(event.amount, 6);
    if (!amount) return [];
    const date = exchangeDate(event.date, offset);
    let units = parseFixed(amount, MARKET);
    for (const split of splits) if (split.date > date) units = divRound(units * BigInt(split.to), BigInt(split.from));
    return [{ isin: "", exDate: date, payDate: null, value: formatFixed(units, MARKET), kind: "dividendo" as const, relatedTo: "" }];
  });

  return {
    currency: (result.meta?.currency ?? "BRL").toUpperCase(),
    points: [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
    splits,
    dividends: dividends.sort((a, b) => a.exDate.localeCompare(b.exDate)),
  };
}

/** Last price and the previous session's close, from a one-day chart's header. */
export type YahooQuote = { price: string; previousClose: string; date: string };

/**
 * The quote line of a one-day chart: `regularMarketPrice` against
 * `chartPreviousClose`. Daily candles are not enough for every symbol — Yahoo
 * answers the IFIX with a single candle whatever the window.
 */
export function parseYahooQuote(json: unknown): YahooQuote {
  const result = yahooResult(json);
  const meta = result.meta ?? {};
  const digits = yahooDigits(meta);
  const price = fromFloat(meta.regularMarketPrice, digits);
  const previousClose = fromFloat(meta.chartPreviousClose, digits);
  if (!price || !previousClose || typeof meta.regularMarketTime !== "number") {
    throw new SourceError("Resposta do Yahoo sem cotação.");
  }
  return { price, previousClose, date: exchangeDate(meta.regularMarketTime, meta.gmtoffset ?? 0) };
}

/** Intraday candles (5 or 30 minutes). Splits do not happen mid-session. */
export function parseYahooIntraday(json: unknown): { currency: string; points: IntradayPoint[] } {
  const result = yahooResult(json);
  const digits = yahooDigits(result.meta);
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const points: IntradayPoint[] = [];
  (result.timestamp ?? []).forEach((time, index) => {
    const value = fromFloat(closes[index], digits);
    if (value) points.push({ at: time * 1000, value });
  });
  return { currency: (result.meta?.currency ?? "BRL").toUpperCase(), points };
}

/** A search hit, already in the wallet's vocabulary: our symbol, our class. */
export type TickerSuggestion = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  market: "B3" | "EUA" | "Cripto" | "Tesouro";
};

/** Yahoo names the same exchange two ways depending on the query (`NYQ` and `NYSE`). */
const US_EXCHANGES = new Set(["NMS", "NGM", "NCM", "NASDAQ", "NAS", "NYQ", "NYSE", "ASE", "AMEX", "PCX", "ARCA", "NYSEARCA", "BTS", "BATS"]);

/**
 * Yahoo's symbol search → suggestions the form can use as is.
 *
 * Kept: B3 tickers (`ITSA4.SA` → `ITSA4`; the `F` fractional and `Q` variants
 * are the same asset and dropped), US stocks and ETFs, and cryptocurrencies
 * quoted in dollars (`BTC-USD` → `BTC`, priced in reais by CoinGecko). Out:
 * futures, mutual funds, other exchanges.
 *
 * The class comes from the ticker first (the CSV import's rules), corrected
 * by the name where the ticker cannot tell: on the B3 a `…11` is a FII, an
 * ETF or a unit, and only the name says which.
 */
export function parseYahooSearch(json: unknown): TickerSuggestion[] {
  const quotes =
    (json as { quotes?: { symbol?: string; quoteType?: string; exchange?: string; shortname?: string; longname?: string }[] })
      ?.quotes ?? [];
  const out = new Map<string, TickerSuggestion>();

  for (const quote of quotes) {
    const raw = quote.symbol ?? "";
    const name = (quote.longname || quote.shortname || "").replace(/\s+/g, " ").trim();
    const b3 = /^([A-Z]{4}\d{1,2})\.SA$/.exec(raw);
    const crypto = /^([A-Z0-9]{2,10})-USD$/.exec(raw);

    let suggestion: TickerSuggestion | null = null;
    // `.SA` is the B3 whatever the exchange field says (`SAO` or `BVMF`).
    if (b3) {
      const symbol = b3[1]!;
      let assetClass = guessAssetClass(symbol);
      if (/imobili|\bFII\b|fiagro/i.test(name)) assetClass = "reit";
      else if (quote.quoteType === "ETF" || /ishares|\bETF\b|[íi]ndice/i.test(name)) assetClass = "etf";
      else if (assetClass === "reit") assetClass = "stocks"; // a "…11" that is neither: a unit (TAEE11, KLBN11)
      suggestion = { symbol, name: name || symbol, assetClass, market: "B3" };
    } else if (crypto && quote.quoteType === "CRYPTOCURRENCY") {
      const symbol = crypto[1]!;
      suggestion = { symbol, name: name.replace(/\s+USD$/, "") || symbol, assetClass: "crypto", market: "Cripto" };
    } else if (
      (quote.quoteType === "EQUITY" || quote.quoteType === "ETF") &&
      US_EXCHANGES.has(quote.exchange ?? "") &&
      /^[A-Z]{1,5}(-[A-Z])?$/.test(raw)
    ) {
      suggestion = { symbol: raw, name: name || raw, assetClass: quote.quoteType === "ETF" ? "etf" : "stocks-us", market: "EUA" };
    }
    if (suggestion && !out.has(suggestion.symbol)) out.set(suggestion.symbol, suggestion);
  }
  return [...out.values()];
}

const MARKET_RANK: Record<TickerSuggestion["market"], number> = { B3: 0, Tesouro: 1, Cripto: 2, EUA: 3 };

/**
 * Order for a Brazilian investor: the exact ticker typed, then the B3, then
 * crypto, then US listings. Yahoo ranks by global volume — "itau" would open
 * with the NYSE ADR (`ITUB`) ahead of `ITUB4`.
 */
export function rankSuggestions(query: string, items: TickerSuggestion[]): TickerSuggestion[] {
  const exact = query.trim().toUpperCase();
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        Number(b.item.symbol === exact) - Number(a.item.symbol === exact) ||
        MARKET_RANK[a.item.market] - MARKET_RANK[b.item.market] ||
        a.index - b.index,
    )
    .map(({ item }) => item);
}

// --------------------------------------------------------------- CoinGecko

/**
 * Daily prices from `market_chart`. The last point is the current price, the
 * others midnight UTC — one per UTC day, the last one wins.
 */
export function parseCoingeckoChart(json: unknown): { daily: Point[]; intraday: IntradayPoint[] } {
  const prices = (json as { prices?: [number, number][] })?.prices;
  if (!Array.isArray(prices)) throw new SourceError("Resposta da CoinGecko sem preços.");
  const intraday: IntradayPoint[] = [];
  const byDate = new Map<string, string>();
  for (const [at, price] of prices) {
    const value = fromFloat(price);
    if (!value || typeof at !== "number") continue;
    intraday.push({ at, value });
    byDate.set(new Date(at).toISOString().slice(0, 10), value);
  }
  return {
    daily: [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
    intraday,
  };
}

/**
 * The ids of the coins people hold most, known up front: each lookup is a
 * call to a rate-limited API, and these never change.
 */
export const KNOWN_COINGECKO_IDS: Readonly<Record<string, string>> = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  USDT: "tether",
  USDC: "usd-coin",
  BNB: "binancecoin",
  XRP: "ripple",
  ADA: "cardano",
  DOGE: "dogecoin",
  DOT: "polkadot",
  LINK: "chainlink",
  AVAX: "avalanche-2",
  LTC: "litecoin",
  MATIC: "matic-network",
  POL: "polygon-ecosystem-token",
  TRX: "tron",
};

/**
 * Ticker → CoinGecko id. Many tokens share a ticker; the exact-symbol match
 * with the best market-cap rank is the coin people mean by "SOL".
 */
export function pickCoingeckoId(json: unknown, symbol: string): string | null {
  const coins = (json as { coins?: { id: string; symbol: string; market_cap_rank: number | null }[] })?.coins ?? [];
  const matches = coins
    .filter((coin) => coin.symbol?.toUpperCase() === symbol.toUpperCase())
    .sort((a, b) => (a.market_cap_rank ?? Infinity) - (b.market_cap_rank ?? Infinity));
  return matches[0]?.id ?? null;
}

// ------------------------------------------------------------- Banco Central

/** SGS: `[{ data: "02/01/2015", valor: "0.043455" }]` → ISO dates, scale 8. */
export function parseBcbSeries(json: unknown): Point[] {
  if (!Array.isArray(json)) throw new SourceError("Resposta do Banco Central fora do formato.");
  const points: Point[] = [];
  for (const row of json as { data?: string; valor?: string }[]) {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row?.data ?? "");
    const raw = row?.valor?.trim() ?? "";
    if (!match || !/^-?\d+(\.\d+)?$/.test(raw)) continue;
    const [whole, fraction = ""] = raw.split(".");
    const value = fraction.length > MARKET ? Number(raw).toFixed(MARKET) : `${whole}.${fraction.padEnd(MARKET, "0")}`;
    points.push({ date: `${match[3]}-${match[2]}-${match[1]}`, value });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

// --------------------------------------------------------------- B3 proventos

const B3_KIND: Record<string, DividendKind> = {
  DIVIDENDO: "dividendo",
  "JRS CAP PROPRIO": "jcp",
  RENDIMENTO: "rendimento",
};

const brToIso = (date: string | undefined) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date?.trim() ?? "");
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null;
};

/** `"0,02424250000"` → `"0.02424250"`: B3 decimals use commas and up to 11 places. */
function b3Decimal(raw: string | undefined): string | null {
  const text = (raw ?? "").trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const digits = text.split(".")[1]?.length ?? 0;
  const units = rescale(parseFixed(text, digits), digits, MARKET);
  return units > 0n ? formatFixed(units, MARKET) : null;
}

/**
 * The B3's own list of cash distributions — companies (`listedCompaniesProxy`)
 * and listed funds (`fundsProxy`) answer in the same shape.
 *
 * It covers about a year back plus everything announced, with what no other
 * free source has: the kind (dividend, JCP, FII income — they are taxed
 * differently) and the credit date. Kinds outside cash income (amortização,
 * capital return) are left out.
 *
 * The body sometimes comes as a JSON string holding the JSON.
 */
export function parseB3Dividends(json: unknown): DividendEvent[] {
  let body = json;
  if (typeof body === "string") body = JSON.parse(body);
  const root = (Array.isArray(body) ? body[0] : body) as { cashDividends?: unknown } | undefined;
  if (!root || typeof root !== "object") throw new SourceError("Resposta da B3 sem dados.", true);
  const rows = (root.cashDividends ?? []) as {
    isinCode?: string;
    lastDatePrior?: string;
    paymentDate?: string;
    rate?: string;
    label?: string;
    relatedTo?: string;
  }[];
  return rows.flatMap((row) => {
    const kind = B3_KIND[(row.label ?? "").trim().toUpperCase()];
    const exDate = brToIso(row.lastDatePrior);
    const value = b3Decimal(row.rate);
    if (!kind || !exDate || !value || !row.isinCode) return [];
    return [{ isin: row.isinCode.trim(), exDate, payDate: brToIso(row.paymentDate), value, kind, relatedTo: (row.relatedTo ?? "").trim() }];
  });
}

/** Share class in the ISIN (`BR ITSA AC NPR 7`) for each ticker number. */
const B3_SHARE_CLASS: Record<string, string> = { "3": "NOR", "4": "NPR", "5": "NPA", "6": "NPB", "7": "NPC", "8": "NPD" };

/**
 * Whether a B3 event belongs to this ticker. One company lists every class
 * (ITSA3 and ITSA4 share a list), and a fund lists its subscription receipts
 * next to its quotas: only the ISIN tells them apart.
 */
export function b3IsinMatches(symbol: string, isin: string): boolean {
  const match = /^([A-Z]{4})(\d{1,2})$/.exec(symbol);
  if (!match || isin.slice(2, 6) !== match[1]) return false;
  const number = match[2]!;
  const type = isin.slice(6, 8);
  if (B3_SHARE_CLASS[number]) return type === "AC" && isin.slice(8, 11) === B3_SHARE_CLASS[number];
  // 11: quota of a fund (CT…F) or a unit (CD…).
  if (number === "11") return (type === "CT" && isin[8] === "F") || type === "CD";
  // 32–35, 39: BDRs.
  if (/^3[2-59]$/.test(number)) return type === "BD";
  return false;
}

export type DividendSource =
  | { provider: "b3-company" | "b3-fund"; key: string; code: string }
  | { provider: "yahoo"; key: string }
  /** Tesouro coupons, computed by the sync from the title and the IPCA — not fetched. */
  | { provider: "tesouro"; key: string }
  | null;

/**
 * Where an asset's distributions come from: the B3 for anything listed
 * there, Yahoo for US listings (ex-date and amount only), nothing for crypto,
 * Treasury, fixed income and unlisted funds.
 */
export function dividendSource(symbol: string, assetClass: AssetClass): DividendSource {
  if (B3_TICKER.test(symbol) && assetClass !== "crypto" && assetClass !== "treasury" && assetClass !== "fixed") {
    const code = symbol.slice(0, 4);
    return assetClass === "reit" || assetClass === "funds"
      ? { provider: "b3-fund", key: `b3-fund:${code}`, code }
      : { provider: "b3-company", key: `b3-company:${code}`, code };
  }
  const quote = quoteCandidate(symbol, assetClass);
  // Only titles with semiannual coupons pay anything before maturity.
  if (quote?.provider === "tesouro") return /^tesouro:(PRE|IPCA)-JS-/.test(quote.key) ? { provider: "tesouro", key: quote.key } : null;
  return quote?.provider === "yahoo" && !quote.remoteId.endsWith(".SA") ? { provider: "yahoo", key: quote.key } : null;
}

// ------------------------------------------------------------- asset → series

/** Series keys: `<provider>:<id>`. Shared by every user — market data is public. */
export const SERIES = {
  ibovespa: "yahoo:^BVSP",
  /** CDI, % per business day. */
  cdi: "bcb:12",
  /** PTAX sell rate, BRL per USD. */
  usdbrl: "bcb:1",
  /** IPCA, % per month, dated the 1st. Prices IPCA-linked fixed income. */
  ipca: "bcb:433",
  /** Savings yield of the month starting on each date, %, TR included. Prices savings accounts. */
  savings: "bcb:195",
} as const;

export type QuoteCandidate =
  | { provider: "yahoo"; key: string; remoteId: string }
  | { provider: "cvm"; key: string; remoteId: string }
  | { provider: "tesouro"; key: string; remoteId: string }
  | { provider: "coingecko"; symbol: string }
  | null;

const B3_TICKER = /^[A-Z]{4}\d{1,2}$/;
const US_TICKER = /^[A-Z]{1,5}([.-][A-Z])?$/;

/**
 * Where an asset's price comes from, or `null` when no free source has it.
 *
 * The ticker's shape decides before the class does: `BOVA11` is filed under
 * ETFs and still trades on the B3, so it is `BOVA11.SA`. Treasury, fixed
 * income and funds have no ticker quote — they stay on the last price entered.
 */
export function quoteCandidate(symbol: string, assetClass: AssetClass): QuoteCandidate {
  if (assetClass === "crypto") return /^[A-Z0-9]{2,10}$/.test(symbol) ? { provider: "coingecko", symbol } : null;
  if (assetClass === "funds" || assetClass === "pension") {
    const cnpj = normalizeCnpj(symbol);
    return cnpj ? { provider: "cvm", key: `cvm:${cnpj}`, remoteId: cnpj } : null;
  }
  if (assetClass === "treasury") {
    const title = parseTitle(symbol);
    return title ? { provider: "tesouro", key: titleKey(title), remoteId: `${title.code}-${title.year}` } : null;
  }
  if (assetClass === "fixed") return null;
  if (B3_TICKER.test(symbol)) return { provider: "yahoo", key: `yahoo:${symbol}.SA`, remoteId: `${symbol}.SA` };
  if (US_TICKER.test(symbol) && (assetClass === "stocks-us" || assetClass === "reits-us" || assetClass === "etf" || assetClass === "other")) {
    return { provider: "yahoo", key: `yahoo:${symbol}`, remoteId: symbol };
  }
  return null;
}
