"use client";

/**
 * Toda a superfície de dados do dashboard, num arquivo só. Nenhum componente
 * chama `fetch` — só estes hooks.
 *
 * Dado de conta só muda por ação do usuário: `staleTime: Infinity`, e cada
 * mutação invalida o prefixo `finance` inteiro. Um lançamento mexe em saldo,
 * fatura, orçamento, projeção e relatório ao mesmo tempo; invalidar tudo é
 * mais simples e mais correto do que listar quem depende de quem.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";

import * as api from "@/lib/api/finance";
import { queryKeys } from "@/lib/finance-query-keys";
import type {
  Agenda,
  AuditEvent,
  Conferencia,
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
  Overview,
  Prepayment,
  Profile,
  Recurrence,
  RecurrenceSuggestion,
  Reports,
  Rule,
  Transaction,
  TransactionFilter,
} from "@/types/finance";

const ACCOUNT_DATA = { staleTime: Infinity } as const;

export function useProfile(): UseQueryResult<Profile> {
  return useQuery({ queryKey: queryKeys.profile, queryFn: api.fetchProfile, ...ACCOUNT_DATA });
}

export function useOverview(): UseQueryResult<Overview> {
  return useQuery({ queryKey: queryKeys.finance.overview, queryFn: api.fetchOverview, ...ACCOUNT_DATA });
}

/** A conferência: roda a rotina no servidor e devolve margem, cobertura, fila e fechamentos. */
export function useConferencia(): UseQueryResult<Conferencia> {
  return useQuery({ queryKey: queryKeys.finance.conferencia, queryFn: api.fetchConferencia, ...ACCOUNT_DATA });
}

export function useAudit(enabled: boolean): UseQueryResult<AuditEvent[]> {
  return useQuery({ queryKey: queryKeys.finance.audit, queryFn: api.fetchAudit, enabled, ...ACCOUNT_DATA });
}

/** Cenário da margem: não grava nada. Sem alteração, nem consulta. */
export function useMarginScenario(scenario: MarginScenario | null) {
  return useQuery({
    queryKey: ["finance", "margin-scenario", scenario] as const,
    queryFn: () => api.simulateMargin(scenario!),
    enabled: scenario !== null,
    placeholderData: keepPreviousData,
    ...ACCOUNT_DATA,
  });
}

export function useAccounts(): UseQueryResult<BankAccount[]> {
  return useQuery({ queryKey: queryKeys.finance.accounts, queryFn: api.fetchAccounts, ...ACCOUNT_DATA });
}

export function useCards(): UseQueryResult<CreditCard[]> {
  return useQuery({ queryKey: queryKeys.finance.cards, queryFn: api.fetchCards, ...ACCOUNT_DATA });
}

export function useCategories(): UseQueryResult<Category[]> {
  return useQuery({ queryKey: queryKeys.finance.categories, queryFn: api.fetchCategories, ...ACCOUNT_DATA });
}

export function useRules(): UseQueryResult<Rule[]> {
  return useQuery({ queryKey: queryKeys.finance.rules, queryFn: api.fetchRules, ...ACCOUNT_DATA });
}

export function useTransactions(filter: TransactionFilter): UseQueryResult<Transaction[]> {
  return useQuery({
    queryKey: queryKeys.finance.transactions(filter),
    queryFn: () => api.fetchTransactions(filter),
    placeholderData: keepPreviousData,
    ...ACCOUNT_DATA,
  });
}

export function useImports(): UseQueryResult<ImportBatch[]> {
  return useQuery({ queryKey: queryKeys.finance.imports, queryFn: api.fetchImports, ...ACCOUNT_DATA });
}

export function useRecurrences(): UseQueryResult<Recurrence[]> {
  return useQuery({ queryKey: queryKeys.finance.recurrences, queryFn: api.fetchRecurrences, ...ACCOUNT_DATA });
}

export function useSuggestions(): UseQueryResult<RecurrenceSuggestion[]> {
  return useQuery({ queryKey: queryKeys.finance.suggestions, queryFn: api.fetchSuggestions, ...ACCOUNT_DATA });
}

export function useAgenda(from: string, to: string): UseQueryResult<Agenda> {
  return useQuery({ queryKey: queryKeys.finance.agenda(from, to), queryFn: () => api.fetchAgenda(from, to), placeholderData: keepPreviousData, ...ACCOUNT_DATA });
}

export function useCashflow(horizon: Horizon, income: boolean): UseQueryResult<Cashflow> {
  return useQuery({
    queryKey: queryKeys.finance.cashflow(horizon, income),
    queryFn: () => api.fetchCashflow(horizon, income),
    placeholderData: keepPreviousData,
    ...ACCOUNT_DATA,
  });
}

export function useBudgets(month: string): UseQueryResult<Budgets> {
  return useQuery({ queryKey: queryKeys.finance.budgets(month), queryFn: () => api.fetchBudgets(month), placeholderData: keepPreviousData, ...ACCOUNT_DATA });
}

export function useGoals(): UseQueryResult<Goals> {
  return useQuery({ queryKey: queryKeys.finance.goals, queryFn: api.fetchGoals, ...ACCOUNT_DATA });
}

export function useDebts(): UseQueryResult<Debts> {
  return useQuery({ queryKey: queryKeys.finance.debts, queryFn: api.fetchDebts, ...ACCOUNT_DATA });
}

export function useDebtSimulation(id: string | null, extra: string): UseQueryResult<Prepayment> {
  return useQuery({
    queryKey: queryKeys.finance.debtSimulation(id ?? "", extra),
    queryFn: () => api.simulateDebt(id!, extra),
    enabled: Boolean(id),
    placeholderData: keepPreviousData,
    ...ACCOUNT_DATA,
  });
}

export function useReports(month: string): UseQueryResult<Reports> {
  return useQuery({ queryKey: queryKeys.finance.reports(month), queryFn: () => api.fetchReports(month), placeholderData: keepPreviousData, ...ACCOUNT_DATA });
}

export function useSettings(): UseQueryResult<FinanceSettings> {
  return useQuery({ queryKey: queryKeys.finance.settings, queryFn: api.fetchSettings, ...ACCOUNT_DATA });
}

/** Mutação que, ao dar certo, derruba todo o cache de finanças. */
export function useFinanceMutation<TVariables, TResult>(fn: (variables: TVariables) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // O vínculo com Investimentos lê os lançamentos do banco: cai junto.
    onSuccess: () => Promise.all([queryKeys.finance.all, ["vinculo"]].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

/** Simulação de fluxo: não grava nada, não invalida nada. */
export function useSimulation() {
  return useMutation({ mutationFn: api.simulateCashflow });
}

export function usePreviewImport() {
  return useMutation({ mutationFn: api.previewImport });
}

/** Modelo de planilha da plataforma. Mutação: é um download, não fica em cache. */
export function useImportTemplate() {
  return useMutation({ mutationFn: api.fetchImportTemplate });
}

export function useExportTransactions() {
  return useMutation({ mutationFn: api.exportTransactions });
}

/** Baixa o backup da conta. Mutação: é uma ação, não deve ficar em cache. */
export function useDownloadBackup() {
  return useMutation({ mutationFn: () => api.fetchBackup() });
}
