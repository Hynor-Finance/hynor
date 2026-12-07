/**
 * Terminal: parsers and builders for the market screen.
 *
 * Pure — answers in, numbers out — so the rules are pinned by tests. Prices
 * leave as decimal strings (scale 8, like every market price in the API);
 * percentages, index weights and ratios are plain numbers: they are not money.
 *
 * **Sources, all free and keyless.** Nothing about the person leaves the
 * install: only tickers, index codes and date ranges.
 *
 * | Data | Source |
 * | --- | --- |
 * | Quotes, candles, 52 weeks, volume | Yahoo Finance (`chart`, `spark`) |
 * | Index composition, weights, sectors | B3 (`indexProxy/GetPortfolioDay`) |
 * | Distributions (last one, DY) | B3 (already used by the dividends sync) |
 * | Crypto in reais, 24 h | Binance market-data-only host (`data-api.binance.vision`) |
 * | Selic, CDI, IPCA, PTAX | Banco Central SGS (already used by the benchmarks) |
 * | Release calendar | IBGE (`servicodados.ibge.gov.br/api/v3/calendario`) |
 */

import { fromFloat, SourceError, type DividendEvent } from "./sources.ts";

// ------------------------------------------------------------------ universes

/** The tabs of the terminal. */
export const UNIVERSES = [
  "acoes",
  "fiis",
  "etfs",
  "cripto",
  "bdrs",
  "stocks",
  "reits",
  "indices",
] as const;
export type Universe = (typeof UNIVERSES)[number];

/** B3 indexes whose composition the B3 publishes daily. */
export const B3_INDEXES = ["IBOV", "IBRA", "SMLL", "IFIX", "BDRX"] as const;
export type B3Index = (typeof B3_INDEXES)[number];

/** Movers lists: B3 indexes plus the two lists the B3 does not compose. */
export const MOVER_LISTS = [...B3_INDEXES, "ETFS", "CRIPTO", "STOCKS", "REITS"] as const;
export type MoverList = (typeof MOVER_LISTS)[number];

/** Which movers lists each tab offers, first one the default. */
export const UNIVERSE_LISTS: Record<Universe, MoverList[]> = {
  acoes: ["IBOV", "IBRA", "SMLL"],
  fiis: ["IFIX"],
  etfs: ["ETFS"],
  cripto: ["CRIPTO"],
  bdrs: ["BDRX"],
  stocks: ["STOCKS"],
  reits: ["REITS"],
  indices: [],
};

/** B3-listed ETFs most traded by individuals — the B3 has no ETF index to read them from. */
export const ETF_LIST = [
  { symbol: "BOVA11", name: "iShares Ibovespa" },
  { symbol: "IVVB11", name: "iShares S&P 500" },
  { symbol: "SMAL11", name: "iShares Small Cap" },
  { symbol: "HASH11", name: "Hashdex Nasdaq Crypto" },
  { symbol: "BOVV11", name: "It Now Ibovespa" },
  { symbol: "DIVO11", name: "It Now IDIV" },
  { symbol: "NASD11", name: "Trend Nasdaq 100" },
  { symbol: "GOLD11", name: "Trend Ouro" },
  { symbol: "XFIX11", name: "Trend IFIX" },
  { symbol: "IMAB11", name: "It Now IMA-B" },
  { symbol: "B5P211", name: "It Now IMA-B5 P2" },
  { symbol: "SPXI11", name: "It Now S&P 500" },
] as const;

/**
 * US stocks on the "Stocks" tab. No free source publishes the S&P 500's
 * composition, so this is a fixed list: the largest US-listed companies and
 * the ones Brazilian investors hold most (MercadoLibre, Nu, TSMC). Sectors
 * follow GICS, in the B3's Portuguese names. Yahoo writes class B shares with
 * a dash (BRK-B), and that is the symbol here too.
 */
