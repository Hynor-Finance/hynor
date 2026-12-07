"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { fetchBilling, openBillingPortal, startCheckout } from "@/lib/api/billing";
import { queryKeys } from "@/lib/query-keys";

export function useBilling() {
  return useQuery({ queryKey: queryKeys.billing, queryFn: fetchBilling, staleTime: 0 });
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
