"use client";

import { useEffect } from "react";

import { useLayoutStore } from "@/stores/layout-store";
import { useNotificationsStore } from "@/stores/notifications-store";
import { usePrivacyStore } from "@/stores/privacy-store";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";
import { useThemeStore } from "@/stores/theme-store";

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
/**
 * Chaves de antes do nome Hynor: copiadas uma vez para as novas, para quem
 * já usava não perder layout, metas, privacidade e notificações lidas.
 */
function migrateLegacyKeys() {
  for (const name of ["layout", "privacy", "target-allocation", "notifications"]) {
    const legacy = `madsen:${name}:v1`;
    const value = localStorage.getItem(legacy);
    if (value === null) continue;
    if (localStorage.getItem(`hynor:${name}:v1`) === null) localStorage.setItem(`hynor:${name}:v1`, value);
    localStorage.removeItem(legacy);
  }
}

export function useHydrateStores() {
  useEffect(() => {
    try {
      migrateLegacyKeys();
    } catch {
      // Armazenamento bloqueado (modo privado restrito): segue com o padrão.
    }
    void useLayoutStore.persist.rehydrate();
    void usePrivacyStore.persist.rehydrate();
    void useTargetAllocationStore.persist.rehydrate();
    void useNotificationsStore.persist.rehydrate();
    void useThemeStore.persist.rehydrate();
  }, []);
}
