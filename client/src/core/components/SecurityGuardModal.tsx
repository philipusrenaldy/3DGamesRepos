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
        isShortLandscape ? 'p-1.5' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      onClick={() => setSecurityBlockMessage(null)}
    >
      <div
        className={`w-full max-w-md max-h-[92dvh] flex flex-col border-2 border-amber-400/70 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden ${
          isShortLandscape ? 'rounded-2xl' : 'rounded-3xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`shrink-0 flex items-center justify-between gap-3 bg-gradient-to-r from-[#1E2430] to-[#2D3648] text-white ${
            isShortLandscape ? 'px-4 py-2' : 'px-5 py-3.5'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 border border-amber-300/40 ${
                isShortLandscape ? 'h-7 w-7' : 'h-9 w-9'
              }`}
            >
              <Shield className={isShortLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
            </div>
            <div>
              <h3 className={`font-display font-extrabold ${isShortLandscape ? 'text-sm' : 'text-base'}`}>
                Security VIP Casino
              </h3>
              {!isShortLandscape && (
                <p className="text-[11px] text-slate-300">Penjagaan Pintu Masuk VIP</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSecurityBlockMessage(null)}
            className="h-8 w-8 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 transition"
            aria-label="Tutup pesan Security"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isShortLandscape ? 'p-3 space-y-2.5' : 'p-5 space-y-4'
          }`}
        >
          <p className={`text-[#3B2E20] leading-relaxed ${isShortLandscape ? 'text-xs' : 'text-sm'}`}>
            {message || CASINO_DOOR_GUARD_MESSAGE}
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setSecurityBlockMessage(null);
                setTopUpModalOpen(true);
              }}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#14553F] hover:brightness-110 font-extrabold text-white shadow-md transition ${
                isShortLandscape ? 'h-9 px-3 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
              }`}
            >
              <Coins className="w-4 h-4 text-[#FDE68A]" />
              Isi Chip Simulasi Gratis (Counter Top Up)
            </button>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setSecurityBlockMessage(null);
                  void changeRoom('classic_board_lounge');
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE5D4] font-extrabold text-[#241D15] transition ${
                  isShortLandscape ? 'h-8 px-2 text-[10px]' : 'min-h-[42px] px-2.5 py-2 text-xs'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[#1C6E52] shrink-0" />
                <span className="truncate">Catur / Domino</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecurityBlockMessage(null);
                  void changeRoom('card_club_room');
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE5D4] font-extrabold text-[#241D15] transition ${
                  isShortLandscape ? 'h-8 px-2 text-[10px]' : 'min-h-[42px] px-2.5 py-2 text-xs'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[#9E2A2B] shrink-0" />
                <span className="truncate">Capsa / Warna</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecurityBlockMessage(null);
                  void changeRoom('board_games_room');
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border border-[#D4C3A8] bg-[#FAF6EE] hover:bg-[#EFE5D4] font-extrabold text-[#241D15] transition ${
                  isShortLandscape ? 'h-8 px-2 text-[10px]' : 'min-h-[42px] px-2.5 py-2 text-xs'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                <span className="truncate">Ludo / Othello</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
