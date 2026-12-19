/**
 * Funções de busca por recurso: a fronteira que os hooks enxergam. Uma linha
 * cada, sobre `request`/`send`/`put`/`remove` de `transport.ts`.
 */

import { put, remove, request, send } from "@/lib/api/transport";
import type {
  Agenda,
  AuditEvent,
  Conferencia,
  MarginResult,
  MarginScenario,
  BankAccount,
  Budgets,
  Cashflow,
  Category,
  CreditCard,
  Debts,
  FinanceSettings,
  Goals,
  Horizon,
  ImportBatch,
  ImportCommit,
  ImportPreview,
  ImportResult,
  NewBankAccount,
  NewCategory,
  NewCreditCard,
  NewDebt,
  NewGoal,
  NewRecurrence,
  NewTransaction,
  Overview,
  Prepayment,
  Profile,
  Recurrence,
  RecurrenceSuggestion,
  Reports,
  Rule,
  SimulationAdjustment,
  Transaction,
  TransactionFilter,
} from "@/types/finance";

const F = "/finance";

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()}` : "";
}

export const fetchProfile = () => request<Profile>("/profile");
export const fetchOverview = () => request<Overview>(`${F}/overview`);

export const fetchAccounts = () => request<BankAccount[]>(`${F}/accounts`);
export const createAccount = (body: NewBankAccount) => send<BankAccount>(`${F}/accounts`, body);
export const updateAccount = (id: string, body: Partial<NewBankAccount> & { archived?: boolean }) => put<BankAccount>(`${F}/accounts/${id}`, body);
export const deleteAccount = (id: string) => remove<{ ok: true }>(`${F}/accounts/${id}`);
export const reconcileAccount = (id: string, body: { reported: string; date: string; reason: string }) =>
  send<{ calculated: string; reported: string; adjustment: string }>(`${F}/accounts/${id}/reconcile`, body);

export const fetchCards = () => request<CreditCard[]>(`${F}/cards`);
export const createCard = (body: NewCreditCard) => send<CreditCard>(`${F}/cards`, body);
export const updateCard = (id: string, body: Partial<NewCreditCard> & { archived?: boolean }) => put<CreditCard>(`${F}/cards/${id}`, body);
export const payInvoice = (id: string, body: { month: string; amount: string; accountId: string; date: string }) => send<Transaction>(`${F}/cards/${id}/pay`, body);

export const fetchCategories = () => request<Category[]>(`${F}/categories`);
export const createCategory = (body: NewCategory) => send<Category>(`${F}/categories`, body);
export const updateCategory = (id: string, body: Partial<NewCategory> & { archived?: boolean }) => put<Category>(`${F}/categories/${id}`, body);
export const fetchRules = () => request<Rule[]>(`${F}/rules`);
export const createRule = (body: { pattern: string; categoryId: string; apply: boolean }) => send<Rule & { applied: number }>(`${F}/rules`, body);
export const deleteRule = (id: string) => remove<{ ok: true }>(`${F}/rules/${id}`);

export const fetchTransactions = (filter: TransactionFilter) => request<Transaction[]>(`${F}/transactions${qs(filter)}`);
export const exportTransactions = (filter: TransactionFilter) => request<{ fileName: string; content: string }>(`${F}/transactions/export${qs(filter)}`);
export const createTransaction = (body: NewTransaction) => send<Transaction[]>(`${F}/transactions`, body);
export const updateTransaction = (id: string, body: Partial<NewTransaction>, all = false) => put<Transaction>(`${F}/transactions/${id}${all ? "?all=1" : ""}`, body);
export const deleteTransaction = (id: string, all = false) => remove<{ ok: true }>(`${F}/transactions/${id}${all ? "?all=1" : ""}`);
export const bulkTransactions = (body: { ids: string[]; categoryId?: string | null; status?: "paid"; remove?: boolean }) =>
  send<{ ok: true; count: number }>(`${F}/transactions/bulk`, body);

export const previewImport = (body: { accountId: string; fileName: string; content: string; encoding: "text" | "base64" }) => send<ImportPreview>(`${F}/imports/preview`, body);
export const commitImport = (body: ImportCommit) => send<ImportResult>(`${F}/imports`, body);
export const fetchImportTemplate = () => request<{ fileName: string; content: string }>(`${F}/imports/template`);
export const fetchImports = () => request<ImportBatch[]>(`${F}/imports`);
export const undoImport = (id: string) => remove<{ ok: true }>(`${F}/imports/${id}`);

export const fetchRecurrences = () => request<Recurrence[]>(`${F}/recurrences`);
export const fetchSuggestions = () => request<RecurrenceSuggestion[]>(`${F}/recurrences/suggestions`);
export const createRecurrence = (body: NewRecurrence) => send<Recurrence>(`${F}/recurrences`, body);
export const updateRecurrence = (id: string, body: Partial<NewRecurrence> & { from?: string }) => put<Recurrence>(`${F}/recurrences/${id}`, body);
export const cancelRecurrence = (id: string) => send<{ ok: true }>(`${F}/recurrences/${id}/cancel`, {});
export const realizeRecurrence = (id: string, body: { occurrence: string; amount?: string; date?: string; status?: "paid" | "pending" }) =>
  send<Transaction[]>(`${F}/recurrences/${id}/realize`, body);

export const fetchAgenda = (from: string, to: string) => request<Agenda>(`${F}/agenda${qs({ from, to })}`);
export const fetchConferencia = () => request<Conferencia>(`${F}/conferencia`);
export const simulateMargin = (scenario: MarginScenario) => send<MarginResult>(`${F}/margin/scenario`, scenario);
export const decideIssue = (id: string, action: "resolve" | "dismiss" | "defer", body: { note?: string; until?: string } = {}) =>
  send<unknown>(`/conference/issues/${id}/${action}`, body);
export const acceptIssue = (id: string, transactionId?: string) => send<unknown>(`${F}/conferencia/issues/${id}/accept`, { transactionId: transactionId ?? null });
export const undoLink = (id: string) => send<unknown>(`/conference/links/${id}/undo`, {});
export const fetchAudit = () => request<AuditEvent[]>(`/conference/audit?module=financas`);
export const fetchCashflow = (horizon: Horizon, income: boolean) => request<Cashflow>(`${F}/cashflow${qs({ horizon, income: income ? 1 : 0 })}`);
export const simulateCashflow = (body: { horizon: Horizon; includeIncome: boolean; adjustments: SimulationAdjustment[] }) =>
  send<Cashflow>(`${F}/cashflow/simulate`, body);

export const fetchBudgets = (month: string) => request<Budgets>(`${F}/budgets${qs({ month })}`);
export const saveBudget = (body: { categoryId: string | null; amount: string; rollover: boolean }) => send<unknown>(`${F}/budgets`, body);
export const moveBudget = (body: { fromId: string; toId: string; amount: string }) => send<{ ok: true }>(`${F}/budgets/move`, body);
export const deleteBudget = (id: string) => remove<{ ok: true }>(`${F}/budgets/${id}`);

export const fetchGoals = () => request<Goals>(`${F}/goals`);
export const createGoal = (body: NewGoal) => send<unknown>(`${F}/goals`, body);
export const updateGoal = (id: string, body: Partial<NewGoal> & { paused?: boolean; completed?: boolean }) => put<unknown>(`${F}/goals/${id}`, body);
export const deleteGoal = (id: string) => remove<{ ok: true }>(`${F}/goals/${id}`);
export const contributeGoal = (id: string, body: { date: string; amount: string; negative: boolean; note?: string | null }) =>
  send<unknown>(`${F}/goals/${id}/contributions`, body);

export const fetchDebts = () => request<Debts>(`${F}/debts`);
export const createDebt = (body: NewDebt) => send<unknown>(`${F}/debts`, body);
export const updateDebt = (id: string, body: Partial<NewDebt> & { closed?: boolean }) => put<unknown>(`${F}/debts/${id}`, body);
export const deleteDebt = (id: string) => remove<{ ok: true }>(`${F}/debts/${id}`);
export const simulateDebt = (id: string, extra: string) => request<Prepayment>(`${F}/debts/${id}/simulate${qs({ extra })}`);

export const fetchReports = (month: string) => request<Reports>(`${F}/reports${qs({ month })}`);
export const fetchSettings = () => request<FinanceSettings>(`${F}/settings`);
export const saveSettings = (body: FinanceSettings) => put<FinanceSettings>(`${F}/settings`, body);
export const fetchBackup = () => request<unknown>(`${F}/backup`);
