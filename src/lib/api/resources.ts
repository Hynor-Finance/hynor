/**
 * Funcoes de busca por recurso.
 *
 * Sao a fronteira que os hooks enxergam. Continuam identicas na fase 2 — o que
 * muda e o `request` em `transport.ts`.
 */

import { request, send } from "@/lib/api/transport";
import type {
  ActivityEntry,
  AnalysisTool,
  AssetOption,
  Guide,
  GlossaryTerm,
  AssetProtection,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  DividendsReport,
  HistorySummary,
  LearningTrack,
  NewWalletEntry,
  Profile,
  RecommendedPortfolio,
  ReportFile,
  Wallet,
  WalletEntry,
} from "@/types/domain";

export function fetchMarketSentiment(): Promise<MarketSentiment> {
  return request<MarketSentiment>("/sentiment");
}

export function fetchPerformance(range: PerformanceRange): Promise<PerformanceSeries> {
  return request<PerformanceSeries>(`/performance?range=${range}`);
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

export function fetchHistory(): Promise<HistorySummary> {
  return request<HistorySummary>("/history");
}

export function fetchDividends(): Promise<DividendsReport> {
  return request<DividendsReport>("/dividends");
}

export function fetchReports(): Promise<ReportFile[]> {
  return request<ReportFile[]>("/reports");
}

export function fetchLearningTracks(): Promise<LearningTrack[]> {
  return request<LearningTrack[]>("/learning/tracks");
}

export function fetchGuides(): Promise<Guide[]> {
  return request<Guide[]>("/learning/guides");
}

export function fetchGlossary(): Promise<GlossaryTerm[]> {
  return request<GlossaryTerm[]>("/learning/glossary");
}

export function fetchAnalysisTools(): Promise<AnalysisTool[]> {
  return request<AnalysisTool[]>("/analysis/tools");
}

export function fetchRecommendedPortfolios(): Promise<RecommendedPortfolio[]> {
  return request<RecommendedPortfolio[]>("/portfolios/recommended");
}

export function fetchProfile(): Promise<Profile> {
  return request<Profile>("/profile");
}

export function fetchAssetProtection(): Promise<AssetProtection> {
  return request<AssetProtection>("/protection");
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
