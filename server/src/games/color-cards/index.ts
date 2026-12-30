import { COLOR_CARDS_GAME_ID, GameDefinition } from '@3dgames/shared';
import { ColorCardsEngine } from './ColorCardsEngine';

export const colorCardsGameDefinition: GameDefinition = {
  meta: {
    id: COLOR_CARDS_GAME_ID,
    name: '3D Kartu Warna',
    subtitle: 'Card Club · Gaya UNO · 2–4 Pemain & 4-Tier CPU AI',
    description:
      'Kartu Warna 3D (gaya UNO) 2–4 pemain dengan 108 kartu cerah, tumpuk +2, Reverse/Skip/Wild +4, tombol UNO!/Tangkap!, dan 4 tingkat CPU AI.',
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 2,
    maxPlayers: 4,
    badge: 'BARU',
    accentColor: '#EF4444',
  },
  createEngine: (tableId, callbacks) => new ColorCardsEngine(tableId, callbacks),
};

export { ColorCardsEngine } from './ColorCardsEngine';
export { getColorCardsBotStrategy } from './ai';
