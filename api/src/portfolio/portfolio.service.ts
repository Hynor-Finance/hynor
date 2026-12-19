import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, desc, eq, inArray, notExists, sql } from "drizzle-orm";

import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { MarketService } from "../market/market.service.ts";
import {
  assets,
  entries,
  fixedIncomeTerms,
  imports,
  investorPlans,
  type Asset,
  type Entry,
  type FixedIncomeTerms,
} from "../db/schema.ts";
import { buildBackup, type Backup, type DashboardLayout } from "./backup.ts";
import { buildGoalProgress } from "./goals.ts";
import type { AssetClass } from "./asset-classes.ts";
import { guessAssetClass, normalizeSymbol, parseTradesCsv, type CsvRow } from "./csv.ts";
import { amount, divRound, formatFixed, formatTrimmed, MONEY, parseFixed, PRICE, QTY, rescale } from "../common/decimal.ts";
import {
  canPrice,
  cashTerms,
  isCash,
  openLots,
  PU_START,
  puOn,
  puSeries,
  redemptionTax,
  titleName,
  unitsFor,
  type CashKind,
  type CurveInputs,
  type Indexer,
  type Product,
} from "./fixed-income.ts";
import { chronological, EXACT, LedgerError, replay } from "./ledger.ts";
import {
  buildBenchmarks,
  buildDailyPerformance,
  buildIntradayPerformance,
  type DailyRange,
  type IntradayRange,
} from "./charts.ts";
import { addDays, dailyValues, downsample, PriceBook, type Period } from "./performance.ts";
import { buildDividends, emptyDividends } from "./dividends.ts";
import { incomeTaxReport, type PaidDistribution } from "./income-tax.ts";
import { dividendSource } from "../market/sources.ts";
import {
  buildCatalog,
  buildEntries,
  buildHistory,
  buildPortfolio,
  buildRecentActivity,
  buildTradingActivity,
  buildWallet,
  entryView,
  type AssetRow,
  type EntryRow,
  type FixedIncomeInfo,
  type Market,
} from "./views.ts";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Executor = Database | Tx;

export type NewEntryInput = {
  type: "buy" | "sell" | "split";
  symbol: string;
  assetClass: AssetClass;
  name?: string;
  date: string;
  quantity?: string;
  price?: string;
  fees?: string;
  ratio?: { from: number; to: number };
};

export type NewApplicationInput = {
  product: Product;
  issuer: string;
  indexer: Indexer;
  /** Decimal string: `"110"`, `"12.5"`. */
  rate: string;
  date: string;
  maturity?: string | null;
  /** Amount applied, scale 2. */
  amount: string;
};

export type NewAccountInput = {
  kind: CashKind;
  institution: string;
  /** % of CDI, yielding accounts only. */
  rate?: string;
  date: string;
  /** First deposit, scale 2. */
  amount: string;
};

export type DepositInput = { date: string; amount: string };

export type TargetsInput = { assetClass: AssetClass; percent: number }[];

export type GoalsInput = {
  passiveIncome: string | null;
  wealth: { amount: string; date: string } | null;
  monthlyContribution: string | null;
};

export type RedemptionInput = {
  date: string;
  /** Gross amount to redeem, scale 2. Absent = everything. */
  amount?: string;
};

const MAX_IMPORT_ROWS = 5000;

/** Display only, in a message: the amount itself stays fixed point. */
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function toEntryRow(entry: Entry): EntryRow {
  return {
    id: entry.id,
    seq: entry.seq,
    assetId: entry.assetId,
    type: entry.type,
    date: entry.date,
    quantity: parseFixed(entry.quantity, QTY),
    price: parseFixed(entry.price, PRICE),
    fees: parseFixed(entry.fees, MONEY),
    splitFrom: entry.splitFrom ?? undefined,
    splitTo: entry.splitTo ?? undefined,
    createdAt: entry.createdAt,
  };
}

function toFixedIncome(terms: FixedIncomeTerms | undefined): FixedIncomeInfo | null {
  if (!terms) return null;
  return {
    product: terms.product,
    issuer: terms.issuer,
    indexer: terms.indexer,
    rate: Number(terms.rate),
    start: terms.startDate,
    maturity: terms.maturity,
  };
}

function toAssetRow(asset: Asset, terms?: FixedIncomeTerms): AssetRow {
  return {
    id: asset.id,
    symbol: asset.symbol,
    name: asset.name,
    assetClass: asset.assetClass,
    quoteSeries: asset.quoteSeries,
    fixedIncome: toFixedIncome(terms),
  };
}

/** `"Banco Inter S.A."` → `"INTER"`: the issuer inside a generated code. */
function issuerCode(issuer: string): string {
  return (
    issuer
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, "")
      .split(/\s+/)
      .filter((word) => !["BANCO", "BCO", "SA", "DE", "DO", "DA"].includes(word))
      .join("")
      .slice(0, 12) || "EMISSOR"
  );
}

function brDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

/** Points a class may drift from its target before the deviation is shown, when the person never chose. */
export const DEFAULT_TOLERANCE = 5;

