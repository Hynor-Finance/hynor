"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { usePlan } from "@/hooks/queries";
import { saveLayout } from "@/lib/api/resources";
import { queryKeys } from "@/lib/query-keys";
import { LAYOUT_STORAGE_KEY, useLayoutStore } from "@/stores/layout-store";
import type { DashboardLayout } from "@/types/domain";

/** Arrastar e redimensionar disparam várias mudanças seguidas: uma gravação no fim. */
const SAVE_DELAY_MS = 800;

function hadLocalLayout(): boolean {
  try {
    return localStorage.getItem(LAYOUT_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

const snapshot = ({ order, hidden, spans, heights, columns }: DashboardLayout): DashboardLayout => ({
  order,
  hidden,
  spans,
  heights,
  // Layout gravado antes das colunas livres não tem `columns`.
  columns: columns ?? [],
});

/**
 * Mantém o layout do painel igual ao da conta, entre aparelhos.
 *
 * Mesma ponte da `PlanSync`: o store continua sendo onde o bento lê e escreve,
 * e este componente só sincroniza. Ao entrar, o layout gravado na API vence;
 * sem nada gravado, o que já estava no aparelho sobe. Cada mudança depois
 * grava, com espera para juntar um arraste inteiro numa gravação só.
 */
export function LayoutSync() {
  const plan = usePlan();
  const client = useQueryClient();
  const ready = useRef(false);
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    if (!plan.isSuccess || ready.current) return;
    const server = plan.data.layout;
    const adopt = () => {
      if (ready.current) return;
      const store = useLayoutStore.getState();
      if (server) {
        lastSaved.current = JSON.stringify(snapshot(server));
        useLayoutStore.setState(snapshot(server));
      } else if (hadLocalLayout()) {
        const local = snapshot(store);
        lastSaved.current = JSON.stringify(local);
        void saveLayout(local).catch(() => {
          lastSaved.current = null;
        });
      } else {
        lastSaved.current = JSON.stringify(snapshot(store));
      }
      ready.current = true;
    };
    if (useLayoutStore.persist.hasHydrated()) adopt();
    else return useLayoutStore.persist.onFinishHydration(adopt);
  }, [plan.isSuccess, plan.data]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useLayoutStore.subscribe((state) => {
      if (!ready.current) return;
      const layout = snapshot(state);
      const json = JSON.stringify(layout);
      if (json === lastSaved.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        lastSaved.current = json;
        saveLayout(layout)
          .then((saved) => client.setQueryData(queryKeys.plan, saved))
          .catch(() => {
            // Fica no aparelho; a próxima mudança tenta de novo.
            lastSaved.current = null;
          });
      }, SAVE_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [client]);

  return null;
}
