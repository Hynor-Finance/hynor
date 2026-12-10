import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { and, desc, eq, gte, inArray, isNull, lte, max, min, sql } from "drizzle-orm";

import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { background } from "../common/background.ts";
import {
  assets,
  dividendSources,
  entries,
  jobLeases,
  marketDividends,
  marketQuotes,
  marketSeries,
  marketSplits,
} from "../db/schema.ts";
import { withoutTenant } from "../db/tenant.ts";
import type { AssetClass } from "../portfolio/asset-classes.ts";
import { divRound, formatTrimmed, parseFixed, PRICE } from "../portfolio/decimal.ts";
import { addDays, PriceBook, toSeries, type SeriesPoints } from "../portfolio/performance.ts";
import { MarketClient } from "./client.ts";
import { coupons, parseTesouro, parseTitle, TESOURO_URL } from "./tesouro.ts";
import { findInRegistry, FIRST_MONTH, formatCnpj, monthsBetween, monthUrl, normalizeCnpj, parseDailyReport, REGISTRY_URL, unzip, type FundInfo } from "./cvm.ts";
import { buildHighlight, buildSentiment, HIGHLIGHTS, type Highlight, type Sentiment } from "./overview.ts";
import { CRYPTO_LIST, parseBinanceTickers } from "./terminal.ts";
import {
  dividendSource,
  KNOWN_COINGECKO_IDS,
  MARKET,
  quoteCandidate,
  rankSuggestions,
  SERIES,
  SourceError,
  type IntradayPoint,
  type Point,
  type DividendEvent,
  type Split,
  type TickerSuggestion,
  type YahooQuote,
} from "./sources.ts";

/** How often to sync: during the B3 session (Cloud: every minute), and outside it. */
const SESSION_INTERVAL_MS = 2 * 60_000;
const CLOUD_SESSION_INTERVAL_MS = 60_000;
/** Cloud only: held crypto priced from Binance, around the clock. */
const CRYPTO_LIVE_MS = 60_000;
const IDLE_INTERVAL_MS = 30 * 60_000;
/** Serverless: how often one instance asks the database whether a sync is due. */
const PULSE_GATE_MS = 20_000;
/** Intraday charts are fetched on demand and kept this long. */
const INTRADAY_TTL_MS = 2 * 60_000;
/** Days re-fetched before the last stored one: sources revise recent closes. */
const OVERLAP_DAYS = 7;
/** The B3 publishes distributions a few times a day at most. */
const DIVIDENDS_EVERY_MS = 12 * 60 * 60_000;
/**
 * The CVM publishes fund quotas once a day, early morning, in files of
 * megabytes: fetching more often than this only re-downloads the same bytes.
 */
const CVM_EVERY_MS = 6 * 60 * 60_000;
/** The Tesouro's file is one per day, 15 MB: same reasoning as the CVM. */
const TESOURO_EVERY_MS = 6 * 60 * 60_000;
/** The IPCA chain of the IPCA+ coupons starts here: VNA = R$ 1.000 on 15/07/2000. */
const VNA_BASE = "2000-06-01";

type Provider = "yahoo" | "coingecko" | "bcb" | "cvm" | "tesouro";
type SeriesRow = typeof marketSeries.$inferSelect;
export type Intraday = { currency: string; points: IntradayPoint[] };

/** The price of an asset on a date, for the entry form. */
export type PriceOn =
  | {
      available: true;
      /** Reais per unit, up to 6 decimals, at least 2. */
      price: string;
      /** The close used: the last trading day on or before the date asked. */
      date: string;
      source: "yahoo" | "coingecko" | "cvm" | "tesouro";
      /** Present when the asset trades in dollars: the original price and the PTAX used. */
      usd?: { price: string; rate: string };
    }
  | { available: false; reason: "no-source" | "not-found" | "too-old" | "off" | "error" };

/** Small TTL cache: the form asks the same thing while the person types. */
class Ttl<T> {
  private readonly items = new Map<string, { expires: number; value: Promise<T> }>();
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
    // A failure is not worth remembering.
    value.catch(() => this.items.delete(key));
    return value;
  }
  set(key: string, value: T): void {
    this.items.set(key, { expires: Date.now() + this.ttl, value: Promise.resolve(value) });
  }
}

const BENCHMARKS: { key: string; provider: Provider; remoteId: string }[] = [
  { key: SERIES.ibovespa, provider: "yahoo", remoteId: "^BVSP" },
  { key: SERIES.cdi, provider: "bcb", remoteId: "12" },
  { key: SERIES.usdbrl, provider: "bcb", remoteId: "1" },
  { key: SERIES.ipca, provider: "bcb", remoteId: "433" },
  { key: SERIES.savings, provider: "bcb", remoteId: "195" },
];

/**
 * Market data: keeps the shared price tables current and answers price
 * questions for the portfolio.
 *
 * **Scheduler:** in-process timers, not a queue. An install serves one
 * person or a household from a single API process; BullMQ would add a Redis
 * container and pg-boss a dependency, both to coordinate workers that do not
 * exist. Overlapping runs are coalesced in memory (`sync` while one is
 * running schedules exactly one more).
 *
 * **Serverless (Vercel):** no timers — an instance lives only around requests.
 * Signed-in traffic calls `pulse`; the instance that wins the job's lease in
 * `job_leases` syncs after its response (`background`). With nobody using the
 * dashboard nothing runs, except the daily Vercel Cron (`cron.controller.ts`).
 */