export const US_STOCK_LIST = [
  { symbol: "AAPL", name: "Apple", sector: "Tecnologia" },
  { symbol: "MSFT", name: "Microsoft", sector: "Tecnologia" },
  { symbol: "NVDA", name: "Nvidia", sector: "Tecnologia" },
  { symbol: "AMZN", name: "Amazon", sector: "Consumo cíclico" },
  { symbol: "GOOGL", name: "Alphabet", sector: "Comunicações" },
  { symbol: "META", name: "Meta Platforms", sector: "Comunicações" },
  { symbol: "AVGO", name: "Broadcom", sector: "Tecnologia" },
  { symbol: "TSLA", name: "Tesla", sector: "Consumo cíclico" },
  { symbol: "BRK-B", name: "Berkshire Hathaway", sector: "Financeiro" },
  { symbol: "JPM", name: "JPMorgan Chase", sector: "Financeiro" },
  { symbol: "LLY", name: "Eli Lilly", sector: "Saúde" },
  { symbol: "V", name: "Visa", sector: "Financeiro" },
  { symbol: "MA", name: "Mastercard", sector: "Financeiro" },
  { symbol: "WMT", name: "Walmart", sector: "Consumo não cíclico" },
  { symbol: "XOM", name: "Exxon Mobil", sector: "Energia" },
  { symbol: "ORCL", name: "Oracle", sector: "Tecnologia" },
  { symbol: "UNH", name: "UnitedHealth", sector: "Saúde" },
  { symbol: "COST", name: "Costco", sector: "Consumo não cíclico" },
  { symbol: "NFLX", name: "Netflix", sector: "Comunicações" },
  { symbol: "JNJ", name: "Johnson & Johnson", sector: "Saúde" },
  { symbol: "HD", name: "Home Depot", sector: "Consumo cíclico" },
  { symbol: "PG", name: "Procter & Gamble", sector: "Consumo não cíclico" },
  { symbol: "ABBV", name: "AbbVie", sector: "Saúde" },
  { symbol: "BAC", name: "Bank of America", sector: "Financeiro" },
  { symbol: "KO", name: "Coca-Cola", sector: "Consumo não cíclico" },
  { symbol: "CVX", name: "Chevron", sector: "Energia" },
  { symbol: "AMD", name: "AMD", sector: "Tecnologia" },
  { symbol: "PLTR", name: "Palantir", sector: "Tecnologia" },
  { symbol: "CRM", name: "Salesforce", sector: "Tecnologia" },
  { symbol: "CSCO", name: "Cisco", sector: "Tecnologia" },
  { symbol: "WFC", name: "Wells Fargo", sector: "Financeiro" },
  { symbol: "MRK", name: "Merck", sector: "Saúde" },
  { symbol: "PEP", name: "PepsiCo", sector: "Consumo não cíclico" },
  { symbol: "ADBE", name: "Adobe", sector: "Tecnologia" },
  { symbol: "MCD", name: "McDonald's", sector: "Consumo cíclico" },
  { symbol: "DIS", name: "Disney", sector: "Comunicações" },
  { symbol: "IBM", name: "IBM", sector: "Tecnologia" },
  { symbol: "GS", name: "Goldman Sachs", sector: "Financeiro" },
  { symbol: "MS", name: "Morgan Stanley", sector: "Financeiro" },
  { symbol: "AXP", name: "American Express", sector: "Financeiro" },
  { symbol: "INTC", name: "Intel", sector: "Tecnologia" },
  { symbol: "QCOM", name: "Qualcomm", sector: "Tecnologia" },
  { symbol: "TXN", name: "Texas Instruments", sector: "Tecnologia" },
  { symbol: "TSM", name: "TSMC", sector: "Tecnologia" },
  { symbol: "NKE", name: "Nike", sector: "Consumo cíclico" },
  { symbol: "SBUX", name: "Starbucks", sector: "Consumo cíclico" },
  { symbol: "PFE", name: "Pfizer", sector: "Saúde" },
  { symbol: "CAT", name: "Caterpillar", sector: "Bens industriais" },
  { symbol: "GE", name: "GE Aerospace", sector: "Bens industriais" },
  { symbol: "BA", name: "Boeing", sector: "Bens industriais" },
  { symbol: "HON", name: "Honeywell", sector: "Bens industriais" },
  { symbol: "LMT", name: "Lockheed Martin", sector: "Bens industriais" },
  { symbol: "UNP", name: "Union Pacific", sector: "Bens industriais" },
  { symbol: "UBER", name: "Uber", sector: "Bens industriais" },
  { symbol: "LIN", name: "Linde", sector: "Materiais básicos" },
  { symbol: "NEE", name: "NextEra Energy", sector: "Utilidade pública" },
  { symbol: "T", name: "AT&T", sector: "Comunicações" },
  { symbol: "VZ", name: "Verizon", sector: "Comunicações" },
  { symbol: "PYPL", name: "PayPal", sector: "Financeiro" },
  { symbol: "COIN", name: "Coinbase", sector: "Financeiro" },
  { symbol: "ABNB", name: "Airbnb", sector: "Consumo cíclico" },
  { symbol: "MELI", name: "MercadoLibre", sector: "Consumo cíclico" },
  { symbol: "NU", name: "Nu Holdings", sector: "Financeiro" },
] as const;

/** US REITs on the "REITs" tab, the largest of each segment. `sector` is the segment. */
export const US_REIT_LIST = [
  { symbol: "PLD", name: "Prologis", sector: "Logística" },
  { symbol: "AMT", name: "American Tower", sector: "Torres" },
  { symbol: "EQIX", name: "Equinix", sector: "Data centers" },
  { symbol: "WELL", name: "Welltower", sector: "Saúde" },
  { symbol: "SPG", name: "Simon Property", sector: "Shoppings" },
  { symbol: "O", name: "Realty Income", sector: "Varejo" },
  { symbol: "PSA", name: "Public Storage", sector: "Autoarmazenagem" },
  { symbol: "DLR", name: "Digital Realty", sector: "Data centers" },
  { symbol: "CCI", name: "Crown Castle", sector: "Torres" },
  { symbol: "VICI", name: "VICI Properties", sector: "Lazer" },
  { symbol: "EXR", name: "Extra Space Storage", sector: "Autoarmazenagem" },
  { symbol: "CPT", name: "Camden Property", sector: "Residencial" },
  { symbol: "AMH", name: "American Homes 4 Rent", sector: "Residencial" },
  { symbol: "VTR", name: "Ventas", sector: "Saúde" },
  { symbol: "IRM", name: "Iron Mountain", sector: "Especializados" },
  { symbol: "SBAC", name: "SBA Communications", sector: "Torres" },
  { symbol: "INVH", name: "Invitation Homes", sector: "Residencial" },
  { symbol: "MAA", name: "Mid-America Apartment", sector: "Residencial" },
  { symbol: "ESS", name: "Essex Property", sector: "Residencial" },
  { symbol: "ARE", name: "Alexandria Real Estate", sector: "Escritórios" },
  { symbol: "BXP", name: "BXP", sector: "Escritórios" },
  { symbol: "KIM", name: "Kimco Realty", sector: "Varejo" },
  { symbol: "REG", name: "Regency Centers", sector: "Varejo" },
  { symbol: "NNN", name: "NNN REIT", sector: "Varejo" },
  { symbol: "HST", name: "Host Hotels", sector: "Hotéis" },
  { symbol: "STAG", name: "STAG Industrial", sector: "Logística" },
  { symbol: "WPC", name: "W. P. Carey", sector: "Diversificado" },
  { symbol: "FRT", name: "Federal Realty", sector: "Varejo" },
  { symbol: "AGNC", name: "AGNC Investment", sector: "Hipotecas" },
  { symbol: "NLY", name: "Annaly Capital", sector: "Hipotecas" },
] as const;

/** Coins with a BRL pair on Binance (checked against `exchangeInfo`), biggest first. */
export const CRYPTO_LIST = [
  { symbol: "BTC", name: "Bitcoin" },
  { symbol: "ETH", name: "Ethereum" },
  { symbol: "SOL", name: "Solana" },
  { symbol: "XRP", name: "XRP" },
  { symbol: "BNB", name: "BNB" },
  { symbol: "USDT", name: "Tether" },
  { symbol: "USDC", name: "USD Coin" },
  { symbol: "DOGE", name: "Dogecoin" },
  { symbol: "ADA", name: "Cardano" },
  { symbol: "LINK", name: "Chainlink" },
  { symbol: "AVAX", name: "Avalanche" },
  { symbol: "SUI", name: "Sui" },
  { symbol: "LTC", name: "Litecoin" },
  { symbol: "NEAR", name: "NEAR Protocol" },
  { symbol: "POL", name: "Polygon" },
  { symbol: "RENDER", name: "Render" },
  { symbol: "SHIB", name: "Shiba Inu" },
  { symbol: "PEPE", name: "Pepe" },
] as const;

