import React from 'react';
import { Coins, Gamepad2, Shield, X } from 'lucide-react';
import { CASINO_DOOR_GUARD_MESSAGE } from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

/**
 * Dialog ramah dari 2 Bodyguard Security di pintu VIP Casino Room
 * ketika pemain dengan saldo $0 mencoba masuk kasino atau duduk di meja kasino.
 */
export const SecurityGuardModal: React.FC = () => {
  const { isShortLandscape } = useDeviceMode();
  const message = usePlatformStore((s) => s.securityBlockMessage);
  const setSecurityBlockMessage = usePlatformStore((s) => s.setSecurityBlockMessage);
  const setTopUpModalOpen = usePlatformStore((s) => s.setTopUpModalOpen);
  const changeRoom = usePlatformStore((s) => s.changeRoom);

  if (!message) return null;

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/65 backdrop-blur-sm ${
        isShortLandscape ? 'p-2' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      onClick={() => setSecurityBlockMessage(null)}
    >
      <div
        className="w-full max-w-md rounded-3xl border-2 border-amber-400/70 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#1E2430] to-[#2D3648] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 border border-amber-300/40">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold">
                Security VIP Casino
              </h3>
              <p className="text-[11px] text-slate-300">Penjagaan Pintu Masuk VIP</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSecurityBlockMessage(null)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 transition"
            aria-label="Tutup pesan Security"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-[#3B2E20] leading-relaxed">
            {message || CASINO_DOOR_GUARD_MESSAGE}
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setSecurityBlockMessage(null);
                setTopUpModalOpen(true);
              }}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#14553F] hover:brightness-110 px-4 py-2.5 text-sm font-extrabold text-white shadow-md transition"
            >
              <Coins className="w-4 h-4 text-[#FDE68A]" />
              Isi Chip Simulasi Gratis (Counter Top Up)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSecurityBlockMessage(null);
                  void changeRoom('classic_board_lounge');
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE5D4] px-3 py-2 text-xs font-extrabold text-[#241D15] transition"
              >
                <Gamepad2 className="w-4 h-4 text-[#1C6E52]" />
                Catur &amp; Mahjong
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecurityBlockMessage(null);
                  void changeRoom('card_club_room');
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE5D4] px-3 py-2 text-xs font-extrabold text-[#241D15] transition"
              >
                <Gamepad2 className="w-4 h-4 text-[#9E2A2B]" />
                Capsa Banting
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
