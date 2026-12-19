"use client";

import { useBilling } from "@/hooks/billing";
import type { Module } from "@/types/domain";

/**
 * Produtos que a conta pode abrir: os do plano, enquanto a assinatura vale.
 * `undefined` enquanto carrega.
 */
export function useModules(): Module[] | undefined {
  const billing = useBilling();
  if (!billing.data) return undefined;
  return billing.data.modules;
}
