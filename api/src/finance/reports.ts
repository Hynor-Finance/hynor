/**
 * What happened in a month: income, consumption, budgets and the indicators
 * of section 13 of the spec. Pure.
 *
 * Attribution: a card installment belongs to the month of its invoice (the
 * spec's default); every other row to the month of its competence date. A
 * transfer, an aporte, a resgate or an invoice payment is never income or
 * expense — the purchases on the invoice already were.
 */

import { addDays, addMonths, daysInMonth, diffDays, monthStart, parts, type Day } from "./dates.ts";
import type { LedgerRow } from "./ledger.ts";
import { cents, decimal, divRound, rate, sum, type Cents } from "./money.ts";

export type CategoryRow = {
  id: string;
  name: string;
  kind: "income" | "expense";
  parentId: string | null;
  essential: boolean;
  fixed: boolean;
  passive: boolean;
  color: number;
};

export type BudgetRow = { id: string; categoryId: string | null; amount: string; rollover: boolean };

/** Month (first day) a row counts in for budgets and results. */
export function budgetMonth(row: LedgerRow): Day {
  return row.cardId && row.invoiceMonth ? row.invoiceMonth : monthStart(row.date);
}

/** Consumption of a row in cents: expenses (refunds negative) and the interest part of debt payments. */
export function consumption(row: LedgerRow): Cents {
  if (row.kind === "expense") return row.negative ? -cents(row.amount) : cents(row.amount);
  if (row.kind === "debt_payment") {
    const interest = cents(row.amount) - cents(row.principal ?? row.amount);
    return interest > 0n ? interest : 0n;
  }
  return 0n;
}

export function rootOf(categories: Map<string, CategoryRow>, id: string | null): string | null {
  if (!id) return null;
  const category = categories.get(id);
  return category?.parentId ?? id;
}

export type MonthTotals = {
  month: Day;
  income: Cents;
  activeIncome: Cents;
  passiveIncome: Cents;
  expense: Cents;
  essential: Cents;
  fixed: Cents;
  variable: Cents;
  investedOut: Cents;
  redeemed: Cents;
  debtService: Cents;
  pendingExpense: Cents;
};

export function monthTotals(rows: LedgerRow[], categories: Map<string, CategoryRow>, month: Day): MonthTotals {
  const totals: MonthTotals = {
    month,
    income: 0n,
    activeIncome: 0n,
    passiveIncome: 0n,
    expense: 0n,
    essential: 0n,
    fixed: 0n,
    variable: 0n,
    investedOut: 0n,
    redeemed: 0n,
    debtService: 0n,
    pendingExpense: 0n,
  };
  for (const row of rows) {
    if (row.kind === "income") {
      // Income counts when received.
      if (row.status !== "paid" || monthStart(row.date) !== month) continue;
      const value = cents(row.amount);
      totals.income += value;
      const category = row.categoryId ? categories.get(row.categoryId) : undefined;
      if (category?.passive) totals.passiveIncome += value;
      else totals.activeIncome += value;
      continue;
    }
    if (row.kind === "investment" || row.kind === "redemption") {
      if (row.status !== "paid" || monthStart(row.settledOn ?? row.date) !== month) continue;
      if (row.kind === "investment") totals.investedOut += cents(row.amount);
      else totals.redeemed += cents(row.amount);
      continue;
    }
    if (row.kind === "debt_payment" && monthStart(row.date) === month) totals.debtService += cents(row.amount);
    const value = consumption(row);
    if (value === 0n || budgetMonth(row) !== month) continue;
    totals.expense += value;
    if (row.status === "pending") totals.pendingExpense += value;
    const category = row.categoryId ? categories.get(row.categoryId) : undefined;
    const parent = category?.parentId ? categories.get(category.parentId) : undefined;
    if (category?.essential || parent?.essential) totals.essential += value;
    if (category?.fixed || parent?.fixed) totals.fixed += value;
    else totals.variable += value;
  }
  return totals;
}