@Injectable()
export class PortfolioService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    private readonly market: MarketService,
  ) {}

  /** "Today" on the install's calendar, `AAAA-MM-DD`. */
  today(): string {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: this.config.APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }

  async load(userId: string, executor: Executor = this.db) {
    const [assetRows, entryRows, termRows] = await Promise.all([
      executor.select().from(assets).where(eq(assets.userId, userId)),
      executor.select().from(entries).where(eq(entries.userId, userId)),
      executor
        .select({ terms: fixedIncomeTerms })
        .from(fixedIncomeTerms)
        .innerJoin(assets, eq(assets.id, fixedIncomeTerms.assetId))
        .where(eq(assets.userId, userId)),
    ]);
    const terms = new Map(termRows.map((row) => [row.terms.assetId, row.terms]));
    return {
      assets: assetRows.map((asset) => toAssetRow(asset, terms.get(asset.id))),
      entries: entryRows.map(toEntryRow),
    };
  }

  /**
   * One ledger write at a time per user. Validation replays the whole
   * history; two concurrent sales each validated alone could together sell
   * more than was held.
   */
  private async lock(tx: Tx, userId: string): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"ledger:" + userId}))`);
  }

  /**
   * Replays the would-be history and turns an oversell into a sentence the
   * person can act on: which asset, which date, how much was there.
   */
  private assertConsistent(assetRows: AssetRow[], entryRows: EntryRow[], lineOf?: Map<string, number>): void {
    try {
      replay(entryRows);
    } catch (error) {
      if (!(error instanceof LedgerError)) throw error;
      const asset = assetRows.find((item) => item.id === error.entry.assetId);
      const line = lineOf?.get(error.entry.id);
      throw new ConflictException(
        `${line ? `Linha ${line}: a` : "A"} venda de ${formatTrimmed(error.entry.quantity, QTY)} ${asset?.symbol ?? ""} em ${brDate(error.entry.date)} ` +
          `é maior que a posição naquela data (${formatTrimmed(error.held, QTY)}). Confira se falta alguma compra anterior.`,
      );
    }
  }

  private async deleteOrphanAssets(tx: Tx, userId: string): Promise<void> {
    await tx
      .delete(assets)
      .where(
        and(
          eq(assets.userId, userId),
          notExists(tx.select({ id: entries.id }).from(entries).where(eq(entries.assetId, assets.id))),
        ),
      );
  }

  /**
   * Prices for one user's reads: quotes, plus the curve of each bank
   * fixed-income application. `undefined` when there is nothing to price —
   * market data off and no curve — and the wallet stays on the last trade.
   */
  async prices(data: { assets: AssetRow[]; entries: EntryRow[] }): Promise<Market | undefined> {
    if (data.entries.length === 0) return undefined;
    const today = this.today();
    const curves = await this.curves(data.assets, today);
    if (!this.market.enabled) {
      return curves.size ? { book: new PriceBook(new Map(), null).with(curves), today } : undefined;
    }
    const first = data.entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), data.entries[0]!.date);
    const links = data.assets.map((asset) => ({ assetId: asset.id, seriesKey: asset.quoteSeries ?? null }));
    const keys = links.flatMap((link) => (link.seriesKey ? [link.seriesKey] : []));
    const [book, splits] = await Promise.all([this.market.priceBook(links, first), this.market.splits(keys)]);
    return { book: book.with(curves), today, splits };
  }

  /**
   * PU series of each fixed-income application that can be priced. The CDI
   * and IPCA come from the shared tables even with market data off: whatever
   * was synced before still prices the days it covers.
   */
  private async curves(assetRows: AssetRow[], today: string) {
    const fixed = assetRows.filter((asset) => asset.fixedIncome);
    const out = new Map<string, ReturnType<typeof puSeries>>();
    if (fixed.length === 0) return out;
    const first = fixed.reduce((earliest, asset) => (asset.fixedIncome!.start < earliest ? asset.fixedIncome!.start : earliest), today);
    const inputs: CurveInputs = await this.market.curveInputs(first);
    for (const asset of fixed) {
      if (canPrice(asset.fixedIncome!, inputs)) out.set(asset.id, puSeries(asset.fixedIncome!, inputs, today));
    }
    return out;
  }

  // ------------------------------------------------------------------ reads

  async wallet(userId: string) {
    const data = await this.load(userId);
    return buildWallet(data.assets, data.entries, await this.prices(data));
  }

  async portfolio(userId: string) {
    const data = await this.load(userId);
    const market = await this.prices(data);
    // Sparkline: the last three months, sixteen points.
    const daily = market
      ? downsample(
          dailyValues(data.entries, market.book, market.today).filter((day) => day.date >= addDays(market.today, -90)),
          16,
        )
      : undefined;
    return buildPortfolio(data.assets, data.entries, market, daily);
  }

  async catalog(userId: string) {
    const data = await this.load(userId);
    return buildCatalog(data.assets, data.entries, await this.prices(data));
  }

  /** Wallet value over a range. 1D and 7D are intraday, fetched on demand. */
  async performance(userId: string, range: DailyRange | IntradayRange) {
    const data = await this.load(userId);
    const market = await this.prices(data);
    const today = this.today();
    const book = market?.book ?? new PriceBook(new Map(), null);
    const days = dailyValues(data.entries, book, today);

    if (range === "1d" || range === "7d") {
      const intraday = market ? await this.intraday(data, book, range) : null;
      if (intraday) return intraday;
      // No candles (market data off, or nothing quoted): the daily closes of the window.
      const fallback = buildDailyPerformance(days, "all", today);
      const start = addDays(today, range === "1d" ? -1 : -7);
      return { range, points: fallback.points.filter((point) => point.at.slice(0, 10) >= start) };
    }
    return buildDailyPerformance(days, range, today);
  }

  private async intraday(data: { assets: AssetRow[]; entries: EntryRow[] }, book: PriceBook, range: IntradayRange) {
    const quoted = data.assets.filter((asset) => asset.quoteSeries);
    if (quoted.length === 0) return null;

    const candles = new Map<string, { currency: string; points: { at: number; value: string }[] }>();
    for (const asset of quoted) {
      const result = await this.market.intraday(asset.quoteSeries!, range);
      if (result?.points.length) candles.set(asset.id, result);
    }
    const needsFx = [...candles.values()].some((item) => item.currency === "USD");
    const fx = needsFx ? ((await this.market.intraday("yahoo:BRL=X", range))?.points ?? []) : [];

    const zone = this.config.APP_TIMEZONE;
    const dateOf = (ms: number) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
    return buildIntradayPerformance(data.entries, book, { candles, fx }, range, dateOf, null);
  }

  /** The wallet against CDI and Ibovespa over a period. */
  async benchmarks(userId: string, period: Period) {
    const data = await this.load(userId);
    if (!this.market.enabled) return { period, available: false as const, reason: "off" as const };
    const market = await this.prices(data);
    if (!market) return { period, available: false as const, reason: "empty" as const };
    const first = data.entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), data.entries[0]!.date);
    const days = dailyValues(data.entries, market.book, market.today);
    return buildBenchmarks(days, period, market.today, await this.market.benchmarks(addDays(first, -1)));
  }

  /** Proventos received in twelve months and announced, from the B3 and Yahoo. */
  async dividends(userId: string) {
    const data = await this.load(userId);
    const today = this.today();
    if (!this.market.enabled) return emptyDividends(today, "off");
    const keys = [
      ...new Set(data.assets.flatMap((asset) => dividendSource(asset.symbol, asset.assetClass)?.key ?? [])),
    ];
    const rows = await this.market.dividends(keys);
    const first = data.entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), today);
    const fx = rows.some((row) => row.currency === "USD") ? await this.market.usdBrl(first) : null;
    return buildDividends(data.assets, data.entries, rows, today, fx);
  }

  /**
   * Imposto de renda of `year`: monthly results and DARFs, and what goes into
   * the declaration. The distributions are the year's credited ones.
   */
  async incomeTax(userId: string, year: number) {
    const data = await this.load(userId);
    const today = this.today();
    let distributions: PaidDistribution[] = [];
    if (this.market.enabled) {
      const keys = [...new Set(data.assets.flatMap((asset) => dividendSource(asset.symbol, asset.assetClass)?.key ?? []))];
      const rows = await this.market.dividends(keys);
      const first = data.entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), today);
      const fx = rows.some((row) => row.currency === "USD") ? await this.market.usdBrl(first) : null;
      const end = `${year}-12-31` < today ? `${year}-12-31` : today;
      distributions = buildDividends(data.assets, data.entries, rows, end, fx).payments.filter((payment) => payment.status === "paid");
    }
    return incomeTaxReport(data.assets, data.entries, distributions, year, today);
  }

  /** Where each asset's price comes from, and when the sources last answered. */
  async marketStatus(userId: string) {
    const data = await this.load(userId);
    const keys = data.assets.flatMap((asset) => (asset.quoteSeries ? [asset.quoteSeries] : []));
    const states = this.market.enabled ? await this.market.seriesState(keys) : [];
    const byKey = new Map(states.map((row) => [row.key, row]));
    const held = new Set([...replay(data.entries).values()].filter((holding) => holding.quantity > 0n).map((holding) => holding.assetId));
    const rawAssets = await this.db
      .select({ id: assets.id, checkedAt: assets.quoteCheckedAt })
      .from(assets)
      .where(eq(assets.userId, userId));
    const checked = new Map(rawAssets.map((row) => [row.id, row.checkedAt]));

    return {
      enabled: this.market.enabled,
      updatedAt: (await this.market.lastFetch())?.toISOString() ?? null,
      assets: data.assets
        .filter((asset) => held.has(asset.id))
        .sort((a, b) => a.symbol.localeCompare(b.symbol))
        .map((asset) => {
          const series = asset.quoteSeries ? byKey.get(asset.quoteSeries) : undefined;
          const status = !this.market.enabled
            ? "off"
            : !checked.get(asset.id)
              ? "pending"
              : !asset.quoteSeries
                ? "no-source"
                : series?.status === "ok" && series.lastDate
                  ? "quoted"
                  : series?.status === "unavailable"
                    ? "unavailable"
                    : series?.status === "error"
                      ? "error"
                      : "pending";
          return { symbol: asset.symbol, status, lastDate: series?.lastDate ?? null };
        }),
      benchmarks: ["cdi", "ibovespa"].map((name) => {
        const series = byKey.get(name === "cdi" ? "bcb:12" : "yahoo:^BVSP");
        return { name, status: series?.status ?? "pending", lastDate: series?.lastDate ?? null };
      }),
    };
  }

  /** Tickers, or Tesouro titles when the form asks for that class. */
  searchTickers(query: string, assetClass: "treasury" | null) {
    if (assetClass === "treasury") {
      return this.market.searchTitles(query).catch(() => []);
    }
    return this.market.search(query);
  }

  async priceOn(symbol: string, assetClass: AssetClass, date: string) {
    if (date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    try {
      return await this.market.priceOn(normalizeSymbol(symbol), assetClass, date);
    } catch {
      return { available: false as const, reason: "error" as const };
    }
  }

  fundInfo(cnpj: string) {
    return this.market.fundInfo(cnpj);
  }

  marketHighlights() {
    return this.market.highlights();
  }

  marketSentiment() {
    return this.market.sentiment();
  }

  refreshMarket(): void {
    this.market.refreshSoon();
  }

  async entries(userId: string) {
    const data = await this.load(userId);
    return buildEntries(data.assets, data.entries);
  }

  async history(userId: string) {
    const data = await this.load(userId);
    return buildHistory(data.assets, data.entries);
  }

  async recentActivity(userId: string, limit: number) {
    const data = await this.load(userId);
    return buildRecentActivity(data.assets, data.entries, limit);
  }

  async tradingActivity(userId: string) {
    const data = await this.load(userId);
    return buildTradingActivity(data.entries, this.today());
  }

  // ----------------------------------------------------------------- writes

  async addEntry(userId: string, input: NewEntryInput) {
    if (input.date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    const symbol = normalizeSymbol(input.symbol);

    const result = await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);

      let [asset] = await tx
        .select()
        .from(assets)
        .where(and(eq(assets.userId, userId), eq(assets.symbol, symbol)))
        .limit(1);

      if (asset) {
        const [terms] = await tx.select().from(fixedIncomeTerms).where(eq(fixedIncomeTerms.assetId, asset.id));
        if (terms && isCash(terms.product)) {
          throw new ConflictException(`${symbol} é uma conta de caixa: use "Depositar" e "Sacar".`);
        }
        if (terms) {
          throw new ConflictException(
            `${symbol} é renda fixa com taxa contratada: use "Resgatar" para retirar, e uma nova aplicação para aportar.`,
          );
        }
      }

      if (!asset) {
        if (input.type !== "buy") {
          throw new ConflictException(
            `${symbol} ainda não está na carteira. Registre a compra antes de ${input.type === "sell" ? "uma venda" : "um desdobramento"}.`,
          );
        }
        [asset] = await tx
          .insert(assets)
          .values({ userId, symbol, name: input.name?.trim() || symbol, assetClass: input.assetClass })
          .returning();
      }

      const [created] = await tx
        .insert(entries)
        .values({
          userId,
          assetId: asset!.id,
          type: input.type,
          date: input.date,
          quantity: input.type === "split" ? "0" : input.quantity!,
          price: input.type === "split" ? "0" : input.price!,
          fees: input.type === "split" ? "0" : (input.fees ?? "0"),
          splitFrom: input.type === "split" ? input.ratio!.from : null,
          splitTo: input.type === "split" ? input.ratio!.to : null,
        })
        .returning();

      // Validated after the insert, inside the transaction: a conflict
      // rolls everything back, including a just-created asset.
      const data = await this.load(userId, tx);
      this.assertConsistent(data.assets, data.entries);
      return entryView(toEntryRow(created!), toAssetRow(asset!));
    });
    // A new asset needs its series; an older purchase, history further back.
    this.market.refreshSoon();
    return result;
  }

  async deleteEntry(userId: string, entryId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const removed = await tx
        .delete(entries)
        .where(and(eq(entries.id, entryId), eq(entries.userId, userId)))
        .returning({ id: entries.id });
      if (removed.length === 0) throw new NotFoundException("Lançamento não encontrado.");

      // Deleting a buy can strand a later sale — refuse, with the reason.
      const data = await this.load(userId, tx);
      this.assertConsistent(data.assets, data.entries);
      await this.deleteOrphanAssets(tx, userId);
    });
  }

  // ----------------------------------------------------- bank fixed income

  /**
   * A CDB, LCI, LCA or LC application: a new asset with its contract, and
   * one purchase of `amount / 1000` units at R$ 1.000. Each application is
   * its own asset — its own start date, its own curve, its own tax bracket.
   */
  async addApplication(userId: string, input: NewApplicationInput) {
    if (input.date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    if (input.maturity && input.maturity <= input.date) {
      throw new BadRequestException("O vencimento precisa ser depois da data da aplicação.");
    }
    const issuer = input.issuer.trim();
    const rate = Number(input.rate);
    const units = unitsFor(parseFixed(input.amount, MONEY));

    const result = await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);

      // `CDB-INTER-2027`, then `-2`, `-3`… — readable in lists, unique per user.
      const symbol = await this.freeSymbol(tx, userId, `${input.product.toUpperCase()}-${issuerCode(issuer)}-${(input.maturity ?? input.date).slice(0, 4)}`);

      const [asset] = await tx
        .insert(assets)
        .values({
          userId,
          symbol,
          name: titleName(input.product, issuer, input.indexer, rate, input.maturity ?? null),
          assetClass: "fixed",
          // No market series: the curve is the price.
          quoteCheckedAt: new Date(),
        })
        .returning();
      const [terms] = await tx
        .insert(fixedIncomeTerms)
        .values({
          assetId: asset!.id,
          product: input.product,
          issuer,
          indexer: input.indexer,
          rate: input.rate,
          startDate: input.date,
          maturity: input.maturity ?? null,
        })
        .returning();
      const [created] = await tx
        .insert(entries)
        .values({
          userId,
          assetId: asset!.id,
          type: "buy",
          date: input.date,
          quantity: formatFixed(units, QTY),
          price: formatFixed(PU_START, PRICE),
          fees: "0",
        })
        .returning();
      return entryView(toEntryRow(created!), toAssetRow(asset!, terms));
    });
    // An application older than the oldest entry needs CDI further back.
    this.market.refreshSoon();
    return result;
  }

  /**
   * What redeeming would yield on `date`: PU on the curve, units, gross,
   * tax withheld, net. The same function backs the save, so the preview is
   * exactly what gets recorded.
   */
  private async freeSymbol(tx: Tx, userId: string, base: string): Promise<string> {
    const taken = new Set(
      (await tx.select({ symbol: assets.symbol }).from(assets).where(eq(assets.userId, userId))).map((row) => row.symbol),
    );
    let symbol = base;
    for (let n = 2; taken.has(symbol); n++) symbol = `${base}-${n}`;
    return symbol;
  }

  // ---------------------------------------------------------------- cash

  /**
   * A cash account — yielding at a share of CDI, savings, or idle: a new
   * asset of class Caixa e reserva with its terms, and the first deposit as
   * a purchase at R$ 1.000. Later deposits buy at the PU of their date, so
   * one account carries many deposits, each with its own age for the tax.
   */
  async openAccount(userId: string, input: NewAccountInput) {
    if (input.date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    const institution = input.institution.trim();
    const { indexer, rate } = cashTerms(input.kind, Number(input.rate ?? 0));
    const units = unitsFor(parseFixed(input.amount, MONEY));

    const result = await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const prefix = input.kind === "savings" ? "POUPANCA" : input.kind === "idle" ? "CAIXA" : "CONTA";
      const symbol = await this.freeSymbol(tx, userId, `${prefix}-${issuerCode(institution)}`);
      const [asset] = await tx
        .insert(assets)
        .values({
          userId,
          symbol,
          name: titleName(input.kind, institution, indexer, rate, null),
          assetClass: "cash",
          quoteCheckedAt: new Date(),
        })
        .returning();
      const [terms] = await tx
        .insert(fixedIncomeTerms)
        .values({
          assetId: asset!.id,
          product: input.kind,
          issuer: institution,
          indexer,
          rate: String(rate),
          startDate: input.date,
          maturity: null,
        })
        .returning();
      const [created] = await tx
        .insert(entries)
        .values({
          userId,
          assetId: asset!.id,
          type: "buy",
          date: input.date,
          quantity: formatFixed(units, QTY),
          price: formatFixed(PU_START, PRICE),
          fees: "0",
        })
        .returning();
      return entryView(toEntryRow(created!), toAssetRow(asset!, terms));
    });
    this.market.refreshSoon();
    return result;
  }

  /** A deposit into an open account: units bought at the PU of the date. */
  async deposit(userId: string, assetId: string, input: DepositInput) {
    if (input.date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    return this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const data = await this.load(userId, tx);
      const asset = data.assets.find((item) => item.id === assetId);
      if (!asset?.fixedIncome || !isCash(asset.fixedIncome.product)) throw new NotFoundException("Conta não encontrada.");
      if (input.date < asset.fixedIncome.start) {
        throw new BadRequestException(`A conta foi aberta em ${brDate(asset.fixedIncome.start)}: o depósito não pode ser anterior.`);
      }
      const pu = await this.puOn(asset, input.date);
      const value = parseFixed(input.amount, MONEY);
      const units = divRound(value * 10n ** BigInt(QTY + PRICE - MONEY), pu);
      const [created] = await tx
        .insert(entries)
        .values({
          userId,
          assetId,
          type: "buy",
          date: input.date,
          quantity: formatFixed(units, QTY),
          price: formatFixed(pu, PRICE),
          fees: "0",
        })
        .returning();
      return entryView(toEntryRow(created!), asset);
    });
  }

  /** PU of a curve-priced asset on a date, or a 409 that says which series is missing. */
  private async puOn(asset: AssetRow, date: string): Promise<bigint> {
    const curve = (await this.curves([asset], date)).get(asset.id);
    const pu = curve ? puOn(curve, date) : null;
    if (pu !== null) return pu;
    const series = { ipca: "IPCA", savings: "rendimento da poupança" }[asset.fixedIncome!.indexer as string] ?? "CDI";
    throw new ConflictException(`Sem ${series} sincronizado para calcular o valor. Ligue as cotações (MARKET_DATA=on) e tente de novo.`);
  }

  private async planRedemption(userId: string, assetId: string, input: RedemptionInput, executor: Executor) {
    if (input.date > this.today()) throw new BadRequestException("A data não pode estar no futuro.");
    const data = await this.load(userId, executor);
    const asset = data.assets.find((item) => item.id === assetId);
    if (!asset?.fixedIncome) throw new NotFoundException("Aplicação não encontrada.");
    const info = asset.fixedIncome;
    const cash = isCash(info.product);
    if (input.date < info.start) throw new BadRequestException(cash ? "A data é anterior à abertura da conta." : "A data é anterior à aplicação.");

    const pu = await this.puOn(asset, input.date);

    // What was held on that date, and what it cost.
    const own = data.entries.filter((entry) => entry.assetId === asset.id && entry.date <= input.date).sort(chronological);
    const holding = replay(own).get(asset.id);
    if (!holding || holding.quantity === 0n) {
      throw new ConflictException(cash ? "Não há saldo nesta conta na data informada." : "Não há saldo nesta aplicação na data informada.");
    }

    const available = amount(holding.quantity, pu);
    const asked = input.amount === undefined ? null : parseFixed(input.amount, MONEY);
    if (asked !== null && asked > available) {
      throw new ConflictException(
        `O valor pedido é maior que o saldo bruto na data (${BRL.format(Number(formatFixed(available, MONEY)))}).`,
      );
    }
    // Whatever is within a cent of the balance redeems everything: no dust left behind.
    const quantity =
      asked === null || available - asked <= 1n
        ? holding.quantity
        : divRound(asked * 10n ** BigInt(QTY + PRICE - MONEY), pu);
    const gross = amount(quantity, pu);
    const cost = rescale(
      quantity === holding.quantity ? holding.costExact : divRound(holding.costExact * quantity, holding.quantity),
      EXACT,
      MONEY,
    );
    const tax = redemptionTax(info.product, openLots(own), quantity, pu, input.date);
    return { asset, pu, quantity, gross, cost, tax, available, total: quantity === holding.quantity };
  }

  async previewRedemption(userId: string, assetId: string, input: RedemptionInput) {
    const plan = await this.planRedemption(userId, assetId, input, this.db);
    return {
      unitPrice: formatFixed(plan.pu, PRICE),
      quantity: formatTrimmed(plan.quantity, QTY),
      available: formatFixed(plan.available, MONEY),
      gross: formatFixed(plan.gross, MONEY),
      cost: formatFixed(plan.cost, MONEY),
      incomeTax: formatFixed(plan.tax, MONEY),
      net: formatFixed(plan.gross - plan.tax, MONEY),
      total: plan.total,
    };
  }

  /** Records the redemption as a sale at the curve's PU, with the tax as its cost. */
  async redeem(userId: string, assetId: string, input: RedemptionInput) {
    return this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const plan = await this.planRedemption(userId, assetId, input, tx);
      const [created] = await tx
        .insert(entries)
        .values({
          userId,
          assetId,
          type: "sell",
          date: input.date,
          quantity: formatFixed(plan.quantity, QTY),
          price: formatFixed(plan.pu, PRICE),
          fees: formatFixed(plan.tax, MONEY),
        })
        .returning();
      const data = await this.load(userId, tx);
      this.assertConsistent(data.assets, data.entries);
      return entryView(toEntryRow(created!), plan.asset);
    });
  }

  // --------------------------------------------------------------- Tesouro

  /**
   * Income tax a Tesouro sale would withhold: regressive, each purchase at
   * the rate of its own age, oldest sold first — the Tesouro's own rule. The
   * form shows it next to the costs field; nothing is saved.
   */
  async treasuryTax(userId: string, input: { symbol: string; date: string; quantity: string; price: string }) {
    const data = await this.load(userId);
    const symbol = normalizeSymbol(input.symbol);
    const asset = data.assets.find((item) => item.symbol === symbol && item.assetClass === "treasury");
    if (!asset) throw new NotFoundException("Título não encontrado na carteira.");
    const own = data.entries.filter((entry) => entry.assetId === asset.id && entry.date <= input.date).sort(chronological);
    const tax = redemptionTax("cdb", openLots(own), parseFixed(input.quantity, QTY), parseFixed(input.price, PRICE), input.date);
    return { incomeTax: formatFixed(tax, MONEY) };
  }

  // ------------------------------------------------------------------- plan

  /** Allocation targets and goals as saved. Nothing saved yet = all null. */
  async investorPlan(userId: string) {
    const [row] = await this.db.select().from(investorPlans).where(eq(investorPlans.userId, userId));
    return {
      targets: row?.targets ?? null,
      targetsConfirmedAt: row?.targetsConfirmedAt?.toISOString() ?? null,
      tolerance: row?.tolerance ?? DEFAULT_TOLERANCE,
      goals: {
        passiveIncome: row?.passiveIncome ?? null,
        wealth: row?.wealthTarget && row.wealthDate ? { amount: row.wealthTarget, date: row.wealthDate } : null,
        monthlyContribution: row?.monthlyContribution ?? null,
      },
      layout: row?.layout ?? null,
    };
  }

  async saveLayout(userId: string, layout: DashboardLayout) {
    await this.db
      .insert(investorPlans)
      .values({ userId, layout })
      .onConflictDoUpdate({ target: investorPlans.userId, set: { layout, updatedAt: new Date() } });
    return this.investorPlan(userId);
  }

  // ----------------------------------------------------------------- backup

  /** Everything the account entered, as one file. Market data is public and stays out. */
  async exportBackup(userId: string): Promise<Backup> {
    const assetRows = await this.db.select().from(assets).where(eq(assets.userId, userId));
    const terms = assetRows.length
      ? await this.db.select().from(fixedIncomeTerms).where(inArray(fixedIncomeTerms.assetId, assetRows.map((asset) => asset.id)))
      : [];
    const entryRows = await this.db.select().from(entries).where(eq(entries.userId, userId)).orderBy(entries.seq);
    const [plan] = await this.db.select().from(investorPlans).where(eq(investorPlans.userId, userId));
    return buildBackup(
      {
        assets: assetRows,
        terms,
        entries: entryRows,
        plan: plan
          ? {
              targets: plan.targets ?? null,
              passiveIncome: plan.passiveIncome,
              wealthTarget: plan.wealthTarget,
              wealthDate: plan.wealthDate,
              monthlyContribution: plan.monthlyContribution,
              layout: plan.layout ?? null,
              watchlist: plan.watchlist ?? null,
            }
          : null,
      },
      new Date(),
    );
  }

  /**
   * Replaces the account's portfolio with the backup's, in one transaction:
   * either all of it is in, or nothing changed. The history is replayed
   * first, so a file with a sale larger than the position is refused before
   * anything is deleted.
   */
  async restoreBackup(userId: string, backup: Backup) {
    const ids = backup.assets.map((_, index) => `restore-${index}`);
    const assetRows: AssetRow[] = backup.assets.map((asset, index) => ({ id: ids[index]!, symbol: asset.symbol, name: asset.name, assetClass: asset.assetClass }));
    const entryRows: EntryRow[] = backup.entries.map(([asset, type, date, quantity, price, fees, splitFrom, splitTo], index) => ({
      id: `restore-entry-${index}`,
      seq: index,
      assetId: ids[asset]!,
      type,
      date,
      quantity: parseFixed(quantity, QTY),
      price: parseFixed(price, PRICE),
      fees: parseFixed(fees, MONEY),
      splitFrom: splitFrom ?? undefined,
      splitTo: splitTo ?? undefined,
      createdAt: new Date(),
    }));
    this.assertConsistent(assetRows, entryRows);

    await this.db.transaction(async (tx) => {
      await tx.delete(entries).where(eq(entries.userId, userId));
      await tx.delete(imports).where(eq(imports.userId, userId));
      await tx.delete(assets).where(eq(assets.userId, userId));

      const inserted = backup.assets.length
        ? await tx
            .insert(assets)
            .values(backup.assets.map((asset) => ({ userId, symbol: asset.symbol, name: asset.name, assetClass: asset.assetClass })))
            .returning({ id: assets.id, symbol: assets.symbol })
        : [];
      const idOf = new Map(inserted.map((row) => [row.symbol, row.id]));
      const terms = backup.assets.flatMap((asset) =>
        asset.fixedIncome ? [{ assetId: idOf.get(asset.symbol)!, ...asset.fixedIncome }] : [],
      );
      if (terms.length) await tx.insert(fixedIncomeTerms).values(terms);

      // In file order: `seq` keeps the tie-break of same-day entries.
      for (let start = 0; start < backup.entries.length; start += 1000) {
        await tx.insert(entries).values(
          backup.entries.slice(start, start + 1000).map(([asset, type, date, quantity, price, fees, splitFrom, splitTo]) => ({
            userId,
            assetId: idOf.get(backup.assets[asset]!.symbol)!,
            type,
            date,
            quantity,
            price,
            fees,
            splitFrom,
            splitTo,
          })),
        );
      }

      await tx.delete(investorPlans).where(eq(investorPlans.userId, userId));
      if (backup.plan) await tx.insert(investorPlans).values({ userId, ...backup.plan, targetsConfirmedAt: backup.plan.targets ? new Date() : null });
    });
    return { assets: backup.assets.length, entries: backup.entries.length };
  }

  async saveTargets(userId: string, targets: TargetsInput) {
    await this.db
      .insert(investorPlans)
      .values({ userId, targets, targetsConfirmedAt: new Date() })
      .onConflictDoUpdate({ target: investorPlans.userId, set: { targets, targetsConfirmedAt: new Date(), updatedAt: new Date() } });
    return this.investorPlan(userId);
  }

  /** Percentage points a class may drift from its target before it is shown. */
  async saveTolerance(userId: string, tolerance: number) {
    await this.db
      .insert(investorPlans)
      .values({ userId, tolerance })
      .onConflictDoUpdate({ target: investorPlans.userId, set: { tolerance, updatedAt: new Date() } });
    return this.investorPlan(userId);
  }

  async saveGoals(userId: string, goals: GoalsInput) {
    if (goals.wealth && goals.wealth.date <= this.today()) {
      throw new BadRequestException("A data da meta de patrimônio precisa estar no futuro.");
    }
    const values = {
      passiveIncome: goals.passiveIncome,
      wealthTarget: goals.wealth?.amount ?? null,
      wealthDate: goals.wealth?.date ?? null,
      monthlyContribution: goals.monthlyContribution,
    };
    await this.db
      .insert(investorPlans)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: investorPlans.userId, set: { ...values, updatedAt: new Date() } });
    return this.investorPlan(userId);
  }

  /** Each goal against the wallet: dividends, invested value and contributions. */
  async goalProgress(userId: string) {
    const { goals } = await this.investorPlan(userId);
    const parse = (value: string | null) => (value === null ? null : parseFixed(value, MONEY));
    const data = await this.load(userId);
    const wallet = buildWallet(data.assets, data.entries, await this.prices(data));
    // Dividends hit the market tables; only when the goal needs them.
    const dividends = goals.passiveIncome !== null ? await this.dividends(userId) : null;
    return buildGoalProgress(
      {
        passiveIncome: parse(goals.passiveIncome),
        wealth: goals.wealth ? { amount: parseFixed(goals.wealth.amount, MONEY), date: goals.wealth.date } : null,
        monthlyContribution: parse(goals.monthlyContribution),
      },
      {
        today: this.today(),
        totalValue: parseFixed(wallet.totalValue, MONEY),
        dividendAverage: dividends ? parseFixed(dividends.average, MONEY) : 0n,
        dividendsAvailable: dividends?.available ?? false,
        entries: data.entries,
      },
    );
  }

  // ----------------------------------------------------------------- import

  /**
   * Parses and classifies, saving nothing. The same function backs the commit,
   * so what the preview shows is exactly what gets saved.
   */
  private async plan(userId: string, csv: string, classes: Record<string, AssetClass>, executor: Executor) {
    const parsed = parseTradesCsv(csv);
    const today = this.today();
    for (const row of parsed.rows.filter((item) => item.date > today)) {
      parsed.errors.push({ line: row.line, message: `Data no futuro: ${brDate(row.date)}.` });
    }
    parsed.errors.sort((a, b) => a.line - b.line);
    parsed.rows = parsed.rows.filter((row) => row.date <= today);
    if (parsed.rows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`O arquivo tem ${parsed.rows.length} lançamentos; o limite é ${MAX_IMPORT_ROWS} por importação.`);
    }

    const current = await this.load(userId, executor);
    const bySymbol = new Map(current.assets.map((asset) => [asset.symbol, asset]));

    // Duplicate = same asset, date, kind, quantity and price as an entry
    // already saved. Re-importing the same file must not double the wallet.
    const existing = new Set(
      current.entries.map((entry) => `${entry.assetId}|${entry.date}|${entry.type}|${entry.quantity}|${entry.price}`),
    );

    const newAssets = new Map<string, { symbol: string; assetClass: AssetClass; name: string }>();
    const rows = parsed.rows.map((row) => {
      const known = bySymbol.get(row.symbol);
      if (!known && !newAssets.has(row.symbol)) {
        newAssets.set(row.symbol, {
          symbol: row.symbol,
          assetClass: classes[row.symbol] ?? row.assetClass ?? guessAssetClass(row.symbol),
          name: row.name ?? row.symbol,
        });
      }
      const key = known
        ? `${known.id}|${row.date}|${row.type}|${parseFixed(row.quantity, QTY)}|${parseFixed(row.price, PRICE)}`
        : null;
      return {
        ...row,
        assetClass: known?.assetClass ?? newAssets.get(row.symbol)!.assetClass,
        isNewAsset: !known,
        duplicate: key !== null && existing.has(key),
      };
    });

    return { parsed, current, bySymbol, newAssets, rows };
  }

  async previewImport(userId: string, csv: string, classes: Record<string, AssetClass>) {
    const { parsed, current, newAssets, rows } = await this.plan(userId, csv, classes, this.db);

    // Would committing this break the ledger? Checked now, so the preview can
    // say so before anyone presses save.
    let problem: string | null = null;
    try {
      const fakeAssets = new Map([...newAssets.keys()].map((symbol) => [symbol, `new:${symbol}`]));
      const lineOf = new Map<string, number>();
      const simulated: EntryRow[] = rows
        .filter((row) => !row.duplicate)
        .map((row, index) => {
          const id = `import:${index}`;
          lineOf.set(id, row.line);
          return this.csvToEntry(row, current.assets.find((asset) => asset.symbol === row.symbol)?.id ?? fakeAssets.get(row.symbol)!, id, index);
        });
      const allAssets = [
        ...current.assets,
        ...[...newAssets.values()].map((asset) => ({ id: `new:${asset.symbol}`, ...asset })),
      ];
      this.assertConsistent(allAssets, [...current.entries, ...simulated], lineOf);
    } catch (error) {
      if (!(error instanceof ConflictException)) throw error;
      problem = error.message;
    }

    return {
      rows: rows.map(({ line, date, symbol, type, quantity, price, fees, assetClass, isNewAsset, duplicate }) => ({
        line, date, symbol, type, quantity, price, fees, assetClass, isNewAsset, duplicate,
      })),
      newAssets: [...newAssets.values()],
      errors: parsed.errors,
      problem,
    };
  }

  private csvToEntry(row: CsvRow, assetId: string, id: string, index: number): EntryRow {
    return {
      id,
      seq: Number.MAX_SAFE_INTEGER - MAX_IMPORT_ROWS + index,
      assetId,
      type: row.type,
      date: row.date,
      quantity: parseFixed(row.quantity, QTY),
      price: parseFixed(row.price, PRICE),
      fees: parseFixed(row.fees, MONEY),
      createdAt: new Date(),
    };
  }

  async commitImport(userId: string, csv: string, filename: string, classes: Record<string, AssetClass>) {
    const result = await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const { rows, newAssets, bySymbol } = await this.plan(userId, csv, classes, tx);

      const toSave = rows.filter((row) => !row.duplicate);
      if (toSave.length === 0) {
        throw new BadRequestException("Nada a importar: todas as linhas já estão na carteira ou têm erro.");
      }

      const createdAssets = newAssets.size
        ? await tx
            .insert(assets)
            .values([...newAssets.values()].map((asset) => ({ userId, ...asset })))
            .returning()
        : [];
      for (const asset of createdAssets) bySymbol.set(asset.symbol, toAssetRow(asset));

      const [batch] = await tx
        .insert(imports)
        .values({ userId, filename: filename.slice(0, 200) || "importação.csv", entryCount: toSave.length })
        .returning();

      // One insert, file order preserved: `seq` follows the array order.
      const inserted = await tx
        .insert(entries)
        .values(
          toSave.map((row) => ({
            userId,
            assetId: bySymbol.get(row.symbol)!.id,
            type: row.type,
            date: row.date,
            quantity: row.quantity,
            price: row.price,
            fees: row.fees,
            importId: batch!.id,
          })),
        )
        .returning({ id: entries.id });

      const lineOf = new Map(inserted.map((entry, index) => [entry.id, toSave[index]!.line]));
      const data = await this.load(userId, tx);
      this.assertConsistent(data.assets, data.entries, lineOf);

      return {
        importId: batch!.id,
        imported: toSave.length,
        skipped: rows.length - toSave.length,
        newAssets: createdAssets.length,
      };
    });
    this.market.refreshSoon();
    return result;
  }

  async listImports(userId: string) {
    const rows = await this.db
      .select()
      .from(imports)
      .where(eq(imports.userId, userId))
      .orderBy(desc(imports.createdAt));
    return rows.map((row) => ({
      id: row.id,
      filename: row.filename,
      entryCount: row.entryCount,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  /** Undo a whole CSV: its entries go (cascade), then assets left with none. */
  async undoImport(userId: string, importId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.lock(tx, userId);
      const removed = await tx
        .delete(imports)
        .where(and(eq(imports.id, importId), eq(imports.userId, userId)))
        .returning({ id: imports.id });
      if (removed.length === 0) throw new NotFoundException("Importação não encontrada.");

      const data = await this.load(userId, tx);
      this.assertConsistent(data.assets, data.entries);
      await this.deleteOrphanAssets(tx, userId);
    });
  }
}
