import { CONNECT_FOUR_GAME_ID, GameDefinition } from '@3dgames/shared';
import { ConnectFourEngine } from './ConnectFourEngine';

export * from './ConnectFourBoard';
export * from './ConnectFourEngine';
export * from './ai';

export const connectFourGameDefinition: GameDefinition = {
  meta: {
    id: CONNECT_FOUR_GAME_ID,
    name: '3D Connect Four (Empat Berderet)',
    subtitle: 'Board Games Room · Papan Vertikal 7×6 & Alpha-Beta AI',
    description:
      'Duel strategi klasik 7×6 gratis di bingkai biru safir & kayu mewah dengan animasi gravitasi jatuh + pantulan koin metalik, 4 koin pemenang menyala emas, dan 4 tingkat CPU AI hingga Unbeatable (Alpha-Beta depth 8).',
    status: 'active',
    seatsPerTable: 2,
    minPlayers: 1,
    maxPlayers: 2,
    badge: 'BARU',
    accentColor: '#2563EB',
  },
  createEngine: (tableId, callbacks) => new ConnectFourEngine(tableId, callbacks),
};
