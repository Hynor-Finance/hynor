"use client";

/**
 * Toda a superficie de dados do dashboard, num arquivo so.
 *
 * Nenhum componente importa mock ou `fetch` diretamente — so estes hooks. E o
 * que permite trocar o transporte na fase 2 sem tocar em nenhum widget.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import {
  addWalletEntry,
  fetchAssetCatalog,
  fetchAssetProtection,
  fetchMarketHighlights,
  fetchMarketSentiment,
  fetchPerformance,
  fetchPortfolio,
  fetchRecentActivity,
  fetchTradingActivity,
  fetchWallet,
} from "@/lib/api/resources";
import { queryKeys } from "@/lib/query-keys";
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

export function useMarketSentiment(): UseQueryResult<MarketSentiment> {
  return useQuery({
    queryKey: queryKeys.sentiment,
    queryFn: fetchMarketSentiment,
  });
}

export function usePerformance(range: PerformanceRange): UseQueryResult<PerformanceSeries> {
  return useQuery({
    queryKey: queryKeys.performance.range(range),
    queryFn: () => fetchPerformance(range),
    /**
     * Mantém a série anterior visível enquanto a nova carrega. Sem isso, cada
     * troca de período pisca para o skeleton e o gráfico "salta".
     */
    placeholderData: (previous) => previous,
  });
}

export function usePortfolio(): UseQueryResult<Portfolio> {
  return useQuery({
    queryKey: queryKeys.portfolio.all,
    queryFn: fetchPortfolio,
  });
}

export function useWallet(): UseQueryResult<Wallet> {
  return useQuery({
    queryKey: queryKeys.wallet,
    queryFn: fetchWallet,
  });
}

/** Catálogo de ativos lançáveis. Muda de mês em mês, não de minuto em minuto. */
export function useAssetCatalog(): UseQueryResult<AssetOption[]> {
  return useQuery({
    queryKey: queryKeys.assetCatalog,
    queryFn: fetchAssetCatalog,
    staleTime: 60 * 60_000,
  });
}

/**
 * Registra um lançamento e invalida a carteira.
 *
 * A carteira **não é atualizada à mão** com o resultado: quantidade, preço
 * médio e participação são recalculados na origem a partir de todos os
 * lançamentos, e reproduzir essa conta no cliente seria manter duas verdades.
 */
export function useAddWalletEntry(): UseMutationResult<WalletEntry, Error, NewWalletEntry> {
  const client = useQueryClient();

  return useMutation({
    mutationFn: addWalletEntry,
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.wallet }),
  });
}

export function useAssetProtection(): UseQueryResult<AssetProtection> {
  return useQuery({
    queryKey: queryKeys.protection,
    queryFn: fetchAssetProtection,
    // Status de proteção não muda sozinho; só por ação do usuário.
    staleTime: Infinity,
  });
}

export function useTradingActivity(): UseQueryResult<TradingActivity> {
  return useQuery({
    queryKey: queryKeys.tradingActivity,
    queryFn: fetchTradingActivity,
    // Sete meses de histórico consolidado: revalidar de minuto em minuto é inútil.
    staleTime: 15 * 60_000,
  });
}

export function useMarketHighlights(): UseQueryResult<MarketHighlight[]> {
  return useQuery({
    queryKey: queryKeys.market.highlights,
    queryFn: fetchMarketHighlights,
  });
}

export function useRecentActivity(limit = 4): UseQueryResult<ActivityEntry[]> {
  return useQuery({
    queryKey: queryKeys.activity.recent(limit),
    queryFn: () => fetchRecentActivity(limit),
  });
}
