"use client";

/**
 * Toda a superficie de dados do dashboard, num arquivo so.
 *
 * Nenhum componente chama `fetch` nem importa conteudo diretamente — so estes
 * hooks. A origem (API ou `src/content/`) muda sem tocar em nenhum widget.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import {
  addApplication,
  depositCash,
  fetchGoalProgress,
  fetchBackup,
  fetchPlan,
  restoreBackup,
  fetchIncomeTax,
  fetchTreasuryTax,
  saveGoals,
  openCashAccount,
  previewRedemption,
  redeemApplication,
  addWalletEntry,
  commitImport,
  deleteWalletEntry,
  fetchImports,
  previewImport,
  undoImport,
  fetchAssetCatalog,
  fetchBenchmarks,
  fetchMarketStatus,
  fetchPriceOn,
  fetchFund,
  searchTickers,
  refreshMarket,
  fetchDividends,
  fetchHistory,
  fetchGlossary,
  fetchMarketHighlights,
  fetchMarketSentiment,
  fetchPerformance,
  fetchPortfolio,
  fetchProfile,
  fetchRecentActivity,
  fetchRecommendedPortfolios,
  fetchTradingActivity,
  fetchWallet,
  fetchInvestConferencia,
  fetchVinculo,
  fetchReports,
  fetchReport,
  fetchAuthorizations,
  askAssistant,
} from "@/lib/api/resources";
import { queryKeys as financeKeys } from "@/lib/finance-query-keys";
import { queryKeys } from "@/lib/query-keys";
import type {
  InvestConferencia,
  Vinculo,
  Authorization,
  MonthlyReport,
  ReportOverview,
  BackupFile,
  RestoreResult,
  IncomeTaxReport,
  ActivityEntry,
  AssetOption,
  GlossaryTerm,
  BenchmarkComparison,
  BenchmarkPeriod,
  MarketStatus,
  AssetClass,
  PriceOnDate,
  FundLookup,
  TickerSuggestion,
  MarketHighlight,
  MarketSentiment,
  PerformanceRange,
  PerformanceSeries,
  Portfolio,
  TradingActivity,
  DividendsReport,
  HistorySummary,
  ImportBatch,
  ImportPreview,
  ImportRequest,
  ImportResult,
  NewApplication,
  NewCashAccount,
  GoalProgress,
  InvestorGoals,
  InvestorPlan,
  NewWalletEntry,
  Profile,
  RedemptionPreview,
  RedemptionRequest,
  RecommendedPortfolio,
  Wallet,
  WalletEntry,
} from "@/types/domain";

import {
  fetchTerminalAsset,
  fetchTerminalCalendar,
  fetchTerminalChart,
  fetchTerminalMovers,
  fetchTerminalRates,
  fetchTerminalScreener,
  fetchTerminalSectors,
  fetchWatchlist,
  saveWatchlist,
  fetchTerminalAssets,
  fetchTerminalPerformance,
} from "@/lib/api/resources";
import type {
  MoverList,
  TerminalAsset,
  TerminalChart,
  TerminalClass,
  EconomicEvent,
  TerminalMovers,
  TerminalRange,
  TerminalRate,
  TerminalScreenerRow,
  TerminalSector,
  TerminalUniverse,
  WatchItem,
  Watchlist,
  TerminalAssetRow,
  TerminalPerformance,
} from "@/types/domain";

/**
 * Leituras que mudam com a cotação. A API sincroniza as fontes a cada dois
 * minutos no pregão; sem um intervalo aqui o cliente só buscaria de novo ao
 * voltar o foco para a aba, e um painel aberto ficaria parado no preço de
 * quando foi aberto.
 */
const LIVE = { refetchInterval: 60_000 } as const;

/** `null` com as cotações desligadas ou nenhuma fonte respondendo. */
export function useMarketSentiment(): UseQueryResult<MarketSentiment | null> {
  return useQuery({
    queryKey: queryKeys.sentiment,
    queryFn: fetchMarketSentiment,
    refetchInterval: 5 * 60_000,
  });
}

export function usePerformance(range: PerformanceRange): UseQueryResult<PerformanceSeries> {
  return useQuery({
    queryKey: queryKeys.performance.range(range),
    queryFn: () => fetchPerformance(range),
    ...LIVE,
    /**
     * Mantém a série anterior visível enquanto a nova carrega. Sem isso, cada
     * troca de período pisca para o skeleton e o gráfico "salta".
     */
    placeholderData: (previous) => previous,
  });
}

