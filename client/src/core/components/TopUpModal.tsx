import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CASINO_TOPUP_PACKAGES,
  CASINO_TOPUP_WARNING_MESSAGE,
  CasinoTopupPackage,
} from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

const PACKAGE_META: Record<
  CasinoTopupPackage,
  { title: string; subtitle: string; badge: string }
> = {
  20: {
    title: 'Paket Santai',
    subtitle: 'Cocok untuk beberapa ronde cepat',
    badge: 'GRATIS',
  },
  40: {
    title: 'Paket Standar',
    subtitle: 'Setara saldo awal default resort',
    badge: 'POPULER',
  },
  100: {
    title: 'Paket VIP Fun',
    subtitle: 'Chip simulasi ekstra untuk latihan',
    badge: 'MOCK ONLY',
  },
};

export const TopUpModal: React.FC = () => {
  const { isShortLandscape } = useDeviceMode();
  const isOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const setOpen = usePlatformStore((s) => s.setTopUpModalOpen);
  const casinoChips = usePlatformStore((s) => s.casinoChips);
  const topUpMockChips = usePlatformStore((s) => s.topUpMockChips);

  const [pendingPackage, setPendingPackage] = useState<CasinoTopupPackage | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting) return;
    setPendingPackage(null);
    setOpen(false);
  };

  const handleConfirmAfterWarning = async () => {
    if (!pendingPackage || submitting) return;
    setSubmitting(true);
    const ok = await topUpMockChips(pendingPackage);
    setSubmitting(false);
    if (ok) {
      setPendingPackage(null);
    }
  };

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/65 backdrop-blur-sm ${
        isShortLandscape ? 'p-2' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="topup-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-3xl border-2 border-[#D4AF37]/65 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Counter Kasir */}
        <div
          className={`shrink-0 flex items-center justify-between gap-3 border-b border-[#E7DAC4] bg-gradient-to-r from-[#FFFDF9] to-[#F4EBDC] ${
            isShortLandscape ? 'px-4 py-2.5' : 'px-6 py-4'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1C6E52] to-[#134D39] text-[#FDE68A] shadow">
              <Coins className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="topup-modal-title"
                className={`font-display font-extrabold text-[#1E1710] truncate ${
                  isShortLandscape ? 'text-base' : 'text-lg sm:text-xl'
                }`}
              >
                Cashier / Top Up (Simulasi)
              </h2>
              <p className="text-xs text-[#5C4B38] truncate">
                100% Mock &amp; Gratis · Tidak memotong uang asli apa pun
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl p-1.5 text-[#5C4B38] hover:bg-[#EFE5D4] transition"
            aria-label="Tutup Counter Top Up"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isShortLandscape ? 'p-3.5 space-y-3' : 'p-5 sm:p-6 space-y-4'
          }`}
        >
          {/* Status Saldo Saat Ini */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DFC793] bg-[#FFF8EB] px-4 py-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#7A5614]">
                Saldo Chip Kasino Anda
              </div>
              <div className="font-mono text-2xl font-black text-[#1E1710]">
                ${casinoChips.toLocaleString('id-ID')}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-xs font-extrabold text-emerald-900">
              <Sparkles className="w-3.5 h-3.5" />
              Hiburan (For Fun)
            </span>
          </div>

          {/* Info Mock Gratis */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/85 px-4 py-2.5 text-xs sm:text-[13px] text-emerald-950 leading-relaxed">
            <strong>100% Simulasi Gratis:</strong> Paket chip di bawah ini hanyalah saldo virtual
            untuk hiburan (<em>for fun</em>) di VIP Casino Room (Blackjack &amp; Poker). Tidak ada
            transaksi pembayaran atau pemotongan uang asli apa pun.
          </div>

          {/* Pilihan Paket Simulasi (+$20, +$40, +$100) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CASINO_TOPUP_PACKAGES.map((amount) => {
              const meta = PACKAGE_META[amount];
              return (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setPendingPackage(amount)}
                  className="group flex flex-col items-start justify-between rounded-2xl border-2 border-[#D4C3A8] hover:border-[#D4AF37] bg-[#FAF6EE] hover:bg-[#FFFDF8] p-3.5 text-left shadow-sm hover:shadow-md transition active:scale-[0.98]"
                >
                  <div className="w-full flex items-center justify-between gap-1">
                    <span className="font-mono text-xl font-black text-[#1C6E52]">
                      +${amount}
                    </span>
                    <span className="rounded-full bg-[#EFE5D4] px-2 py-0.5 text-[10px] font-extrabold text-[#6E5221]">
                      {meta.badge}
                    </span>
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-extrabold text-[#241D15]">{meta.title}</div>
                    <div className="text-[11px] text-[#6E5C49] leading-snug mt-0.5">
                      {meta.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* === POP-UP PERINGATAN WAJIB BAHAYA JUDI (SEBELUM SALDO BERTAMBAH) === */}
      {pendingPackage !== null && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#110C08]/75 backdrop-blur-md p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="gambling-warning-title"
          onClick={(e) => {
            e.stopPropagation();
            if (!submitting) setPendingPackage(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 border-rose-400 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 bg-gradient-to-r from-rose-600 to-amber-600 px-5 py-4 text-white">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3
                  id="gambling-warning-title"
                  className="font-display text-base sm:text-lg font-extrabold leading-tight"
                >
                  Peringatan Bahaya Judi
                </h3>
                <p className="text-xs text-rose-100">
                  Konfirmasi wajib sebelum menambah +${pendingPackage} chip simulasi
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-3.5 text-sm text-rose-950 leading-relaxed">
                <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
                <p>{CASINO_TOPUP_WARNING_MESSAGE}</p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingPackage(null)}
                  className="min-h-[44px] rounded-xl border border-[#D4C3A8] bg-white hover:bg-[#FAF5EB] px-4 py-2 text-sm font-bold text-[#3B2E20] transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmAfterWarning()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#14553F] hover:brightness-110 disabled:opacity-50 px-4 py-2 text-sm font-extrabold text-white shadow-lg transition"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? 'Menambahkan...'
                    : `Saya Paham, Tambah Chip Simulasi (+$${pendingPackage})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
