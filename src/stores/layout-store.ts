"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { Board } from "@/lib/bento-grid";

/** Versao na chave: mudanca de formato invalida o persistido em vez de corromper. */
export const LAYOUT_STORAGE_KEY = "hynor:layout:v1";

/** Largura das colunas do layout antigo, mantida so para ler o que ja foi salvo. */
type LegacyColumn = "left" | "center" | "right";

type LayoutState = {
  /**
   * Ordem do layout antigo, em colunas. Hoje so serve para quem ainda nao tem
   * `items`: cada widget herda a posicao padrao da vaga que ocupava.
   */
  order: string[];
  /**
   * **Unica funcao de escrita do layout.** A `LayoutSync` observa o store e
   * grava na conta: nenhum componente precisa saber que a ordem viaja pela rede.
   */
  setOrder: (order: string[]) => void;
  /**
   * Widgets tirados do painel. A posicao continua reservada na ordem: quem
   * volta, volta para o mesmo lugar.
   */
  hidden: string[];
  setHidden: (id: string, hidden: boolean) => void;
  /** Do layout antigo; nao e mais lido nem escrito. */
  spans: Partial<Record<LegacyColumn, number>>;
  heights: Record<string, number>;
  /**
   * As colunas do painel (`bento-grid.ts`): largura de cada uma e a pilha de
   * cards, com a altura de cada card em linhas. Widget oculto continua na
   * pilha: quem volta, volta para o mesmo lugar. Vazio = ainda nao
   * personalizado.
   */
  columns: Board;
  setColumns: (columns: Board) => void;
  /** Posicoes e tamanhos voltam ao padrao; widgets ocultos ficam. */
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
      columns: [],
      setColumns: (columns) => set({ columns }),
      resetSizes: () => set({ order: [], spans: {}, heights: {}, columns: [] }),
      editing: null,
      setEditing: (editing) => set({ editing }),
      reset: () => set({ order: [], hidden: [], spans: {}, heights: {}, columns: [] }),
    }),
    {
      name: LAYOUT_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // O modo de edicao e do momento: recarregar a pagina sai dele.
      partialize: ({ order, hidden, spans, heights, columns }) => ({ order, hidden, spans, heights, columns }),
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
