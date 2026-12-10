"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { fetchBilling, openBillingPortal, startCheckout } from "@/lib/api/billing";
import { queryKeys } from "@/lib/query-keys";

/**
 * `untilAllowed`: consulta a cada 2 s até a assinatura liberar o painel —
 * a volta do pagamento chega antes do webhook que ativa a assinatura.
 */
export function useBilling({ untilAllowed = false }: { untilAllowed?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.billing,
    queryFn: fetchBilling,
    staleTime: 0,
    refetchInterval: (query) => {
      const data = query.state.data;
      return untilAllowed && !(data?.edition === "cloud" && data.allowed) ? 2000 : false;
    },
  });
}

/** Leva o navegador ao provedor de pagamento. */
export function useCheckout() {
  return useMutation({
    mutationFn: startCheckout,
    onSuccess: ({ url }) => window.location.assign(url),
  });
}

export function useBillingPortal() {
  return useMutation({
    mutationFn: openBillingPortal,
    onSuccess: ({ url }) => window.location.assign(url),
  });
}
