/**
 * Chaves centralizadas do TanStack Query.
 *
 * Tudo o que depende do razão (saldos, faturas, projeção, orçamentos,
 * relatórios) mora sob `finance`: qualquer lançamento invalida o prefixo
 * inteiro de uma vez, e nenhuma tela fica com número velho.
 */

import type { Horizon, TransactionFilter } from "@/types/finance";

export const queryKeys = {
  profile: ["profile"] as const,
  auth: {
    status: ["auth", "status"] as const,
    account: ["auth", "account"] as const,
  },
  billing: ["billing"] as const,
  finance: {
    all: ["finance"] as const,
    overview: ["finance", "overview"] as const,
    conferencia: ["finance", "conferencia"] as const,
    audit: ["finance", "audit"] as const,
    accounts: ["finance", "accounts"] as const,
    cards: ["finance", "cards"] as const,
    categories: ["finance", "categories"] as const,
    rules: ["finance", "rules"] as const,
    transactions: (filter: TransactionFilter) => ["finance", "transactions", filter] as const,
    imports: ["finance", "imports"] as const,
    recurrences: ["finance", "recurrences"] as const,
    suggestions: ["finance", "suggestions"] as const,
    agenda: (from: string, to: string) => ["finance", "agenda", from, to] as const,
    cashflow: (horizon: Horizon, income: boolean) => ["finance", "cashflow", horizon, income] as const,
    budgets: (month: string) => ["finance", "budgets", month] as const,
    goals: ["finance", "goals"] as const,
    debts: ["finance", "debts"] as const,
    debtSimulation: (id: string, extra: string) => ["finance", "debt-sim", id, extra] as const,
    reports: (month: string) => ["finance", "reports", month] as const,
    settings: ["finance", "settings"] as const,
  },
};
