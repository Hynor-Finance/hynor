"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const NOTIFICATIONS_STORAGE_KEY = "madsen:notifications:v1";

/** Teto da lista: ids antigos saem primeiro, o `localStorage` nao cresce sem fim. */
const MAX_SEEN = 200;

type NotificationsState = {
  /** Ids ja vistos. A notificacao em si vem da API; aqui so o "lida". */
  seen: string[];
  markSeen: (ids: readonly string[]) => void;
};

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set) => ({
      seen: [],
      markSeen: (ids) =>
        set((state) => {
          const fresh = ids.filter((id) => !state.seen.includes(id));
          return fresh.length === 0 ? state : { seen: [...state.seen, ...fresh].slice(-MAX_SEEN) };
        }),
    }),
    {
      name: NOTIFICATIONS_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      // Ver a nota de hidratacao em `layout-store.ts`.
      skipHydration: true,
    },
  ),
);
