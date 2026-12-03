"use client";

import { useEffect } from "react";

import { useLayoutStore } from "@/stores/layout-store";
import { useNotificationsStore } from "@/stores/notifications-store";
import { usePrivacyStore } from "@/stores/privacy-store";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";

/**
 * Reidrata os stores persistidos depois da montagem.
 *
 * Os dois nascem com `skipHydration` para que o primeiro render do cliente
 * seja identico ao HTML do servidor. Ler o `localStorage` durante o render
 * quebraria a hidratacao; ler aqui apenas troca o estado num segundo passe,
 * que e o comportamento correto para preferencia salva no dispositivo.
 *
 * Chamado uma unica vez, no provider raiz.
 */
export function useHydrateStores() {
  useEffect(() => {
    void useLayoutStore.persist.rehydrate();
    void usePrivacyStore.persist.rehydrate();
    void useTargetAllocationStore.persist.rehydrate();
    void useNotificationsStore.persist.rehydrate();
  }, []);
}
