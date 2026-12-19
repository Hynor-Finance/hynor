import { Body, Controller, HttpCode, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { z } from "zod";

import type { AuthContext } from "../auth/auth.service.ts";
import { Auth } from "../auth/session.guard.ts";
import { parseBody } from "../common/http.ts";
import { isDay, monthEnd, monthStart } from "./dates.ts";
import {
  ACCOUNT_KINDS,
  IMPORT_FORMATS,
  CATEGORY_KINDS,
  DEBT_KINDS,
  FREQUENCIES,
  GOAL_KINDS,
  PAYMENT_METHODS,
  RECURRENCE_KINDS,
  TRANSACTION_KINDS,
} from "./enums.ts";
import { FinanceService, HORIZONS, type Horizon, type TransactionFilter } from "./finance.service.ts";
import { RequiresModule } from "../billing/subscription.guard.ts";

/** Decimal strings as the columns store them: up to 16 integer digits, 2 decimals. */
const money = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,16}(\.\d{1,2})?$/, `${label}: use um valor com até duas casas decimais.`);
const positive = (label: string) => money(label).refine((v) => /[1-9]/.test(v), `${label} precisa ser maior que zero.`);
const day = z.string().refine(isDay, "Data inválida.");
const id = z.uuid("Identificador inválido.");
const text = (label: string, max = 120) => z.string().trim().min(1, `Informe ${label}.`).max(max, `${label} longo demais.`);
const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
const dayOfMonth = z.number().int().min(1, "Dia inválido.").max(31, "Dia inválido.");

const AccountBody = z.object({
  name: text("o nome da conta", 60),
  kind: z.enum(ACCOUNT_KINDS, "Tipo de conta inválido."),
  institution: optionalText(80),
  holder: optionalText(80),
  openingBalance: money("Saldo inicial").default("0"),
  openingDate: day,
  blocked: money("Valor bloqueado").default("0"),
  overdraftLimit: money("Limite").default("0"),
  inBudget: z.boolean().default(true),
  inProjection: z.boolean().default(true),
  inNetWorth: z.boolean().default(true),
});
const AccountPatch = AccountBody.partial().extend({ archived: z.boolean().optional() });

const CardBody = z.object({
  name: text("o nome do cartão", 60),
  institution: optionalText(80),
  limitAmount: money("Limite").default("0"),
  closingDay: dayOfMonth,
  dueDay: dayOfMonth,
  payAccountId: id.nullish(),
  parentId: id.nullish(),
});
const CardPatch = CardBody.partial().extend({ archived: z.boolean().optional() });

const CategoryBody = z.object({
  name: text("o nome da categoria", 50),
  kind: z.enum(CATEGORY_KINDS),
  parentId: id.nullish(),
  essential: z.boolean().default(false),
  fixed: z.boolean().default(false),
  passive: z.boolean().default(false),
  color: z.number().int().min(0).max(7).default(0),
});
const CategoryPatch = CategoryBody.partial().extend({ archived: z.boolean().optional() });

const TransactionBody = z.object({
  kind: z.enum(TRANSACTION_KINDS, "Tipo de lançamento inválido."),
  description: text("a descrição", 140),
  amount: positive("Valor"),
  negative: z.boolean().default(false),
  accountId: id.nullish(),
  toAccountId: id.nullish(),
  cardId: id.nullish(),
  categoryId: id.nullish(),
  payee: optionalText(100),
  method: z.enum(PAYMENT_METHODS).nullish(),
  date: day,
  dueDate: day.nullish(),
  status: z.enum(["paid", "pending"]).default("paid"),
  settledOn: day.nullish(),
  notes: optionalText(1000),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  installments: z.number().int().min(1).max(48).default(1),
  principal: money("Amortização").nullish(),
  debtId: id.nullish(),
  invoiceMonth: day.nullish(),
});
const TransactionPatch = TransactionBody.partial();

const BulkBody = z.object({
  ids: z.array(id).min(1).max(1000),
  categoryId: id.nullish(),
  status: z.literal("paid").optional(),
  remove: z.boolean().optional(),
});

