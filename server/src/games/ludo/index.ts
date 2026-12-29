import { GameDefinition, LUDO_GAME_ID } from '@3dgames/shared';
import { LudoEngine } from './LudoEngine';

export const ludoGameDefinition: GameDefinition = {
  meta: {
    id: LUDO_GAME_ID,
    name: '3D Ludo',
    subtitle: '2–4 Pemain · Safe Zone & 4-Tier CPU AI',
    description:
      'Permainan papan keluarga 3D Ludo gratis (non-judi) untuk 2–4 pemain (Merah, Hijau, Kuning, Biru). Dadu 3D, Safe Zone bintang, tendang pion lawan, dan 4 level CPU AI hingga Unbeatable.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 2,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#0D9488',
  },
  createEngine: (tableId, callbacks) => new LudoEngine(tableId, callbacks),
};
