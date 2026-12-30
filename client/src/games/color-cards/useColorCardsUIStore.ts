import { create } from 'zustand';

interface ColorCardsUIStore {
  /** ID kartu Wild / Wild +4 yang baru dijatuhkan atau dipilih dan menunggu pilihan 4 warna */
  pendingWildCardId: string | null;
  setPendingWildCardId: (cardId: string | null) => void;
  reset: () => void;
}

export const useColorCardsUIStore = create<ColorCardsUIStore>((set) => ({
  pendingWildCardId: null,
  setPendingWildCardId: (pendingWildCardId) => set({ pendingWildCardId }),
  reset: () => set({ pendingWildCardId: null }),
}));
