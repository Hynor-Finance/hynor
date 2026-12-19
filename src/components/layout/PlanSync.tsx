"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { usePlan } from "@/hooks/queries";
import { saveTargets } from "@/lib/api/resources";
import { queryKeys } from "@/lib/query-keys";
import { TARGET_STORAGE_KEY, useTargetAllocationStore } from "@/stores/target-allocation-store";

/** Espera depois do último toque antes de gravar: dez cliques no "+" viram uma gravação. */
const SAVE_DELAY_MS = 600;

function hadLocalTargets(): boolean {
  try {
    return localStorage.getItem(TARGET_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Mantém a distribuição-alvo igual à da API.
 *
 * O store continua sendo o ponto de leitura e escrita dos componentes — a
 * tabela, o donut e as carteiras recomendadas não sabem que a meta mora no
 * banco. Este componente só faz a ponte:
 *
 * - **ao entrar**, a meta gravada na API substitui a do dispositivo. Sem nada
 *   gravado e com uma meta antiga no `localStorage`, é ela que sobe — quem já
 *   usava não perde o que tinha configurado;
 * - **a cada mudança** no store, grava, com uma espera curta para juntar
 *   cliques seguidos.
 *
 * Sem tela; mora no layout das rotas logadas.
 */
export function PlanSync() {
  const plan = usePlan();
  const client = useQueryClient();
  const ready = useRef(false);
  const lastSaved = useRef<string | null>(null);

  useEffect(() => {
    if (!plan.isSuccess || ready.current) return;
    const server = plan.data.targets;
    const adopt = () => {
      if (ready.current) return;
      const store = useTargetAllocationStore.getState();
      if (server) {
        lastSaved.current = JSON.stringify(server);
        store.replace(server);
      } else if (hadLocalTargets()) {
        lastSaved.current = JSON.stringify(store.targets);
        void saveTargets(store.targets).catch(() => {
          lastSaved.current = null;
        });
      } else {
        lastSaved.current = JSON.stringify(store.targets);
      }
      ready.current = true;
    };
    if (useTargetAllocationStore.persist.hasHydrated()) adopt();
    else return useTargetAllocationStore.persist.onFinishHydration(adopt);
  }, [plan.isSuccess, plan.data]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useTargetAllocationStore.subscribe((state) => {
      if (!ready.current) return;
      const json = JSON.stringify(state.targets);
      if (json === lastSaved.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        lastSaved.current = json;
        saveTargets(state.targets)
          .then((saved) => {
            client.setQueryData(queryKeys.plan, saved);
            // A meta gravada é meta confirmada: a conferência passa a comparar.
            void client.invalidateQueries({ queryKey: queryKeys.conferencia });
          })
          .catch(() => {
            // Fica no dispositivo; a próxima mudança tenta de novo.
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
