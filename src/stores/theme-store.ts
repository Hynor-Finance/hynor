"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const THEME_STORAGE_KEY = "hynor:theme:v1";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

type ThemeState = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

/**
 * Tema do painel, por dispositivo. Claro é o padrão (decisão de 2026-12-07);
 * o escuro petróleo e o "do sistema" continuam como escolha de quem usa.
 * Quem já tinha escolhido um tema guardou a escolha e continua nela.
 *
 * Como na privacidade, o efeito não mora aqui: `ThemeSync` escreve
 * `data-theme` no elemento raiz e `globals.css` troca as variáveis. Antes da
 * hidratação, o script de `THEME_BOOT_SCRIPT` já pôs o atributo certo, para
 * a página não piscar escura antes de ficar clara.
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: "light",
      setMode: (mode) => set({ mode }),
    }),
    {
      name: THEME_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/**
 * Roda no `<head>`, antes de qualquer pintura. Lê o mesmo JSON que o `persist`
 * grava. Qualquer erro (armazenamento bloqueado, JSON velho) cai no claro.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"{}");var m=(s.state&&s.state.mode)||"light";if(m==="system")m=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=m}catch(e){}})()`;