export type CategorySpend = { categoryId: string | null; spent: Cents; pending: Cents };

/** Spending per root category in a month (subcategories roll up). */
export function spendByCategory(
  rows: LedgerRow[],
  categories: Map<string, CategoryRow>,
  month: Day,
  until?: Day,
  level: "root" | "leaf" = "root",
): Map<string | null, CategorySpend> {
  const out = new Map<string | null, CategorySpend>();
  for (const row of rows) {
    const value = consumption(row);
    if (value === 0n || budgetMonth(row) !== month) continue;
    if (until && row.date > until && !row.cardId) continue;
    const root = level === "root" ? rootOf(categories, row.categoryId) : row.categoryId;
    let entry = out.get(root);
    if (!entry) out.set(root, (entry = { categoryId: root, spent: 0n, pending: 0n }));
    if (row.status === "pending") entry.pending += value;
    else entry.spent += value;
  }
  return out;
}

export type BudgetStatus = {
  budgetId: string;
  categoryId: string | null;
  planned: Cents;
  carried: Cents;
  spent: Cents;
  pending: Cents;
  remaining: Cents;
  usedPercent: number | null;
  /** Spending pace extended to the end of the month. */
  forecast: Cents;
  atRisk: boolean;
  previousSameDay: Cents;
  average3: Cents;
};

export function budgetStatus(
  budgets: BudgetRow[],
  rows: LedgerRow[],
  categories: Map<string, CategoryRow>,
  month: Day,
  today: Day,
): BudgetStatus[] {
  const leafBudget = (categoryId: string | null) => Boolean(categoryId && categories.get(categoryId)?.parentId);
  const roots = spendByCategory(rows, categories, month);
  const leaves = spendByCategory(rows, categories, month, undefined, "leaf");
  const { year, month: m } = parts(month);
  const length = daysInMonth(year, m);
  const elapsed = today < month ? 0 : today >= addMonths(month, 1) ? length : diffDays(month, today) + 1;
  const prevMonth = addMonths(month, -1);
  const prevUntil = addDays(prevMonth, Math.max(0, elapsed - 1));
  const previous = { root: spendByCategory(rows, categories, prevMonth, prevUntil), leaf: spendByCategory(rows, categories, prevMonth, prevUntil, "leaf") };
  const history = [1, 2, 3].map((n) => ({
    root: spendByCategory(rows, categories, addMonths(month, -n)),
    leaf: spendByCategory(rows, categories, addMonths(month, -n), undefined, "leaf"),
  }));
  const pick = (maps: { root: Map<string | null, CategorySpend>; leaf: Map<string | null, CategorySpend> }, categoryId: string | null) =>
    leafBudget(categoryId) ? maps.leaf : maps.root;

  const totalOf = (map: Map<string | null, CategorySpend>, categoryId: string | null) => {
    if (categoryId !== null) {
      const entry = map.get(categoryId);
      return entry ? entry.spent + entry.pending : 0n;
    }
    return sum([...map.values()].map((entry) => entry.spent + entry.pending));
  };

  return budgets.map((budget) => {
    const planned = cents(budget.amount);
    const current = leafBudget(budget.categoryId) ? leaves : roots;
    const entry =
      budget.categoryId === null
        ? [...current.values()].reduce((acc, e) => ({ spent: acc.spent + e.spent, pending: acc.pending + e.pending }), { spent: 0n, pending: 0n })
        : current.get(budget.categoryId) ?? { spent: 0n, pending: 0n };
    let carried = 0n;
    if (budget.rollover) {
      const last = totalOf(pick(history[0]!, budget.categoryId), budget.categoryId);
      if (planned > last) carried = planned - last;
    }
    const limit = planned + carried;
    const used = entry.spent + entry.pending;
    const forecast = elapsed > 0 ? divRound(entry.spent * BigInt(length), BigInt(elapsed)) + entry.pending : entry.pending;
    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      planned,
      carried,
      spent: entry.spent,
      pending: entry.pending,
      remaining: limit - used,
      usedPercent: rate(used, limit),
      forecast,
      atRisk: used > limit || forecast > limit,
      previousSameDay: totalOf(pick(previous, budget.categoryId), budget.categoryId),
      average3: divRound(sum(history.map((maps) => totalOf(pick(maps, budget.categoryId), budget.categoryId))), 3n),
    };
  });
}

