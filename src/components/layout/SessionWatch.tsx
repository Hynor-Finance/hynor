"use client";

import { useAccount } from "@/hooks/auth";

/**
 * Confere a sessão em toda rota logada.
 *
 * O `proxy.ts` so ve se o cookie existe — nao se ainda vale. Esta leitura
 * pergunta a API; se a sessao expirou ou foi revogada, o 401 cai no handler
 * global de `providers.tsx`, que manda para o login.
 */
export function SessionWatch() {
  useAccount();
  return null;
}