const ImportPreviewBody = z.object({
  accountId: id,
  fileName: z.string().max(200).default("extrato.csv"),
  encoding: z.enum(["text", "base64"]).default("text"),
  content: z.string().min(1, "O arquivo está vazio.").max(11_000_000, "Arquivo grande demais (máx. 8 MB)."),
});
const ImportCommitBody = z.object({
  accountId: id,
  fileName: z.string().max(200),
  format: z.enum(IMPORT_FORMATS),
  rows: z
    .array(
      z.object({
        date: day,
        description: z.string().trim().min(1).max(200),
        amount: z.string().regex(/^-?\d{1,16}\.\d{2}$/),
        externalId: z.string().min(1).max(200),
        categoryId: id.nullable().default(null),
        newCategory: z.string().trim().min(1).max(120).nullish(),
        status: z.enum(["paid", "pending"]).default("paid"),
        notes: z.string().max(500).nullish(),
        matchId: id.nullish(),
      }),
    )
    .min(1, "Nenhuma linha selecionada.")
    .max(10_000),
  rules: z.array(z.object({ pattern: z.string().trim().min(2).max(80), categoryId: id })).max(500).default([]),
  /** The days the statement covers, when the file says (OFX) or the person tells; else the first and last row. */
  period: z
    .object({ start: day, end: day })
    .refine((p) => p.start <= p.end, "O período termina antes de começar.")
    .nullish(),
});

const LinkForecastBody = z.object({ recurrenceId: id, occurrence: day, transactionId: id, issueId: id.nullish() });
const AcceptBody = z.object({ transactionId: id.nullish() });

const SavingsBody = z.object({
  initial: z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Valor inicial inválido."),
  monthly: z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Aporte mensal inválido."),
  months: z.number().int().min(1).max(600),
  monthlyRate: z.string().regex(/^\d{1,3}(\.\d{1,4})?$/, "Taxa mensal inválida.").nullish(),
});

/** Um cenário: tirar previsões, contar entradas atrasadas, outro piso, movimentos hipotéticos. Nada é gravado. */
const MarginScenarioBody = z.object({
  horizon: z.string().max(10).optional(),
  exclude: z.array(z.string().max(200)).max(200).default([]),
  include: z.array(z.string().max(200)).max(200).default([]),
  floor: z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Piso inválido.").optional(),
  extra: z
    .array(
      z.object({
        date: day,
        amount: z.string().regex(/^\d{1,16}(\.\d{1,2})?$/, "Valor inválido."),
        negative: z.boolean(),
        label: z.string().trim().max(80).optional(),
        accountId: id.nullish(),
      }),
    )
    .max(50)
    .default([]),
});

const RecurrenceBody = z.object({
  kind: z.enum(RECURRENCE_KINDS),
  description: text("a descrição", 140),
  amount: positive("Valor"),
  estimated: z.boolean().default(false),
  categoryId: id.nullish(),
  accountId: id.nullish(),
  cardId: id.nullish(),
  method: z.enum(PAYMENT_METHODS).nullish(),
  frequency: z.enum(FREQUENCIES).default("monthly"),
  startDate: day,
  endDate: day.nullish(),
  subscription: z.boolean().default(false),
  autoDebit: z.boolean().default(false),
  remindDays: z.number().int().min(0).max(30).nullish(),
});
const RecurrencePatch = RecurrenceBody.partial().extend({ from: day.optional() });
const RealizeBody = z.object({
  occurrence: day,
  amount: positive("Valor").optional(),
  date: day.optional(),
  status: z.enum(["paid", "pending"]).default("paid"),
  accountId: id.nullish(),
});

const BudgetBody = z.object({ categoryId: id.nullable(), amount: positive("Limite"), rollover: z.boolean().default(false) });
const MoveBudgetBody = z.object({ fromId: id, toId: id, amount: positive("Valor") });

const GoalBody = z.object({
  kind: z.enum(GOAL_KINDS).default("goal"),
  name: text("o nome da meta", 80),
  target: positive("Valor-alvo").nullish(),
  targetDate: day.nullish(),
  months: z.number().int().min(1).max(36).nullish(),
  priority: z.number().int().min(1).max(3).default(2),
  monthlyContribution: positive("Aporte mensal").nullish(),
});
const GoalPatch = GoalBody.partial().extend({ paused: z.boolean().optional(), completed: z.boolean().optional() });
const ContributionBody = z.object({ date: day, amount: positive("Valor"), negative: z.boolean().default(false), note: optionalText(200) });

