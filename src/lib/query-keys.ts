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
    guides: ["learning", "guides"] as const,
    glossary: ["learning", "glossary"] as const,
  },

  analyses: {
    all: ["analyses"] as const,
    post: (slug: string) => ["analyses", slug] as const,
  },

  portfolios: {
    recommended: ["portfolios", "recommended"] as const,
  },

  profile: ["profile"] as const,

  auth: {
    status: ["auth", "status"] as const,
    account: ["auth", "account"] as const,
  },

  protection: ["protection"] as const,

  tradingActivity: ["trading-activity"] as const,

  market: {
    highlights: ["market", "highlights"] as const,
    status: ["market", "status"] as const,
    search: (query: string, scope = "") => ["market", "search", query, scope] as const,
    price: (symbol: string, assetClass: string, date: string) => ["market", "price", symbol, assetClass, date] as const,
    fund: (cnpj: string) => ["market", "fund", cnpj] as const,
  },

  activity: {
    all: ["activity"] as const,
    recent: (limit: number) => ["activity", "recent", limit] as const,
  },
} as const;