export const BINANCE_COINS: ReadonlySet<string> = new Set(
  CRYPTO_LIST.map((coin) => coin.symbol),
);

/** The "Índices" tab: market indexes and currencies (Yahoo). */
export const INDEX_LIST = [
  { symbol: "IBOV", name: "Ibovespa", remoteId: "^BVSP", unit: "points" },
  { symbol: "IBRX100", name: "IBrX 100", remoteId: "IBXX.SA", unit: "points" },
  { symbol: "SMLL", name: "Small Caps", remoteId: "SMLL.SA", unit: "points" },
  {
    symbol: "IFIX",
    name: "Fundos imobiliários",
    remoteId: "IFIX.SA",
    unit: "points",
  },
  {
    symbol: "DÓLAR",
    name: "Dólar comercial",
    remoteId: "BRL=X",
    unit: "currency",
  },
  { symbol: "EURO", name: "Euro", remoteId: "EURBRL=X", unit: "currency" },
  {
    symbol: "S&P 500",
    name: "Standard & Poor's 500",
    remoteId: "^GSPC",
    unit: "points",
  },
  {
    symbol: "NASDAQ",
    name: "Nasdaq Composite",
    remoteId: "^IXIC",
    unit: "points",
  },
  {
    symbol: "DOW JONES",
    name: "Dow Jones Industrial",
    remoteId: "^DJI",
    unit: "points",
  },
  {
    symbol: "VIX",
    name: "Volatilidade do S&P 500",
    remoteId: "^VIX",
    unit: "points",
  },
] as const;

/** Brazilian rates on the "Índices" tab (Banco Central SGS). */
export const RATE_LIST = [
  { id: "selic", label: "Selic (meta)", code: 432, unit: "% a.a." },
  { id: "cdi", label: "CDI", code: 4389, unit: "% a.a." },
  { id: "ipca12", label: "IPCA 12 meses", code: 13522, unit: "%" },
  { id: "ptax", label: "Dólar PTAX (venda)", code: 1, unit: "R$" },
] as const;

/** Asset classes the terminal opens. `index` is terminal-only: indexes and currencies. */
export const TERMINAL_CLASSES = [
  "stocks",
  "reit",
  "etf",
  "bdr",
  "stocks-us",
  "reits-us",
  "crypto",
  "index",
] as const;
export type TerminalClass = (typeof TERMINAL_CLASSES)[number];

export type Instrument =
  { kind: "yahoo"; remoteId: string } | { kind: "binance"; pair: string };

const B3_TICKER = /^[A-Z]{4}\d{1,2}$/;
const US_TICKER = /^[A-Z]{1,5}([.-][A-Z])?$/;

/** Where an asset's quote and chart come from, or `null` when no free source has it. */
export function instrumentOf(
  symbol: string,
  assetClass: TerminalClass,
): Instrument | null {
  if (assetClass === "index") {
    const index = INDEX_LIST.find((item) => item.symbol === symbol);
    return index ? { kind: "yahoo", remoteId: index.remoteId } : null;
  }
  if (assetClass === "crypto") {
    if (BINANCE_COINS.has(symbol))
      return { kind: "binance", pair: `${symbol}BRL` };
    // Coins without a BRL pair on Binance: Yahoo still quotes them in reais.
    return /^[A-Z0-9]{2,10}$/.test(symbol)
      ? { kind: "yahoo", remoteId: `${symbol}-BRL` }
      : null;
  }
  if (B3_TICKER.test(symbol))
    return { kind: "yahoo", remoteId: `${symbol}.SA` };
  // Yahoo writes class B shares with a dash: BRK.B is "BRK-B".
  if (US_TICKER.test(symbol))
    return { kind: "yahoo", remoteId: symbol.replace(".", "-") };
  return null;
}

// ------------------------------------------------------------- B3 composition

export type Constituent = {
  symbol: string;
  /** Company or fund name as the B3 writes it ("PETROBRAS"). */
  name: string;
  /** "Petróleo, Gás e Biocombustíveis / Expl, Ref e Distrib" — `null` where the B3 does not classify. */
  sector: string | null;
  /** Weight in the index, in percent. */
  weight: number;
};

const brNumber = (raw: unknown) => {
  if (typeof raw !== "string") return Number.NaN;
  return Number(raw.replaceAll(".", "").replace(",", "."));
};

/** The B3's "carteira do dia" of an index, heaviest first. */
export function parseB3Portfolio(json: unknown): Constituent[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results))
    throw new SourceError("Resposta da B3 sem carteira do índice.");
  const items: Constituent[] = [];
  for (const row of results as Record<string, unknown>[]) {
    const symbol =
      typeof row.cod === "string" ? row.cod.trim().toUpperCase() : "";
    const weight = brNumber(row.part);
    if (!B3_TICKER.test(symbol) || !(weight > 0)) continue;
    const segment =
      typeof row.segment === "string"
        ? row.segment.replace(/\s+/g, " ").trim()
        : "";
    items.push({
      symbol,
      name: typeof row.asset === "string" ? row.asset.trim() : symbol,
      sector:
        segment &&
        !/^N Classificados/i.test(segment) &&
        !/Fundos$/i.test(segment)
          ? segment
          : null,
      weight,
    });
  }
  return items.sort((a, b) => b.weight - a.weight);
}

/**
 * The broad sector of a B3 segment: what comes before the slash, in words a
 * person reads ("Cons N Cíclico / Bebidas" → "Consumo não cíclico").
 */
