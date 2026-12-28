import { CAPSA_BANTING_GAME_ID, GameDefinition } from '@3dgames/shared';
import { CapsaBantingEngine } from './CapsaBantingEngine';

export const capsaBantingGameDefinition: GameDefinition = {
  meta: {
    id: CAPSA_BANTING_GAME_ID,
    name: '3D Capsa Banting',
    subtitle: 'Big Two · 4-Tier CPU AI',
    description:
      'Adu strategi 13 kartu (3♦ terlemah hingga 2♠ terkuat) di meja 3D 4 kursi dengan kombinasi 1/2/3/5 kartu + Bom potong 2, Drag & Drop 3D, FPV/TPV, dan AI Card Counting.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#06b6d4',
  },
  createEngine: (tableId, callbacks) => new CapsaBantingEngine(tableId, callbacks),
};

export { CapsaBantingEngine } from './CapsaBantingEngine';
export * from './deck';
export * from './ai';
