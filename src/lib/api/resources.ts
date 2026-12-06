/**
 * Funcoes de busca por recurso.
 *
 * Sao a fronteira que os hooks enxergam. Continuam identicas na fase 2 — o que
 * muda e o `request` em `transport.ts`.
 */

import { GLOSSARY } from "@/content/glossary";
import { MODEL_PORTFOLIOS } from "@/content/model-portfolios";
import { put, remove, request, send } from "@/lib/api/transport";
import type {
  AssetClass,
  PriceOnDate,
  FundLookup,
  GoalProgress,
  InvestorGoals,
  InvestorPlan,
  TargetSliceInput,
  TickerSuggestion,
  BenchmarkComparison,
  BenchmarkPeriod,
  MarketStatus,
  ActivityEntry,
  AssetOption,
  GlossaryTerm,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  BackupFile,
  DashboardLayout,
  DividendsReport,
  RestoreResult,
  IncomeTaxReport,
  HistorySummary,
  ImportBatch,
  ImportPreview,
  ImportRequest,
  ImportResult,
  NewApplication,
  NewCashAccount,
  NewWalletEntry,
  Profile,
  RedemptionPreview,
  RedemptionRequest,
  RecommendedPortfolio,
  Wallet,
  WalletEntry,
} from "@/types/domain";

export function fetchMarketSentiment(): Promise<MarketSentiment | null> {
  return request<MarketSentiment | null>("/market/sentiment");
}

export function fetchPerformance(range: PerformanceRange): Promise<PerformanceSeries> {
  return request<PerformanceSeries>(`/performance?range=${range}`);
}

export function fetchBenchmarks(period: BenchmarkPeriod): Promise<BenchmarkComparison> {
  return request<BenchmarkComparison>(`/benchmarks?period=${period}`);
}

export function fetchMarketStatus(): Promise<MarketStatus> {
  return request<MarketStatus>("/market/status");
}

export function searchTickers(query: string, assetClass?: "treasury"): Promise<TickerSuggestion[]> {
  const scope = assetClass ? `&assetClass=${assetClass}` : "";
  return request<TickerSuggestion[]>(`/market/search?q=${encodeURIComponent(query)}${scope}`);
}

export function fetchFund(cnpj: string): Promise<FundLookup> {
  return request<FundLookup>(`/market/fund?${new URLSearchParams({ cnpj })}`);
}

export function fetchPriceOn(symbol: string, assetClass: AssetClass, date: string): Promise<PriceOnDate> {
  const params = new URLSearchParams({ symbol, assetClass, date });
  return request<PriceOnDate>(`/market/price?${params}`);
}

export function refreshMarket(): Promise<{ status: "scheduled" }> {
  return send<{ status: "scheduled" }>("/market/refresh", {});
}

export function fetchPortfolio(): Promise<Portfolio> {
  return request<Portfolio>("/portfolio");
}

export function fetchWallet(): Promise<Wallet> {
  return request<Wallet>("/wallet");
}

export function fetchAssetCatalog(): Promise<AssetOption[]> {
  return request<AssetOption[]>("/wallet/catalog");
}

export function addWalletEntry(entry: NewWalletEntry): Promise<WalletEntry> {
  return send<WalletEntry>("/wallet/entries", entry);
}

export function addApplication(input: NewApplication): Promise<WalletEntry> {
  return send<WalletEntry>("/wallet/fixed-income", input);
}

export function fetchTreasuryTax(input: { symbol: string; date: string; quantity: string; price: string }): Promise<{ incomeTax: string }> {
  return send<{ incomeTax: string }>("/wallet/treasury-tax", input);
}

export function fetchIncomeTax(year: number): Promise<IncomeTaxReport> {
  return request<IncomeTaxReport>(`/tax?year=${year}`);
}

export function fetchPlan(): Promise<InvestorPlan> {
  return request<InvestorPlan>("/plan");
}

export function saveLayout(layout: DashboardLayout): Promise<InvestorPlan> {
  return put<InvestorPlan>("/plan/layout", layout);
}

export function fetchBackup(): Promise<BackupFile> {
  return request<BackupFile>("/wallet/backup");
}

export function restoreBackup(password: string, backup: unknown): Promise<RestoreResult> {
  return send<RestoreResult>("/wallet/backup/restore", { password, backup });
}

export function saveTargets(targets: TargetSliceInput[]): Promise<InvestorPlan> {
  return put<InvestorPlan>("/plan/targets", { targets });
}

export function saveGoals(goals: InvestorGoals): Promise<InvestorPlan> {
  return put<InvestorPlan>("/plan/goals", goals);
}

export function fetchGoalProgress(): Promise<GoalProgress> {
  return request<GoalProgress>("/plan/progress");
}

export function openCashAccount(input: NewCashAccount): Promise<WalletEntry> {
  return send<WalletEntry>("/wallet/cash", input);
}

export function depositCash(assetId: string, input: { date: string; amount: string }): Promise<WalletEntry> {
  return send<WalletEntry>(`/wallet/cash/${encodeURIComponent(assetId)}/deposit`, input);
}

export function previewRedemption(assetId: string, input: RedemptionRequest): Promise<RedemptionPreview> {
  return send<RedemptionPreview>(`/wallet/fixed-income/${encodeURIComponent(assetId)}/redemption/preview`, input);
}

export function redeemApplication(assetId: string, input: RedemptionRequest): Promise<WalletEntry> {
  return send<WalletEntry>(`/wallet/fixed-income/${encodeURIComponent(assetId)}/redemption`, input);
}

export function deleteWalletEntry(id: string): Promise<{ status: "deleted" }> {
  return remove(`/wallet/entries/${encodeURIComponent(id)}`);
}

export function previewImport(input: Omit<ImportRequest, "filename">): Promise<ImportPreview> {
  return send<ImportPreview>("/wallet/import/preview", input);
}

export function commitImport(input: ImportRequest): Promise<ImportResult> {
  return send<ImportResult>("/wallet/import", input);
}

export function fetchImports(): Promise<ImportBatch[]> {
  return request<ImportBatch[]>("/wallet/imports");
}

export function undoImport(id: string): Promise<{ status: "deleted" }> {
  return remove(`/wallet/imports/${encodeURIComponent(id)}`);
}

export function fetchHistory(): Promise<HistorySummary> {
  return request<HistorySummary>("/history");
}

export function fetchDividends(): Promise<DividendsReport> {
  return request<DividendsReport>("/dividends");
}

/** Conteúdo do repositório, não da API: muda por commit, não por usuário. */
export function fetchGlossary(): Promise<GlossaryTerm[]> {
  return Promise.resolve([...GLOSSARY]);
}

export function fetchRecommendedPortfolios(): Promise<RecommendedPortfolio[]> {
  return Promise.resolve([...MODEL_PORTFOLIOS]);
}

export function fetchProfile(): Promise<Profile> {
  return request<Profile>("/profile");
}

export function fetchTradingActivity(): Promise<TradingActivity> {
  return request<TradingActivity>("/trading-activity");
}

export function fetchMarketHighlights(): Promise<MarketHighlight[]> {
  return request<MarketHighlight[]>("/market/highlights");
}

export function fetchRecentActivity(limit: number): Promise<ActivityEntry[]> {
  return request<ActivityEntry[]>(`/activity/recent?limit=${limit}`);
}
