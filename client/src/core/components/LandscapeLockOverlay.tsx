import React, { useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';

interface LandscapeLockOverlayProps {
  visible: boolean;
  isPausedInGame?: boolean;
}

/**
 * Overlay layar penuh (z-index tertinggi) yang memblokir mode Portrait di HP & Tablet.
 * Menyediakan tombol opsional Fullscreen + Orientation Lock dengan graceful fallback untuk iOS Safari.
 */
export const LandscapeLockOverlay: React.FC<LandscapeLockOverlayProps> = ({
  visible,
  isPausedInGame = false,
}) => {
  const [locking, setLocking] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  if (!visible) return null;

  const handleFullscreenLandscape = async () => {
    setLocking(true);
    setFallbackNotice(null);
    let locked = false;

    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen();
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
    } catch {
      // Abaikan jika browser menolak fullscreen (mis. iOS Safari)
    }

    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary') => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        locked = true;
      }
    } catch {
      locked = false;
    }

    setLocking(false);

    if (!locked) {
      setFallbackNotice(
        'Browser ini (seperti iOS Safari) memerlukan pemutaran manual. Pastikan kunci rotasi layar tidak aktif lalu miringkan perangkat Anda.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-[#19130D] via-[#241B12] to-[#120D08] text-[#FFFDF8] px-6 py-8 text-center select-none touch-none"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="landscape-lock-title"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Latar aksen emas halus */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-64 rounded-full bg-[#D4AF37] blur-3xl" />
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 h-64 w-64 rounded-full bg-[#1C6E52] blur-3xl" />
      </div>

      <div className="relative max-w-sm w-full rounded-3xl border-2 border-[#D4AF37]/65 bg-[#231B13]/95 backdrop-blur-md p-6 shadow-2xl space-y-5">
        {/* Animasi ikon HP berputar */}
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-[#D4AF37]/20 to-[#1C6E52]/25 border border-[#D4AF37]/50 relative">
          <div className="animate-rotate-phone text-[#FACC15]">
            <Smartphone className="w-12 h-12 stroke-[2]" />
          </div>
          <RotateCw className="w-5 h-5 text-emerald-300 absolute bottom-2.5 right-2.5 animate-spin-slow" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE68A]">
            Mode Landscape Wajib
          </div>
          <h2
            id="landscape-lock-title"
            className="font-display text-xl font-extrabold leading-snug text-white"
          >
            Putar perangkat ke mode Landscape untuk bermain
          </h2>
          <p className="text-sm text-[#DDD0BC] leading-relaxed">
            3D Casino Lounge, Mahjong, Catur, Blackjack, dan Capsa Banting dirancang optimal dalam
            tampilan layar lebar (horizontal).
          </p>
        </div>

        {isPausedInGame && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-3.5 py-2 text-xs font-bold text-amber-200">
            ⏸ Timer permainan otomatis dijeda selama layar berada di mode Portrait.
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={locking}
            onClick={() => void handleFullscreenLandscape()}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#B5861D] hover:brightness-110 active:scale-[0.98] disabled:opacity-60 px-4 py-3 text-sm font-extrabold text-[#1A130B] shadow-lg transition"
          >
            <Maximize2 className="w-4 h-4" />
            {locking ? 'Mengunci Landscape...' : 'Fullscreen & Kunci Landscape'}
          </button>

          {fallbackNotice && (
            <p className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs text-amber-100/90 leading-relaxed">
              {fallbackNotice}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