/** A carteira contra CDI e Ibovespa no período. */
export function useBenchmarks(period: BenchmarkPeriod): UseQueryResult<BenchmarkComparison> {
  return useQuery({
    queryKey: queryKeys.benchmarks.period(period),
    queryFn: () => fetchBenchmarks(period),
    ...LIVE,
    placeholderData: (previous) => previous,
  });
}

/**
 * Busca de ticker para o formulário. Só a partir de duas letras; o texto já
 * chega com debounce de quem chama.
 */
export function useTickerSearch(query: string, assetClass?: "treasury"): UseQueryResult<TickerSuggestion[]> {
  const text = query.trim();
  return useQuery({
    queryKey: queryKeys.market.search(text.toUpperCase(), assetClass),
    queryFn: () => searchTickers(text, assetClass),
    // Títulos do Tesouro: uma palavra basta ("selic"), e o ano sozinho também.
    enabled: text.length >= 2,
    staleTime: 10 * 60_000,
    placeholderData: (previous) => previous,
  });
}

/** Fechamento do ativo na data — sugestão de preço. `enabled` controla quando vale perguntar. */
/** Nome do fundo pelo CNPJ, do cadastro da CVM. Muda pouco: um dia de cache. */
export function useFundLookup(cnpj: string, enabled: boolean): UseQueryResult<FundLookup> {
  return useQuery({
    queryKey: queryKeys.market.fund(cnpj),
    queryFn: () => fetchFund(cnpj),
    enabled: enabled && cnpj.replace(/\D/g, "").length === 14,
    staleTime: 24 * 60 * 60_000,
    retry: false,
  });
}

export function usePriceOn(
  symbol: string,
  assetClass: AssetClass,
  date: string,
  enabled: boolean,
): UseQueryResult<PriceOnDate> {
  return useQuery({
    queryKey: queryKeys.market.price(symbol, assetClass, date),
    queryFn: () => fetchPriceOn(symbol, assetClass, date),
    enabled: enabled && symbol !== "" && /^\d{4}-\d{2}-\d{2}$/.test(date),
    staleTime: 10 * 60_000,
    retry: false,
  });
}

export function useMarketStatus(): UseQueryResult<MarketStatus> {
  return useQuery({ queryKey: queryKeys.market.status, queryFn: fetchMarketStatus, ...LIVE });
}

/**
 * Pede uma sincronização agora. A API responde na hora e busca em segundo
 * plano, então as leituras são invalidadas um pouco depois — tempo de as
 * fontes responderem.
 */
export function useRefreshMarket(): UseMutationResult<{ status: "scheduled" }, Error, void> {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: refreshMarket,
    onSuccess: () => {
      setTimeout(() => void invalidate(), 8_000);
    },
  });
}

export function usePortfolio(): UseQueryResult<Portfolio> {
  return useQuery({
    queryKey: queryKeys.portfolio.all,
    queryFn: fetchPortfolio,
    ...LIVE,
  });
}

export function useWallet(): UseQueryResult<Wallet> {
  return useQuery({
    queryKey: queryKeys.wallet,
    queryFn: fetchWallet,
    ...LIVE,
  });
}

/** Ativos já lançados, com a quantidade de hoje — sugestões do formulário. */
export function useAssetCatalog(): UseQueryResult<AssetOption[]> {
  return useQuery({
    queryKey: queryKeys.assetCatalog,
    queryFn: fetchAssetCatalog,
  });
}

/**
 * Tudo o que sai dos lançamentos. Um lançamento novo, excluído ou importado
 * muda posição, preço médio, histórico, heatmap e últimas atividades de uma
 * vez — invalidar só a carteira deixaria o resto mostrando o passado.
 */
function useInvalidateLedger() {
  const client = useQueryClient();
  return () =>
    Promise.all(
      [
        queryKeys.wallet, // prefixo: inclui catálogo e importações
        queryKeys.portfolio.all,
        queryKeys.history,
        queryKeys.tradingActivity,
        queryKeys.activity.all,
        // Lançamento novo muda a série de valor e o retorno contra os índices.
        queryKeys.performance.all,
        queryKeys.benchmarks.all,
        queryKeys.market.status,
        queryKeys.conferencia,
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
}

/**
 * Registra um lançamento e invalida a carteira.
 *
 * A carteira **não é atualizada à mão** com o resultado: quantidade, preço
 * médio e participação são recalculados na origem a partir de todos os
 * lançamentos, e reproduzir essa conta no cliente seria manter duas verdades.
 */
export function useAddWalletEntry(): UseMutationResult<WalletEntry, Error, NewWalletEntry> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: addWalletEntry, onSuccess: invalidate });
}

