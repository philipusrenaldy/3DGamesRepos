import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CASINO_TOPUP_ANTI_GAMBLING_NOTICE,
  CASINO_TOPUP_MAX,
  CASINO_TOPUP_MIN,
  CASINO_TOPUP_WARNING_MESSAGE,
} from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

export const TopUpModal: React.FC = () => {
  const { isPhoneLandscape } = useDeviceMode();
  const isOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const setOpen = usePlatformStore((s) => s.setTopUpModalOpen);
  const casinoChips = usePlatformStore((s) => s.casinoChips);
  const topUpMockChips = usePlatformStore((s) => s.topUpMockChips);

  const [selectedAmount, setSelectedAmount] = useState<number>(CASINO_TOPUP_MIN);
  const [pendingAmount, setPendingAmount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Selalu mulai dari $1 setiap kali modal Counter Top Up dibuka
  useEffect(() => {
    if (isOpen) {
      setSelectedAmount(CASINO_TOPUP_MIN);
      setPendingAmount(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (submitting) return;
    setPendingAmount(null);
    setSelectedAmount(CASINO_TOPUP_MIN);
    setOpen(false);
  };

  const handleDecrement = () => {
    setSelectedAmount((prev) => Math.max(CASINO_TOPUP_MIN, prev - 1));
  };

  const handleIncrement = () => {
    setSelectedAmount((prev) => Math.min(CASINO_TOPUP_MAX, prev + 1));
  };

  const handleRequestTopUp = () => {
    if (submitting) return;
    setPendingAmount(selectedAmount);
  };

  const handleConfirmAfterWarning = async () => {
    if (pendingAmount === null || submitting) return;
    setSubmitting(true);
    const ok = await topUpMockChips(pendingAmount);
    setSubmitting(false);
    if (ok) {
      setPendingAmount(null);
      setSelectedAmount(CASINO_TOPUP_MIN);
    }
  };

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/65 backdrop-blur-sm ${
        isPhoneLandscape ? 'p-1.5' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="topup-modal-title"
      onClick={handleClose}
    >
      <div
        className={`w-full max-w-lg max-h-[92dvh] flex flex-col border-2 border-[#D4AF37]/65 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden ${
          isPhoneLandscape ? 'rounded-2xl' : 'rounded-3xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Counter Kasir */}
        <div
          className={`shrink-0 flex items-center justify-between gap-2.5 border-b border-[#E7DAC4] bg-gradient-to-r from-[#FFFDF9] to-[#F4EBDC] ${
            isPhoneLandscape ? 'px-3.5 py-2' : 'px-6 py-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1C6E52] to-[#134D39] text-[#FDE68A] shadow ${
                isPhoneLandscape ? 'h-8 w-8' : 'h-10 w-10 rounded-2xl'
              }`}
            >
              <Coins className={isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
            </div>
            <div className="min-w-0">
              <h2
                id="topup-modal-title"
                className={`font-display font-extrabold text-[#1E1710] truncate ${
                  isPhoneLandscape ? 'text-sm leading-tight' : 'text-lg sm:text-xl'
                }`}
              >
                Cashier / Top Up (Simulasi)
              </h2>
              <p
                className={`text-[#5C4B38] truncate ${
                  isPhoneLandscape ? 'text-[10px]' : 'text-xs'
                }`}
              >
                100% Mock &amp; Gratis · Tidak memotong uang asli apa pun
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className={`flex items-center justify-center rounded-xl text-[#5C4B38] hover:bg-[#EFE5D4] transition ${
              isPhoneLandscape ? 'h-8 w-8' : 'min-h-[38px] min-w-[38px] p-1.5'
            }`}
            aria-label="Tutup Counter Top Up"
          >
            <X className={isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
          </button>
        </div>

        {/* Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isPhoneLandscape ? 'p-3 space-y-2' : 'p-5 sm:p-6 space-y-4'
          }`}
        >
          {/* Status Saldo Saat Ini */}
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border border-[#DFC793] bg-[#FFF8EB] ${
              isPhoneLandscape ? 'px-3 py-2' : 'px-4 py-3'
            }`}
          >
            <div>
              <div
                className={`font-bold uppercase tracking-wider text-[#7A5614] ${
                  isPhoneLandscape ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                Saldo Chip Kasino Anda
              </div>
              <div
                className={`font-mono font-black text-[#1E1710] ${
                  isPhoneLandscape ? 'text-lg leading-tight' : 'text-2xl'
                }`}
              >
                ${casinoChips.toLocaleString('id-ID')}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 font-extrabold text-emerald-900 ${
                isPhoneLandscape ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-xs'
              }`}
            >
              <Sparkles className={isPhoneLandscape ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
              Hiburan (For Fun)
            </span>
          </div>

          {/* Kotak Peringatan Tegas Anti-Judi */}
          <div
            className={`flex items-start gap-2.5 rounded-2xl border-2 border-rose-300 bg-rose-50/95 text-rose-950 leading-snug ${
              isPhoneLandscape ? 'px-3 py-2 text-[11px]' : 'px-4 py-3 text-xs sm:text-[13px]'
            }`}
          >
            <AlertTriangle
              className={`shrink-0 text-rose-600 mt-0.5 ${
                isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'
              }`}
            />
            <p className="font-bold">{CASINO_TOPUP_ANTI_GAMBLING_NOTICE}</p>
          </div>

          {/* Stepper Nominal -$1 / +$1 (Rentang $1 s/d $100, tanpa shortcut & tanpa ketik manual) */}
          <div
            className={`rounded-2xl border border-[#DFD2BC] bg-[#FAF6EE] ${
              isPhoneLandscape ? 'p-2.5 space-y-2' : 'p-4 space-y-3'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-extrabold uppercase tracking-wider text-[#5C4B38] ${
                  isPhoneLandscape ? 'text-[10px]' : 'text-xs'
                }`}
              >
                Atur Nominal Top Up ($1 – $100)
              </span>
              <span
                className={`rounded-full bg-[#EFE5D4] px-2 py-0.5 font-bold text-[#6E5221] ${
                  isPhoneLandscape ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                Step $1 / klik
              </span>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleDecrement}
                disabled={selectedAmount <= CASINO_TOPUP_MIN || submitting}
                aria-label="Kurangi nominal $1"
                className={`inline-flex items-center justify-center rounded-2xl border-2 border-[#CBB692] bg-white hover:bg-[#F3E9D6] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed font-black text-[#241D15] shadow-sm transition select-none ${
                  isPhoneLandscape ? 'h-10 w-12' : 'h-12 w-14'
                }`}
              >
                <Minus className={isPhoneLandscape ? 'w-4 h-4 stroke-[3]' : 'w-5 h-5 stroke-[3]'} />
              </button>

              <div
                aria-live="polite"
                aria-label={`Nominal Top Up $${selectedAmount}`}
                className={`min-w-[120px] flex flex-col items-center justify-center rounded-2xl border-2 border-[#D4AF37]/75 bg-[#FFFDF8] shadow-inner select-none ${
                  isPhoneLandscape ? 'px-4 py-1.5' : 'px-6 py-2.5'
                }`}
              >
                <span
                  className={`font-mono font-black text-[#1C6E52] leading-none ${
                    isPhoneLandscape ? 'text-2xl' : 'text-3xl'
                  }`}
                >
                  ${selectedAmount}
                </span>
                <span className="text-[10px] font-bold text-[#7A6244] mt-0.5">
                  Min ${CASINO_TOPUP_MIN} · Maks ${CASINO_TOPUP_MAX}
                </span>
              </div>

              <button
                type="button"
                onClick={handleIncrement}
                disabled={selectedAmount >= CASINO_TOPUP_MAX || submitting}
                aria-label="Tambah nominal $1"
                className={`inline-flex items-center justify-center rounded-2xl border-2 border-[#1C6E52] bg-[#1C6E52] hover:bg-[#155941] active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed font-black text-white shadow-sm transition select-none ${
                  isPhoneLandscape ? 'h-10 w-12' : 'h-12 w-14'
                }`}
              >
                <Plus className={isPhoneLandscape ? 'w-4 h-4 stroke-[3]' : 'w-5 h-5 stroke-[3]'} />
              </button>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleRequestTopUp}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#134D39] hover:brightness-110 active:scale-[0.99] disabled:opacity-50 font-extrabold text-white shadow-lg transition ${
                isPhoneLandscape ? 'h-9 px-3 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
              }`}
            >
              <Coins className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#FDE68A]' : 'w-4 h-4 text-[#FDE68A]'} />
              <span>Ajukan Top Up (${selectedAmount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* === POP-UP PERINGATAN WAJIB BAHAYA JUDI (SEBELUM SALDO BERTAMBAH) === */}
      {pendingAmount !== null && (
        <div
          className={`fixed inset-0 z-[60] flex items-center justify-center bg-[#110C08]/75 backdrop-blur-md ${
            isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="gambling-warning-title"
          onClick={(e) => {
            e.stopPropagation();
            if (!submitting) setPendingAmount(null);
          }}
        >
          <div
            className={`w-full max-w-md max-h-[92dvh] flex flex-col border-2 border-rose-400 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden ${
              isPhoneLandscape ? 'rounded-2xl' : 'rounded-3xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`shrink-0 flex items-center gap-3 bg-gradient-to-r from-rose-600 to-amber-600 text-white ${
                isPhoneLandscape ? 'px-4 py-2.5' : 'px-5 py-4'
              }`}
            >
              <div
                className={`flex shrink-0 items-center justify-center rounded-xl bg-white/20 ${
                  isPhoneLandscape ? 'h-8 w-8' : 'h-10 w-10 rounded-2xl'
                }`}
              >
                <ShieldAlert className={isPhoneLandscape ? 'w-4 h-4' : 'w-6 h-6'} />
              </div>
              <div className="min-w-0">
                <h3
                  id="gambling-warning-title"
                  className={`font-display font-extrabold leading-tight ${
                    isPhoneLandscape ? 'text-sm' : 'text-base sm:text-lg'
                  }`}
                >
                  Peringatan Bahaya Judi
                </h3>
                <p
                  className={`text-rose-100 ${
                    isPhoneLandscape ? 'text-[10px]' : 'text-xs'
                  }`}
                >
                  Konfirmasi wajib sebelum menambah +${pendingAmount} chip simulasi
                </p>
              </div>
            </div>

            <div
              className={`flex-1 min-h-0 overflow-y-auto ${
                isPhoneLandscape ? 'p-3 space-y-2.5' : 'p-5 space-y-4'
              }`}
            >
              <div
                className={`flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 text-rose-950 leading-relaxed ${
                  isPhoneLandscape ? 'p-2.5 text-xs' : 'p-3.5 text-sm'
                }`}
              >
                <AlertTriangle
                  className={`shrink-0 text-rose-600 mt-0.5 ${
                    isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'
                  }`}
                />
                <div className="space-y-1.5">
                  <p className="font-bold">{CASINO_TOPUP_ANTI_GAMBLING_NOTICE}</p>
                  <p className="text-rose-900/90">{CASINO_TOPUP_WARNING_MESSAGE}</p>
                </div>
              </div>

              <div className="flex flex-row items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingAmount(null)}
                  className={`rounded-xl border border-[#D4C3A8] bg-white hover:bg-[#FAF5EB] font-bold text-[#3B2E20] transition ${
                    isPhoneLandscape ? 'h-9 px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmAfterWarning()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#14553F] hover:brightness-110 disabled:opacity-50 font-extrabold text-white shadow-lg transition ${
                    isPhoneLandscape ? 'h-9 px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {submitting
                      ? 'Menambahkan...'
                      : `Saya Paham, Tambah Chip (+$${pendingAmount})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
