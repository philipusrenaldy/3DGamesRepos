export const DEFAULT_CASINO_CHIPS = 40;

export const CASINO_TOPUP_MIN = 1;
export const CASINO_TOPUP_MAX = 100;
export type CasinoTopupAmount = number;

export const CASINO_GAME_IDS = ['blackjack-3d', 'poker-3d'] as const;

export function isCasinoGame(gameId: string): boolean {
  return (CASINO_GAME_IDS as readonly string[]).includes(gameId);
}

export function isValidTopupAmount(amount: unknown): amount is CasinoTopupAmount {
  return (
    typeof amount === 'number' &&
    Number.isInteger(amount) &&
    amount >= CASINO_TOPUP_MIN &&
    amount <= CASINO_TOPUP_MAX
  );
}

export const CASINO_TOPUP_ANTI_GAMBLING_NOTICE =
  'Peringatan: Judi itu tidak baik dan berbahaya. Jauhi perjudian di dunia asli—cukup lakukan sebagai simulasi hiburan (for fun) di game ini saja.';

export const CASINO_TOPUP_WARNING_MESSAGE =
  'Peringatan: Top up & perjudian di kasino nyata sangat berbahaya, berisiko kecanduan, dan menyebabkan kerugian finansial serius. Saldo di game ini hanyalah simulasi gratis untuk hiburan (for fun).';

export const CASINO_DOOR_GUARD_MESSAGE =
  'Saldo Anda $0. Silakan isi chip simulasi gratis di Counter Top Up, atau main Catur/Mahjong/Capsa gratis di ruangan lain!';

export const CASINO_BANKRUPT_BANNER_MESSAGE =
  'Saldo Anda $0! Bodyguard mengawal Anda keluar dari VIP Casino.';