export function useAddApplication(): UseMutationResult<WalletEntry, Error, NewApplication> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: addApplication, onSuccess: invalidate });
}

/** IR que a venda de um título do Tesouro reteria, por compra, para o campo de custos. */
export function useTreasuryTax(
  input: { symbol: string; date: string; quantity: string | null; price: string | null },
  enabled: boolean,
): UseQueryResult<{ incomeTax: string }> {
  const { symbol, date, quantity, price } = input;
  return useQuery({
    queryKey: queryKeys.treasuryTax(symbol, date, quantity ?? "", price ?? ""),
    queryFn: () => fetchTreasuryTax({ symbol, date, quantity: quantity!, price: price! }),
    enabled: enabled && Boolean(quantity && price && /[1-9]/.test(quantity) && /[1-9]/.test(price)),
    retry: false,
  });
}

/** Metas gravadas na API: distribuição-alvo e as três metas do investidor. */
export function usePlan(enabled = true): UseQueryResult<InvestorPlan> {
  return useQuery({ queryKey: queryKeys.plan, queryFn: fetchPlan, enabled, staleTime: Infinity });
}

/** Apuração do ano: meses, DARFs e declaração. */
export function useIncomeTax(year: number): UseQueryResult<IncomeTaxReport> {
  return useQuery({
    queryKey: queryKeys.incomeTax(year),
    queryFn: () => fetchIncomeTax(year),
    placeholderData: (previous) => previous,
  });
}

export function useGoalProgress(): UseQueryResult<GoalProgress> {
  return useQuery({ queryKey: queryKeys.goalProgress, queryFn: fetchGoalProgress });
}

export function useSaveGoals(): UseMutationResult<InvestorPlan, Error, InvestorGoals> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveGoals,
    onSuccess: (plan) => {
      client.setQueryData(queryKeys.plan, plan);
      return client.invalidateQueries({ queryKey: queryKeys.goalProgress });
    },
  });
}

export function useOpenCashAccount(): UseMutationResult<WalletEntry, Error, NewCashAccount> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: openCashAccount, onSuccess: invalidate });
}

export function useDepositCash(): UseMutationResult<WalletEntry, Error, { assetId: string; date: string; amount: string }> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: ({ assetId, ...input }) => depositCash(assetId, input), onSuccess: invalidate });
}

/**
 * Quanto um resgate renderia: PU na curva, IR e líquido, calculados pela API
 * — a mesma conta que grava, então a prévia é exatamente o que entra.
 */
export function useRedemptionPreview(
  assetId: string | null,
  request: RedemptionRequest,
  enabled: boolean,
): UseQueryResult<RedemptionPreview> {
  return useQuery({
    queryKey: queryKeys.redemption(assetId ?? "", request.date, request.amount ?? "all"),
    queryFn: () => previewRedemption(assetId!, request),
    enabled: enabled && assetId !== null && /^\d{4}-\d{2}-\d{2}$/.test(request.date),
    retry: false,
    placeholderData: (previous) => previous,
  });
}

export function useRedeemApplication(): UseMutationResult<WalletEntry, Error, { assetId: string } & RedemptionRequest> {
  const invalidate = useInvalidateLedger();
  return useMutation({
    mutationFn: ({ assetId, ...request }) => redeemApplication(assetId, request),
    onSuccess: invalidate,
  });
}

export function useDeleteWalletEntry(): UseMutationResult<{ status: "deleted" }, Error, string> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: deleteWalletEntry, onSuccess: invalidate });
}

/** Lê o CSV e diz o que entraria. Não grava nada — por isso não invalida. */
export function usePreviewImport(): UseMutationResult<ImportPreview, Error, Omit<ImportRequest, "filename">> {
  return useMutation({ mutationFn: previewImport });
}

export function useCommitImport(): UseMutationResult<ImportResult, Error, ImportRequest> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: commitImport, onSuccess: invalidate });
}

export function useImports(): UseQueryResult<ImportBatch[]> {
  return useQuery({ queryKey: queryKeys.imports, queryFn: fetchImports });
}

