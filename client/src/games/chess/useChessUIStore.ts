import { create } from 'zustand';
import type { ChessColor } from '@3dgames/shared';

export interface PendingPromotion {
  from: string;
  to: string;
  color: ChessColor;
}

interface ChessUIState {
  pendingPromotion: PendingPromotion | null;
  setPendingPromotion: (promo: PendingPromotion | null) => void;
}

export const useChessUIStore = create<ChessUIState>((set) => ({
  pendingPromotion: null,
  setPendingPromotion: (pendingPromotion) => set({ pendingPromotion }),
}));
