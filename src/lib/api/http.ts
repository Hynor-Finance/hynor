/**
 * Real HTTP to the API.
 *
 * Always same-origin `/api/...`: `src/proxy.ts` forwards it to the API
 * container. The browser never learns the API's address, and the session
 * cookie never crosses origins.
 */

import { ApiError, problem, type Envelope, type ProblemDetails } from "@/lib/api/envelope";

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === "object" && value !== null && "status" in value && "title" in value;
}

export async function http<T>(path: string, init: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? (init.body === undefined ? "GET" : "POST");
  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: method === "POST" || method === "PUT" ? { "content-type": "application/json" } : undefined,
      body: method === "POST" || method === "PUT" ? JSON.stringify(init.body ?? {}) : undefined,
    });
  } catch {
    throw new ApiError(
      problem(503, "Servidor indisponível", "Não foi possível falar com o servidor. Ele está ligado?", path),
    );
  }

  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON — a proxy error page, typically. Handled below by status.
  }

  if (!response.ok) {
    throw new ApiError(
      isProblem(body)
        ? body
        : problem(response.status, "Erro", "O servidor respondeu de um jeito inesperado. Tente de novo.", path),
    );
  }
  return (body as Envelope<T>).data;
}
