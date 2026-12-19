import { BadRequestException, Body, Controller, ForbiddenException, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { verifyPassword } from "../auth/password.ts";
import { parseBody } from "../common/http.ts";
import { RequiresModule, WithoutSubscription } from "../billing/subscription.guard.ts";
import { BackupSchema, LayoutSchema } from "./backup.ts";
import { ASSET_CLASSES } from "./asset-classes.ts";

/** Cash accounts open through their own route, with the terms that price them. */
const TRADED_CLASSES = ASSET_CLASSES.filter((assetClass) => assetClass !== "cash") as [
  (typeof ASSET_CLASSES)[number],
  ...(typeof ASSET_CLASSES)[number][],
];
import { BANK_INDEXERS, BANK_PRODUCTS, CASH_KINDS } from "./fixed-income.ts";
import { PERIODS, type Period } from "./performance.ts";
import { PortfolioService } from "./portfolio.service.ts";

/**
 * Decimal strings, never numbers: `"0.1"` arrives as written and is stored as
 * written. Digit limits mirror the columns — numeric(24,8), (18,6), (18,2).
 */
const decimal = (intDigits: number, scale: number, label: string) =>
  z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{1,${intDigits}}(\\.\\d{1,${scale}})?$`), `${label} inválido(a): use até ${scale} casas decimais.`);

const positive = (schema: z.ZodString, label: string) =>
  schema.refine((value) => /[1-9]/.test(value), `${label} precisa ser maior que zero.`);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, "Data inválida.");

const base = {
  // 60: "Tesouro IPCA+ com Juros Semestrais 2045" is typed as such before it becomes TD-IPCA-JS-2045.
  symbol: z.string().trim().min(1, "Informe o ativo.").max(60, "Código do ativo longo demais."),
  assetClass: z.enum(TRADED_CLASSES, "Classe de ativo inválida."),
  name: z.string().trim().max(120).optional(),
  date: isoDate,
};

const trade = z.object({
  ...base,
  type: z.enum(["buy", "sell"]),
  quantity: positive(decimal(16, 8, "Quantidade"), "A quantidade"),
  price: positive(decimal(12, 6, "Preço"), "O preço"),
  fees: decimal(16, 2, "Custo").default("0"),
});

const ratioPart = z.number().int().min(1).max(1_000_000);
const split = z.object({
  ...base,
  type: z.literal("split"),
  ratio: z
    .object({ from: ratioPart, to: ratioPart })
    .refine((ratio) => ratio.from !== ratio.to, "A proporção precisa mudar a quantidade (ex.: 1 para 2)."),
});

const NewEntryBody = z.discriminatedUnion("type", [trade, split], "Tipo de lançamento inválido.");

const ImportBody = z.object({
  csv: z.string().min(1, "O arquivo está vazio.").max(2_000_000, "Arquivo grande demais (máx. 2 MB)."),
  filename: z.string().max(200).default("importação.csv"),
  /** Class chosen in the preview for each new ticker. */
  classes: z.record(z.string(), z.enum(TRADED_CLASSES)).default({}),
});

const ApplicationBody = z.object({
  product: z.enum(BANK_PRODUCTS, "Produto inválido."),
  issuer: z.string().trim().min(1, "Informe o emissor.").max(80, "Nome do emissor longo demais."),
  indexer: z.enum(BANK_INDEXERS, "Indexador inválido."),
  rate: decimal(5, 4, "Taxa").refine((value) => Number(value) <= 1000, "Taxa fora do razoável."),
  date: isoDate,
  maturity: isoDate.nullish(),
  amount: positive(decimal(13, 2, "Valor"), "O valor"),
});

const RedemptionBody = z.object({
  date: isoDate,
  /** Gross amount. Absent = everything. */
  amount: positive(decimal(13, 2, "Valor"), "O valor").optional(),
});

const AccountBody = z
  .object({
    kind: z.enum(CASH_KINDS, "Tipo de conta inválido."),
    institution: z.string().trim().min(1, "Informe a instituição.").max(80, "Nome da instituição longo demais."),
    /** % of CDI, for a yielding account only. */
    rate: decimal(5, 4, "Taxa")
      .refine((value) => Number(value) <= 1000, "Taxa fora do razoável.")
      .optional(),
    date: isoDate,
    amount: positive(decimal(13, 2, "Valor"), "O valor"),
  })
  .refine((body) => body.kind !== "account" || body.rate !== undefined, {
    message: "Informe o percentual do CDI.",
    path: ["rate"],
  });

const DepositBody = z.object({
  date: isoDate,
  amount: positive(decimal(13, 2, "Valor"), "O valor"),
});

/** A goal amount: up to numeric(18,2). `label` names it in the error ("A renda passiva…"). */
const money = (label: string) => positive(decimal(16, 2, "Valor"), label);

const TargetsBody = z.object({
  targets: z
    .array(
      z.object({
        assetClass: z.enum(ASSET_CLASSES, "Classe de ativo inválida."),
        percent: z.number().int("Meta em pontos inteiros.").min(0).max(100, "Meta acima de 100%."),
      }),
    )
    .max(ASSET_CLASSES.length)
    .refine((targets) => new Set(targets.map((target) => target.assetClass)).size === targets.length, "Classe repetida nas metas."),
});

const GoalsBody = z.object({
  passiveIncome: money("A renda passiva").nullable(),
  wealth: z.object({ amount: money("O patrimônio"), date: isoDate }).nullable(),
  monthlyContribution: money("O aporte").nullable(),
});

const TreasuryTaxBody = z.object({
  symbol: base.symbol,
  date: isoDate,
  quantity: positive(decimal(16, 8, "Quantidade"), "A quantidade"),
  price: positive(decimal(12, 6, "Preço"), "O preço"),
});

const RestoreBody = z.object({
  password: z.string().min(1, "Informe a senha.").max(500),
  backup: BackupSchema,
});

const RANGES = ["1d", "7d", "1m", "1y", "all"] as const;

const PriceQuery = z.object({ symbol: base.symbol, assetClass: base.assetClass, date: isoDate });

@RequiresModule("investimentos")
@Controller()
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get("wallet")
  wallet(@Auth() { user }: AuthContext) {
    return this.portfolio.wallet(user.id);
  }

  @Get("portfolio")
  summary(@Auth() { user }: AuthContext) {
    return this.portfolio.portfolio(user.id);
  }

  @Get("wallet/catalog")
  catalog(@Auth() { user }: AuthContext) {
    return this.portfolio.catalog(user.id);
  }

  @Get("wallet/entries")
  entries(@Auth() { user }: AuthContext) {
    return this.portfolio.entries(user.id);
  }

  @Post("wallet/entries")
  addEntry(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.addEntry(user.id, parseBody(NewEntryBody, body));
  }

  @Delete("wallet/entries/:id")
  @HttpCode(200)
  async deleteEntry(@Auth() { user }: AuthContext, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.portfolio.deleteEntry(user.id, id);
    return { status: "deleted" as const };
  }

  @Post("wallet/fixed-income")
  addApplication(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.addApplication(user.id, parseBody(ApplicationBody, body));
  }

  @Post("wallet/fixed-income/:id/redemption/preview")
  @HttpCode(200)
  previewRedemption(@Auth() { user }: AuthContext, @Param("id", new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.portfolio.previewRedemption(user.id, id, parseBody(RedemptionBody, body));
  }

  @Post("wallet/cash")
  openAccount(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.openAccount(user.id, parseBody(AccountBody, body));
  }

  @Post("wallet/cash/:id/deposit")
  deposit(@Auth() { user }: AuthContext, @Param("id", new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.portfolio.deposit(user.id, id, parseBody(DepositBody, body));
  }

  @Post("wallet/fixed-income/:id/redemption")
  redeem(@Auth() { user }: AuthContext, @Param("id", new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    return this.portfolio.redeem(user.id, id, parseBody(RedemptionBody, body));
  }

  /** IR a Tesouro sale would withhold, for the entry form. */
  @Post("wallet/treasury-tax")
  @HttpCode(200)
  treasuryTax(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.treasuryTax(user.id, parseBody(TreasuryTaxBody, body));
  }

  /** Imposto de renda of a year: monthly DARFs and the annual declaration. */
  @Get("tax")
  incomeTax(@Auth() { user }: AuthContext, @Query("year") year = "") {
    const current = Number(new Date().toISOString().slice(0, 4));
    const wanted = /^\d{4}$/.test(year) ? Number(year) : current;
    if (wanted < 2000 || wanted > current) throw new BadRequestException("Ano inválido.");
    return this.portfolio.incomeTax(user.id, wanted);
  }

  /** Dashboard layout of this account, so it follows the person between devices. */
  @Put("plan/layout")
  saveLayout(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.saveLayout(user.id, parseBody(LayoutSchema, body));
  }

  /** The account's portfolio as one JSON file. */
  // Lapsed Cloud subscriptions keep this: leaving with your data is always possible.
  @WithoutSubscription()
  @Get("wallet/backup")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  backup(@Auth() { user }: AuthContext) {
    return this.portfolio.exportBackup(user.id);
  }

  /**
   * Replaces the portfolio with a backup's. Destructive: asks for the
   * password again, so an open session left behind cannot do it.
   */
  @Post("wallet/backup/restore")
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async restore(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const { password, backup } = parseBody(RestoreBody, body);
    if (!(await verifyPassword(password, user.passwordHash))) throw new ForbiddenException("Senha incorreta.");
    return this.portfolio.restoreBackup(user.id, backup);
  }

  @Get("plan")
  plan(@Auth() { user }: AuthContext) {
    return this.portfolio.investorPlan(user.id);
  }

  @Put("plan/targets")
  saveTargets(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.saveTargets(user.id, parseBody(TargetsBody, body).targets);
  }

  @Put("plan/tolerance")
  saveTolerance(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.saveTolerance(user.id, parseBody(z.object({ tolerance: z.number().int().min(1).max(50) }), body).tolerance);
  }

  @Put("plan/goals")
  saveGoals(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.portfolio.saveGoals(user.id, parseBody(GoalsBody, body));
  }

  @Get("plan/progress")
  goalProgress(@Auth() { user }: AuthContext) {
    return this.portfolio.goalProgress(user.id);
  }

  @Get("history")
  history(@Auth() { user }: AuthContext) {
    return this.portfolio.history(user.id);
  }

  @Get("activity/recent")
  recent(@Auth() { user }: AuthContext, @Query("limit") limit?: string) {
    const parsed = Number(limit ?? 4);
    return this.portfolio.recentActivity(user.id, Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, 50) : 4);
  }

  @Get("trading-activity")
  tradingActivity(@Auth() { user }: AuthContext) {
    return this.portfolio.tradingActivity(user.id);
  }

  @Get("performance")
  performance(@Auth() { user }: AuthContext, @Query("range") range = "1m") {
    if (!(RANGES as readonly string[]).includes(range)) throw new BadRequestException(`Período "${range}" não é reconhecido.`);
    return this.portfolio.performance(user.id, range as (typeof RANGES)[number]);
  }

  @Get("benchmarks")
  benchmarks(@Auth() { user }: AuthContext, @Query("period") period = "12m") {
    if (!(PERIODS as readonly string[]).includes(period)) throw new BadRequestException(`Período "${period}" não é reconhecido.`);
    return this.portfolio.benchmarks(user.id, period as Period);
  }

  @Get("dividends")
  dividends(@Auth() { user }: AuthContext) {
    return this.portfolio.dividends(user.id);
  }

  @Get("market/status")
  marketStatus(@Auth() { user }: AuthContext) {
    return this.portfolio.marketStatus(user.id);
  }

  /** Ibovespa, dollar, IFIX and S&P 500 — public data, the same for everyone. */
  @Get("market/highlights")
  highlights() {
    return this.portfolio.marketHighlights();
  }

  /** The Hynor sentiment index. `null` with market data off or no source answering. */
  @Get("market/sentiment")
  sentiment() {
    return this.portfolio.marketSentiment();
  }

  /** Tickers for the entry form, as the person types. */
  @Get("market/search")
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  search(@Query("q") query = "", @Query("assetClass") assetClass = "") {
    return this.portfolio.searchTickers(query.slice(0, 40), assetClass === "treasury" ? "treasury" : null);
  }

  /** Close of an asset on a date, to prefill the price of an entry. */
  @Get("market/price")
  priceOn(@Query() query: unknown) {
    const { symbol, assetClass, date } = parseBody(PriceQuery, query);
    return this.portfolio.priceOn(symbol, assetClass, date);
  }

  /** A fund's name by CNPJ, from the CVM registry: the form confirms the CNPJ typed. */
  @Get("market/fund")
  async fund(@Query("cnpj") cnpj: unknown) {
    if (typeof cnpj !== "string" || cnpj.length > 30) throw new BadRequestException("Informe o CNPJ.");
    try {
      return { fund: await this.portfolio.fundInfo(cnpj), available: true };
    } catch {
      // The CVM is down or slow: the form still accepts the CNPJ, without the name.
      return { fund: null, available: false };
    }
  }

  /** Asks for a sync now. Throttled: every click is a round of calls to free services. */
  @Post("market/refresh")
  @HttpCode(202)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  refreshMarket() {
    this.portfolio.refreshMarket();
    return { status: "scheduled" as const };
  }

  @Post("wallet/import/preview")
  @HttpCode(200)
  preview(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const { csv, classes } = parseBody(ImportBody, body);
    return this.portfolio.previewImport(user.id, csv, classes);
  }

  @Post("wallet/import")
  commit(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const { csv, filename, classes } = parseBody(ImportBody, body);
    return this.portfolio.commitImport(user.id, csv, filename, classes);
  }

  @Get("wallet/imports")
  imports(@Auth() { user }: AuthContext) {
    return this.portfolio.listImports(user.id);
  }

  @Delete("wallet/imports/:id")
  @HttpCode(200)
  async undoImport(@Auth() { user }: AuthContext, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.portfolio.undoImport(user.id, id);
    return { status: "deleted" as const };
  }
}