export function useUndoImport(): UseMutationResult<{ status: "deleted" }, Error, string> {
  const invalidate = useInvalidateLedger();
  return useMutation({ mutationFn: undoImport, onSuccess: invalidate });
}

export function useHistory(): UseQueryResult<HistorySummary> {
  return useQuery({
    queryKey: queryKeys.history,
    queryFn: fetchHistory,
  });
}

/** Proventos fecham no mês: revalidar de minuto em minuto não muda nada. */
/**
 * Conferência de Investimentos. Roda a rotina no servidor; só uma mutação
 * (extrato, confirmação, decisão) ou um lançamento muda o resultado.
 */
export function useInvestConferencia(): UseQueryResult<InvestConferencia> {
  return useQuery({ queryKey: queryKeys.conferencia, queryFn: fetchInvestConferencia, staleTime: 5 * 60_000 });
}

/** Mutação da conferência: derruba conferência, proventos e plano juntos. */
export function useConferenciaMutation<TVariables, TResult>(fn: (variables: TVariables) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all(
        [queryKeys.conferencia, queryKeys.dividends, queryKeys.plan, queryKeys.vinculo, financeKeys.finance.all].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}

/** O vínculo só existe no plano Conjunto: sem os dois produtos, nem busca. */
export function useVinculo(enabled: boolean): UseQueryResult<Vinculo> {
  return useQuery({ queryKey: queryKeys.vinculo, queryFn: fetchVinculo, staleTime: 5 * 60_000, enabled });
}

/** Mutação do vínculo: mexe nos dois produtos, então derruba os dois caches. */
export function useVinculoMutation<TVariables, TResult>(fn: (variables: TVariables) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all(
        [queryKeys.vinculo, queryKeys.conferencia, financeKeys.finance.all].map((queryKey) => client.invalidateQueries({ queryKey })),
      ),
  });
}

export function useDividends(): UseQueryResult<DividendsReport> {
  return useQuery({
    queryKey: queryKeys.dividends,
    queryFn: fetchDividends,
    staleTime: 60 * 60_000,
  });
}

/**
 * Leituras sob demanda para exportacao. Usam as mesmas chaves das telas: se a
 * carteira ja esta em cache, baixar o arquivo nao refaz a busca.
 */
export function useExportSources() {
  const client = useQueryClient();
  return {
    history: () => client.fetchQuery({ queryKey: queryKeys.history, queryFn: fetchHistory }),
    wallet: () => client.fetchQuery({ queryKey: queryKeys.wallet, queryFn: fetchWallet }),
    dividends: () => client.fetchQuery({ queryKey: queryKeys.dividends, queryFn: fetchDividends }),
  };
}

/** Glossário: conteúdo do repositório, muda por versão. */
export function useGlossary(): UseQueryResult<GlossaryTerm[]> {
  return useQuery({
    queryKey: queryKeys.learning.glossary,
    queryFn: fetchGlossary,
    staleTime: Infinity,
  });
}

export function useRecommendedPortfolios(): UseQueryResult<RecommendedPortfolio[]> {
  return useQuery({
    queryKey: queryKeys.portfolios.recommended,
    queryFn: fetchRecommendedPortfolios,
    staleTime: Infinity,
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
    ...LIVE,
  });
}

export function useRecentActivity(limit = 4): UseQueryResult<ActivityEntry[]> {
  return useQuery({
    queryKey: queryKeys.activity.recent(limit),
    queryFn: () => fetchRecentActivity(limit),
  });
}

/** Baixa o backup da conta. Mutação, não consulta: é uma ação, e não deve ficar em cache. */
export function useDownloadBackup(): UseMutationResult<BackupFile, Error, void> {
  return useMutation({ mutationFn: () => fetchBackup() });
}

/**
 * Restaura um backup. Troca a carteira inteira: tudo o que o cache tem fica
 * velho, e quem chama recarrega a página para os stores lerem o que veio.
 */
export function useRestoreBackup(): UseMutationResult<RestoreResult, Error, { password: string; backup: unknown }> {
  return useMutation({ mutationFn: ({ password, backup }) => restoreBackup(password, backup) });
}

// ---------------------------------------------------------------------- terminal

/** O terminal fica aberto: atualiza a cada minuto, como o resto do que depende de cotação. */
export function useTerminalAsset(symbol: string, assetClass: TerminalClass): UseQueryResult<TerminalAsset | null> {
  return useQuery({
    queryKey: queryKeys.terminal.asset(symbol, assetClass),
    queryFn: () => fetchTerminalAsset(symbol, assetClass),
    ...LIVE,
  });
}

