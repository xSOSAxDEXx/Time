import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { MAX_PURCHASES, type Purchase } from '@/timecard/spending';

type SpendingState = {
  /** Newest first. */
  purchases: Purchase[];
  add: (p: Purchase) => void;
  change: (id: string, patch: Partial<Omit<Purchase, 'id'>>) => void;
  remove: (ids: string[]) => void;
  replaceAll: (purchases: Purchase[]) => void;
};

const newestFirst = (list: Purchase[]) =>
  [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

/**
 * Spending outside the bills (owner request, 2 Dec 2026): purchases typed in
 * or read from a card statement. Kept on this device apart from settings
 * (a year of purchases is too many to rewrite with every setting change),
 * and included in backups.
 */
export const useSpending = create<SpendingState>()(
  persist(
    (set, get) => ({
      purchases: [],
      add: (p) => set({ purchases: newestFirst([p, ...get().purchases]).slice(0, MAX_PURCHASES) }),
      change: (id, patch) =>
        set({
          purchases: newestFirst(
            get().purchases.map((p) => (p.id === id ? { ...p, ...patch } : p)),
          ),
        }),
      remove: (ids) => {
        const gone = new Set(ids);
        set({ purchases: get().purchases.filter((p) => !gone.has(p.id)) });
      },
      replaceAll: (purchases) => set({ purchases: newestFirst(purchases) }),
    }),
    {
      name: 'clocked-spending',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ purchases }) => ({ purchases }),
    },
  ),
);
