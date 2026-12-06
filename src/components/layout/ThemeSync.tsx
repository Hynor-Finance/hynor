"use client";

import { useEffect } from "react";

import { resolveTheme, useThemeStore } from "@/stores/theme-store";

/**
 * Escreve o tema resolvido em `data-theme` no elemento raiz e, no modo
 * "sistema", acompanha a troca do sistema operacional sem recarregar.
 *
 * Só depois de o store reidratar: antes disso ele ainda diz "escuro" (o
 * padrão), e escrever isso por cima do que o script do `<head>` já aplicou
 * faria o tema claro piscar escuro a cada carregamento.
 */
export function ThemeSync() {
  useEffect(() => {
    const apply = () => {
      if (!useThemeStore.persist.hasHydrated()) return;
      document.documentElement.dataset.theme = resolveTheme(useThemeStore.getState().mode);
    };
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const unsubscribeStore = useThemeStore.subscribe(apply);
    const unsubscribeHydration = useThemeStore.persist.onFinishHydration(apply);
    media.addEventListener("change", apply);
    apply();
    return () => {
      unsubscribeStore();
      unsubscribeHydration();
      media.removeEventListener("change", apply);
    };
  }, []);

  return null;
}
