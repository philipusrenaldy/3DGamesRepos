import { GameDefinition, OTHELLO_GAME_ID } from '@3dgames/shared';
import { OthelloEngine } from './OthelloEngine';

export * from './OthelloBoard';
export * from './OthelloEngine';
export * from './ai';

export const othelloGameDefinition: GameDefinition = {
  meta: {
    id: OTHELLO_GAME_ID,
    name: '3D Othello (Reversi)',
    subtitle: 'Board Games Room · Wave-Flip 3D & Unbeatable AI',
    description:
      'Duel strategi Othello 8×8 gratis di papan hijau zamrud dengan animasi keping membalik 180° berurutan (wave flip), auto-pass otomatis, timer 20 detik, serta 4 level CPU AI hingga Unbeatable (Endgame Exact Solver).',
    status: 'active',
    seatsPerTable: 2,
    minPlayers: 1,
    maxPlayers: 2,
    badge: 'BARU',
    accentColor: '#10b981',
  },
  createEngine: (tableId, callbacks) => new OthelloEngine(tableId, callbacks),
};
