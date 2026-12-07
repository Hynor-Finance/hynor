"use client";

import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { isApiError } from "@/lib/api/envelope";
import { ThemeSync } from "@/components/layout/ThemeSync";
import { useHydrateStores } from "@/stores/hydrate";
// Registers the install listener as early as possible (see the hook).
import "@/hooks/install-app";

/** Telas que existem justamente para quem não tem sessão. */
const ACCESS_PAGES = new Set(["/entrar", "/configurar", "/criar-conta", "/assinatura"]);

/**
 * Sessão expirada ou revogada em outro aparelho: qualquer leitura que volte
 * 401 manda para o login, guardando onde a pessoa estava. Só leituras —
 * um 401 de mutação é "senha errada", e a tela que pediu mostra o erro.
 */
function redirectOnUnauthorized(error: unknown) {
  if (!isApiError(error) || (error.status !== 401 && error.status !== 402)) return;
  if (typeof window === "undefined" || ACCESS_PAGES.has(window.location.pathname)) return;

  // Hynor Cloud sem assinatura ativa: a conta e os dados seguem lá, só o painel espera.
  if (error.status === 402) {
    // Full reload, like the 401 below: the page underneath was reading data.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/assinatura");
    return;
  }

  const next = window.location.pathname + window.location.search;
  // Full reload on purpose: besides the query cache, the zustand stores and
  // any open form may hold what the old session saw. Outside React, too —
  // there is no router here.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/entrar?next=${encodeURIComponent(next)}`);
}

function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: redirectOnUnauthorized }),
    defaultOptions: {
      queries: {
        /**
         * Cotações chegam por worker a cada 2 minutos na fase 2, com cache
         * Redis de 60s. Um minuto de `staleTime` alinha o cliente a esse ritmo
         * em vez de brigar com ele.
         */
        staleTime: 60_000,
        gcTime: 5 * 60_000,

        /**
         * Repetir um 4xx é desperdício: o pedido está errado e vai continuar
         * errado. Só 5xx e falha de rede merecem nova tentativa.
         */
        retry: (failureCount, error) => {
          if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
          return failureCount < 2;
        },
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
    },
  });
}

export function Providers({ children }: { children: React.ReactNode }) {
  /**
   * `useState` e não uma constante de módulo: no servidor, um client
   * compartilhado vazaria cache entre requisições de usuários diferentes.
   */
  const [queryClient] = useState(createQueryClient);

  /** Preferencias salvas no dispositivo: ordem do bento e modo privacidade. */
  useHydrateStores();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSync />
      {children}
    </QueryClientProvider>
  );
}
