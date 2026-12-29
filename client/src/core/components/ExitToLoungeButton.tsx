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
  const { isCompactHUD, isTouchDevice } = useDeviceMode();

  const handleExitClick = () => {
    if (isGameInProgress) {
      setConfirmOpen(true);
      return;
    }
    onLeaveTable();
  };

  return (
    <>
      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={handleExitClick}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 border border-rose-300/60 font-extrabold text-white shadow-lg transition ${
            isCompactHUD
              ? 'min-h-[38px] px-2.5 py-1.5 text-xs'
              : 'px-3.5 py-2 text-[13px] sm:text-sm'
          }`}
          title={exitLabel}
        >
          <DoorOpen className="w-4 h-4 shrink-0" />
          <span>{isCompactHUD ? compactExitLabel : exitLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setPauseMenuOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#181410]/90 hover:bg-[#2B231B] active:scale-95 border border-[#D4AF37]/55 font-bold text-[#FFF7E2] shadow-lg transition ${
            isCompactHUD
              ? 'min-h-[38px] min-w-[38px] px-2.5 py-1.5 text-xs'
              : 'px-3 py-2 text-[13px] sm:text-sm'
          }`}
          title={isTouchDevice ? 'Buka Menu Pause' : 'Buka Menu Pause & Navigasi (ESC)'}
          aria-label="Buka Menu Pause"
        >
          <Menu className="w-4 h-4 text-[#FACC15]" />
          {!isTouchDevice && (
            <kbd className="font-mono text-xs font-extrabold text-[#FACC15]">ESC</kbd>
          )}
        </button>
      </div>

      {confirmOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9] p-5 sm:p-6 text-[#241D15] shadow-2xl max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#1E1710]">
                  Keluar ke Casino Lounge?
                </h3>
                <p className="text-sm text-[#5C4B38] mt-1.5 leading-relaxed">
                  Permainan di <strong>{tableName}</strong> sedang berlangsung. Jika keluar
                  sekarang, Anda akan berdiri dari kursi dan kembali ke area Casino Lounge 3D.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] px-4 py-2 text-sm font-bold text-[#3B2E20] transition"
              >
                Lanjut Main
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onLeaveTable();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-extrabold text-white shadow transition"
              >
                <DoorOpen className="w-4 h-4" />
                Ya, Keluar ke Lounge
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
