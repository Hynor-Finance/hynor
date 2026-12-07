import { Inject, Injectable, Logger } from "@nestjs/common";
import { eq } from "drizzle-orm";

import { DB, type Database } from "../db/database.ts";
import { investorPlans } from "../db/schema.ts";
import { MarketService } from "./market.service.ts";
import {
  b3IsinMatches,
  dividendSource,
  type DividendEvent,
} from "./sources.ts";
import {
  B3_INDEXES,
  buildMovers,
  buildSectors,
  CRYPTO_LIST,
  dividendInfo,
  ETF_LIST,
  US_REIT_LIST,
  US_STOCK_LIST,
  INDEX_LIST,
  instrumentOf,
  parseB3Portfolio,
  parseBinanceKlines,
  parseBinanceTickers,
  parseIbgeCalendar,
  parseIcs,
  parseFomcCalendar,
  copomDecisions,
  buildEconomicCalendar,
  type CalendarEntry,
  type CalendarSources,
  type EconomicEvent,
  parseYahooCandles,
  parseYahooSpark,
  parseYahooSparkHistory,
  buildAssetRow,
  macroSector,
  periodReturns,
  type AssetRow,
  type PriceHistory,
  RATE_LIST,
  summarize,
  UNIVERSE_LISTS,
  type AssetSummary,
  type B3Index,
  type CandleSeries,
  type Constituent,
  type DividendInfo,
  type MacroEvent,
  type MoverList,
  type Movers,
  type Quote,
  type SectorPerformance,
  type TerminalClass,
  type Universe,
} from "./terminal.ts";

export const CHART_RANGES = ["1d", "7d", "1m", "1y", "max"] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

export type WatchItem = { symbol: string; assetClass: TerminalClass };

/** Small TTL cache of promises; failures are dropped so the next ask retries. */
class Ttl<T> {
  private readonly items = new Map<
    string,
    { expires: number; value: Promise<T> }
  >();
  private readonly ttl: number;
  constructor(ttl: number) {
    this.ttl = ttl;
  }
  get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.items.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;
    if (this.items.size > 500) this.items.clear();
    const value = load();
    this.items.set(key, { expires: Date.now() + this.ttl, value });
    value.catch(() => this.items.delete(key));
    return value;
  }
}

const MINUTE = 60_000;

/** Yahoo query and Binance interval/limit for each chart range. */
const YAHOO_RANGE: Record<ChartRange, string> = {
  "1d": "range=1d&interval=5m",
  "7d": "range=5d&interval=30m",
  "1m": "range=1mo&interval=60m",
  "1y": "range=1y&interval=1d",
  max: "range=max&interval=1wk",
};
const BINANCE_RANGE: Record<ChartRange, [string, number]> = {
  "1d": ["5m", 288],
  "7d": ["1h", 168],
  "1m": ["4h", 180],
  "1y": ["1d", 365],
  max: ["1w", 1000],
};

export type ChartData = {
  range: ChartRange;
  currency: string;
  /** Base of the day's change on 1D; the first point otherwise. */
  baseline: number | null;
  points: { at: number; value: number }[];
};

export type AssetDetail = AssetSummary & {
  assetClass: TerminalClass;
  sector: string | null;
  /** Indexes it belongs to, with its weight in each (percent). */
  indexes: { index: B3Index; weight: number }[];
  dividends: DividendInfo | null;
};

export type ScreenerRow = {
  symbol: string;
  name: string;
  assetClass: TerminalClass;
  price: string;
  changePercent: number;
  currency: string;
  /** Traded value of the last session. */
  turnover: string | null;
  yield12m: number | null;
  /** Weight in the index, percent; `null` for lists the B3 does not compose. */
  weight: number | null;
};

export type Rate = {
  id: string;
  label: string;
  value: number;
  unit: string;
  date: string;
};

/** Which terminal class a list's tickers are. */
const LIST_CLASS: Record<MoverList, TerminalClass> = {
  IBOV: "stocks",
  IBRA: "stocks",
  SMLL: "stocks",
  IFIX: "reit",
  BDRX: "bdr",
  ETFS: "etf",
  CRIPTO: "crypto",
  STOCKS: "stocks-us",
  REITS: "reits-us",
};

