import { GameDefinition, SNAKES_LADDERS_GAME_ID } from '@3dgames/shared';
import { SnakesLaddersEngine } from './SnakesLaddersEngine';

export const snakesLaddersGameDefinition: GameDefinition = {
  meta: {
    id: SNAKES_LADDERS_GAME_ID,
    name: '3D Ular Tangga',
    subtitle: '2–4 Pemain · Kartu Reroll & 4-Tier CPU AI',
    description:
      'Permainan papan keluarga 3D Ular Tangga klasik 10×10 (petak 1–100) gratis (non-judi) untuk 2–4 pemain. Dilengkapi tangga kayu 3D, ular 3D melengkung, 2 Kartu Reroll taktis, pantulan >100, dan 4 level CPU AI hingga Unbeatable.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 2,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#D97706',
  },
  createEngine: (tableId, callbacks) => new SnakesLaddersEngine(tableId, callbacks),
};
