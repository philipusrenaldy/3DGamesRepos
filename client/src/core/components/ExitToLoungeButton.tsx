import React, { useState } from 'react';
import { AlertTriangle, DoorOpen, Menu } from 'lucide-react';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

export interface ExitToLoungeButtonProps {
  tableName: string;
  isGameInProgress: boolean;
  onLeaveTable: () => void;
  exitLabel?: string;
  compactExitLabel?: string;
}

/**
 * Tombol permanen di pojok kiri atas HUD setiap meja game agar pemain selalu
 * melihat jalur "Keluar ke Casino Lounge" / "Keluar ke VIP Casino" (dengan konfirmasi
 * singkat bila game sedang berlangsung) + tombol cepat Menu / Pause.
 */
export const ExitToLoungeButton: React.FC<ExitToLoungeButtonProps> = ({
  tableName,
  isGameInProgress,
  onLeaveTable,
  exitLabel = 'Keluar ke Casino Lounge',
  compactExitLabel = 'Lounge',
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const { isCompactHUD, isPhoneLandscape, isTouchDevice } = useDeviceMode();

  const handleExitClick = () => {
    if (isGameInProgress) {
      setConfirmOpen(true);
      return;
    }
    onLeaveTable();
  };

  return (
    <>
      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={handleExitClick}
          className={`inline-flex items-center justify-center bg-rose-600 hover:bg-rose-500 active:scale-95 border border-rose-300/60 font-extrabold text-white shadow-md transition ${
            isPhoneLandscape
              ? 'h-7 gap-1 rounded-lg px-2 text-[11px]'
              : isCompactHUD
              ? 'h-8 gap-1.5 rounded-xl px-2.5 text-xs'
              : 'gap-1.5 rounded-xl px-3.5 py-2 text-[13px] sm:text-sm'
          }`}
          title={exitLabel}
        >
          <DoorOpen className={isPhoneLandscape ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
          <span>{isCompactHUD ? compactExitLabel : exitLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setPauseMenuOpen(true)}
          className={`inline-flex items-center justify-center bg-[#181410]/90 hover:bg-[#2B231B] active:scale-95 border border-[#D4AF37]/55 font-bold text-[#FFF7E2] shadow-md transition ${
            isPhoneLandscape
              ? 'h-7 w-7 rounded-lg'
              : isCompactHUD
              ? 'h-8 w-8 rounded-xl'
              : 'gap-1.5 rounded-xl px-3 py-2 text-[13px] sm:text-sm'
          }`}
          title={isTouchDevice ? 'Buka Menu Pause' : 'Buka Menu Pause & Navigasi (ESC)'}
          aria-label="Buka Menu Pause"
        >
          <Menu className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#FACC15]' : 'w-4 h-4 text-[#FACC15]'} />
          {!isTouchDevice && !isCompactHUD && (
            <kbd className="font-mono text-xs font-extrabold text-[#FACC15]">ESC</kbd>
          )}
        </button>
      </div>

      {confirmOpen && (
        <div
          className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/70 backdrop-blur-sm ${
            isPhoneLandscape ? 'p-2' : 'p-4'
          }`}
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className={`w-full max-w-md border-2 border-[#D4AF37]/60 bg-[#FFFDF9] text-[#241D15] shadow-2xl max-h-[92dvh] overflow-y-auto ${
              isPhoneLandscape ? 'rounded-2xl p-3.5' : 'rounded-3xl p-5 sm:p-6'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 ${
                  isPhoneLandscape ? 'h-8 w-8' : 'h-11 w-11 rounded-2xl'
                }`}
              >
                <AlertTriangle className={isPhoneLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
              </div>
              <div>
                <h3
                  className={`font-display font-extrabold text-[#1E1710] ${
                    isPhoneLandscape ? 'text-sm' : 'text-lg'
                  }`}
                >
                  Keluar ke Casino Lounge?
                </h3>
                <p
                  className={`text-[#5C4B38] mt-1 leading-relaxed ${
                    isPhoneLandscape ? 'text-xs' : 'text-sm'
                  }`}
                >
                  Permainan di <strong>{tableName}</strong> sedang berlangsung. Jika keluar
                  sekarang, Anda akan berdiri dari kursi dan kembali ke area Casino Lounge 3D.
                </p>
              </div>
            </div>

            <div className={`flex items-center justify-end gap-2 ${isPhoneLandscape ? 'mt-3' : 'mt-5'}`}>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className={`rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] font-bold text-[#3B2E20] transition ${
                  isPhoneLandscape ? 'h-8 px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
                }`}
              >
                Lanjut Main
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onLeaveTable();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-extrabold text-white shadow transition ${
                  isPhoneLandscape ? 'h-8 px-3 text-xs' : 'min-h-[44px] px-4 py-2 text-sm'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5" />
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
