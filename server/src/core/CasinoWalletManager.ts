import {
  CASINO_TOPUP_MAX,
  CASINO_TOPUP_MIN,
  CasinoTopupAmount,
  DEFAULT_CASINO_CHIPS,
  isValidTopupAmount,
} from '@3dgames/shared';

const MAX_WALLET_CHIPS = 1_000_000;

/**
 * Manajemen Wallet Chip Kasino terpusat per pemain (for fun / simulasi hiburan).
 * Saldo default awal adalah $40 per playerId dan dipakai bersama oleh Blackjack & Poker.
 */
export class CasinoWalletManager {
  private balances = new Map<string, number>();

  /** Pastikan pemain memiliki dompet chip; pemain baru otomatis mendapat saldo awal $40 */
  ensureWallet(playerId: string): number {
    const existing = this.balances.get(playerId);
    if (existing !== undefined) return existing;
    this.balances.set(playerId, DEFAULT_CASINO_CHIPS);
    return DEFAULT_CASINO_CHIPS;
  }

  getBalance(playerId: string): number {
    return this.ensureWallet(playerId);
  }

  setBalance(playerId: string, amount: number): number {
    const safe = Number.isFinite(amount)
      ? Math.max(0, Math.min(MAX_WALLET_CHIPS, Math.floor(amount)))
      : 0;
    this.balances.set(playerId, safe);
    return safe;
  }

  adjustBalance(playerId: string, delta: number): number {
    const current = this.ensureWallet(playerId);
    return this.setBalance(playerId, current + delta);
  }

  /**
   * Top up simulasi gratis (mock) di Counter Kasir ($1–$100 per pengajuan).
   * Wajib menyertakan acknowledgedWarning === true (konfirmasi modal bahaya judi).
   */
  topUpMock(
    playerId: string,
    amount: CasinoTopupAmount,
    acknowledgedWarning: boolean
  ): { ok: boolean; balance: number; added: number; error?: string } {
    const current = this.ensureWallet(playerId);
    if (!acknowledgedWarning) {
      return {
        ok: false,
        balance: current,
        added: 0,
        error: 'Anda wajib membaca dan menyetujui pesan peringatan bahaya judi terlebih dahulu.',
      };
    }
    if (!isValidTopupAmount(amount)) {
      return {
        ok: false,
        balance: current,
        added: 0,
        error: `Nominal Top Up simulasi harus antara $${CASINO_TOPUP_MIN} hingga $${CASINO_TOPUP_MAX}.`,
      };
    }
    const next = this.setBalance(playerId, current + amount);
    return { ok: true, balance: next, added: amount };
  }
}
