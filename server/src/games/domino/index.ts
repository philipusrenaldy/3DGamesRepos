import { DOMINO_GAME_ID, GameDefinition } from '@3dgames/shared';
import { DominoEngine } from './DominoEngine';

export const dominoGameDefinition: GameDefinition = {
  meta: {
    id: DOMINO_GAME_ID,
    name: '3D Domino Gaple',
    subtitle: 'Classic Board Lounge · 2–4 Pemain & 4-Tier CPU AI',
    description:
      'Domino Gaple klasik 2–4 pemain dengan 28 batu berbevel 3D, rantai ular otomatis, boneyard, deadlock pip terkecil, dan 4 tingkat CPU AI.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 2,
    maxPlayers: 4,
    badge: 'BARU',
    accentColor: '#D97706',
  },
  createEngine: (tableId, callbacks) => new DominoEngine(tableId, callbacks),
};

export { DominoEngine } from './DominoEngine';
export { getDominoBotStrategy } from './ai';
