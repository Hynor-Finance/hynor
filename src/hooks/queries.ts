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
  fetchAnalysisPost,
  fetchAnalysisPosts,
  fetchAssetCatalog,
  fetchAssetProtection,
  fetchDividends,
  fetchHistory,
  fetchGlossary,
  fetchGuides,
  fetchMarketHighlights,
  fetchMarketSentiment,
  fetchPerformance,
  fetchPortfolio,
  fetchProfile,
  fetchRecentActivity,
  fetchRecommendedPortfolios,
  fetchReports,
  fetchTradingActivity,
  fetchWallet,
} from "@/lib/api/resources";
import { queryKeys } from "@/lib/query-keys";
import type {
  ActivityEntry,
  AnalysisPost,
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
  NewWalletEntry,
  Profile,
  RecommendedPortfolio,
  ReportFile,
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

export function useHistory(): UseQueryResult<HistorySummary> {
  return useQuery({
    queryKey: queryKeys.history,
    queryFn: fetchHistory,
  });
}

/** Proventos fecham no mês: revalidar de minuto em minuto não muda nada. */
export function useDividends(): UseQueryResult<DividendsReport> {
  return useQuery({
    queryKey: queryKeys.dividends,
    queryFn: fetchDividends,
    staleTime: 60 * 60_000,
  });
}

export function useReports(): UseQueryResult<ReportFile[]> {
  return useQuery({
    queryKey: queryKeys.reports,
    queryFn: fetchReports,
    staleTime: 60 * 60_000,
  });
}

/** Biblioteca e glossario mudam por edicao, nao por minuto. */
export function useGuides(): UseQueryResult<Guide[]> {
  return useQuery({
    queryKey: queryKeys.learning.guides,
    queryFn: fetchGuides,
    staleTime: 60 * 60_000,
  });
}

export function useGlossary(): UseQueryResult<GlossaryTerm[]> {
  return useQuery({
    queryKey: queryKeys.learning.glossary,
    queryFn: fetchGlossary,
    staleTime: 60 * 60_000,
  });
}

/** Conteúdo editorial: muda quando a equipe publica, não de minuto em minuto. */
export function useAnalysisPosts(): UseQueryResult<AnalysisPost[]> {
  return useQuery({
    queryKey: queryKeys.analyses.all,
    queryFn: fetchAnalysisPosts,
    staleTime: 15 * 60_000,
  });
}

export function useAnalysisPost(slug: string): UseQueryResult<AnalysisPost> {
  return useQuery({
    queryKey: queryKeys.analyses.post(slug),
    queryFn: () => fetchAnalysisPost(slug),
    staleTime: 15 * 60_000,
  });
}

export function useRecommendedPortfolios(): UseQueryResult<RecommendedPortfolio[]> {
  return useQuery({
    queryKey: queryKeys.portfolios.recommended,
    queryFn: fetchRecommendedPortfolios,
    staleTime: 60 * 60_000,
  });
}

export function useProfile(): UseQueryResult<Profile> {
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    // Dados de conta mudam por ação do usuário, não sozinhos.
    staleTime: Infinity,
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
