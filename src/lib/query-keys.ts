import type { BenchmarkPeriod, PerformanceRange } from "@/types/domain";

/**
 * Chaves centralizadas do TanStack Query.
 *
 * Ficam num arquivo so para que invalidacao seja possivel sem cacar strings
 * espalhadas: `queryClient.invalidateQueries({ queryKey: queryKeys.portfolio.all })`
 * derruba portfolio e alocacao de uma vez, porque a alocacao e prefixada por ele.
 */
export const queryKeys = {
  plan: ["plan"] as const,
  /** Conferência de Investimentos: proventos conferidos, metas e variação. */
  conferencia: ["conferencia"] as const,
  /** Vínculo Finanças ↔ Investimentos (F5). */
  vinculo: ["vinculo"] as const,
  /** Relatório mensal e autorizações (F6). */
  reports: ["reports"] as const,
  report: (id: string) => ["reports", id] as const,
  authorizations: ["authorizations"] as const,
  treasuryTax: (symbol: string, date: string, quantity: string, price: string) =>
    ["wallet", "treasury-tax", symbol, date, quantity, price] as const,
  /** Sob `wallet`: lançamento novo muda o progresso, e a invalidação da carteira já o alcança. */
  goalProgress: ["wallet", "goals"] as const,
  /** Sob `wallet`: um lançamento muda a apuração. */
  incomeTax: (year: number) => ["wallet", "tax", year] as const,
  sentiment: ["sentiment"] as const,

  performance: {
    all: ["performance"] as const,
    range: (range: PerformanceRange) => ["performance", range] as const,
  },

  benchmarks: {
    all: ["benchmarks"] as const,
    period: (period: BenchmarkPeriod) => ["benchmarks", period] as const,
  },

  portfolio: {
    all: ["portfolio"] as const,
    allocation: ["portfolio", "allocation"] as const,
  },

  wallet: ["wallet"] as const,
  assetCatalog: ["wallet", "catalog"] as const,
  imports: ["wallet", "imports"] as const,
  redemption: (assetId: string, date: string, amount: string) => ["wallet", "redemption", assetId, date, amount] as const,

  history: ["history"] as const,

  dividends: ["dividends"] as const,

  learning: {
    glossary: ["learning", "glossary"] as const,
  },

  portfolios: {
    recommended: ["portfolios", "recommended"] as const,
  },

  profile: ["profile"] as const,

  auth: {
    status: ["auth", "status"] as const,
    account: ["auth", "account"] as const,
  },

  billing: ["billing"] as const,

  tradingActivity: ["trading-activity"] as const,

  market: {
    highlights: ["market", "highlights"] as const,
    status: ["market", "status"] as const,
    search: (query: string, scope = "") => ["market", "search", query, scope] as const,
    price: (symbol: string, assetClass: string, date: string) => ["market", "price", symbol, assetClass, date] as const,
    fund: (cnpj: string) => ["market", "fund", cnpj] as const,
  },

  terminal: {
    asset: (symbol: string, assetClass: string) => ["terminal", "asset", assetClass, symbol] as const,
    chart: (symbol: string, assetClass: string, range: string) => ["terminal", "chart", assetClass, symbol, range] as const,
    movers: (list: string) => ["terminal", "movers", list] as const,
    sectors: (index: string) => ["terminal", "sectors", index] as const,
    screener: (universe: string) => ["terminal", "screener", universe] as const,
    rates: ["terminal", "rates"] as const,
    assets: (universe: string) => ["terminal", "assets", universe] as const,
    performance: (symbol: string, assetClass: string) => ["terminal", "performance", assetClass, symbol] as const,
    calendar: ["terminal", "calendar"] as const,
    watchlist: ["terminal", "watchlist"] as const,
  },

  activity: {
    all: ["activity"] as const,
    recent: (limit: number) => ["activity", "recent", limit] as const,
  },
} as const;
