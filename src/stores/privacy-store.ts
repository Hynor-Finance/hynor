"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const PRIVACY_STORAGE_KEY = "madsen:privacy:v1";

type PrivacyState = {
  enabled: boolean;
  toggle: () => void;
};

/**
 * Modo privacidade.
 *
 * Global e persistido: quem esconde os valores para abrir o dashboard num
 * cafe espera que continuem escondidos na proxima aba, nao que a tela volte a
 * exibir o patrimonio a cada navegacao.
 *
 * O efeito visual nao mora aqui — e uma regra CSS sobre `[data-sensitive]` em
 * `globals.css`, acionada pelo atributo `data-privacy` no elemento raiz. Um
 * unico ponto de escrita no DOM, em vez de cada widget consultar o store.
 */
export const usePrivacyStore = create<PrivacyState>()(
  persist(
    (set) => ({
      enabled: false,
      toggle: () => set((state) => ({ enabled: !state.enabled })),
    }),
    {
      name: PRIVACY_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // Ver a nota de hidratacao em `layout-store.ts`.
      skipHydration: true,
    },
  ),
);
