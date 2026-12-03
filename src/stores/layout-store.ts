"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { Column } from "@/lib/bento-resize";
import { resolveOrder } from "@/lib/layout-order";

/** Versao na chave: mudanca de formato invalida o persistido em vez de corromper. */
export const LAYOUT_STORAGE_KEY = "madsen:layout:v1";

type LayoutState = {
  /** Ids na ordem, nunca coordenadas. Vazio = ainda nao personalizado. */
  order: string[];
  /**
   * **Unica funcao de escrita do layout.** Na fase 2 a sincronizacao com a
   * coluna `layout` em JSONB acontece aqui dentro — nenhum componente precisa
   * saber que a ordem passou a viajar pela rede.
   */
  setOrder: (order: string[]) => void;
  /**
   * Widgets tirados do painel. A posicao continua reservada na ordem: quem
   * volta, volta para o mesmo lugar.
   */
  hidden: string[];
  setHidden: (id: string, hidden: boolean) => void;
  /** Largura escolhida de cada coluna, em unidades do grid. Ausente = padrao. */
  spans: Partial<Record<Column, number>>;
  /** Altura escolhida de cada widget, em px — vira o peso flex dele. */
  heights: Record<string, number>;
  setSpans: (spans: Partial<Record<Column, number>>) => void;
  setHeights: (heights: Record<string, number>) => void;
  /** So os tamanhos voltam ao padrao; ordem e widgets ocultos ficam. */
  resetSizes: () => void;
  /**
   * Widget em edicao — o do lapis clicado. So ele balanca e mostra a alca.
   * `null` fora do modo. Nao persiste.
   */
  editing: string | null;
  setEditing: (id: string | null) => void;
  /** Ordem, tamanhos e todos os widgets de volta. */
  reset: () => void;
};

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      order: [],
      setOrder: (order) => set({ order }),
      hidden: [],
      setHidden: (id, hidden) =>
        set((state) => ({
          hidden: hidden
            ? [...state.hidden.filter((item) => item !== id), id]
            : state.hidden.filter((item) => item !== id),
        })),
      spans: {},
      heights: {},
      setSpans: (spans) => set((state) => ({ spans: { ...state.spans, ...spans } })),
      setHeights: (heights) => set((state) => ({ heights: { ...state.heights, ...heights } })),
      resetSizes: () => set({ spans: {}, heights: {} }),
      editing: null,
      setEditing: (editing) => set({ editing }),
      reset: () => set({ order: [], hidden: [], spans: {}, heights: {} }),
    }),
    {
      name: LAYOUT_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // O modo de edicao e do momento: recarregar a pagina sai dele.
      partialize: ({ order, hidden, spans, heights }) => ({ order, hidden, spans, heights }),
      /**
       * Reidratacao manual, disparada por `useHydrateStores` depois da
       * montagem. Sem isso o primeiro render do cliente ja sairia com a ordem
       * do `localStorage` enquanto o HTML do servidor traz a ordem padrao — o
       * React acusaria divergencia de hidratacao e descartaria a arvore.
       */
      skipHydration: true,
    },
  ),
);

/**
 * Ordem pronta para renderizar: o persistido reconciliado com o catalogo.
 *
 * A reconciliacao fica na leitura, nao na escrita, porque o catalogo muda a
 * cada versao do app e o persistido nao muda sozinho.
 */
export function useWidgetOrder(catalog: readonly string[]): string[] {
  const order = useLayoutStore((state) => state.order);
  return resolveOrder(order, catalog);
}
