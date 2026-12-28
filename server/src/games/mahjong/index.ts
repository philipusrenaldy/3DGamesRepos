import { GameDefinition, MAHJONG_GAME_ID } from '@3dgames/shared';
import { MahjongEngine } from './MahjongEngine';

export const mahjongGameDefinition: GameDefinition = {
  meta: {
    id: MAHJONG_GAME_ID,
    name: '3D Mahjong',
    subtitle: 'Standard Kasual · 136 Ubin',
    description:
      'Mainkan Mahjong 4 pemain secara real-time di meja 3D dengan aturan kasual (Man, Sou, Pin, Angin, Naga), klaim Chow/Pong/Kong/Hu, dan Bot AI.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 1,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#10b981',
  },
  createEngine: (tableId, callbacks) => new MahjongEngine(tableId, callbacks),
};
