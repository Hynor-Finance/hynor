"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import { isApiError } from "@/lib/api/envelope";
import { useHydrateStores } from "@/stores/hydrate";

function createQueryClient() {
  return new QueryClient({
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

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
