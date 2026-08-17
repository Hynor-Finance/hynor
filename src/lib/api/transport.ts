/**
 * Transporte — **o único arquivo que a fase 2 substitui**.
 *
 * Os módulos de recurso chamam `request("/portfolio")` e recebem `T` já
 * desembrulhado. Trocar os mocks pela API real é reescrever só a função abaixo:
 *
 * ```ts
 * export async function request<T>(path: string): Promise<T> {
 *   const response = await fetch(`${API_BASE}${path}`, { credentials: "include" });
 *   const body = await response.json();
 *   if (!response.ok) throw new ApiError(body as ProblemDetails);
 *   return (body as Envelope<T>).data;
 * }
 * ```
 *
 * Por isso o mock também monta o envelope e o desembrulha: o formato que os
 * hooks veem hoje é exatamente o que verão depois.
 */

import { ApiError, problem, type Envelope } from "@/lib/api/envelope";
import {
  mockAddWalletEntry,
  mockAssetCatalog,
  mockAnalysisPosts,
  mockAssetProtection,
  mockDividends,
  mockHistory,
  mockGlossary,
  mockGuides,
  mockMarketHighlights,
  mockMarketSentiment,
  mockPerformance,
  mockPortfolio,
  mockProfile,
  mockRecentActivity,
  mockRecommendedPortfolios,
  mockReports,
  mockTradingActivity,
  mockWallet,
  mockWalletEntries,
} from "@/lib/api/mock";
import { PERFORMANCE_RANGES, type NewWalletEntry, type PerformanceRange } from "@/types/domain";

/**
 * Latência artificial. Sem ela os skeletons nunca aparecem em
 * desenvolvimento e só descobrimos que estão quebrados em produção.
 */
const MIN_LATENCY_MS = 300;
const MAX_LATENCY_MS = 800;

type Handler = (params: URLSearchParams) => unknown;

const HANDLERS: Record<string, Handler> = {
  "/sentiment": () => mockMarketSentiment(),
  "/portfolio": () => mockPortfolio(),
  "/protection": () => mockAssetProtection(),
  "/market/highlights": () => mockMarketHighlights(),
  "/trading-activity": () => mockTradingActivity(),
  "/wallet": () => mockWallet(),
  "/wallet/catalog": () => mockAssetCatalog(),
  "/wallet/entries": () => mockWalletEntries(),
  "/history": () => mockHistory(),
  "/dividends": () => mockDividends(),
  "/reports": () => mockReports(),
  "/learning/guides": () => mockGuides(),
  "/learning/glossary": () => mockGlossary(),
  "/analyses": () => mockAnalysisPosts(),

  "/analyses/post": (params) => {
    const slug = params.get("slug") ?? "";
    const post = mockAnalysisPosts().find((item) => item.slug === slug);

    if (!post) {
      throw new ApiError(
        problem(404, "Análise não encontrada", `Nenhuma análise com o slug "${slug}".`, "/analyses/post"),
      );
    }
    return post;
  },
  "/portfolios/recommended": () => mockRecommendedPortfolios(),
  "/profile": () => mockProfile(),

  "/performance": (params) => {
    const range = params.get("range") ?? "1m";
    if (!isPerformanceRange(range)) {
      throw new ApiError(
        problem(
          400,
          "Parâmetro inválido",
          `Período "${range}" não é reconhecido.`,
          "/performance",
        ),
      );
    }
    return mockPerformance(range);
  },

  "/activity/recent": (params) => {
    const limit = Number(params.get("limit") ?? 4);
    return mockRecentActivity(Number.isFinite(limit) ? limit : 4);
  },
};

function isPerformanceRange(value: string): value is PerformanceRange {
  return (PERFORMANCE_RANGES as readonly string[]).includes(value);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Handlers de escrita.
 *
 * Separados dos de leitura pelo mesmo motivo que `POST` nao e `GET`: um muda
 * estado. Na fase 2 esta tabela some junto com a de cima, e `send` vira um
 * `fetch` com `method: "POST"`.
 */
const MUTATIONS: Record<string, (body: unknown) => unknown> = {
  "/wallet/entries": (body) => mockAddWalletEntry(body as NewWalletEntry),
};

export async function send<T>(path: string, body: unknown): Promise<T> {
  await sleep(MIN_LATENCY_MS + Math.random() * (MAX_LATENCY_MS - MIN_LATENCY_MS));

  const url = new URL(path, "https://mock.madsencapital.local");
  const handler = MUTATIONS[url.pathname];

  if (!handler) {
    throw new ApiError(
      problem(404, "Recurso não encontrado", `Nenhum handler de escrita para ${url.pathname}.`, url.pathname),
    );
  }

  const envelope: Envelope<T> = {
    data: handler(body) as T,
    meta: {
      requestId: crypto.randomUUID(),
      generatedAt: new Date().toISOString(),
      source: "mock",
    },
  };

  return envelope.data;
}

export async function request<T>(path: string): Promise<T> {
  await sleep(MIN_LATENCY_MS + Math.random() * (MAX_LATENCY_MS - MIN_LATENCY_MS));

  // Base fictícia só para conseguir separar pathname de query string.
  const url = new URL(path, "https://mock.madsencapital.local");
  const handler = HANDLERS[url.pathname];

  if (!handler) {
    throw new ApiError(
      problem(404, "Recurso não encontrado", `Nenhum handler para ${url.pathname}.`, url.pathname),
    );
  }

  const envelope: Envelope<T> = {
    data: handler(url.searchParams) as T,
    meta: {
      requestId: crypto.randomUUID(),
      generatedAt: new Date().toISOString(),
      source: "mock",
    },
  };

  return envelope.data;
}