export function macroSector(segment: string): string {
  const head = (segment.split("/")[0] ?? segment).replace(/\s+/g, " ").trim();
  const known: [RegExp, string][] = [
    [/^Bens Ind/i, "Bens industriais"],
    [
      /^Cons(umo)?\s*N(ão|ao)?\s*(B[áa]sico|C[íi]clico)/i,
      "Consumo não cíclico",
    ],
    [/^Cons(umo)?\s*C[íi]clico/i, "Consumo cíclico"],
    [/^Financ/i, "Financeiro"],
    [/^Mats B[áa]sicos/i, "Materiais básicos"],
    [/^Petr[óo]leo/i, "Petróleo e gás"],
    [/^Sa[úu]de/i, "Saúde"],
    [/^Tec\.?\s*Informa|^Comput|^Programas/i, "Tecnologia"],
    [/^Telecom/i, "Telecomunicações"],
    [/^Utilidade/i, "Utilidade pública"],
  ];
  return known.find(([pattern]) => pattern.test(head))?.[1] ?? head;
}

// ---------------------------------------------------------------------- quotes

export type Quote = {
  symbol: string;
  name: string;
  /** Last price, scale-8 decimal string. */
  price: string;
  /** Percent against the previous close. */
  changePercent: number;
  currency: string;
  /** Day's traded value in the asset's currency, when the source reports it. */
  volume: string | null;
};

type YahooMeta = {
  symbol?: string;
  gmtoffset?: number;
  regularMarketPrice?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  longName?: string;
  shortName?: string;
  currency?: string;
  priceHint?: number;
};

const digitsOf = (meta: { priceHint?: number }) =>
  Math.max(2, meta.priceHint ?? 4);
const round = (value: number, digits = 2) => Number(value.toFixed(digits));

/** Display name from Yahoo: the long name, else the short one without the B3 class suffixes. */
function yahooName(meta: YahooMeta, fallback: string): string {
  if (meta.longName) return meta.longName;
  return meta.shortName?.replace(/\s{2,}.*$/, "").trim() || fallback;
}

/**
 * Yahoo's `spark` (up to 20 symbols a call): last price and previous close of
 * each. `ourSymbol` maps the remote id back to the terminal's symbol.
 */
export function parseYahooSpark(
  json: unknown,
  ourSymbol: (remoteId: string) => string,
): Quote[] {
  const results = (json as { spark?: { result?: unknown } })?.spark?.result;
  if (!Array.isArray(results))
    throw new SourceError("Resposta do Yahoo sem cotações.");
  const quotes: Quote[] = [];
  for (const item of results as {
    symbol?: string;
    response?: { meta?: YahooMeta }[];
  }[]) {
    const meta = item.response?.[0]?.meta;
    if (!meta || typeof item.symbol !== "string") continue;
    const last = meta.regularMarketPrice;
    const previous = meta.chartPreviousClose ?? meta.previousClose;
    const price = fromFloat(last, digitsOf(meta));
    if (
      !price ||
      !(typeof previous === "number" && previous > 0) ||
      !(typeof last === "number")
    )
      continue;
    const symbol = ourSymbol(item.symbol);
    quotes.push({
      symbol,
      name: yahooName(meta, symbol),
      price,
      changePercent: round((last / previous - 1) * 100),
      currency: (meta.currency ?? "BRL").toUpperCase(),
      volume: null,
    });
  }
  return quotes;
}

/** Binance's 24 h tickers (BRL pairs) → quotes. Volume is the traded value in reais. */
export function parseBinanceTickers(json: unknown): Quote[] {
  if (!Array.isArray(json))
    throw new SourceError("Resposta da Binance sem cotações.");
  const quotes: Quote[] = [];
  for (const row of json as Record<string, unknown>[]) {
    const pair = typeof row.symbol === "string" ? row.symbol : "";
    if (!pair.endsWith("BRL")) continue;
    const symbol = pair.slice(0, -3);
    const last = Number(row.lastPrice);
    const open = Number(row.openPrice);
    const price = fromFloat(last, last < 1 ? 8 : 2);
    if (!price || !(open > 0)) continue;
    quotes.push({
      symbol,
      name: CRYPTO_LIST.find((coin) => coin.symbol === symbol)?.name ?? symbol,
      price,
      changePercent: round((last / open - 1) * 100),
      currency: "BRL",
      volume: fromFloat(Number(row.quoteVolume), 2),
    });
  }
  return quotes;
}

// --------------------------------------------------------------------- candles

export type Candle = {
  at: number;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
};

export type CandleSeries = {
  name: string;
  currency: string;
  /** Live price as the source reports it (may be newer than the last candle). */
  price: number | null;
  /** Exchange offset from UTC, seconds — dates a candle in the exchange's calendar. */
  gmtOffset: number;
  candles: Candle[];
};

/** Yahoo `chart` → candles (any interval). Missing closes are skipped. */
export function parseYahooCandles(
  json: unknown,
  fallbackName: string,
): CandleSeries {
  const result = (
    json as { chart?: { result?: unknown[]; error?: { description?: string } } }
  )?.chart;
  const first = result?.result?.[0] as
    | {
        meta?: YahooMeta;
        timestamp?: number[];
        indicators?: { quote?: Record<string, (number | null)[]>[] };
      }
    | undefined;
  if (!first)
    throw new SourceError(
      result?.error?.description ?? "Resposta do Yahoo sem gráfico.",
      true,
    );
  const quote = first.indicators?.quote?.[0] ?? {};
  const candles: Candle[] = [];
  (first.timestamp ?? []).forEach((time, index) => {
    const close = quote.close?.[index];
    if (typeof close !== "number" || !(close > 0)) return;
    const pick = (key: string) => {
      const value = quote[key]?.[index];
      return typeof value === "number" && value > 0 ? value : null;
    };
    candles.push({
      at: time * 1000,
      open: pick("open"),
      high: pick("high"),
      low: pick("low"),
      close,
      volume: pick("volume"),
    });
  });
  const meta = first.meta ?? {};
  return {
    name: yahooName(meta, fallbackName),
    currency: (meta.currency ?? "BRL").toUpperCase(),
    price:
      typeof meta.regularMarketPrice === "number" && meta.regularMarketPrice > 0
        ? meta.regularMarketPrice
        : null,
    gmtOffset: meta.gmtoffset ?? 0,
    candles,
  };
}

