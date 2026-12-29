import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  DoorOpen,
  Home,
  Play,
  SlidersHorizontal,
  UserCog,
  X,
} from 'lucide-react';
import { getRoomMeta } from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

export const PauseMenuModal: React.FC = () => {
  const { isTouchDevice, isShortLandscape } = useDeviceMode();
  const isOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const currentRoom = usePlatformStore((s) => s.currentRoom);
  const activeTable = usePlatformStore((s) => s.activeTable);
  const viewerSeat = usePlatformStore((s) => s.viewerSeat);
  const cameraMode = usePlatformStore((s) => s.cameraMode);
  const toggleCameraMode = usePlatformStore((s) => s.toggleCameraMode);
  const graphicsQuality = usePlatformStore((s) => s.graphicsQuality);
  const toggleGraphicsQuality = usePlatformStore((s) => s.toggleGraphicsQuality);
  const setIsEditingAvatar = usePlatformStore((s) => s.setIsEditingAvatar);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const setHowToPlayOpen = usePlatformStore((s) => s.setHowToPlayOpen);
  const setLoungeGuideOpen = usePlatformStore((s) => s.setLoungeGuideOpen);
  const isHowToPlayOpen = usePlatformStore((s) => s.isHowToPlayOpen);
  const setTimerPaused = usePlatformStore((s) => s.setTimerPaused);
  const leaveTable = usePlatformStore((s) => s.leaveTable);
  const backToHub = usePlatformStore((s) => s.backToHub);

  const [confirmAction, setConfirmAction] = useState<'lounge' | 'hub' | null>(null);

  const inTable = Boolean(activeTable);
  const isPlayingMatch = Boolean(
    inTable && viewerSeat !== null && activeTable?.status === 'playing'
  );

  // Reset konfirmasi saat modal ditutup
  useEffect(() => {
    if (!isOpen) setConfirmAction(null);
  }, [isOpen]);

  // Jeda timer giliran otomatis ketika Pause Menu atau Avatar Studio terbuka di dalam meja game
  useEffect(() => {
    if (!inTable || viewerSeat === null) return;
    if (isOpen || isEditingAvatar) {
      setTimerPaused(true, isEditingAvatar ? 'Sedang mengedit avatar' : 'Menu Pause terbuka');
    } else if (!isHowToPlayOpen) {
      setTimerPaused(false);
    }
  }, [isOpen, isEditingAvatar, inTable, viewerSeat, isHowToPlayOpen, setTimerPaused]);

  if (!isOpen) return null;

  const handleOpenGuide = () => {
    setPauseMenuOpen(false);
    if (inTable) {
      setHowToPlayOpen(true);
    } else {
      setLoungeGuideOpen(true);
    }
  };

  const handleEditAvatar = () => {
    setPauseMenuOpen(false);
    setIsEditingAvatar(true);
  };

  const handleRequestLeaveToLounge = () => {
    if (isPlayingMatch) {
      setConfirmAction('lounge');
      return;
    }
    setPauseMenuOpen(false);
    void leaveTable();
  };

  const handleRequestBackToHub = () => {
    if (isPlayingMatch) {
      setConfirmAction('hub');
      return;
    }
    setPauseMenuOpen(false);
    backToHub();
  };

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#18130E]/65 backdrop-blur-sm ${
        isShortLandscape ? 'p-2' : 'p-4'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-menu-title"
      onClick={() => setPauseMenuOpen(false)}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-3xl border-2 border-[#D4AF37]/60 bg-[#FFFDF9] text-[#241D15] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`shrink-0 flex items-center justify-between gap-3 border-b border-[#E7DAC4] bg-gradient-to-r from-[#FFFDF9] to-[#F4EBDC] ${
            isShortLandscape ? 'px-4 py-2.5' : 'px-6 py-4'
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="pause-menu-title"
                className={`font-display font-extrabold text-[#1E1710] ${
                  isShortLandscape ? 'text-base' : 'text-xl'
                }`}
              >
                Menu Pause &amp; Keluar
              </h2>
              {!isTouchDevice && (
                <kbd className="rounded-lg bg-[#241D15] px-2 py-0.5 font-mono text-xs font-bold text-[#FACC15]">
                  ESC
                </kbd>
              )}
            </div>
            <p className="text-xs sm:text-[13px] text-[#6A5744] mt-0.5">
              {inTable ? `Sedang di ${activeTable?.name}` : `Sedang di ${getRoomMeta(currentRoom).name}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPauseMenuOpen(false)}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl p-2 text-[#5C4B38] hover:bg-[#EFE5D4] transition"
            aria-label="Tutup menu pause"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isShortLandscape ? 'p-3.5 space-y-2' : 'p-5 space-y-2.5'
          }`}
        >
          {confirmAction ? (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/90 p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-rose-950">
                    {confirmAction === 'lounge'
                      ? 'Keluar ke Casino Lounge?'
                      : 'Keluar ke Beranda / Avatar Studio?'}
                  </h3>
                  <p className="text-sm text-rose-900/85 mt-1 leading-relaxed">
                    Permainan di <strong>{activeTable?.name}</strong> sedang berlangsung. Anda yakin
                    ingin meninggalkan meja sekarang?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[44px] rounded-xl border border-[#D4C3A8] bg-white hover:bg-[#FAF5EB] px-4 py-2 text-sm font-bold text-[#3B2E20] transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPauseMenuOpen(false);
                    if (confirmAction === 'lounge') {
                      void leaveTable();
                    } else {
                      backToHub();
                    }
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-extrabold text-white shadow transition"
                >
                  {confirmAction === 'lounge' ? 'Ya, Keluar ke Lounge' : 'Ya, Keluar ke Beranda'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 1. Lanjutkan */}
              <button
                type="button"
                onClick={() => setPauseMenuOpen(false)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-[#1C6E52] to-[#14553F] hover:brightness-110 font-extrabold text-white shadow-md transition ${
                  isShortLandscape ? 'h-9 px-3 text-xs' : 'min-h-[44px] rounded-2xl px-5 py-3 text-[15px]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Play className={isShortLandscape ? 'w-4 h-4 fill-current' : 'w-5 h-5 fill-current'} />
                  Lanjutkan
                </span>
                {!isTouchDevice && (
                  <span className="text-[11px] font-semibold text-emerald-100/90">ESC</span>
                )}
              </button>

              {/* 2. Cara Bermain */}
              <button
                type="button"
                onClick={handleOpenGuide}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] hover:bg-[#F2E9D8] font-bold text-[#241D15] transition ${
                  isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <BookOpen className={isShortLandscape ? 'w-4 h-4 text-[#B8860B]' : 'w-5 h-5 text-[#B8860B]'} />
                  Cara Bermain
                </span>
                <span className="text-[11px] font-semibold text-[#6E5C49]">
                  {inTable ? 'Aturan Game' : 'Kontrol Lounge'}
                </span>
              </button>

              {/* 3. Ganti Kamera FPV / TPV */}
              {inTable && viewerSeat !== null && (
                <button
                  type="button"
                  onClick={() => {
                    toggleCameraMode();
                  }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] hover:bg-[#F2E9D8] font-bold text-[#241D15] transition ${
                    isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Camera className={isShortLandscape ? 'w-4 h-4 text-[#1C6E52]' : 'w-5 h-5 text-[#1C6E52]'} />
                    Ganti Kamera FPV / TPV
                  </span>
                  <span className="rounded-lg bg-[#241D15] px-2 py-0.5 text-[11px] font-extrabold text-[#FACC15]">
                    {cameraMode.toUpperCase()}
                  </span>
                </button>
              )}

              {/* 3b. Kualitas Grafis Tinggi / Sedang */}
              <button
                type="button"
                onClick={toggleGraphicsQuality}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] hover:bg-[#F2E9D8] font-bold text-[#241D15] transition ${
                  isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <SlidersHorizontal
                    className={
                      isShortLandscape ? 'w-4 h-4 text-[#B8860B]' : 'w-5 h-5 text-[#B8860B]'
                    }
                  />
                  Kualitas Grafis 3D
                </span>
                <span
                  className={`rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold ${
                    graphicsQuality === 'high'
                      ? 'bg-[#1C6E52] text-white'
                      : 'bg-amber-200 text-amber-950'
                  }`}
                >
                  {graphicsQuality === 'high' ? 'Tinggi' : 'Sedang'}
                </span>
              </button>

              {/* 4. Edit Avatar */}
              <button
                type="button"
                onClick={handleEditAvatar}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border border-[#DFD2BC] bg-[#FAF6EE] hover:bg-[#F2E9D8] font-bold text-[#241D15] transition ${
                  isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <UserCog className={isShortLandscape ? 'w-4 h-4 text-[#1F4E8C]' : 'w-5 h-5 text-[#1F4E8C]'} />
                  Edit Avatar
                </span>
                <span className="text-[11px] font-semibold text-[#6E5C49]">Kustomisasi 3D</span>
              </button>

              <div className={isShortLandscape ? 'my-1 border-t border-[#ECE1CE]' : 'my-2 border-t border-[#ECE1CE]'} />

              {/* 5. Keluar ke Lounge (saat di dalam meja game) */}
              {inTable && (
                <button
                  type="button"
                  onClick={handleRequestLeaveToLounge}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 font-extrabold text-amber-950 transition ${
                    isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <DoorOpen className={isShortLandscape ? 'w-4 h-4 text-amber-700' : 'w-5 h-5 text-amber-700'} />
                    Keluar ke Lounge
                  </span>
                  <span className="text-[11px] font-bold text-amber-800">Berdiri dari Meja</span>
                </button>
              )}

              {/* 6. Keluar ke Beranda */}
              <button
                type="button"
                onClick={handleRequestBackToHub}
                className={`w-full flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 font-extrabold text-rose-900 transition ${
                  isShortLandscape ? 'h-9 px-3 text-xs' : 'rounded-2xl px-5 py-3 text-[15px]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Home className={isShortLandscape ? 'w-4 h-4 text-rose-600' : 'w-5 h-5 text-rose-600'} />
                  Keluar ke Beranda
                </span>
                <span className="text-[11px] font-bold text-rose-700">Avatar Studio</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