const rate = z.string().trim().regex(/^\d{1,4}(\.\d{1,4})?$/, "Taxa inválida: use até quatro casas decimais.");
const DebtBody = z.object({
  creditor: text("o credor", 80),
  kind: z.enum(DEBT_KINDS),
  balance: positive("Saldo devedor"),
  balanceDate: day,
  monthlyRate: rate.nullish(),
  cet: rate.nullish(),
  installment: positive("Parcela"),
  installmentsTotal: z.number().int().min(1).max(600),
  installmentsPaid: z.number().int().min(0).max(600).default(0),
  dueDay: dayOfMonth,
  accountId: id.nullish(),
});
const DebtPatch = DebtBody.partial().extend({ closed: z.boolean().optional() });

const PayInvoiceBody = z.object({ month: day, amount: positive("Valor"), accountId: id, date: day });
const ReconcileBody = z.object({ reported: z.string().regex(/^-?\d{1,16}(\.\d{1,2})?$/, "Saldo inválido."), date: day, reason: text("o motivo", 200) });
const SettingsBody = z.object({ protectedMinimum: money("Saldo mínimo protegido"), costWindow: z.number().int().min(1).max(12) });
const RuleBody = z.object({ pattern: text("o texto", 60), categoryId: id, apply: z.boolean().default(true) });
const SimulateBody = z.object({
  horizon: z.string().default("30d"),
  includeIncome: z.boolean().default(true),
  adjustments: z
    .array(
      z.object({
        date: day,
        amount: money("Valor"),
        negative: z.boolean(),
        label: z.string().max(80).optional(),
        accountId: id.nullish(),
        delayIncomeDays: z.number().int().min(0).max(120).optional(),
      }),
    )
    .max(20)
    .default([]),
});

function horizonOf(value: string | undefined): Horizon | string {
  if (value && (value in HORIZONS || isDay(value))) return value;
  return "30d";
}

function filterOf(query: Record<string, string | undefined>): TransactionFilter {
  const f: TransactionFilter = {};
  if (query.from && isDay(query.from)) f.from = query.from;
  if (query.to && isDay(query.to)) f.to = query.to;
  for (const key of ["accountId", "cardId", "categoryId", "source", "q"] as const) if (query[key]) f[key] = query[key];
  if (query.kind && (TRANSACTION_KINDS as readonly string[]).includes(query.kind)) f.kind = query.kind as TransactionFilter["kind"];
  if (query.status === "paid" || query.status === "pending") f.status = query.status;
  if (query.invoiceMonth && isDay(query.invoiceMonth)) f.invoiceMonth = query.invoiceMonth;
  return f;
}

