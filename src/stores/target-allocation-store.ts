"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { TargetSlice } from "@/lib/target-allocation";
import type { AssetClass } from "@/types/domain";

export const TARGET_STORAGE_KEY = "madsen:target-allocation:v1";

/** Passo dos botões de mais e menos, em pontos percentuais. */
export const TARGET_STEP = 1;

/**
 * Distribuição padrão.
 *
 * É a composição atual da carteira, não uma recomendação: começar com a
 * carteira em cima da própria meta deixa claro o que a tela mede, e quem
 * quiser um alvo diferente muda a partir de um estado coerente.
 */
const DEFAULT_TARGETS: TargetSlice[] = [
  { assetClass: "stocks", percent: 30 },
  { assetClass: "etf", percent: 15 },
  { assetClass: "reit", percent: 25 },
  { assetClass: "fixed", percent: 25 },
  { assetClass: "crypto", percent: 5 },
];

type TargetAllocationState = {
  targets: TargetSlice[];
  /** Define a meta de uma classe. Fora de 0–100 é ignorado. */
  setPercent: (assetClass: AssetClass, percent: number) => void;
  /** Soma `delta` à meta atual, respeitando os limites. */
  step: (assetClass: AssetClass, delta: number) => void;
  /** Acrescenta a classe com 0%, se ela ainda não estiver na lista. */
  add: (assetClass: AssetClass) => void;
  /**
   * Troca a distribuição inteira.
   *
   * Existe para as carteiras recomendadas: aplicar um perfil é uma decisão
   * única, e fazê-la com dez chamadas de `setPercent` deixaria estados
   * intermediários somando 130% no caminho.
   */
  replace: (targets: TargetSlice[]) => void;
  remove: (assetClass: AssetClass) => void;
  reset: () => void;
};

const clamp = (percent: number) => Math.min(100, Math.max(0, Math.round(percent)));

export const useTargetAllocationStore = create<TargetAllocationState>()(
  persist(
    (set) => ({
      targets: DEFAULT_TARGETS,

      setPercent: (assetClass, percent) =>
        set((state) => ({
          targets: state.targets.map((target) =>
            target.assetClass === assetClass ? { ...target, percent: clamp(percent) } : target,
          ),
        })),

      step: (assetClass, delta) =>
        set((state) => ({
          targets: state.targets.map((target) =>
            target.assetClass === assetClass
              ? { ...target, percent: clamp(target.percent + delta) }
              : target,
          ),
        })),

      add: (assetClass) =>
        set((state) =>
          state.targets.some((target) => target.assetClass === assetClass)
            ? state
            : { targets: [...state.targets, { assetClass, percent: 0 }] },
        ),

      remove: (assetClass) =>
        set((state) => ({
          targets: state.targets.filter((target) => target.assetClass !== assetClass),
        })),

      replace: (targets) =>
        set({
          targets: targets.map((target) => ({ ...target, percent: clamp(target.percent) })),
        }),

      reset: () => set({ targets: DEFAULT_TARGETS }),
    }),
    {
      name: TARGET_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // Ver a nota de hidratacao em `layout-store.ts`.
      skipHydration: true,
    },
  ),
);
