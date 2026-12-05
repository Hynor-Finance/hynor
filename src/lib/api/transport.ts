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
 *
 * A migração é por recurso: um caminho entra em `REMOTE` quando o endpoint
 * existe na API (`lib/api/http.ts` faz a chamada), e os hooks que o leem
 * seguem sem mudar.
 */

import { ApiError, problem, type Envelope } from "@/lib/api/envelope";
import { http } from "@/lib/api/http";
import {
  mockAnalysisPosts,
  mockAssetProtection,
  mockGlossary,
  mockGuides,
  mockRecommendedPortfolios,
} from "@/lib/api/mock";

/**
 * Latência artificial. Sem ela os skeletons nunca aparecem em
 * desenvolvimento e só descobrimos que estão quebrados em produção.
 */
const MIN_LATENCY_MS = 300;
const MAX_LATENCY_MS = 800;

type Handler = (params: URLSearchParams) => unknown;

const HANDLERS: Record<string, Handler> = {
  "/protection": () => mockAssetProtection(),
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
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Caminhos já servidos pela API real. A carteira inteira — posições,
 * lançamentos, histórico, atividade — saiu do mock na etapa 2; performance,
 * comparação com CDI/Ibovespa e estado das cotações, na etapa 3; proventos,
 * na etapa 4; destaques do mercado e sentimento, depois. Conteúdo segue no mock.
 */
const REMOTE = new Set([
  "/profile",
  "/portfolio",
  "/wallet",
  "/wallet/catalog",
  "/wallet/entries",
  "/history",
  "/activity/recent",
  "/trading-activity",
  "/wallet/imports",
  "/performance",
  "/benchmarks",
  "/market/status",
  "/market/search",
  "/market/price",
  "/market/fund",
  "/plan",
  "/plan/progress",
  "/market/highlights",
  "/market/sentiment",
  "/dividends",
  "/tax",
]);

/**
 * Escrita. Só existe na API real: lançamento de mentira não ensina nada a
 * ninguém sobre a carteira de verdade.
 */
export function send<T>(path: string, body: unknown): Promise<T> {
  return http<T>(path, { method: "POST", body });
}

export function put<T>(path: string, body: unknown): Promise<T> {
  return http<T>(path, { method: "PUT", body });
}

export function remove<T>(path: string): Promise<T> {
  return http<T>(path, { method: "DELETE" });
}

export async function request<T>(path: string): Promise<T> {
  if (REMOTE.has(new URL(path, "https://mock.hynor.local").pathname)) return http<T>(path);

  await sleep(MIN_LATENCY_MS + Math.random() * (MAX_LATENCY_MS - MIN_LATENCY_MS));

  // Base fictícia só para conseguir separar pathname de query string.
  const url = new URL(path, "https://mock.hynor.local");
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