/** Lists kept in the code, in their own order: no index publishes them. */
const FIXED_LISTS = {
  ETFS: ETF_LIST,
  STOCKS: US_STOCK_LIST,
  REITS: US_REIT_LIST,
} as const;
type FixedList = keyof typeof FIXED_LISTS;
const isFixed = (list: MoverList): list is FixedList => list in FIXED_LISTS;

/**
 * Market screen: quotes of whole lists, movers, sectors, one asset in depth,
 * the release calendar, and the account's watchlist.
 *
 * Uses the market service's HTTP client, so the spacing between calls to a
 * source is one for the whole install. Everything is cached in memory: a
 * terminal left open refreshes every minute or two, and that must not turn
 * into a stream of calls to free services.
 */
@Injectable()
export class TerminalService {
  private readonly logger = new Logger("Terminal");
  private readonly compositions = new Ttl<Constituent[]>(6 * 60 * MINUTE);
  private readonly listQuotesCache = new Ttl<Quote[]>(2 * MINUTE);
  private readonly charts = new Ttl<CandleSeries>(2 * MINUTE);
  private readonly dividendCache = new Ttl<DividendEvent[]>(12 * 60 * MINUTE);
  private readonly rateCache = new Ttl<Rate[]>(60 * MINUTE);
  private readonly assetLists = new Ttl<AssetRow[]>(3 * MINUTE);
  private readonly calendarCache = new Ttl<EconomicEvent[]>(3 * 60 * MINUTE);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly market: MarketService,
  ) {}

  private get client() {
    return this.market.client;
  }

  get enabled(): boolean {
    return this.market.enabled;
  }

  private today(): string {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
  }

  // ---------------------------------------------------------------- lists

  composition(index: B3Index): Promise<Constituent[]> {
    return this.compositions.get(index, async () =>
      parseB3Portfolio(await this.client.b3IndexPortfolio(index)),
    );
  }

  /** Quotes of every asset in a list, Yahoo in batches of 20, Binance in one call. */
  listQuotes(list: MoverList): Promise<Quote[]> {
    return this.listQuotesCache.get(list, async () => {
      if (list === "CRIPTO")
        return parseBinanceTickers(
          await this.client.binanceTickers(
            CRYPTO_LIST.map((coin) => `${coin.symbol}BRL`),
          ),
        );
      if (!isFixed(list))
        return this.b3Quotes(
          (await this.composition(list)).map((item) => item.symbol),
        );
      const entries: readonly { symbol: string; name: string }[] =
        FIXED_LISTS[list];
      const quotes =
        list === "ETFS"
          ? await this.b3Quotes(entries.map((entry) => entry.symbol))
          : await this.yahooQuotes(entries.map((entry) => entry.symbol));
      // Yahoo's names are legal names ("APPLE INC."); ours are the short ones.
      return quotes.map((quote) => ({
        ...quote,
        name:
          entries.find((entry) => entry.symbol === quote.symbol)?.name ??
          quote.name,
      }));
    });
  }

  private b3Quotes(symbols: string[]): Promise<Quote[]> {
    return this.yahooQuotes(
      symbols.map((symbol) => `${symbol}.SA`),
      (id) => id.replace(/\.SA$/, ""),
    );
  }

  /** Yahoo quotes in batches of 20; a failed batch is skipped, not the list. */
  private async yahooQuotes(
    remoteIds: string[],
    ourSymbol: (id: string) => string = (id) => id,
  ): Promise<Quote[]> {
    const quotes: Quote[] = [];
    for (let start = 0; start < remoteIds.length; start += 20) {
      const chunk = remoteIds.slice(start, start + 20);
      try {
        quotes.push(
          ...parseYahooSpark(await this.client.yahooSpark(chunk), ourSymbol),
        );
      } catch (error) {
        // One bad batch should not empty the list.
        this.logger.warn(
          `Cotações (${chunk[0]}…): ${(error as Error).message}`,
        );
      }
    }
    return quotes;
  }

  async movers(
    list: MoverList,
  ): Promise<Movers & { list: MoverList; assetClass: TerminalClass }> {
    if (!this.enabled)
      return { list, assetClass: LIST_CLASS[list], gainers: [], losers: [] };
    return {
      list,
      assetClass: LIST_CLASS[list],
      ...buildMovers(await this.listQuotes(list)),
    };
  }

  async sectors(index: B3Index): Promise<SectorPerformance[]> {
    if (!this.enabled) return [];
    const [constituents, quotes] = await Promise.all([
      this.composition(index),
      this.listQuotes(index),
    ]);
    return buildSectors(constituents, quotes);
  }

  // ------------------------------------------------------------- screener

  /**
   * The heaviest assets of a tab with price, change, traded value and the
   * trailing dividend yield. Indexes and rates for the "Índices" tab.
   */
  async screener(universe: Universe): Promise<ScreenerRow[]> {
    if (!this.enabled) return [];
    if (universe === "indices") return this.indexRows();
    const list = UNIVERSE_LISTS[universe][0]!;
    const assetClass = LIST_CLASS[list];
    const quotes = await this.listQuotes(list);
    const bySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));

    if (list === "CRIPTO" || isFixed(list)) {
      const order: readonly { symbol: string; name: string }[] =
        list === "CRIPTO" ? CRYPTO_LIST : FIXED_LISTS[list];
      const rows = order.flatMap((item): ScreenerRow[] => {
        const quote = bySymbol.get(item.symbol);
        if (!quote) return [];
        return [
          {
            ...quote,
            name: item.name,
            assetClass,
            turnover: quote.volume,
            yield12m: null,
            weight: null,
          },
        ];
      });
      return rows.slice(0, 10);
    }

    const top = (await this.composition(list)).slice(0, 10);
    const rows: ScreenerRow[] = [];
    // One after the other: the client spaces calls anyway, and the order stays the index's.
    for (const item of top) {
      const quote = bySymbol.get(item.symbol);
      if (!quote) continue;
      const [summary, dividends] = await Promise.all([
        this.summary(item.symbol, assetClass).catch(() => null),
        assetClass === "bdr"
          ? Promise.resolve(null)
          : this.dividends(item.symbol, assetClass, Number(quote.price)).catch(
              () => null,
            ),
      ]);
      rows.push({
        symbol: item.symbol,
        name: quote.name,
        assetClass,
        price: quote.price,
        changePercent: quote.changePercent,
        currency: quote.currency,
        turnover: summary?.turnover ?? null,
        yield12m: dividends?.yield12m ?? null,
        weight: item.weight,
      });
    }
    return rows;
  }

  private async indexRows(): Promise<ScreenerRow[]> {
    const parsed = parseYahooSpark(
      await this.client.yahooSpark(INDEX_LIST.map((item) => item.remoteId)),
      (id) => id,
    );
    return INDEX_LIST.flatMap((item): ScreenerRow[] => {
      const quote = parsed.find((entry) => entry.symbol === item.remoteId);
      if (!quote) return [];
      return [
        {
          symbol: item.symbol,
          name: item.name,
          assetClass: "index",
          price: quote.price,
          changePercent: quote.changePercent,
          currency: item.unit === "currency" ? "BRL" : "PTS",
          turnover: null,
          yield12m: null,
          weight: null,
        },
      ];
    });
  }

  /** Selic, CDI, IPCA in 12 months and PTAX — last value of each SGS series. */
  rates(): Promise<Rate[]> {
    if (!this.enabled) return Promise.resolve([]);
    return this.rateCache.get("rates", async () => {
      const today = this.today();
      const from = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
      const rates: Rate[] = [];
      for (const rate of RATE_LIST) {
        try {
          const last = (await this.client.bcbSeries(rate.code, from, today)).at(
            -1,
          );
          if (last)
            rates.push({
              id: rate.id,
              label: rate.label,
              value: Number(last.value),
              unit: rate.unit,
              date: last.date,
            });
        } catch (error) {
          this.logger.warn(`Taxa ${rate.label}: ${(error as Error).message}`);
        }
      }
      return rates;
    });
  }

  // ----------------------------------------------------------------- asset

  private candles(
    symbol: string,
    assetClass: TerminalClass,
    range: ChartRange,
  ): Promise<CandleSeries> {
    const instrument = instrumentOf(symbol, assetClass);
    if (!instrument)
      return Promise.reject(new Error("Ativo sem fonte de cotação."));
    return this.charts.get(`${assetClass}|${symbol}|${range}`, async () => {
      if (instrument.kind === "binance") {
        const [interval, limit] = BINANCE_RANGE[range];
        const name =
          CRYPTO_LIST.find((coin) => coin.symbol === symbol)?.name ?? symbol;
        return parseBinanceKlines(
          await this.client.binanceKlines(instrument.pair, interval, limit),
          name,
        );
      }
      let series = parseYahooCandles(
        await this.client.yahooChart(instrument.remoteId, YAHOO_RANGE[range]),
        symbol,
      );
      if (range === "1d" && series.candles.length < 2) {
        // Before the first trades of the day (or on a weekend) "1d" is empty:
        // show the last full session instead of a blank chart.
        const recent = parseYahooCandles(
          await this.client.yahooChart(
            instrument.remoteId,
            "range=5d&interval=5m",
          ),
          symbol,
        );
        const day = (at: number) =>
          new Date(at + recent.gmtOffset * 1000).toISOString().slice(0, 10);
        const last = recent.candles.at(-1);
        series = last
          ? {
              ...recent,
              candles: recent.candles.filter(
                (candle) => day(candle.at) === day(last.at),
              ),
            }
          : recent;
      }
      const index =
        assetClass === "index"
          ? INDEX_LIST.find((item) => item.symbol === symbol)
          : undefined;
      // Yahoo says ^BVSP is in BRL; an index is in points, and has a better name here.
      return index
        ? {
            ...series,
            name: index.name,
            currency: index.unit === "currency" ? "BRL" : "PTS",
          }
        : series;
    });
  }

  private async summary(
    symbol: string,
    assetClass: TerminalClass,
  ): Promise<AssetSummary | null> {
    return summarize(symbol, await this.candles(symbol, assetClass, "1y"));
  }

  /**
   * Distributions of a B3 ticker, filtered to its own share class; of a US
   * stock or REIT, Yahoo's dividends (gross, per share, in dollars — 30% is
   * withheld for a Brazilian resident).
   */
  private async dividends(
    symbol: string,
    assetClass: TerminalClass,
    price: number,
  ): Promise<DividendInfo | null> {
    if (assetClass === "stocks-us" || assetClass === "reits-us") {
      const instrument = instrumentOf(symbol, assetClass);
      if (instrument?.kind !== "yahoo") return null;
      const since = new Date(Date.parse(`${this.today()}T00:00:00Z`) - 730 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const events = await this.dividendCache.get(`yahoo:${instrument.remoteId}`, async () =>
        (await this.client.yahooDaily(instrument.remoteId, since)).dividends,
      );
      return dividendInfo(events, price, this.today());
    }
    const source = dividendSource(
      symbol,
      assetClass === "reit" ? "reit" : "stocks",
    );
    if (
      !source ||
      (source.provider !== "b3-company" && source.provider !== "b3-fund")
    )
      return null;
    const events = await this.dividendCache.get(source.key, () =>
      this.client.b3Dividends(
        source.provider === "b3-fund" ? "fund" : "company",
        source.code,
      ),
    );
    const own = events.filter((event) => b3IsinMatches(symbol, event.isin));
    return dividendInfo(own, price, this.today());
  }

  /** One asset in depth: the session, 52 weeks, sector and index weights, distributions. */
  async asset(
    symbol: string,
    assetClass: TerminalClass,
  ): Promise<AssetDetail | null> {
    if (!this.enabled) return null;
    const summary = await this.summary(symbol, assetClass);
    if (!summary) return null;

    const indexes: AssetDetail["indexes"] = [];
    let sector: string | null = null;
    if (
      assetClass !== "crypto" &&
      assetClass !== "index" &&
      /^[A-Z]{4}\d{1,2}$/.test(symbol)
    ) {
      for (const index of B3_INDEXES) {
        const members = await this.composition(index).catch(
          () => [] as Constituent[],
        );
        const member = members.find((item) => item.symbol === symbol);
        if (!member) continue;
        indexes.push({ index, weight: member.weight });
        sector ??= member.sector;
      }
    }
    if (assetClass === "stocks-us" || assetClass === "reits-us") {
      const list: readonly { symbol: string; sector: string }[] =
        assetClass === "stocks-us" ? US_STOCK_LIST : US_REIT_LIST;
      sector = list.find((item) => item.symbol === symbol)?.sector ?? null;
    }
    const dividends =
      assetClass === "stocks" ||
      assetClass === "reit" ||
      assetClass === "etf" ||
      assetClass === "stocks-us" ||
      assetClass === "reits-us"
        ? await this.dividends(symbol, assetClass, Number(summary.price)).catch(
            (error: unknown) => {
              this.logger.warn(
                `Proventos ${symbol}: ${(error as Error).message}`,
              );
              return null;
            },
          )
        : null;
    // Index "volume" from Yahoo times points is not money.
    const traded =
      assetClass === "index" ? { volume: null, turnover: null } : {};
    return { ...summary, ...traded, assetClass, sector, indexes, dividends };
  }

  async chart(
    symbol: string,
    assetClass: TerminalClass,
    range: ChartRange,
  ): Promise<ChartData | null> {
    if (!this.enabled) return null;
    const series = await this.candles(symbol, assetClass, range);
    const points = series.candles.map((candle) => ({
      at: candle.at,
      value: candle.close,
    }));
    let baseline = points[0]?.value ?? null;
    if (range === "1d") {
      // The day's change is against yesterday's close, not the first 5-minute candle.
      const daily = await this.candles(symbol, assetClass, "1y").catch(
        () => null,
      );
      const sessionStart = points[0]?.at ?? 0;
      baseline =
        daily?.candles
          .filter((candle) => candle.at < sessionStart - 3_600_000)
          .at(-1)?.close ?? baseline;
    }
    return { range, currency: series.currency, baseline, points };
  }

  // -------------------------------------------------------------- calendar

  /**
   * Economic calendar of the next 45 days: IBGE releases, Copom decisions and
   * minutes, IBC-Br (Banco Central iCalendar feeds), FOMC decisions (the Fed's
   * page), with the last figure (SGS) and the Focus median where there is one.
   * Each source is optional: one down thins the calendar instead of emptying it.
   */
  calendar(): Promise<EconomicEvent[]> {
    if (!this.enabled) return Promise.resolve([]);
    const today = this.today();
    const until = new Date(Date.parse(`${today}T12:00:00Z`) + 45 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    return this.calendarCache.get(today, async () => {
      const soft = <T>(label: string, fallback: T, load: () => Promise<T>) =>
        load().catch((error: unknown) => {
          this.logger.warn(
            `Calendário (${label}): ${(error as Error).message}`,
          );
          return fallback;
        });
      const lastOf = async (code: number) => {
        const from = new Date(
          Date.parse(`${today}T12:00:00Z`) - 400 * 86_400_000,
        )
          .toISOString()
          .slice(0, 10);
        const points = await this.client.bcbSeries(code, from, today);
        const last = points.filter((point) => point.date <= today).at(-1);
        return last ? Number(last.value) : undefined;
      };
      const ibge = await soft("IBGE", [] as MacroEvent[], async () =>
        parseIbgeCalendar(await this.client.ibgeCalendar(today, until)),
      );
      const copom = await soft(
        "Copom",
        [] as { date: string; code: string }[],
        async () =>
          copomDecisions(
            parseIcs(await this.client.bcbAgenda("Reuniões do Copom")),
          ),
      );
      const copomMinutes = await soft(
        "atas do Copom",
        [] as CalendarEntry[],
        async () =>
          parseIcs(await this.client.bcbAgenda("Atas e Comunicados do Copom")),
      );
      const ibcBr = await soft("IBC-Br", [] as CalendarEntry[], async () =>
        parseIcs(
          await this.client.bcbAgenda("Índice de atividade econômica (IBC-Br)"),
        ),
      );
      const fomc = await soft(
        "FOMC",
        [] as { date: string; projections: boolean }[],
        async () => parseFomcCalendar(await this.client.fomcCalendar()),
      );
      const focus = await soft("Focus", { ipca: {}, selic: {} }, () =>
        this.client.focusMedians(),
      );
      const last: CalendarSources["last"] = {
        ipca: await soft("IPCA", undefined, () => lastOf(433)),
        inpc: await soft("INPC", undefined, () => lastOf(188)),
        unemployment: await soft("desemprego", undefined, () => lastOf(24369)),
        selic: await soft("Selic", undefined, () => lastOf(432)),
      };
      return buildEconomicCalendar(
        {
          ibge,
          copom,
          copomMinutes,
          ibcBr,
          fomc,
          last,
          focusIpca: focus.ipca,
          focusSelic: focus.selic,
        },
        today,
        until,
      );
    });
  }

  // ------------------------------------------------------------ full lists

  /**
   * Every asset of a tab with day, 1 month, YTD and 12 month change and a
   * sparkline: the B3 indexes' members (stocks = IBOV ∪ IBrA ∪ SMLL), the ETF
   * list, the coins, the indexes. Yahoo answers 20 symbols per call with a
   * year of closes, so ~200 stocks are a dozen calls, cached for 3 minutes.
   */
  assetList(universe: Universe): Promise<AssetRow[]> {
    if (!this.enabled) return Promise.resolve([]);
    return this.assetLists.get(universe, async () => {
      const now = Date.now();
      if (universe === "cripto") return this.cryptoRows(now);
      if (universe === "indices") {
        const histories = await this.histories(
          INDEX_LIST.map((item) => item.remoteId),
          (id) => id,
        );
        return INDEX_LIST.flatMap((item) => {
          const history = histories.find(
            (entry) => entry.symbol === item.remoteId,
          );
          if (!history) return [];
          const row = buildAssetRow(
            { ...history, symbol: item.symbol, volume: null },
            {
              assetClass: "index",
              sector: null,
              segment: null,
              indexes: [],
              name: item.name,
            },
            now,
          );
          return [
            { ...row, currency: item.unit === "currency" ? "BRL" : "PTS" },
          ];
        });
      }
      if (universe === "etfs" || universe === "stocks" || universe === "reits") {
        const list = UNIVERSE_LISTS[universe][0] as FixedList;
        const b3 = list === "ETFS";
        const entries: readonly { symbol: string; name: string; sector?: string }[] =
          FIXED_LISTS[list];
        const histories = await this.histories(
          entries.map((entry) => (b3 ? `${entry.symbol}.SA` : entry.symbol)),
          (id) => id.replace(/\.SA$/, ""),
        );
        return entries.flatMap((entry) => {
          const history = histories.find(
            (item) => item.symbol === entry.symbol,
          );
          return history
            ? [
                buildAssetRow(
                  history,
                  {
                    assetClass: LIST_CLASS[list],
                    sector: entry.sector ?? null,
                    segment: null,
                    indexes: [],
                    name: entry.name,
                  },
                  now,
                ),
              ]
            : [];
        });
      }
      const indexes: B3Index[] =
        universe === "acoes"
          ? ["IBOV", "IBRA", "SMLL"]
          : universe === "fiis"
            ? ["IFIX"]
            : ["BDRX"];
      const assetClass: TerminalClass =
        universe === "acoes" ? "stocks" : universe === "fiis" ? "reit" : "bdr";
      const members = new Map<
        string,
        {
          sector: string | null;
          segment: string | null;
          indexes: AssetRow["indexes"];
        }
      >();
      for (const index of indexes) {
        for (const item of await this.composition(index)) {
          const entry = members.get(item.symbol) ?? {
            sector:
              assetClass === "stocks" && item.sector
                ? macroSector(item.sector)
                : null,
            segment:
              assetClass === "stocks" && item.sector?.includes("/")
                ? item.sector.split("/").at(-1)!.trim()
                : null,
            indexes: [],
          };
          entry.indexes.push({ index, weight: item.weight });
          members.set(item.symbol, entry);
        }
      }
      const histories = await this.histories(
        [...members.keys()].map((symbol) => `${symbol}.SA`),
        (id) => id.replace(/\.SA$/, ""),
      );
      return histories
        .flatMap((history) => {
          const member = members.get(history.symbol);
          return member
            ? [buildAssetRow(history, { assetClass, ...member }, now)]
            : [];
        })
        .sort(
          (a, b) => (b.indexes[0]?.weight ?? 0) - (a.indexes[0]?.weight ?? 0),
        );
    });
  }

  /** A year of daily closes for many Yahoo ids, 20 per call; a failed batch is skipped. */
  private async histories(
    remoteIds: string[],
    ourSymbol: (id: string) => string,
  ): Promise<PriceHistory[]> {
    const out: PriceHistory[] = [];
    for (let start = 0; start < remoteIds.length; start += 20) {
      const chunk = remoteIds.slice(start, start + 20);
      try {
        out.push(
          ...parseYahooSparkHistory(
            await this.client.yahooSpark(chunk, "1y"),
            ourSymbol,
          ),
        );
      } catch (error) {
        this.logger.warn(
          `Histórico (${chunk[0]}…): ${(error as Error).message}`,
        );
      }
    }
    return out;
  }

  private async cryptoRows(now: number): Promise<AssetRow[]> {
    const tickers = parseBinanceTickers(
      await this.client.binanceTickers(
        CRYPTO_LIST.map((coin) => `${coin.symbol}BRL`),
      ),
    );
    const rows: AssetRow[] = [];
    for (const coin of CRYPTO_LIST) {
      const ticker = tickers.find((quote) => quote.symbol === coin.symbol);
      if (!ticker) continue;
      const klines = await this.candles(coin.symbol, "crypto", "1y").catch(
        () => null,
      );
      const closes = (klines?.candles ?? []).map((candle) => ({
        at: candle.at,
        close: candle.close,
      }));
      rows.push(
        buildAssetRow(
          { ...ticker, closes },
          {
            assetClass: "crypto",
            sector: null,
            segment: null,
            indexes: [],
            name: coin.name,
          },
          now,
        ),
      );
    }
    return rows.sort(
      (a, b) => Number(b.turnover ?? 0) - Number(a.turnover ?? 0),
    );
  }

  /**
   * Returns over 1, 3, 6 months, the year, 12 months and 5 years, next to the
   * asset's benchmark (Ibovespa for the B3, S&P 500 for the US).
   */
  async performance(symbol: string, assetClass: TerminalClass) {
    if (!this.enabled) return null;
    const closesOf = async (sym: string, cls: TerminalClass) => {
      const [year, all] = await Promise.all([
        this.candles(sym, cls, "1y"),
        this.candles(sym, cls, "max").catch(() => null),
      ]);
      const daily = year.candles.map((candle) => ({
        at: candle.at,
        close: candle.close,
      }));
      const start = daily[0]?.at ?? Infinity;
      // A weekly/monthly candle is dated by its first day but closes on its
      // last: date each close just before the next candle starts.
      const long = all?.candles ?? [];
      const weekly = long
        .slice(0, -1)
        .map((candle, index) => ({ at: long[index + 1]!.at - 1, close: candle.close }))
        .filter((point) => point.at < start);
      return {
        closes: [...weekly, ...daily],
        price: year.price ?? daily.at(-1)?.close ?? 0,
      };
    };
    const now = Date.now();
    const own = await closesOf(symbol, assetClass);
    const benchmark =
      assetClass === "stocks-us" || assetClass === "reits-us"
        ? { symbol: "S&P 500", name: "S&P 500" }
        : assetClass === "crypto" || assetClass === "index"
          ? null
          : { symbol: "IBOV", name: "Ibovespa" };
    const base = benchmark
      ? await closesOf(benchmark.symbol, "index").catch(() => null)
      : null;
    return {
      periods: periodReturns(own.closes, own.price, now),
      benchmark:
        benchmark && base
          ? {
              name: benchmark.name,
              periods: periodReturns(base.closes, base.price, now),
            }
          : null,
    };
  }

  // ------------------------------------------------------------- watchlist

  /** The account's watchlist; never edited = the five heaviest Ibovespa stocks. */
  async watchlist(
    userId: string,
  ): Promise<{ items: WatchItem[]; suggested: boolean }> {
    const [row] = await this.db
      .select({ watchlist: investorPlans.watchlist })
      .from(investorPlans)
      .where(eq(investorPlans.userId, userId));
    if (row?.watchlist)
      return { items: row.watchlist as WatchItem[], suggested: false };
    const top = this.enabled
      ? await this.composition("IBOV").catch(() => [] as Constituent[])
      : [];
    return {
      items: top.slice(0, 5).map((item) => ({
        symbol: item.symbol,
        assetClass: "stocks" as const,
      })),
      suggested: true,
    };
  }

  async saveWatchlist(userId: string, items: WatchItem[]) {
    await this.db
      .insert(investorPlans)
      .values({ userId, watchlist: items })
      .onConflictDoUpdate({
        target: investorPlans.userId,
        set: { watchlist: items, updatedAt: new Date() },
      });
    return { items, suggested: false };
  }

  /** Quotes of a few assets of mixed classes (the watchlist). */
  async quotes(
    items: WatchItem[],
  ): Promise<(Quote & { assetClass: TerminalClass })[]> {
    if (!this.enabled || items.length === 0) return [];
    const crypto = items.filter(
      (item) =>
        item.assetClass === "crypto" &&
        instrumentOf(item.symbol, "crypto")?.kind === "binance",
    );
    const yahoo = items.filter((item) => !crypto.includes(item));
    const out: (Quote & { assetClass: TerminalClass })[] = [];

    if (crypto.length) {
      try {
        const parsed = parseBinanceTickers(
          await this.client.binanceTickers(
            crypto.map((item) => `${item.symbol}BRL`),
          ),
        );
        for (const quote of parsed)
          out.push({ ...quote, assetClass: "crypto" });
      } catch (error) {
        this.logger.warn(`Cotações cripto: ${(error as Error).message}`);
      }
    }
    const remote = yahoo.flatMap((item) => {
      const instrument = instrumentOf(item.symbol, item.assetClass);
      return instrument?.kind === "yahoo"
        ? [{ item, remoteId: instrument.remoteId }]
        : [];
    });
    for (let start = 0; start < remote.length; start += 20) {
      const chunk = remote.slice(start, start + 20);
      try {
        const parsed = parseYahooSpark(
          await this.client.yahooSpark(chunk.map((entry) => entry.remoteId)),
          (id) => id,
        );
        for (const entry of chunk) {
          const quote = parsed.find(
            (candidate) => candidate.symbol === entry.remoteId,
          );
          if (!quote) continue;
          const index =
            entry.item.assetClass === "index"
              ? INDEX_LIST.find((item) => item.symbol === entry.item.symbol)
              : undefined;
          out.push({
            ...quote,
            symbol: entry.item.symbol,
            assetClass: entry.item.assetClass,
            ...(index
              ? {
                  name: index.name,
                  currency: index.unit === "currency" ? "BRL" : "PTS",
                }
              : {}),
          });
        }
      } catch (error) {
        this.logger.warn(`Cotações da lista: ${(error as Error).message}`);
      }
    }
    // The list's own order, not the sources'.
    return items.flatMap(
      (item) =>
        out.find(
          (quote) =>
            quote.symbol === item.symbol &&
            quote.assetClass === item.assetClass,
        ) ?? [],
    );
  }
}
