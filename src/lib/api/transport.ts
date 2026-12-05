/**
 * Transporte: os módulos de recurso chamam `request("/portfolio")` e recebem
 * `T` já desembrulhado do envelope da API. `lib/api/http.ts` faz a chamada.
 *
 * Desde a etapa 8 não há mais mock: tudo o que o painel mostra vem da API ou
 * do repositório (`src/content/`). Conteúdo inventado não tem lugar num
 * painel que mostra o dinheiro de alguém.
 */

import { http } from "@/lib/api/http";

export function request<T>(path: string): Promise<T> {
  return http<T>(path);
}

/** Escrita. */
export function send<T>(path: string, body: unknown): Promise<T> {
  return http<T>(path, { method: "POST", body });
}

export function put<T>(path: string, body: unknown): Promise<T> {
  return http<T>(path, { method: "PUT", body });
}

export function remove<T>(path: string): Promise<T> {
  return http<T>(path, { method: "DELETE" });
}
