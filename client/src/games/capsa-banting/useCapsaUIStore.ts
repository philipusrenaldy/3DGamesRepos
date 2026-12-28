import { create } from 'zustand';
import type { CapsaSortMode } from '@3dgames/shared';

interface CapsaUIState {
  selectedCardIds: string[];
  sortMode: CapsaSortMode;
  toggleCard: (cardId: string) => void;
  setSelectedCardIds: (ids: string[]) => void;
  clearSelection: () => void;
  pruneSelection: (validIds: Set<string>) => void;
  toggleSortMode: () => void;
  setSortMode: (mode: CapsaSortMode) => void;
}

export const useCapsaUIStore = create<CapsaUIState>((set) => ({
  selectedCardIds: [],
  sortMode: 'rank',

  toggleCard: (cardId) =>
    set((state) => {
      if (state.selectedCardIds.includes(cardId)) {
        return {
          selectedCardIds: state.selectedCardIds.filter((id) => id !== cardId),
        };
      }
      // Maksimum 5 kartu dapat dipilih sekaligus (kombinasi terbesar adalah 5 kartu)
      if (state.selectedCardIds.length >= 5) {
        return state;
      }
      return {
        selectedCardIds: [...state.selectedCardIds, cardId],
      };
    }),

  setSelectedCardIds: (ids) => set({ selectedCardIds: ids.slice(0, 5) }),

  clearSelection: () => set({ selectedCardIds: [] }),

  pruneSelection: (validIds) =>
    set((state) => {
      const next = state.selectedCardIds.filter((id) => validIds.has(id));
      if (next.length === state.selectedCardIds.length) return state;
      return { selectedCardIds: next };
    }),

  toggleSortMode: () =>
    set((state) => ({
      sortMode: state.sortMode === 'rank' ? 'suit' : 'rank',
    })),

  setSortMode: (mode) => set({ sortMode: mode }),
}));
