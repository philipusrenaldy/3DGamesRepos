import { GameDefinition, POKER_GAME_ID } from '@3dgames/shared';
import { PokerEngine } from './PokerEngine';

export const pokerGameDefinition: GameDefinition = {
  meta: {
    id: POKER_GAME_ID,
    name: "3D Texas Hold'em Poker",
    subtitle: 'No-Limit Hold’em · 4-Tier CPU AI',
    description:
      "Meja Poker oval 3D di VIP Casino (4 kursi, Blinds $1/$2, Wallet $40) dengan aturan No-Limit Texas Hold'em penuh, side pot & split pot, drag-and-drop chip, serta 4 tingkat CPU AI hingga Unbeatable.",
    status: 'active',
    seatsPerTable: 4,
    minPlayers: 2,
    maxPlayers: 4,
    badge: 'AKTIF',
    accentColor: '#2563eb',
  },
  createEngine: (tableId, callbacks) => new PokerEngine(tableId, callbacks),
};

export { PokerEngine } from './PokerEngine';
export {
  encodeCard,
  evaluatePokerHand,
  evaluate5Fast,
  evaluateCodesFast,
} from './handEvaluator';
export { calculateSidePots, settleShowdownPots } from './pots';
export { StandardPokerDeck, createStandardDeck, rankToValue } from './deck';
export type { IPokerDeck } from './deck';
export * from './ai';