/** Binance klines → candles. Volume is in coins, like shares on Yahoo. */
export function parseBinanceKlines(json: unknown, name: string): CandleSeries {
  if (!Array.isArray(json))
    throw new SourceError("Resposta da Binance sem gráfico.");
  const candles: Candle[] = [];
  for (const row of json as unknown[][]) {
    const close = Number(row[4]);
    if (!(close > 0)) continue;
    candles.push({
      at: Number(row[0]),
      open: Number(row[1]) || null,
      high: Number(row[2]) || null,
      low: Number(row[3]) || null,
      close,
      // Base volume (coins), like Yahoo's shares: the summary multiplies by the price.
      volume: Number(row[5]) || null,
    });
  }
  // Crypto never closes: the "session" is the São Paulo day.
  return {
    name,
    currency: "BRL",
    price: candles.at(-1)?.close ?? null,
    gmtOffset: -10_800,
    candles,
  };
}

// ------------------------------------------------------------------ the asset

export type AssetSummary = {
  symbol: string;
  name: string;
  currency: string;
  price: string;
  changePercent: number;
  previousClose: string | null;
  open: string | null;
  high: string | null;
  low: string | null;
  /** Shares (or coins) traded in the last session. */
  volume: number | null;
  /** Traded value of the last session, in the asset's currency. */
  turnover: string | null;
  week52: { low: string; high: string } | null;
  /** Date of the last session (YYYY-MM-DD, exchange time). */
  date: string | null;
};

const toPrice = (value: number | null | undefined, digits: number) =>
  typeof value === "number" && value > 0 ? fromFloat(value, digits) : null;

/**
 * The asset header from a year of daily candles: the last candle is the
 * session (open, high, low, volume), the one before it the previous close,
 * and the year sets the 52-week range.
 */
export function summarize(
  symbol: string,
  series: CandleSeries,
): AssetSummary | null {
  const last = series.candles.at(-1);
  if (!last) return null;
  const before = series.candles.at(-2);
  const live = series.price ?? last.close;
  const digits = live < 1 ? 8 : 2;
  const price = toPrice(live, digits);
  if (!price) return null;
  const previous = before?.close ?? null;
  const yearAgo = last.at - 365 * 86_400_000;
  const year = series.candles.filter((candle) => candle.at >= yearAgo);
  const lows = year.map((candle) => candle.low ?? candle.close);
  const highs = year.map((candle) => candle.high ?? candle.close);
  const low52 = toPrice(Math.min(...lows), digits);
  const high52 = toPrice(Math.max(...highs), digits);
  const session = new Date(last.at + series.gmtOffset * 1000)
    .toISOString()
    .slice(0, 10);
  return {
    symbol,
    name: series.name,
    currency: series.currency,
    price,
    changePercent: previous ? round((live / previous - 1) * 100) : 0,
    previousClose: toPrice(previous, digits),
    open: toPrice(last.open, digits),
    high: toPrice(last.high, digits),
    low: toPrice(last.low, digits),
    volume: last.volume,
    turnover: last.volume ? fromFloat(last.volume * live, 2) : null,
    week52: low52 && high52 ? { low: low52, high: high52 } : null,
    date: session,
  };
}

// ------------------------------------------------------------- distributions

export type DividendInfo = {
  /** Sum of the last 12 months' cash distributions over the price, in percent. */
  yield12m: number | null;
  last: {
    value: string;
    exDate: string;
    payDate: string | null;
    kind: DividendEvent["kind"];
  } | null;
  /** Distributions of the last 24 months already past the data-com, newest first. */
  history: {
    value: string;
    exDate: string;
    payDate: string | null;
    kind: DividendEvent["kind"];
  }[];
  /** Announced and not paid yet, soonest first. */
  upcoming: {
    value: string;
    exDate: string;
    payDate: string | null;
    kind: DividendEvent["kind"];
  }[];
};

/**
 * Distributions of one ticker (already filtered by ISIN) → the last one, the
 * announced ones and the trailing yield. Values are scale-8 strings per share.
 */
export function dividendInfo(
  events: DividendEvent[],
  price: number,
  today: string,
): DividendInfo {
  const sorted = [...events].sort((a, b) => a.exDate.localeCompare(b.exDate));
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const trailing = sorted.filter(
    (event) => event.exDate > yearAgo && event.exDate <= today,
  );
  const sum = trailing.reduce((total, event) => total + Number(event.value), 0);
  const past = sorted.filter((event) => event.exDate <= today);
  // Announced and still to be credited: the data-com may already be behind.
  const upcoming = sorted.filter(
    (event) => (event.payDate ?? event.exDate) >= today,
  );
  const pick = (event: DividendEvent) => ({
    value: event.value,
    exDate: event.exDate,
    payDate: event.payDate,
    kind: event.kind,
  });
  return {
    yield12m:
      price > 0 && trailing.length > 0 ? round((sum / price) * 100) : null,
    last: past.length ? pick(past.at(-1)!) : null,
    upcoming: upcoming.map(pick),
    history: past
      .filter(
        (event) =>
          event.exDate > `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`,
      )
      .reverse()
      .map(pick),
  };
}

// ------------------------------------------------------------ movers, sectors

export type Movers = { gainers: Quote[]; losers: Quote[] };

/** Top `count` up and down of a list; flat assets are neither. */
export function buildMovers(quotes: Quote[], count = 5): Movers {
  const sorted = [...quotes].sort((a, b) => b.changePercent - a.changePercent);
  return {
    gainers: sorted.filter((quote) => quote.changePercent > 0).slice(0, count),
    losers: sorted
      .filter((quote) => quote.changePercent < 0)
      .reverse()
      .slice(0, count),
  };
}

export type SectorPerformance = {
  sector: string;
  /** Weight-averaged change of its constituents, in percent. */
  changePercent: number;
  /** Sum of their weights in the index, in percent. */
  weight: number;
  count: number;
};

