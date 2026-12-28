import { BLACKJACK_GAME_ID, GameDefinition } from '@3dgames/shared';
import { BlackjackEngine } from './BlackjackEngine';

export const blackjackGameDefinition: GameDefinition = {
  meta: {
    id: BLACKJACK_GAME_ID,
    name: '3D Blackjack',
    subtitle: 'Casino 6-Deck · 4-Tier CPU AI',
    description:
      'Meja Blackjack 3D melengkung (4 kursi lawan 1 Dealer) dengan Shoe 6 deck, Hit/Stand/Double/Split, Drag & Drop chip 3D, FPV/TPV, & AI hingga Hi-Lo Card Counting.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#e11d48',
  },
  createEngine: (tableId, callbacks) => new BlackjackEngine(tableId, callbacks),
};