export function useTerminalChart(symbol: string, assetClass: TerminalClass, range: TerminalRange): UseQueryResult<TerminalChart | null> {
  return useQuery({
    queryKey: queryKeys.terminal.chart(symbol, assetClass, range),
    queryFn: () => fetchTerminalChart(symbol, assetClass, range),
    // Ao trocar de período, o gráfico anterior fica até o novo chegar: sem piscar o esqueleto.
    placeholderData: (previous) => previous,
    ...LIVE,
  });
}

export function useTerminalMovers(list: MoverList): UseQueryResult<TerminalMovers> {
  return useQuery({ queryKey: queryKeys.terminal.movers(list), queryFn: () => fetchTerminalMovers(list), ...LIVE });
}

export function useTerminalSectors(index: MoverList): UseQueryResult<TerminalSector[]> {
  return useQuery({ queryKey: queryKeys.terminal.sectors(index), queryFn: () => fetchTerminalSectors(index), ...LIVE });
}

export function useTerminalScreener(universe: TerminalUniverse): UseQueryResult<TerminalScreenerRow[]> {
  return useQuery({ queryKey: queryKeys.terminal.screener(universe), queryFn: () => fetchTerminalScreener(universe), ...LIVE });
}

/** Selic, CDI, IPCA e PTAX mudam no máximo uma vez por dia. */
export function useTerminalRates(): UseQueryResult<TerminalRate[]> {
  return useQuery({ queryKey: queryKeys.terminal.rates, queryFn: fetchTerminalRates, staleTime: 30 * 60_000 });
}

export function useTerminalCalendar(): UseQueryResult<EconomicEvent[]> {
  return useQuery({ queryKey: queryKeys.terminal.calendar, queryFn: fetchTerminalCalendar, staleTime: 60 * 60_000 });
}

export function useWatchlist(): UseQueryResult<Watchlist> {
  return useQuery({ queryKey: queryKeys.terminal.watchlist, queryFn: fetchWatchlist, ...LIVE });
}

export function useSaveWatchlist(): UseMutationResult<Watchlist, Error, WatchItem[]> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: saveWatchlist,
    onSuccess: (data) => client.setQueryData(queryKeys.terminal.watchlist, data),
  });
}

/** Todos os ativos de uma aba, com variações e minilinha. */
export function useTerminalAssets(universe: TerminalUniverse): UseQueryResult<TerminalAssetRow[]> {
  return useQuery({
    queryKey: queryKeys.terminal.assets(universe),
    queryFn: () => fetchTerminalAssets(universe),
    placeholderData: (previous) => previous,
    ...LIVE,
  });
}

/** Rentabilidade por período, ao lado do índice de referência. Muda pouco: fechamento diário. */
export function useTerminalPerformance(symbol: string, assetClass: TerminalClass): UseQueryResult<TerminalPerformance | null> {
  return useQuery({
    queryKey: queryKeys.terminal.performance(symbol, assetClass),
    queryFn: () => fetchTerminalPerformance(symbol, assetClass),
    staleTime: 10 * 60_000,
  });
}

/** Relatório do mês e do anterior; montar é caro, então vale por alguns minutos. */
export function useReports(): UseQueryResult<ReportOverview> {
  return useQuery({ queryKey: queryKeys.reports, queryFn: fetchReports, staleTime: 5 * 60_000 });
}

export function useReport(id: string | null): UseQueryResult<MonthlyReport> {
  return useQuery({ queryKey: queryKeys.report(id ?? ""), queryFn: () => fetchReport(id!), enabled: Boolean(id), staleTime: Infinity });
}

export function useAuthorizations(): UseQueryResult<Authorization[]> {
  return useQuery({ queryKey: queryKeys.authorizations, queryFn: fetchAuthorizations, staleTime: 5 * 60_000 });
}

/** Conceder ou revogar mexe no relatório (envio) e no vínculo. */
export function useAuthorizationMutation<TVariables, TResult>(fn: (variables: TVariables) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([queryKeys.authorizations, queryKeys.reports, queryKeys.vinculo].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

/** Pergunta ao assistente: não fica em cache, cada pergunta é uma chamada. */
export function useAskAssistant() {
  return useMutation({ mutationFn: askAssistant });
}
