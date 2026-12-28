import React, { useState } from 'react';
import { AlertTriangle, DoorOpen, Menu } from 'lucide-react';
import { usePlatformStore } from '../usePlatformStore';

export interface ExitToLoungeButtonProps {
  tableName: string;
  isGameInProgress: boolean;
  onLeaveTable: () => void;
}

/**
 * Tombol permanen di pojok kiri atas HUD setiap meja game agar pemain selalu
 * melihat jalur "Keluar ke Casino Lounge" (dengan konfirmasi singkat bila game
 * sedang berlangsung) + tombol cepat Menu ESC.
 */
export const ExitToLoungeButton: React.FC<ExitToLoungeButtonProps> = ({
  tableName,
  isGameInProgress,
  onLeaveTable,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);

  const handleExitClick = () => {
    if (isGameInProgress) {
      setConfirmOpen(true);
      return;
    }
    onLeaveTable();
  };

  return (
    <>
      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleExitClick}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-300/60 px-3.5 py-2 text-[13px] sm:text-sm font-extrabold text-white shadow-lg transition"
          title="Keluar dari meja dan kembali ke 3D Casino Lounge"
        >
          <DoorOpen className="w-4 h-4 shrink-0" />
          <span>Keluar ke Casino Lounge</span>
        </button>

        <button
          type="button"
          onClick={() => setPauseMenuOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#181410]/90 hover:bg-[#2B231B] border border-[#D4AF37]/55 px-3 py-2 text-[13px] sm:text-sm font-bold text-[#FFF7E2] shadow-lg transition"
          title="Buka Menu Pause & Navigasi (ESC)"
        >
          <Menu className="w-4 h-4 text-[#FACC15]" />
          <kbd className="font-mono text-xs font-extrabold text-[#FACC15]">ESC</kbd>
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
            className="w-full max-w-md rounded-3xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9] p-6 text-[#241D15] shadow-2xl"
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
                className="rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE6D6] px-4 py-2.5 text-sm font-bold text-[#3B2E20] transition"
              >
                Lanjut Main
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onLeaveTable();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-sm font-extrabold text-white shadow transition"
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
