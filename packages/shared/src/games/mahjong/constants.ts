export const MAHJONG_GAME_ID = 'mahjong';
export const TOTAL_TILES = 136;
export const DEFAULT_TURN_TIMEOUT_MS = 15_000;
export const DEFAULT_CLAIM_TIMEOUT_MS = 8_000;

export const SEAT_WINDS = ['east', 'south', 'west', 'north'] as const;

export const WIND_LABELS_ID: Record<(typeof SEAT_WINDS)[number], string> = {
  east: 'Timur',
  south: 'Selatan',
  west: 'Barat',
  north: 'Utara',
};

export const WIND_KANJI: Record<(typeof SEAT_WINDS)[number], string> = {
  east: '東',
  south: '南',
  west: '西',
  north: '北',
};
