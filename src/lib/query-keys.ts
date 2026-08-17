import type { PerformanceRange } from "@/types/domain";

/**
 * Chaves centralizadas do TanStack Query.
 *
 * Ficam num arquivo so para que invalidacao seja possivel sem cacar strings
 * espalhadas: `queryClient.invalidateQueries({ queryKey: queryKeys.portfolio.all })`
 * derruba portfolio e alocacao de uma vez, porque a alocacao e prefixada por ele.
 */
export const queryKeys = {
  sentiment: ["sentiment"] as const,

  performance: {
    all: ["performance"] as const,
    range: (range: PerformanceRange) => ["performance", range] as const,
  },

  portfolio: {
    all: ["portfolio"] as const,
    allocation: ["portfolio", "allocation"] as const,
  },

  wallet: ["wallet"] as const,
  assetCatalog: ["wallet", "catalog"] as const,

  history: ["history"] as const,

  dividends: ["dividends"] as const,

  reports: ["reports"] as const,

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

  protection: ["protection"] as const,

  tradingActivity: ["trading-activity"] as const,

  market: {
    highlights: ["market", "highlights"] as const,
  },

  activity: {
    all: ["activity"] as const,
    recent: (limit: number) => ["activity", "recent", limit] as const,
  },
} as const;