/** Index sectors by weight, each with the weighted change of its stocks. */
export function buildSectors(
  constituents: Constituent[],
  quotes: Quote[],
): SectorPerformance[] {
  const change = new Map(
    quotes.map((quote) => [quote.symbol, quote.changePercent]),
  );
  const groups = new Map<
    string,
    { weighted: number; weight: number; count: number }
  >();
  for (const item of constituents) {
    const pct = change.get(item.symbol);
    if (pct === undefined || !item.sector) continue;
    const key = macroSector(item.sector);
    const group = groups.get(key) ?? { weighted: 0, weight: 0, count: 0 };
    group.weighted += pct * item.weight;
    group.weight += item.weight;
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.entries()]
    .map(([sector, group]) => ({
      sector,
      changePercent: round(group.weighted / group.weight),
      weight: round(group.weight, 1),
      count: group.count,
    }))
    .sort((a, b) => b.weight - a.weight);
}

// -------------------------------------------------------------- IBGE calendar

export type MacroEvent = {
  date: string;
  /** Release time in Brasília, `HH:MM`. */
  time: string | null;
  label: string;
  detail: string;
  /** Month the figure refers to (the March IPCA comes out in April). */
  reference: { year: number; month: number } | null;
};

/** IBGE products that move the market, by `produto_id`, with the name people use. */
const IBGE_PRODUCTS: Record<number, { label: string; detail: string }> = {
  9256: { label: "IPCA", detail: "Inflação oficial do mês" },
  9260: { label: "IPCA-15", detail: "Prévia da inflação" },
  9258: { label: "INPC", detail: "Inflação das famílias de menor renda" },
  9294: { label: "Produção industrial", detail: "PIM-PF Brasil" },
  9227: { label: "Vendas no varejo", detail: "Pesquisa Mensal de Comércio" },
  9229: { label: "Serviços", detail: "Pesquisa Mensal de Serviços" },
  9171: { label: "Desemprego", detail: "PNAD Contínua mensal" },
};

/** The IBGE's release calendar → the releases worth watching, soonest first. */
export function parseIbgeCalendar(json: unknown): MacroEvent[] {
  const items = (json as { items?: unknown })?.items;
  if (!Array.isArray(items))
    throw new SourceError("Resposta do IBGE sem calendário.");
  const events: MacroEvent[] = [];
  const seen = new Set<string>();
  for (const item of items as Record<string, unknown>[]) {
    const raw =
      typeof item.data_divulgacao === "string" ? item.data_divulgacao : "";
    const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(raw);
    if (!match) continue;
    const date = `${match[3]}-${match[2]}-${match[1]}`;
    const name = typeof item.nome_produto === "string" ? item.nome_produto : "";
    const product =
      IBGE_PRODUCTS[Number(item.produto_id)] ??
      (/Contas Nacionais Trimestrais/i.test(name)
        ? { label: "PIB", detail: "Contas Nacionais Trimestrais" }
        : null);
    if (!product || seen.has(`${date}|${product.label}`)) continue;
    seen.add(`${date}|${product.label}`);
    // The IBGE gives the time in UTC: the 9 a.m. IPCA comes as "12:00:00".
    const utc = /\s(\d{2}):(\d{2})/.exec(raw);
    const time = utc
      ? `${String((Number(utc[1]) + 21) % 24).padStart(2, "0")}:${utc[2]}`
      : null;
    const year = Number(item.ano_referencia_inicio);
    const month = Number(item.mes_referencia_inicio);
    const reference =
      year > 2000 && month >= 1 && month <= 12 ? { year, month } : null;
    events.push({ date, time, ...product, reference });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

// --------------------------------------------------------- economic calendar

export type CalendarEntry = {
  date: string;
  /** Start time in Brasília, `HH:MM`; `null` when the source gives only the day. */
  time: string | null;
  summary: string;
};

/**
 * iCalendar (.ics) → entries. Only what the Banco Central's feeds use:
 * folded lines, `DTSTART;TZID=America/Sao_Paulo:YYYYMMDDTHHMMSS`, `SUMMARY`.
 * Midnight means "all day" there.
 */
export function parseIcs(text: string): CalendarEntry[] {
  if (!text.includes("BEGIN:VCALENDAR"))
    throw new SourceError("Resposta sem calendário iCalendar.");
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const entries: CalendarEntry[] = [];
  let current: {
    date?: string;
    time?: string | null;
    summary?: string;
  } | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") current = {};
    else if (line === "END:VEVENT") {
      if (current?.date && current.summary)
        entries.push({
          date: current.date,
          time: current.time ?? null,
          summary: current.summary,
        });
      current = null;
    } else if (current && line.startsWith("DTSTART")) {
      const match = /:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(line);
      if (match) {
        current.date = `${match[1]}-${match[2]}-${match[3]}`;
        current.time =
          match[4] && `${match[4]}${match[5]}` !== "0000"
            ? `${match[4]}:${match[5]}`
            : null;
      }
    } else if (current && line.startsWith("SUMMARY")) {
      current.summary = line
        .slice(line.indexOf(":") + 1)
        .replace(/\\([,;\\])/g, "$1")
        .trim();
    }
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Copom meetings last two days and the decision comes out on the second.
 * Numbered within the year, as the Focus survey names them ("R8/2026").
 */
export function copomDecisions(
  entries: CalendarEntry[],
): { date: string; code: string }[] {
  const days = [
    ...new Set(
      entries
        .filter((entry) => /Reuni[ãa]o do Copom/i.test(entry.summary))
        .map((entry) => entry.date),
    ),
  ].sort();
  const decisions: string[] = [];
  for (const [index, day] of days.entries()) {
    const next = days[index + 1];
    // A day followed by the next calendar day is the first half of a meeting.
    if (
      next &&
      Date.parse(`${next}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`) ===
        86_400_000
    )
      continue;
    decisions.push(day);
  }
  const counter = new Map<string, number>();
  return decisions.map((date) => {
    const year = date.slice(0, 4);
    const number = (counter.get(year) ?? 0) + 1;
    counter.set(year, number);
    return { date, code: `R${number}/${year}` };
  });
}

const MONTHS_EN = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/**
 * The Fed's FOMC calendar page → decision days (the meeting's last day).
 * `projections` marks the meetings with the Summary of Economic Projections (`*`).
 */
export function parseFomcCalendar(
  html: string,
): { date: string; projections: boolean }[] {
  const out: { date: string; projections: boolean }[] = [];
  const panels = html.split(/<h4>\s*<a[^>]*>\s*(?=\d{4} FOMC Meetings)/);
  for (const panel of panels.slice(1)) {
    const year = Number(panel.slice(0, 4));
    const pattern =
      /fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>[\s\S]*?fomc-meeting__date[^>]*>([^<]+)</g;
    for (const match of panel.matchAll(pattern)) {
      const months = match[1]!.trim().toLowerCase().split("/");
      const raw = match[2]!.trim();
      if (/notation|unscheduled|cancel/i.test(raw)) continue;
      const day = Number(/(\d+)\D*$/.exec(raw.replace(/\*/g, ""))?.[1]);
      const month = MONTHS_EN.indexOf(months.at(-1)!.trim()) + 1;
      if (!day || !month) continue;
      out.push({
        date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        projections: raw.includes("*"),
      });
    }
  }
  if (out.length === 0) throw new SourceError("Página do FOMC sem reuniões.");
  return [...new Map(out.map((item) => [item.date, item])).values()].sort(
    (a, b) => a.date.localeCompare(b.date),
  );
}

/** A New York wall-clock time on a date, as `HH:MM` in Brasília (DST on either side). */
export function newYorkToBrasilia(date: string, time: string): string {
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  const guess = Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
    hour,
    minute,
  );
  const offset = (zone: string) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(new Date(guess))
        .map((part) => [part.type, part.value]),
    );
    return (
      Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day),
        Number(parts.hour),
        Number(parts.minute),
      ) - guess
    );
  };
  const instant = guess - offset("America/New_York");
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}

