import { COLOR_CARD_ACTION_VALUES, COLOR_CARD_COLORS, COLOR_CARD_NUMBERS } from './constants';
import type { CardColor, CardValue, ColorCard } from './types';

/**
 * Bangun dek standar 108 Kartu Warna (gaya UNO):
 * - Per warna (Merah, Biru, Hijau, Kuning):
 *   - 1× angka 0 (4 kartu)
 *   - 2× angka 1–9 (72 kartu)
 *   - 2× Skip, Reverse, +2 (24 kartu)
 * - Kartu Hitam Wild:
 *   - 4× Wild
 *   - 4× Wild +4
 * Total tepat = 108 kartu.
 */
export function createColorCardsDeck(): ColorCard[] {
  const deck: ColorCard[] = [];

  for (const color of COLOR_CARD_COLORS) {
    // 1× angka 0
    deck.push({ id: `${color}_0_a`, color, value: '0' });

    // 2× angka 1–9
    for (const num of COLOR_CARD_NUMBERS) {
      if (num === '0') continue;
      deck.push({ id: `${color}_${num}_a`, color, value: num });
      deck.push({ id: `${color}_${num}_b`, color, value: num });
    }

    // 2× Skip, Reverse, +2
    for (const action of COLOR_CARD_ACTION_VALUES) {
      deck.push({ id: `${color}_${action}_a`, color, value: action });
      deck.push({ id: `${color}_${action}_b`, color, value: action });
    }
  }

  // 4× Wild & 4× Wild +4
  for (let i = 1; i <= 4; i++) {
    deck.push({ id: `wild_wild_${i}`, color: 'wild', value: 'wild' });
    deck.push({ id: `wild_wild4_${i}`, color: 'wild', value: 'wild4' });
  }

  return deck;
}

export function isWildCard(card: Pick<ColorCard, 'color' | 'value'>): boolean {
  return card.color === 'wild' || card.value === 'wild' || card.value === 'wild4';
}

export function isActionCard(card: Pick<ColorCard, 'value'>): boolean {
  return (
    card.value === 'skip' ||
    card.value === 'reverse' ||
    card.value === 'draw2' ||
    card.value === 'wild' ||
    card.value === 'wild4'
  );
}

/**
 * Validasi apakah sebuah kartu sah dimainkan di atas kartu teratas Discard Pile.
 * - Jika `pendingDrawStack > 0` (sedang ada tumpukan +2), HANYA kartu `+2` (draw2) yang boleh di-stack!
 * - Jika normal (`pendingDrawStack === 0`), kartu Wild / Wild +4 selalu sah,
 *   sedangkan kartu berwarna sah jika cocok `activeColor` ATAU cocok `topCard.value`.
 */
export function canPlayColorCard(
  card: ColorCard,
  topCard: ColorCard | null,
  activeColor: CardColor,
  pendingDrawStack = 0
): boolean {
  if (pendingDrawStack > 0) {
    return card.value === 'draw2';
  }
  if (isWildCard(card)) {
    return true;
  }
  if (!topCard) {
    return true;
  }
  return card.color === activeColor || card.value === topCard.value;
}

export function getPlayableColorCards(
  hand: readonly ColorCard[],
  topCard: ColorCard | null,
  activeColor: CardColor,
  pendingDrawStack = 0,
  drawnPlayableCardId: string | null = null
): ColorCard[] {
  if (drawnPlayableCardId) {
    const drawn = hand.find((c) => c.id === drawnPlayableCardId);
    if (drawn && canPlayColorCard(drawn, topCard, activeColor, pendingDrawStack)) {
      return [drawn];
    }
    return [];
  }
  return hand.filter((card) => canPlayColorCard(card, topCard, activeColor, pendingDrawStack));
}

export function getColorCardPointValue(card: Pick<ColorCard, 'value'>): number {
  switch (card.value) {
    case 'wild':
    case 'wild4':
      return 50;
    case 'skip':
    case 'reverse':
    case 'draw2':
      return 20;
    default:
      return Number(card.value) || 0;
  }
}

export function getColorCardsHandPoints(hand: readonly ColorCard[]): number {
  let sum = 0;
  for (const c of hand) {
    sum += getColorCardPointValue(c);
  }
  return sum;
}

const COLOR_SORT_ORDER: Record<CardColor | 'wild', number> = {
  red: 0,
  blue: 1,
  green: 2,
  yellow: 3,
  wild: 4,
};

const VALUE_SORT_ORDER: Record<CardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

export function sortColorCardsHand(hand: readonly ColorCard[]): ColorCard[] {
  return [...hand].sort((a, b) => {
    const colorDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
    if (colorDiff !== 0) return colorDiff;
    const valDiff = VALUE_SORT_ORDER[a.value] - VALUE_SORT_ORDER[b.value];
    if (valDiff !== 0) return valDiff;
    return a.id.localeCompare(b.id);
  });
}

export function getColorCardDisplayLabel(card: Pick<ColorCard, 'color' | 'value'>): string {
  const colorName: Record<CardColor | 'wild', string> = {
    red: 'Merah',
    blue: 'Biru',
    green: 'Hijau',
    yellow: 'Kuning',
    wild: '',
  };
  switch (card.value) {
    case 'skip':
      return `Skip ${colorName[card.color]}`;
    case 'reverse':
      return `Reverse ${colorName[card.color]}`;
    case 'draw2':
      return `+2 ${colorName[card.color]}`;
    case 'wild':
      return 'Wild';
    case 'wild4':
      return 'Wild +4';
    default:
      return `${colorName[card.color]} ${card.value}`;
  }
}

export function getColorCardShortSymbol(value: CardValue): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}