@RequiresModule("financas")
@Controller("finance")
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get("overview")
  overview(@Auth() { user }: AuthContext) {
    return this.finance.overview(user.id);
  }

  // accounts
  @Get("accounts")
  accounts(@Auth() { user }: AuthContext) {
    return this.finance.accounts(user.id);
  }
  @Post("accounts")
  createAccount(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createAccount(user.id, parseBody(AccountBody, body));
  }
  @Put("accounts/:id")
  updateAccount(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) accountId: string, @Body() body: unknown) {
    return this.finance.updateAccount(user.id, accountId, parseBody(AccountPatch, body));
  }
  @Delete("accounts/:id")
  deleteAccount(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) accountId: string) {
    return this.finance.deleteAccount(user.id, accountId);
  }
  @Post("accounts/:id/reconcile")
  reconcile(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) accountId: string, @Body() body: unknown) {
    return this.finance.reconcile(user.id, accountId, parseBody(ReconcileBody, body));
  }

  // cards
  @Get("cards")
  cards(@Auth() { user }: AuthContext) {
    return this.finance.cards(user.id);
  }
  @Post("cards")
  createCard(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createCard(user.id, parseBody(CardBody, body));
  }
  @Put("cards/:id")
  updateCard(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) cardId: string, @Body() body: unknown) {
    return this.finance.updateCard(user.id, cardId, parseBody(CardPatch, body));
  }
  @Post("cards/:id/pay")
  payInvoice(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) cardId: string, @Body() body: unknown) {
    return this.finance.payInvoice(user.id, cardId, parseBody(PayInvoiceBody, body));
  }

  // categories & rules
  @Get("categories")
  categories(@Auth() { user }: AuthContext) {
    return this.finance.categories(user.id);
  }
  @Post("categories")
  createCategory(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createCategory(user.id, parseBody(CategoryBody, body));
  }
  @Put("categories/:id")
  updateCategory(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) categoryId: string, @Body() body: unknown) {
    return this.finance.updateCategory(user.id, categoryId, parseBody(CategoryPatch, body));
  }
  @Get("rules")
  rules(@Auth() { user }: AuthContext) {
    return this.finance.rules(user.id);
  }
  @Post("rules")
  createRule(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createRule(user.id, parseBody(RuleBody, body));
  }
  @Delete("rules/:id")
  deleteRule(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) ruleId: string) {
    return this.finance.deleteRule(user.id, ruleId);
  }

  // transactions
  @Get("transactions")
  transactions(@Auth() { user }: AuthContext, @Query() query: Record<string, string | undefined>) {
    return this.finance.transactions(user.id, filterOf(query));
  }
  @Get("transactions/export")
  exportCsv(@Auth() { user }: AuthContext, @Query() query: Record<string, string | undefined>) {
    return this.finance.exportCsv(user.id, filterOf(query));
  }
  @Post("transactions")
  createTransaction(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createTransaction(user.id, parseBody(TransactionBody, body));
  }
  @Post("transactions/bulk")
  bulk(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.bulk(user.id, parseBody(BulkBody, body));
  }
  @Put("transactions/:id")
  updateTransaction(
    @Auth() { user }: AuthContext,
    @Param("id", ParseUUIDPipe) transactionId: string,
    @Query("all") all: string | undefined,
    @Body() body: unknown,
  ) {
    return this.finance.updateTransaction(user.id, transactionId, parseBody(TransactionPatch, body), all === "1");
  }
  @Delete("transactions/:id")
  deleteTransaction(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) transactionId: string, @Query("all") all: string | undefined) {
    return this.finance.deleteTransaction(user.id, transactionId, all === "1");
  }

  // imports
  @Post("imports/preview")
  previewImport(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.previewImport(user.id, parseBody(ImportPreviewBody, body));
  }
  @Post("imports")
  async commitImport(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const result = await this.finance.commitImport(user.id, parseBody(ImportCommitBody, body));
    await this.finance.afterImport(user.id);
    return result;
  }
  @Get("imports/template")
  async importTemplate() {
    const file = await this.finance.templateFile();
    return { fileName: "modelo-hynor-financas.xlsx", content: file.toString("base64") };
  }
  @Get("imports")
  imports(@Auth() { user }: AuthContext) {
    return this.finance.imports(user.id);
  }
  @Delete("imports/:id")
  async undoImport(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) importId: string) {
    const result = await this.finance.undoImport(user.id, importId);
    await this.finance.afterImport(user.id);
    return result;
  }

  // recurrences & agenda
  @Get("recurrences")
  recurrences(@Auth() { user }: AuthContext) {
    return this.finance.recurrences(user.id);
  }
  @Get("recurrences/suggestions")
  suggestions(@Auth() { user }: AuthContext) {
    return this.finance.suggestions(user.id);
  }
  @Post("recurrences")
  createRecurrence(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createRecurrence(user.id, parseBody(RecurrenceBody, body));
  }
  @Put("recurrences/:id")
  updateRecurrence(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) recurrenceId: string, @Body() body: unknown) {
    const { from, ...rest } = parseBody(RecurrencePatch, body);
    return this.finance.updateRecurrence(user.id, recurrenceId, rest, from);
  }
  @Post("recurrences/:id/cancel")
  cancelRecurrence(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) recurrenceId: string) {
    return this.finance.cancelRecurrence(user.id, recurrenceId);
  }
  @Post("recurrences/:id/realize")
  realize(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) recurrenceId: string, @Body() body: unknown) {
    return this.finance.realize(user.id, recurrenceId, parseBody(RealizeBody, body));
  }
  @Get("agenda")
  agenda(@Auth() { user }: AuthContext, @Query("from") from?: string, @Query("to") to?: string) {
    const today = this.finance.today();
    const start = from && isDay(from) ? from : monthStart(today);
    const end = to && isDay(to) && to >= start ? to : monthEnd(start);
    return this.finance.agenda(user.id, start, end);
  }

  // conferência: margem, cenários e cobertura
  @Get("margin")
  margin(@Auth() { user }: AuthContext, @Query("horizon") horizon?: string) {
    return this.finance.margin(user.id, { horizon: horizon === undefined ? undefined : horizonOf(horizon) });
  }
  @Post("margin/scenario")
  marginScenario(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const input = parseBody(MarginScenarioBody, body);
    return this.finance.margin(user.id, { horizon: input.horizon === undefined ? undefined : horizonOf(input.horizon), scenario: input });
  }
  @Post("simulate/savings")
  @HttpCode(200)
  simulateSavings(@Body() body: unknown) {
    return this.finance.simulateSavings(parseBody(SavingsBody, body));
  }
  @Get("conferencia")
  conferencia(@Auth() { user }: AuthContext) {
    return this.finance.conferencia(user.id);
  }
  @Post("conferencia/link")
  @HttpCode(200)
  linkForecast(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.linkForecast(user.id, parseBody(LinkForecastBody, body));
  }
  @Post("conferencia/issues/:id/accept")
  @HttpCode(200)
  acceptProposal(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.finance.acceptProposal(user.id, id, parseBody(AcceptBody, body ?? {}));
  }
  @Get("coverage")
  coverage(@Auth() { user }: AuthContext) {
    return this.finance.coverage(user.id);
  }

  // cash flow
  @Get("cashflow")
  cashflow(@Auth() { user }: AuthContext, @Query("horizon") horizon?: string, @Query("income") income?: string) {
    return this.finance.cashflow(user.id, horizonOf(horizon), income !== "0");
  }
  @Post("cashflow/simulate")
  simulate(@Auth() { user }: AuthContext, @Body() body: unknown) {
    const input = parseBody(SimulateBody, body);
    return this.finance.cashflow(user.id, horizonOf(input.horizon), input.includeIncome, input.adjustments);
  }

  // budgets
  @Get("budgets")
  budgets(@Auth() { user }: AuthContext, @Query("month") month?: string) {
    return this.finance.budgets(user.id, month && isDay(month) ? month : this.finance.today());
  }
  @Post("budgets")
  upsertBudget(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.upsertBudget(user.id, parseBody(BudgetBody, body));
  }
  @Post("budgets/move")
  moveBudget(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.moveBudget(user.id, parseBody(MoveBudgetBody, body));
  }
  @Delete("budgets/:id")
  deleteBudget(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) budgetId: string) {
    return this.finance.deleteBudget(user.id, budgetId);
  }

  // goals
  @Get("goals")
  goals(@Auth() { user }: AuthContext) {
    return this.finance.goals(user.id);
  }
  @Post("goals")
  createGoal(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createGoal(user.id, parseBody(GoalBody, body));
  }
  @Put("goals/:id")
  updateGoal(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) goalId: string, @Body() body: unknown) {
    return this.finance.updateGoal(user.id, goalId, parseBody(GoalPatch, body));
  }
  @Delete("goals/:id")
  deleteGoal(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) goalId: string) {
    return this.finance.deleteGoal(user.id, goalId);
  }
  @Post("goals/:id/contributions")
  contribute(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) goalId: string, @Body() body: unknown) {
    return this.finance.contribute(user.id, goalId, parseBody(ContributionBody, body));
  }

  // debts
  @Get("debts")
  debts(@Auth() { user }: AuthContext) {
    return this.finance.debts(user.id);
  }
  @Post("debts")
  createDebt(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.createDebt(user.id, parseBody(DebtBody, body));
  }
  @Put("debts/:id")
  updateDebt(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) debtId: string, @Body() body: unknown) {
    return this.finance.updateDebt(user.id, debtId, parseBody(DebtPatch, body));
  }
  @Delete("debts/:id")
  deleteDebt(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) debtId: string) {
    return this.finance.deleteDebt(user.id, debtId);
  }
  @Get("debts/:id/simulate")
  simulateDebt(@Auth() { user }: AuthContext, @Param("id", ParseUUIDPipe) debtId: string, @Query("extra") extra?: string) {
    return this.finance.simulateDebt(user.id, debtId, extra && /^\d{1,16}(\.\d{1,2})?$/.test(extra) ? extra : "0");
  }

  // reports & settings
  @Get("reports")
  reports(@Auth() { user }: AuthContext, @Query("month") month?: string) {
    return this.finance.reports(user.id, month && isDay(month) ? month : this.finance.today());
  }
  @Get("backup")
  backup(@Auth() { user }: AuthContext) {
    return this.finance.backup(user.id);
  }
  @Get("settings")
  settings(@Auth() { user }: AuthContext) {
    return this.finance.settings(user.id);
  }
  @Put("settings")
  saveSettings(@Auth() { user }: AuthContext, @Body() body: unknown) {
    return this.finance.saveSettings(user.id, parseBody(SettingsBody, body));
  }
}
