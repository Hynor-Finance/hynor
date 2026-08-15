/**
 * Funcoes de busca por recurso.
 *
 * Sao a fronteira que os hooks enxergam. Continuam identicas na fase 2 — o que
 * muda e o `request` em `transport.ts`.
 */

import { request, send } from "@/lib/api/transport";
import type {
  ActivityEntry,
  AssetOption,
  AssetProtection,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  NewWalletEntry,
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