@Injectable()
export class MarketService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger("Mercado");
  /** Shared with the terminal: one client, so one spacing per source for the whole install. */
  readonly client = new MarketClient();
  private timer: NodeJS.Timeout | undefined;
  private soon: NodeJS.Timeout | undefined;
  private cryptoTimer: NodeJS.Timeout | undefined;
  private running: Promise<void> | null = null;
  private rerun = false;
  private lastPulse = 0;
  private readonly intradayCache = new Map<string, { expires: number; data: Promise<Intraday | null> }>();
  private readonly searchCache = new Ttl<TickerSuggestion[]>(10 * 60_000);
  private readonly priceCache = new Ttl<PriceOn>(10 * 60_000);
  /** Index closes for the highlights and the gauge: a minute old at most. */
  private readonly overviewCache = new Ttl<Point[]>(60_000);
  private readonly quoteCache = new Ttl<YahooQuote>(60_000);
  /** The CVM registry (~45 MB unzipped): kept while the person fills the form, then dropped. */
  private readonly registryCache = new Ttl<Map<string, Buffer>>(10 * 60_000);
  private readonly fundCache = new Ttl<FundInfo | null>(24 * 60 * 60_000);
  /** The Tesouro file as text (~15 MB): the search and the form parse it, 0,15 s a time. An hour. */
  private readonly tesouroCache = new Ttl<string>(60 * 60_000);
  /** Ticker → CoinGecko id. Ids do not change; the lookup costs a rate-limited call. */
  private readonly coinIds = new Map<string, string | null>(Object.entries(KNOWN_COINGECKO_IDS));

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  get enabled(): boolean {
    return this.config.MARKET_DATA === "on";
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) {
      this.logger.log("Cotações desligadas (MARKET_DATA=off).");
      return;
    }
    if (this.config.serverless) return;
    this.schedule(5_000);
    if (this.config.cloud) {
      this.cryptoTimer = setInterval(() => void withoutTenant(() => this.syncCryptoLive()), CRYPTO_LIVE_MS);
      this.cryptoTimer.unref?.();
    }
  }

  onApplicationShutdown(): void {
    clearTimeout(this.timer);
    clearTimeout(this.soon);
    clearInterval(this.cryptoTimer);
  }

  /** `AAAA-MM-DD` in São Paulo — the B3's calendar, whatever the install's zone. */
  private saoPauloNow(): { date: string; weekday: number; minutes: number } {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(new Date())
        .map((part) => [part.type, part.value]),
    );
    return {
      date: `${parts.year}-${parts.month}-${parts.day}`,
      weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday!),
      minutes: Number(parts.hour) * 60 + Number(parts.minute),
    };
  }

  private today(): string {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: this.config.APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  private nextDelay(): number {
    const now = this.saoPauloNow();
    const inSession = now.weekday >= 1 && now.weekday <= 5 && now.minutes >= 9 * 60 + 45 && now.minutes <= 18 * 60 + 45;
    if (!inSession) return IDLE_INTERVAL_MS;
    return this.config.cloud ? CLOUD_SESSION_INTERVAL_MS : SESSION_INTERVAL_MS;
  }

  private schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.sync().finally(() => this.schedule(this.nextDelay()));
    }, delay);
    this.timer.unref?.();
  }

  /** A new asset or a manual refresh: sync shortly, coalescing bursts. */
  refreshSoon(): void {
    if (!this.enabled) return;
    if (this.config.serverless) {
      background(this.sync());
      return;
    }
    clearTimeout(this.soon);
    this.soon = setTimeout(() => void this.sync(), 1_500);
    this.soon.unref?.();
  }

  /**
   * Serverless: a signed-in request went by. At most every `PULSE_GATE_MS` per
   * instance, asks the database whether the sync (and, in the Cloud, the live
   * crypto prices) are due, and runs whichever this instance wins.
   */
  pulse(): void {
    if (!this.enabled || !this.config.serverless) return;
    const now = Date.now();
    if (now - this.lastPulse < PULSE_GATE_MS) return;
    this.lastPulse = now;
    background(
      withoutTenant(async () => {
        if (await this.claim("market-sync", this.nextDelay())) await this.sync();
        if (this.config.cloud && (await this.claim("crypto-live", CRYPTO_LIVE_MS))) await this.syncCryptoLive();
      }).catch((error: unknown) => this.logger.warn(`Pulso falhou: ${error instanceof Error ? error.message : error}`)),
    );
  }

  /**
   * Takes the job if its last run started more than `intervalMs` ago. One
   * statement: of two instances asking at once, exactly one gets the row back.
   */
  private async claim(name: string, intervalMs: number): Promise<boolean> {
    const rows = await this.db
      .insert(jobLeases)
      .values({ name, startedAt: new Date() })
      .onConflictDoUpdate({
        target: jobLeases.name,
        set: { startedAt: sql`now()` },
        setWhere: sql`${jobLeases.startedAt} < now() - make_interval(secs => ${intervalMs / 1000})`,
      })
      .returning({ name: jobLeases.name });
    return rows.length > 0;
  }

  sync(): Promise<void> {
    if (!this.enabled) return Promise.resolve();
    if (this.running) {
      this.rerun = true;
      return this.running;
    }
    // A request may have asked for this sync; the sync itself serves every account.
    this.running = withoutTenant(() => this.runSync())
      .catch((error: unknown) => this.logger.warn(`Sincronização falhou: ${error instanceof Error ? error.message : error}`))
      .finally(() => {
        this.running = null;
        if (this.rerun) {
          this.rerun = false;
          void this.sync();
        }
      });
    return this.running;
  }

  /**
   * Cloud: today's price of every held coin that trades against the real on
   * Binance, in one request. The CoinGecko sync keeps the history; this only
   * overwrites today's row, so a coin missing here just waits for the next sync.
   */
  private async syncCryptoLive(): Promise<void> {
    if (!this.enabled || this.running) return;
    try {
      const held = await this.db
        .selectDistinct({ symbol: assets.symbol, seriesKey: assets.quoteSeries })
        .from(assets)
        .where(and(eq(assets.assetClass, "crypto"), sql`${assets.quoteSeries} is not null`));
      const listed = new Set<string>(CRYPTO_LIST.map((coin) => coin.symbol));
      const bySymbol = new Map(held.filter((row) => listed.has(row.symbol)).map((row) => [row.symbol, row.seriesKey!]));
      if (bySymbol.size === 0) return;
      const quotes = parseBinanceTickers(await this.client.binanceTickers([...bySymbol.keys()].map((symbol) => `${symbol}BRL`)));
      const date = this.today();
      const rows = quotes.flatMap((quote) => {
        const seriesKey = bySymbol.get(quote.symbol);
        return seriesKey ? [{ seriesKey, date, value: quote.price }] : [];
      });
      if (rows.length === 0) return;
      await this.db
        .insert(marketQuotes)
        .values(rows)
        .onConflictDoUpdate({ target: [marketQuotes.seriesKey, marketQuotes.date], set: { value: sql`excluded.value` } });
    } catch (error) {
      this.logger.warn(`Cripto ao vivo falhou: ${error instanceof Error ? error.message : error}`);
    }
  }

  private async runSync(): Promise<void> {
    const started = Date.now();
    await this.resolveAssets();
    const plan = await this.plan();
    let failures = 0;
    for (const item of plan.filter((entry) => entry.series.provider !== "cvm" && entry.series.provider !== "tesouro")) {
      if (!(await this.fetchSeries(item.series, item.from))) failures++;
    }
    // Fund quotas: one file per month holds every fund, so they go together.
    const funds = plan.filter((entry) => entry.series.provider === "cvm");
    if (funds.length && !(await this.syncFunds(funds))) failures += funds.length;
    // Tesouro: one file holds every title. After the IPCA, which its coupons need.
    const titles = plan.filter((entry) => entry.series.provider === "tesouro");
    if (titles.length && !(await this.syncTesouro(titles))) failures += titles.length;
    if (plan.length > 0) {
      this.logger.log(`${plan.length} séries atualizadas em ${Math.round((Date.now() - started) / 1000)}s${failures ? `, ${failures} com falha` : ""}.`);
    }
    await this.syncDividends();
  }

  // ------------------------------------------------------------ resolution

  private async ensureSeries(key: string, provider: Provider, remoteId: string): Promise<void> {
    await this.db.insert(marketSeries).values({ key, provider, remoteId }).onConflictDoNothing();
  }

  /** Links each asset not yet checked to its series — or to none. */
  private async resolveAssets(): Promise<void> {
    const pending = await this.db
      .selectDistinct({ symbol: assets.symbol, assetClass: assets.assetClass })
      .from(assets)
      .where(isNull(assets.quoteCheckedAt));

    for (const asset of pending) {
      const candidate = quoteCandidate(asset.symbol, asset.assetClass);
      let key: string | null = null;
      if (candidate?.provider === "yahoo") {
        await this.ensureSeries(candidate.key, "yahoo", candidate.remoteId);
        key = candidate.key;
      } else if (candidate?.provider === "cvm" || candidate?.provider === "tesouro") {
        await this.ensureSeries(candidate.key, candidate.provider, candidate.remoteId);
        key = candidate.key;
      } else if (candidate?.provider === "coingecko") {
        try {
          const id = KNOWN_COINGECKO_IDS[candidate.symbol] ?? (await this.client.coingeckoId(candidate.symbol));
          if (id) {
            key = `coingecko:${id}`;
            await this.ensureSeries(key, "coingecko", id);
          }
        } catch (error) {
          // Transient: leave it unchecked, the next sync tries again.
          this.logger.warn(`CoinGecko não respondeu para ${asset.symbol}: ${(error as Error).message}`);
          continue;
        }
      }
      await this.db
        .update(assets)
        .set({ quoteSeries: key, quoteCheckedAt: new Date() })
        .where(and(eq(assets.symbol, asset.symbol), eq(assets.assetClass, asset.assetClass), isNull(assets.quoteCheckedAt)));
    }
  }

  /** Which series to fetch, from when. */
  private async plan(): Promise<{ series: SeriesRow; from: string }[]> {
    const firstByKey = await this.db
      .select({ key: assets.quoteSeries, first: min(entries.date) })
      .from(assets)
      .innerJoin(entries, eq(entries.assetId, assets.id))
      .where(sql`${assets.quoteSeries} is not null`)
      .groupBy(assets.quoteSeries);
    const [overall] = await this.db.select({ first: min(entries.date) }).from(entries);
    if (!overall?.first) return [];

    for (const benchmark of BENCHMARKS) await this.ensureSeries(benchmark.key, benchmark.provider, benchmark.remoteId);
    const firsts = new Map<string, string>(firstByKey.map((row) => [row.key!, row.first!]));
    for (const benchmark of BENCHMARKS) firsts.set(benchmark.key, overall.first);
    // Monthly, dated the 1st: the first entry's month needs its own point.
    // With an IPCA+ com Juros held, the whole chain since 2000 — its coupon is the VNA.
    const ipcaCoupons = firstByKey.some((row) => row.key?.startsWith("tesouro:IPCA-JS-"));
    firsts.set(SERIES.ipca, ipcaCoupons ? VNA_BASE : addDays(`${overall.first.slice(0, 7)}-01`, -1));

    const rows = await this.db.select().from(marketSeries).where(inArray(marketSeries.key, [...firsts.keys()]));
    const today = this.today();
    const dayAgo = Date.now() - 86_400_000;

    return rows.flatMap((series) => {
      // A symbol the source does not know is asked again once a day, not every five minutes.
      if (series.status === "unavailable" && (series.fetchedAt?.getTime() ?? 0) > dayAgo) return [];
      let first = addDays(firsts.get(series.key)!, -10);
      if (series.provider === "coingecko" && first < addDays(today, -364)) first = addDays(today, -364);
      const covered = series.coveredFrom !== null && series.coveredFrom <= first && series.lastDate !== null;
      if (series.provider === "cvm" && covered && (series.fetchedAt?.getTime() ?? 0) > Date.now() - CVM_EVERY_MS) return [];
      if (series.provider === "tesouro" && covered && (series.fetchedAt?.getTime() ?? 0) > Date.now() - TESOURO_EVERY_MS) return [];
      return [{ series, from: covered ? addDays(series.lastDate!, -OVERLAP_DAYS) : first }];
    });
  }

  // -------------------------------------------------------------- fetching

  private async fetchSeries(series: SeriesRow, from: string): Promise<boolean> {
    const today = this.today();
    try {
      let points: Point[];
      let splits: Split[] = [];
      let yahooDividends: DividendEvent[] | null = null;
      let currency = series.currency;

      if (series.provider === "yahoo") {
        const result = await this.client.yahooDaily(series.remoteId, from);
        points = result.points;
        splits = result.splits;
        currency = result.currency;
        yahooDividends = result.dividends;
      } else if (series.provider === "coingecko") {
        const days = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
        points = (await this.client.coingeckoChart(series.remoteId, days)).daily;
        currency = "BRL";
      } else {
        points = await this.client.bcbSeries(Number(series.remoteId), from, today);
      }

      // One row per date: the BCB repeats the month where its ten-year windows meet,
      // and Postgres refuses the same key twice in one upsert.
      points = [...new Map(points.filter((point) => point.date <= today).map((point) => [point.date, point])).values()];
      // US listings: their distributions come with the closes (the B3 ones come from the B3).
      // Only once `syncDividends` has backfilled the whole history: before that,
      // this short window would mark the source as done.
      if (series.provider === "yahoo" && !series.remoteId.endsWith(".SA") && series.remoteId !== "^BVSP" && yahooDividends) {
        const [backfilled] = await this.db.select().from(dividendSources).where(eq(dividendSources.key, series.key));
        if (backfilled?.status === "ok") await this.replaceDividends(series.key, yahooDividends, currency, from);
      }
      await this.db.transaction(async (tx) => {
        for (let i = 0; i < points.length; i += 1000) {
          await tx
            .insert(marketQuotes)
            .values(points.slice(i, i + 1000).map((point) => ({ seriesKey: series.key, date: point.date, value: point.value })))
            .onConflictDoUpdate({ target: [marketQuotes.seriesKey, marketQuotes.date], set: { value: sql`excluded.value` } });
        }
        if (splits.length) {
          await tx
            .insert(marketSplits)
            .values(splits.map((split) => ({ seriesKey: series.key, date: split.date, splitFrom: split.from, splitTo: split.to })))
            .onConflictDoNothing();
        }
        const lastDate = points.at(-1)?.date ?? series.lastDate;
        await tx
          .update(marketSeries)
          .set({
            status: "ok",
            error: null,
            currency,
            fetchedAt: new Date(),
            lastDate: lastDate && series.lastDate && series.lastDate > lastDate ? series.lastDate : lastDate,
            coveredFrom: series.coveredFrom && series.coveredFrom < from ? series.coveredFrom : from,
          })
          .where(eq(marketSeries.key, series.key));
      });
      return true;
    } catch (error) {
      const notFound = error instanceof SourceError && error.notFound;
      const message = error instanceof Error ? error.message : String(error);
      if (!notFound) this.logger.warn(`${series.key}: ${message}`);
      await this.db
        .update(marketSeries)
        .set({ status: notFound ? "unavailable" : "error", error: message.slice(0, 300), fetchedAt: new Date() })
        .where(eq(marketSeries.key, series.key));
      return false;
    }
  }

  // ------------------------------------------------------------ fund quotas

  /** One month's daily report, reduced to the wanted funds. `null` when not published (404). */
  private async fundMonth(month: string, wanted: ReadonlySet<string>): Promise<Map<string, Point[]> | null> {
    try {
      const files = unzip(await this.client.cvmFile(monthUrl(month)));
      const csv = [...files.values()][0]?.toString("utf8") ?? "";
      return parseDailyReport(csv, wanted);
    } catch (error) {
      if (error instanceof SourceError && error.notFound) return null;
      throw error;
    }
  }

  /**
   * Quotas of every fund held on the install, month by month from the
   * earliest one any of them needs. A failed month stops the run before
   * coverage is recorded, so the next sync asks for it again instead of
   * leaving a hole.
   */
  private async syncFunds(items: { series: SeriesRow; from: string }[]): Promise<boolean> {
    const today = this.today();
    const start = items.reduce((earliest, item) => (item.from < earliest ? item.from : earliest), today);
    const months = monthsBetween(start.slice(0, 7) < FIRST_MONTH ? FIRST_MONTH : start.slice(0, 7), today.slice(0, 7));
    const found = new Map<string, { first: string; last: string }>();

    try {
      for (const month of months) {
        const wanted = new Set(items.filter((item) => item.from.slice(0, 7) <= month).map((item) => item.series.remoteId));
        if (wanted.size === 0) continue;
        const quotas = await this.fundMonth(month, wanted);
        if (!quotas) continue;
        for (const item of items) {
          const points = (quotas.get(item.series.remoteId) ?? []).filter((point) => point.date >= item.from && point.date <= today);
          if (points.length === 0) continue;
          await this.storePoints(item.series.key, points);
          const seen = found.get(item.series.key);
          found.set(item.series.key, {
            first: seen && seen.first < points[0]!.date ? seen.first : points[0]!.date,
            last: seen && seen.last > points.at(-1)!.date ? seen.last : points.at(-1)!.date,
          });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`CVM: ${message}`);
      await this.db
        .update(marketSeries)
        .set({ status: "error", error: message.slice(0, 300), fetchedAt: new Date() })
        .where(inArray(marketSeries.key, items.map((item) => item.series.key)));
      return false;
    }

    for (const { series, from } of items) {
      const seen = found.get(series.key);
      const lastDate = seen && (!series.lastDate || seen.last > series.lastDate) ? seen.last : series.lastDate;
      await this.db
        .update(marketSeries)
        .set({
          // Never a quota in the whole window: the CNPJ is not a fund the CVM reports.
          status: lastDate ? "ok" : "unavailable",
          error: lastDate ? null : "Sem cotas no informe diário da CVM para este CNPJ.",
          fetchedAt: new Date(),
          lastDate,
          coveredFrom: series.coveredFrom && series.coveredFrom < from ? series.coveredFrom : from,
        })
        .where(eq(marketSeries.key, series.key));
    }
    return true;
  }

  // ------------------------------------------------------------- Tesouro

  /** The whole file, parsed for `wanted`; titles always. Fresh download unless cached for the same set. */
  private async tesouro(wanted: ReadonlySet<string> = new Set()) {
    return parseTesouro(await this.tesouroCache.get("file", () => this.client.tesouroFile(TESOURO_URL)), wanted);
  }

  /**
   * Prices of every Tesouro title held on the install, from one download,
   * and the coupons of the ones that pay them — computed here, from the
   * title's dates and the IPCA, and stored as distributions.
   */
  private async syncTesouro(items: { series: SeriesRow; from: string }[]): Promise<boolean> {
    const today = this.today();
    let parsed: ReturnType<typeof parseTesouro>;
    try {
      // Not the cache: the sync is the one that must see today's file. The form gets it next.
      const file = await this.client.tesouroFile(TESOURO_URL);
      this.tesouroCache.set("file", file);
      parsed = parseTesouro(file, new Set(items.map((item) => item.series.key)));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Tesouro: ${message}`);
      await this.db
        .update(marketSeries)
        .set({ status: "error", error: message.slice(0, 300), fetchedAt: new Date() })
        .where(inArray(marketSeries.key, items.map((item) => item.series.key)));
      return false;
    }

    const ipca = await this.points(SERIES.ipca, VNA_BASE);
    for (const { series, from } of items) {
      const points = (parsed.series.get(series.key) ?? []).filter((point) => point.date >= from && point.date <= today);
      if (points.length) await this.storePoints(series.key, points);
      const title = parsed.titles.get(series.key);
      if (title && dividendSource(title.symbol, "treasury")) {
        // From the first purchase on: earlier coupons were paid to someone else.
        const events = coupons(title, addDays(from, -1), today, ipca).map((coupon) => ({
          isin: "",
          exDate: coupon.exDate,
          payDate: coupon.payDate,
          value: coupon.value,
          kind: "juros" as const,
          relatedTo: "",
        }));
        await this.replaceDividends(series.key, events, "BRL", addDays(from, -1));
      }
      const lastDate = points.at(-1)?.date ?? series.lastDate;
      await this.db
        .update(marketSeries)
        .set({
          status: lastDate ? "ok" : "unavailable",
          error: lastDate ? null : "Título não encontrado no arquivo do Tesouro Transparente.",
          fetchedAt: new Date(),
          lastDate: lastDate && (!series.lastDate || lastDate > series.lastDate) ? lastDate : series.lastDate,
          coveredFrom: series.coveredFrom && series.coveredFrom < from ? series.coveredFrom : from,
        })
        .where(eq(marketSeries.key, series.key));
    }
    return true;
  }

  /** Titles matching what was typed: code, name or legacy name. Still sold first, then by maturity. */
  async searchTitles(query: string): Promise<TickerSuggestion[]> {
    if (!this.enabled) return [];
    const text = query.trim();
    const { titles } = await this.tesouro();
    const latest = [...titles.values()].reduce((last, title) => (title.lastDate > last ? title.lastDate : last), "");
    const wanted = parseTitle(text);
    const words = text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean);
    return [...titles.values()]
      .filter((title) => title.maturity >= this.today() || title.lastDate === latest)
      .filter((title) =>
        wanted
          ? title.code === wanted.code && String(title.year).startsWith(String(wanted.year))
          : words.every((word) => `${title.symbol} ${title.name.toUpperCase()}`.includes(word)),
      )
      .sort((a, b) => a.maturity.localeCompare(b.maturity))
      .slice(0, 12)
      .map((title) => ({ symbol: title.symbol, name: title.name, assetClass: "treasury" as const, market: "Tesouro" as const }));
  }

  private async storePoints(key: string, all: Point[]): Promise<void> {
    // One row per date: the BCB repeats the month where its ten-year windows meet,
    // and Postgres refuses the same key twice in one upsert.
    const points = [...new Map(all.map((point) => [point.date, point])).values()];
    await this.db.transaction(async (tx) => {
      for (let i = 0; i < points.length; i += 1000) {
        await tx
          .insert(marketQuotes)
          .values(points.slice(i, i + 1000).map((point) => ({ seriesKey: key, date: point.date, value: point.value })))
          .onConflictDoUpdate({ target: [marketQuotes.seriesKey, marketQuotes.date], set: { value: sql`excluded.value` } });
      }
    });
  }

  /**
   * Name and status of a fund by CNPJ, from the CVM registry — the form
   * shows it so the person knows the CNPJ is the right one. `null` when the
   * CVM does not know it.
   */
  async fundInfo(text: string): Promise<(FundInfo & { cnpjFormatted: string }) | null> {
    const cnpj = normalizeCnpj(text);
    if (!cnpj || !this.enabled) return null;
    const info = await this.fundCache.get(cnpj, async () => {
      const files = await this.registryCache.get("registry", async () => unzip(await this.client.cvmFile(REGISTRY_URL)));
      return findInRegistry(files, cnpj);
    });
    return info ? { ...info, cnpjFormatted: formatCnpj(cnpj) } : null;
  }

  // -------------------------------------------------------------- proventos

  /**
   * Replaces a source's events from `from` on (the oldest date the source
   * answered for) with what it answered — revised values replace old ones,
   * withdrawn announcements disappear.
   */
  private async replaceDividends(key: string, events: DividendEvent[], currency: string, from?: string): Promise<void> {
    const start = from ?? events.reduce((oldest, event) => (event.exDate < oldest ? event.exDate : oldest), "9999-12-31");
    await this.db.transaction(async (tx) => {
      await tx
        .insert(dividendSources)
        .values({ key, status: "ok", fetchedAt: new Date() })
        .onConflictDoUpdate({ target: dividendSources.key, set: { status: "ok", error: null, fetchedAt: new Date() } });
      if (events.length === 0 && !from) return;
      await tx.delete(marketDividends).where(and(eq(marketDividends.sourceKey, key), gte(marketDividends.exDate, start)));
      if (events.length) {
        await tx.insert(marketDividends).values(
          events.map((event) => ({
            sourceKey: key,
            isin: event.isin,
            exDate: event.exDate,
            payDate: event.payDate,
            value: event.value,
            kind: event.kind,
            currency,
            relatedTo: event.relatedTo,
          })),
        );
      }
    });
  }

  /** Distributions of every asset someone holds or held: B3 every 12 h, US backfilled once. */
  private async syncDividends(): Promise<void> {
    const held = await this.db
      .selectDistinct({ symbol: assets.symbol, assetClass: assets.assetClass })
      .from(assets)
      .innerJoin(entries, eq(entries.assetId, assets.id));
    const sources = new Map<string, NonNullable<ReturnType<typeof dividendSource>>>();
    for (const asset of held) {
      const source = dividendSource(asset.symbol, asset.assetClass);
      if (source) sources.set(source.key, source);
    }
    if (sources.size === 0) return;

    const known = new Map(
      (await this.db.select().from(dividendSources).where(inArray(dividendSources.key, [...sources.keys()]))).map((row) => [row.key, row]),
    );
    let fetched = 0;
    for (const source of sources.values()) {
      const state = known.get(source.key);
      const age = Date.now() - (state?.fetchedAt?.getTime() ?? 0);
      try {
        // Coupons are computed by the Tesouro sync, not fetched.
        if (source.provider === "tesouro") continue;
        if (source.provider === "yahoo") {
          // Kept current by the price sync; only the first time needs the whole history.
          if (state?.status === "ok" || (state && age < 30 * 60_000)) continue;
          const [first] = await this.db
            .select({ first: min(entries.date) })
            .from(entries)
            .innerJoin(assets, eq(assets.id, entries.assetId))
            .where(eq(assets.quoteSeries, source.key));
          if (!first?.first) continue;
          const series = await this.client.yahooDaily(source.key.replace(/^yahoo:/, ""), addDays(first.first, -10));
          await this.replaceDividends(source.key, series.dividends, series.currency, addDays(first.first, -10));
        } else {
          // A code the B3 does not know: weekly. A network failure: half an hour.
          const wait =
            state?.status === "unavailable" ? 7 * DIVIDENDS_EVERY_MS : state?.status === "error" ? 30 * 60_000 : DIVIDENDS_EVERY_MS;
          if (state && age < wait) continue;
          await this.replaceDividends(source.key, await this.client.b3Dividends(source.provider === "b3-fund" ? "fund" : "company", source.code), "BRL");
        }
        fetched++;
      } catch (error) {
        const notFound = error instanceof SourceError && error.notFound;
        const message = error instanceof Error ? error.message : String(error);
        if (!notFound) this.logger.warn(`Proventos ${source.key}: ${message}`);
        await this.db
          .insert(dividendSources)
          .values({ key: source.key, status: notFound ? "unavailable" : "error", error: message.slice(0, 300), fetchedAt: new Date() })
          .onConflictDoUpdate({
            target: dividendSources.key,
            set: { status: notFound ? "unavailable" : "error", error: message.slice(0, 300), fetchedAt: new Date() },
          });
      }
    }
    if (fetched) this.logger.log(`Proventos de ${fetched} emissores atualizados.`);
  }

  /** Stored distributions of these sources. */
  async dividends(keys: string[]) {
    if (keys.length === 0) return [];
    return this.db.select().from(marketDividends).where(inArray(marketDividends.sourceKey, keys));
  }

  /** PTAX from `from` on, for dividends paid in dollars. */
  usdBrl(from: string): Promise<SeriesPoints> {
    return this.points(SERIES.usdbrl, addDays(from, -10));
  }

  // ------------------------------------------------------------ for reads

  private async points(key: string, from: string): Promise<SeriesPoints> {
    const rows = await this.db
      .select({ date: marketQuotes.date, value: marketQuotes.value })
      .from(marketQuotes)
      .where(and(eq(marketQuotes.seriesKey, key), gte(marketQuotes.date, from)));
    return toSeries(rows);
  }

  /**
   * Prices for one user's assets from `from` on. Only series that have
   * closes count; the rest stay on the last price entered.
   */
  async priceBook(links: { assetId: string; seriesKey: string | null }[], from: string): Promise<PriceBook> {
    const keys = [...new Set(links.map((link) => link.seriesKey).filter((key): key is string => key !== null))];
    if (keys.length === 0) return new PriceBook(new Map(), null);

    const start = addDays(from, -10);
    const [seriesRows, quoteRows] = await Promise.all([
      this.db.select().from(marketSeries).where(inArray(marketSeries.key, keys)),
      this.db
        .select({ key: marketQuotes.seriesKey, date: marketQuotes.date, value: marketQuotes.value })
        .from(marketQuotes)
        .where(and(inArray(marketQuotes.seriesKey, keys), gte(marketQuotes.date, start))),
    ]);
    const currency = new Map(seriesRows.map((row) => [row.key, row.currency]));
    const grouped = new Map<string, { date: string; value: string }[]>();
    for (const row of quoteRows) grouped.set(row.key, [...(grouped.get(row.key) ?? []), row]);

    const byAsset = new Map<string, { points: SeriesPoints; currency: string }>();
    for (const link of links) {
      if (!link.seriesKey || !grouped.has(link.seriesKey)) continue;
      byAsset.set(link.assetId, { points: toSeries(grouped.get(link.seriesKey)!), currency: currency.get(link.seriesKey) ?? "BRL" });
    }
    const needsFx = [...byAsset.values()].some((entry) => entry.currency === "USD");
    return new PriceBook(byAsset, needsFx ? await this.points(SERIES.usdbrl, start) : null);
  }

  async benchmarks(from: string): Promise<{ cdi: SeriesPoints; ibovespa: SeriesPoints }> {
    const start = addDays(from, -10);
    const [cdi, ibovespa] = await Promise.all([this.points(SERIES.cdi, start), this.points(SERIES.ibovespa, start)]);
    return { cdi, ibovespa };
  }

  /** CDI and IPCA from `from` on: the curves of bank fixed income. */
  async curveInputs(from: string): Promise<{ cdi: SeriesPoints; ipca: SeriesPoints; savings: SeriesPoints }> {
    // IPCA is monthly: the month of `from` needs its own 1st.
    const [cdi, ipca, savings] = await Promise.all([
      this.points(SERIES.cdi, addDays(from, -10)),
      this.points(SERIES.ipca, addDays(`${from.slice(0, 7)}-01`, -40)),
      this.points(SERIES.savings, addDays(from, -10)),
    ]);
    return { cdi, ipca, savings };
  }

  async splits(keys: string[]): Promise<Map<string, Split[]>> {
    if (keys.length === 0) return new Map();
    const rows = await this.db.select().from(marketSplits).where(inArray(marketSplits.seriesKey, keys));
    const out = new Map<string, Split[]>();
    for (const row of rows) out.set(row.seriesKey, [...(out.get(row.seriesKey) ?? []), { date: row.date, from: row.splitFrom, to: row.splitTo }]);
    return out;
  }

  /** State of the series behind one user's assets, for the status line. */
  async seriesState(keys: string[]): Promise<SeriesRow[]> {
    const all = [...new Set([...keys, SERIES.cdi, SERIES.ibovespa])];
    return this.db.select().from(marketSeries).where(inArray(marketSeries.key, all));
  }

  async lastFetch(): Promise<Date | null> {
    const [row] = await this.db.select({ at: max(marketSeries.fetchedAt) }).from(marketSeries).where(eq(marketSeries.status, "ok"));
    return row?.at ?? null;
  }

  // ------------------------------------------------------------- the form

  /** Tickers matching what was typed. Empty with market data off. */
  search(query: string): Promise<TickerSuggestion[]> {
    const text = query.trim();
    if (!this.enabled || text.length < 2) return Promise.resolve([]);
    return this.searchCache
      .get(text.toUpperCase(), async () => rankSuggestions(text, await this.client.yahooSearch(text)))
      .catch((error: unknown) => {
      this.logger.warn(`Busca de ticker falhou: ${(error as Error).message}`);
      return [];
    });
  }

  /** The close on `date` (or the last one before it), in reais. */
  priceOn(symbol: string, assetClass: AssetClass, date: string): Promise<PriceOn> {
    if (!this.enabled) return Promise.resolve({ available: false, reason: "off" });
    return this.priceCache.get(`${symbol}|${assetClass}|${date}`, () => this.loadPriceOn(symbol, assetClass, date));
  }

  private async stored(key: string, date: string): Promise<Point | null> {
    const [row] = await this.db
      .select({ date: marketQuotes.date, value: marketQuotes.value })
      .from(marketQuotes)
      .where(and(eq(marketQuotes.seriesKey, key), lte(marketQuotes.date, date), gte(marketQuotes.date, addDays(date, -7))))
      .orderBy(desc(marketQuotes.date))
      .limit(1);
    return row ?? null;
  }

  private async loadPriceOn(symbol: string, assetClass: AssetClass, date: string): Promise<PriceOn> {
    const candidate = quoteCandidate(symbol, assetClass);
    if (!candidate) return { available: false, reason: "no-source" };
    const lastOnOrBefore = (points: Point[]) => points.filter((point) => point.date <= date).at(-1) ?? null;

    try {
      if (candidate.provider === "coingecko") {
        const today = this.today();
        if (date < addDays(today, -364)) return { available: false, reason: "too-old" };
        if (!this.coinIds.has(symbol)) this.coinIds.set(symbol, await this.client.coingeckoId(symbol));
        const id = this.coinIds.get(symbol);
        if (!id) return { available: false, reason: "not-found" };
        // Crypto trades every day: a stored close counts only if it is that day's.
        const cached = await this.stored(`coingecko:${id}`, date);
        const point =
          (cached?.date === date ? cached : null) ??
          lastOnOrBefore(
            (await this.client.coingeckoChart(id, (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000 + 2)).daily,
          );
        if (!point) return { available: false, reason: "not-found" };
        return { available: true, price: toPrice(parseFixed(point.value, MARKET)), date: point.date, source: "coingecko" };
      }

      if (candidate.provider === "tesouro") {
        const [series] = await this.db.select().from(marketSeries).where(eq(marketSeries.key, candidate.key));
        let point = series?.status === "ok" && series.lastDate && date <= series.lastDate ? await this.stored(candidate.key, date) : null;
        if (!point) point = lastOnOrBefore((await this.tesouro(new Set([candidate.key]))).series.get(candidate.key) ?? []);
        if (!point) return { available: false, reason: "not-found" };
        const units = parseFixed(point.value, MARKET);
        return { available: true, price: formatTrimmed(divRound(units, 10n ** BigInt(MARKET - PRICE)), PRICE, 2), date: point.date, source: "tesouro" };
      }

      if (candidate.provider === "cvm") {
        const [series] = await this.db.select().from(marketSeries).where(eq(marketSeries.key, candidate.key));
        let point = series?.status === "ok" && series.lastDate && date <= series.lastDate ? await this.stored(candidate.key, date) : null;
        if (!point) {
          // The month of the date, and the one before when the date opens it.
          if (date.slice(0, 7) < FIRST_MONTH) return { available: false, reason: "too-old" };
          const wanted = new Set([candidate.remoteId]);
          const month = date.slice(0, 7);
          point = lastOnOrBefore((await this.fundMonth(month, wanted))?.get(candidate.remoteId) ?? []);
          const previous = addDays(`${month}-01`, -1).slice(0, 7);
          if (!point && previous >= FIRST_MONTH) {
            point = lastOnOrBefore((await this.fundMonth(previous, wanted))?.get(candidate.remoteId) ?? []);
          }
        }
        if (!point) return { available: false, reason: "not-found" };
        // A quota is not a share price: its sixth decimal moves the value of thousands of units.
        const units = parseFixed(point.value, MARKET);
        return { available: true, price: formatTrimmed(divRound(units, 10n ** BigInt(MARKET - PRICE)), PRICE, 2), date: point.date, source: "cvm" };
      }

      const [series] = await this.db.select().from(marketSeries).where(eq(marketSeries.key, candidate.key));
      // Stored closes only up to the last day synced: today, before the sync, is fetched live.
      let point = series?.status === "ok" && series.lastDate && date <= series.lastDate ? await this.stored(candidate.key, date) : null;
      let currency = series?.currency ?? "BRL";
      if (!point) {
        const fetched = await this.client.yahooDaily(candidate.remoteId, addDays(date, -10));
        point = lastOnOrBefore(fetched.points);
        currency = fetched.currency;
      }
      if (!point) return { available: false, reason: "not-found" };

      const units = parseFixed(point.value, MARKET);
      if (currency !== "USD") return { available: true, price: toPrice(units), date: point.date, source: "yahoo" };

      const rate =
        (await this.stored(SERIES.usdbrl, point.date)) ??
        lastOnOrBefore(await this.client.bcbSeries(1, addDays(point.date, -10), point.date));
      if (!rate) return { available: false, reason: "error" };
      const rateUnits = parseFixed(rate.value, MARKET);
      return {
        available: true,
        price: toPrice(divRound(units * rateUnits, 10n ** BigInt(MARKET))),
        date: point.date,
        source: "yahoo",
        usd: { price: toPrice(units), rate: formatTrimmed(rateUnits, MARKET, 2) },
      };
    } catch (error) {
      if (error instanceof SourceError && error.notFound) return { available: false, reason: "not-found" };
      this.logger.warn(`Preço de ${symbol} em ${date}: ${(error as Error).message}`);
      // Thrown, not returned: the cache drops failures, so the next ask tries again.
      throw error;
    }
  }

  // -------------------------------------------------------------- overview

  /** About fourteen months of daily closes, live day included, cached a minute. */
  private overviewCloses(remoteId: string): Promise<Point[]> {
    return this.overviewCache.get(remoteId, async () => (await this.client.yahooDaily(remoteId, addDays(this.today(), -430))).points);
  }

  /** Ibovespa, dollar, IFIX and S&P 500: last price and the day's change. */
  async highlights(): Promise<Highlight[]> {
    if (!this.enabled) return [];
    const results = await Promise.all(
      HIGHLIGHTS.map(async (spec) => {
        try {
          const quote = await this.quoteCache.get(spec.remoteId, () => this.client.yahooQuote(spec.remoteId));
          return buildHighlight(spec, quote);
        } catch (error) {
          this.logger.warn(`Destaque ${spec.symbol}: ${(error as Error).message}`);
          return null;
        }
      }),
    );
    return results.filter((item): item is Highlight => item !== null);
  }

  /** The Hynor sentiment index (see `overview.ts`). `null` when no source answered. */
  async sentiment(): Promise<Sentiment | null> {
    if (!this.enabled) return null;
    const load = (remoteId: string) =>
      this.overviewCloses(remoteId).catch((error: unknown) => {
        this.logger.warn(`Sentimento, ${remoteId}: ${(error as Error).message}`);
        return [] as Point[];
      });
    const [ibovespa, usdbrl, vix] = await Promise.all([load("^BVSP"), load("BRL=X"), load("^VIX")]);
    return buildSentiment({ ibovespa, usdbrl, vix });
  }

  // -------------------------------------------------------------- intraday

  /** Intraday candles for a series, cached a couple of minutes. `null` if the source has none. */
  intraday(key: string, range: "1d" | "7d"): Promise<Intraday | null> {
    if (!this.enabled) return Promise.resolve(null);
    const cacheKey = `${key}|${range}`;
    const cached = this.intradayCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.data;

    const data = (async (): Promise<Intraday | null> => {
      const [series] = await this.db.select().from(marketSeries).where(eq(marketSeries.key, key));
      const provider = series?.provider ?? (key === "yahoo:BRL=X" ? "yahoo" : null);
      const remoteId = series?.remoteId ?? key.replace(/^yahoo:/, "");
      try {
        if (provider === "yahoo") return await this.client.yahooIntraday(remoteId, range);
        if (provider === "coingecko") {
          return { currency: "BRL", points: (await this.client.coingeckoChart(remoteId, range === "1d" ? 1 : 7)).intraday };
        }
      } catch (error) {
        this.logger.warn(`Intraday ${key}: ${(error as Error).message}`);
      }
      return null;
    })();
    this.intradayCache.set(cacheKey, { expires: Date.now() + INTRADAY_TTL_MS, data });
    return data;
  }
}

/**
 * Scale-8 market units → a price for the form. From R$ 1 up, cents — what a
 * broker note shows; below that, up to 6 decimals, or a cheap coin is 0,00.
 */
function toPrice(units: bigint): string {
  const one = 10n ** BigInt(MARKET);
  if (units >= one) return formatTrimmed(divRound(units, 10n ** BigInt(MARKET - 2)), 2, 2);
  return formatTrimmed(divRound(units, 10n ** BigInt(MARKET - PRICE)), PRICE, 2);
}
