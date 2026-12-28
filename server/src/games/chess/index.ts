import { CHESS_GAME_ID, GameDefinition } from '@3dgames/shared';
import { ChessEngine } from './ChessEngine';

export const chessGameDefinition: GameDefinition = {
  meta: {
    id: CHESS_GAME_ID,
    name: '3D Catur',
    subtitle: 'FIDE Klasik · 4-Tier CPU AI',
    description:
      'Duel catur 3D aturan FIDE penuh (rokade, en passant, promosi, timer 10 menit, notasi SAN), kontrol Drag & Drop 3D, FPV/TPV, dan 4 level CPU AI hingga Unbeatable.',
    status: 'active',
    seatsPerTable: 2,
    minPlayers: 1,
    maxPlayers: 2,
    badge: 'AKTIF',
    accentColor: '#f59e0b',
  },
  createEngine: (tableId, callbacks) => new ChessEngine(tableId, callbacks),
};