export type EconomicEvent = {
  date: string;
  time: string | null;
  country: "BR" | "US";
  title: string;
  detail: string;
  /** 3 = moves the whole market (IPCA, Copom, FOMC, PIB). */
  importance: 1 | 2 | 3;
  /** Last published figure, in `unit`. */
  previous: number | null;
  /** Median of the Banco Central's Focus survey for this release. */
  forecast: number | null;
  unit: "%" | "% a.a." | null;
};

const IMPORTANCE: Record<string, 1 | 2 | 3> = {
  IPCA: 3,
  PIB: 3,
  "IPCA-15": 2,
  Desemprego: 2,
  INPC: 1,
  "Produção industrial": 1,
  "Vendas no varejo": 1,
  Serviços: 1,
};

/** What the service gathers, each part optional: a source down only thins the calendar. */
export type CalendarSources = {
  ibge: MacroEvent[];
  copom: { date: string; code: string }[];
  copomMinutes: CalendarEntry[];
  ibcBr: CalendarEntry[];
  fomc: { date: string; projections: boolean }[];
  /** Last SGS value by series: ipca (433), inpc (188), unemployment (24369), selic (432). */
  last: Partial<Record<"ipca" | "inpc" | "unemployment" | "selic", number>>;
  /** Focus medians: monthly IPCA by "MM/YYYY", Selic by meeting "Rn/YYYY". */
  focusIpca: Record<string, number>;
  focusSelic: Record<string, number>;
};

/** Everything between `from` and `to` (inclusive), in time order; the biggest first at the same time. */
export function buildEconomicCalendar(
  sources: CalendarSources,
  from: string,
  to: string,
): EconomicEvent[] {
  const events: EconomicEvent[] = [];
  const within = (date: string) => date >= from && date <= to;

  // The last figure is the "previous" only of each indicator's next release.
  const seen = new Set<string>();
  for (const item of sources.ibge) {
    if (!within(item.date)) continue;
    const isNext = !seen.has(item.label);
    seen.add(item.label);
    const ref = item.reference
      ? `${String(item.reference.month).padStart(2, "0")}/${item.reference.year}`
      : null;
    const previous = !isNext
      ? undefined
      : item.label === "IPCA"
        ? sources.last.ipca
        : item.label === "INPC"
          ? sources.last.inpc
          : item.label === "Desemprego"
            ? sources.last.unemployment
            : undefined;
    events.push({
      date: item.date,
      time: item.time,
      country: "BR",
      title: item.label,
      detail: ref ? `${item.detail} · ref. ${ref}` : item.detail,
      importance: IMPORTANCE[item.label] ?? 1,
      previous: previous ?? null,
      forecast:
        item.label === "IPCA" && ref ? (sources.focusIpca[ref] ?? null) : null,
      unit: ["IPCA", "INPC", "Desemprego"].includes(item.label) ? "%" : null,
    });
  }
  let nextCopom = true;
  for (const meeting of sources.copom) {
    if (!within(meeting.date)) continue;
    const isNext = nextCopom;
    nextCopom = false;
    events.push({
      date: meeting.date,
      time: null,
      country: "BR",
      title: "Decisão do Copom",
      detail: `Taxa Selic · ${meeting.code.slice(1).split("/")[0]}ª reunião do ano, anúncio à noite`,
      importance: 3,
      previous: isNext ? (sources.last.selic ?? null) : null,
      forecast: sources.focusSelic[meeting.code] ?? null,
      unit: "% a.a.",
    });
  }
  for (const entry of sources.copomMinutes) {
    if (!within(entry.date) || !/^Ata/i.test(entry.summary)) continue;
    events.push({
      date: entry.date,
      time: entry.time,
      country: "BR",
      title: "Ata do Copom",
      detail: "Banco Central",
      importance: 2,
      previous: null,
      forecast: null,
      unit: null,
    });
  }
  for (const entry of sources.ibcBr) {
    if (!within(entry.date)) continue;
    events.push({
      date: entry.date,
      time: entry.time,
      country: "BR",
      title: "IBC-Br",
      detail: "Prévia do PIB do Banco Central",
      importance: 2,
      previous: null,
      forecast: null,
      unit: null,
    });
  }
  for (const meeting of sources.fomc) {
    if (!within(meeting.date)) continue;
    events.push({
      date: meeting.date,
      time: newYorkToBrasilia(meeting.date, "14:00"),
      country: "US",
      title: "Decisão do FOMC",
      detail: meeting.projections
        ? "Juros nos EUA · com projeções do Fed"
        : "Juros nos EUA (Fed)",
      importance: 3,
      previous: null,
      forecast: null,
      unit: null,
    });
  }
  return events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      // No time = announced at the end of the day (Copom): last.
      (a.time ?? "99").localeCompare(b.time ?? "99") ||
      b.importance - a.importance,
  );
}

