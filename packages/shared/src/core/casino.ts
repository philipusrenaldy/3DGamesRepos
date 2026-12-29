export const DEFAULT_CASINO_CHIPS = 40;

export const CASINO_TOPUP_PACKAGES = [20, 40, 100] as const;
export type CasinoTopupPackage = (typeof CASINO_TOPUP_PACKAGES)[number];

export const CASINO_GAME_IDS = ['blackjack-3d', 'poker-3d'] as const;

export function isCasinoGame(gameId: string): boolean {
  return (CASINO_GAME_IDS as readonly string[]).includes(gameId);
}

export function isValidTopupPackage(amount: unknown): amount is CasinoTopupPackage {
  return (
    typeof amount === 'number' &&
    (CASINO_TOPUP_PACKAGES as readonly number[]).includes(amount)
  );
}

export const CASINO_TOPUP_WARNING_MESSAGE =
  'Peringatan: Top up & perjudian di kasino nyata sangat berbahaya, berisiko kecanduan, dan menyebabkan kerugian finansial serius. Saldo di game ini hanyalah simulasi gratis untuk hiburan (for fun).';

export const CASINO_DOOR_GUARD_MESSAGE =
  'Saldo Anda $0. Silakan isi chip simulasi gratis di Counter Top Up, atau main Catur/Mahjong/Capsa gratis di ruangan lain!';

export const CASINO_BANKRUPT_BANNER_MESSAGE =
  'Saldo Anda $0! Bodyguard mengawal Anda keluar dari VIP Casino.';