/** Average essential cost over the last `window` complete months. */
export function essentialCost(rows: LedgerRow[], categories: Map<string, CategoryRow>, today: Day, window: number): { average: Cents; months: Day[] } {
  const months = Array.from({ length: window }, (_, index) => addMonths(monthStart(today), -(index + 1)));
  const totals = months.map((month) => monthTotals(rows, categories, month).essential);
  const withData = totals.filter((value) => value > 0n);
  return {
    average: withData.length > 0 ? divRound(sum(withData), BigInt(withData.length)) : 0n,
    months,
  };
}

export function averageExpense(rows: LedgerRow[], categories: Map<string, CategoryRow>, today: Day, window: number): Cents {
  const totals = Array.from({ length: window }, (_, index) => monthTotals(rows, categories, addMonths(monthStart(today), -(index + 1))).expense);
  const withData = totals.filter((value) => value > 0n);
  return withData.length > 0 ? divRound(sum(withData), BigInt(withData.length)) : 0n;
}

export type Indicator = {
  key: string;
  value: string | null;
  percent: number | null;
  /** Why it was not computed, when it was not. */
  note: string | null;
};

export function indicators(input: {
  totals: MonthTotals;
  costOfLiving: Cents;
  essentialAverage: Cents;
  reserve: Cents;
  available: Cents;
  cashVariation: Cents;
  netWorth: Cents;
  netWorthStart: Cents | null;
}): Indicator[] {
  const { totals } = input;
  const result = totals.income - totals.expense;
  const money = (key: string, value: Cents, note: string | null = null): Indicator => ({ key, value: decimal(value), percent: null, note });
  const pct = (key: string, part: Cents, whole: Cents, why: string): Indicator => {
    const value = rate(part, whole);
    return { key, value: null, percent: value, note: value === null ? why : null };
  };
  const noIncome = "Sem receita recebida no mês: não há base para o percentual.";

  const coverage = input.essentialAverage > 0n ? Number(divRound(input.reserve * 100n, input.essentialAverage)) / 100 : null;
  const growth = input.netWorthStart === null ? null : input.netWorth - input.netWorthStart;

  return [
    money("available", input.available),
    money("income", totals.income),
    money("expense", totals.expense),
    money("result", result),
    money("cashVariation", input.cashVariation),
    pct("savingsRate", result, totals.income, noIncome),
    pct("investmentRate", totals.investedOut - totals.redeemed, totals.income, noIncome),
    money("costOfLiving", input.costOfLiving, input.costOfLiving === 0n ? "Sem despesas nos meses anteriores para tirar a média." : null),
    pct("debtCommitment", totals.debtService, totals.income, noIncome),
    pct("activeIncomeShare", totals.activeIncome, totals.income, noIncome),
    {
      key: "reserveCoverage",
      value: null,
      percent: coverage,
      note: coverage === null ? "Sem despesas essenciais registradas para medir a cobertura." : null,
    },
    pct("fixedShare", totals.fixed, totals.expense, "Sem despesas no mês."),
    money("netWorth", input.netWorth),
    growth === null
      ? { key: "netWorthGrowth", value: null, percent: null, note: "Sem patrimônio no início do período para comparar." }
      : { key: "netWorthGrowth", value: decimal(growth), percent: rate(growth, input.netWorthStart!), note: null },
    money("passiveIncome", totals.passiveIncome),
    pct("passiveCoverage", totals.passiveIncome, totals.expense, "Sem despesas no mês."),
  ];
}