// ----------------------------------------------------------- full asset list

export type PriceHistory = Quote & {
  /** Daily closes, oldest first. */
  closes: { at: number; close: number }[];
};

/** Yahoo's spark with a long range → quotes plus their daily closes. */
export function parseYahooSparkHistory(
  json: unknown,
  ourSymbol: (remoteId: string) => string,
): PriceHistory[] {
  const results = (json as { spark?: { result?: unknown } })?.spark?.result;
  if (!Array.isArray(results))
    throw new SourceError("Resposta do Yahoo sem cotações.");
  const out: PriceHistory[] = [];
  for (const item of results as {
    symbol?: string;
    response?: {
      meta?: YahooMeta & {
        regularMarketChangePercent?: number;
        regularMarketVolume?: number;
      };
      timestamp?: number[];
      indicators?: { quote?: { close?: (number | null)[] }[] };
    }[];
  }[]) {
    const response = item.response?.[0];
    const meta = response?.meta;
    if (
      !meta ||
      typeof item.symbol !== "string" ||
      typeof meta.regularMarketPrice !== "number"
    )
      continue;
    const price = fromFloat(meta.regularMarketPrice, digitsOf(meta));
    if (!price) continue;
    const stamps = response?.timestamp ?? [];
    const raw = response?.indicators?.quote?.[0]?.close ?? [];
    const closes = stamps.flatMap((time, index) => {
      const close = raw[index];
      return typeof close === "number" && close > 0
        ? [{ at: time * 1000, close }]
        : [];
    });
    const before = closes.at(-2)?.close;
    const change =
      typeof meta.regularMarketChangePercent === "number"
        ? round(meta.regularMarketChangePercent)
        : before
          ? round((meta.regularMarketPrice / before - 1) * 100)
          : 0;
    const volume =
      typeof meta.regularMarketVolume === "number"
        ? meta.regularMarketVolume * meta.regularMarketPrice
        : null;
    const symbol = ourSymbol(item.symbol);
    out.push({
      symbol,
      name: yahooName(meta, symbol),
      price,
      changePercent: change,
      currency: (meta.currency ?? "BRL").toUpperCase(),
      volume: volume ? fromFloat(volume, 2) : null,
      closes,
    });
  }
  return out;
}

const DAY_MS = 86_400_000;

/** Percent from the last close at or before `at` to `price`; `null` without history that old. */
export function returnSince(
  closes: { at: number; close: number }[],
  price: number,
  at: number,
): number | null {
  if (closes.length === 0 || closes[0]!.at > at + 4 * DAY_MS) return null;
  let base: number | null = null;
  for (const point of closes) {
    if (point.at > at) break;
    base = point.close;
  }
  base ??= closes[0]!.close;
  return base > 0 ? round((price / base - 1) * 100) : null;
}

/** Midnight UTC of January 1st of `now`'s year — the YTD base is the last close before it. */
const yearStart = (now: number) =>
  Date.UTC(new Date(now).getUTCFullYear(), 0, 1) - 1;

export type AssetRow = {
  symbol: string;
  name: string;
  assetClass: TerminalClass;
  /** Macro sector ("Financeiro"); `null` outside the B3 indexes. */
  sector: string | null;
  /** The B3 sub-sector ("Interms Financs"), when there is one. */
  segment: string | null;
  /** B3 indexes it belongs to, with its weight in each (percent). */
  indexes: { index: B3Index; weight: number }[];
  price: string;
  currency: string;
  changePercent: number;
  change1m: number | null;
  changeYtd: number | null;
  change12m: number | null;
  /** Traded value of the session, in the asset's currency. */
  turnover: string | null;
  /** Closes of the last month, for the sparkline. */
  spark: number[];
};

export function buildAssetRow(
  history: PriceHistory,
  extra: Pick<AssetRow, "assetClass" | "sector" | "segment" | "indexes"> & {
    name?: string;
  },
  now: number,
): AssetRow {
  const price = Number(history.price);
  const monthAgo = now - 30 * DAY_MS;
  return {
    symbol: history.symbol,
    name: extra.name ?? history.name,
    assetClass: extra.assetClass,
    sector: extra.sector,
    segment: extra.segment,
    indexes: extra.indexes,
    price: history.price,
    currency: history.currency,
    changePercent: history.changePercent,
    change1m: returnSince(history.closes, price, monthAgo),
    changeYtd: returnSince(history.closes, price, yearStart(now)),
    change12m: returnSince(history.closes, price, now - 365 * DAY_MS),
    turnover: history.volume,
    spark: history.closes
      .filter((point) => point.at >= monthAgo)
      .map((point) => Number(point.close.toPrecision(6))),
  };
}

export const RETURN_PERIODS = [
  { id: "1m", label: "1 mês" },
  { id: "3m", label: "3 meses" },
  { id: "6m", label: "6 meses" },
  { id: "ytd", label: "No ano" },
  { id: "12m", label: "12 meses" },
  { id: "5y", label: "5 anos" },
] as const;

/** Return of each period; `closes` is daily for the last year and weekly before. */
export function periodReturns(
  closes: { at: number; close: number }[],
  price: number,
  now: number,
): {
  id: (typeof RETURN_PERIODS)[number]["id"];
  label: string;
  value: number | null;
}[] {
  const since: Record<(typeof RETURN_PERIODS)[number]["id"], number> = {
    "1m": now - 30 * DAY_MS,
    "3m": now - 91 * DAY_MS,
    "6m": now - 182 * DAY_MS,
    ytd: yearStart(now),
    "12m": now - 365 * DAY_MS,
    "5y": now - 5 * 365 * DAY_MS,
  };
  return RETURN_PERIODS.map((period) => ({
    ...period,
    value: returnSince(closes, price, since[period.id]),
  }));
}
