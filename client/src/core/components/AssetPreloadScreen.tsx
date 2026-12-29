import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Loader2 } from 'lucide-react';
import {
  PRELOAD_MANIFEST,
  preloadAllBlenderAssets,
  PreloadProgressState,
} from '../assets/blenderAssets';
import { useDeviceMode } from '../useDeviceMode';

const GAMEPLAY_TIPS = [
  'Semua 8 meja game kini berada di satu Grand Open-Plan Hall tanpa pintu tertutup — jalan bebas dengan WASD atau Floating WASD!',
  'Gunakan Klik Kanan + Geser (Desktop) atau Geser 1 Jari (HP) untuk memutar kamera TPV, dan tekan [V] untuk ganti sudut pandang FPV / TPV.',
  'Kunjungi Counter Top Up di Atrium Tengah jika saldo chip simulasi VIP Casino Anda habis ($0).',
  'Classic Lounge (Catur & Mahjong), Board Games (Ludo, Ular Tangga, Othello), dan Card Club (Capsa Banting) 100% gratis tanpa chip!',
  'Gunakan tombol Teleport Zona di pojok kanan atas untuk langsung melompat ke area favorit Anda.',
];

export interface AssetPreloadScreenProps {
  nickname: string;
  onComplete: () => void;
}

export const AssetPreloadScreen: React.FC<AssetPreloadScreenProps> = ({
  nickname,
  onComplete,
}) => {
  const { isShortLandscape } = useDeviceMode();
  const [progress, setProgress] = useState<PreloadProgressState>({
    percent: 0,
    label: 'Memuat Grand Hall...',
    loadedCount: 0,
    totalCount: PRELOAD_MANIFEST.length,
  });
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTipIndex((i) => (i + 1) % GAMEPLAY_TIPS.length);
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void preloadAllBlenderAssets((state) => {
      if (!cancelled) {
        setProgress(state);
      }
    }).then(() => {
      if (cancelled) return;
      // Short graceful beat at 100% so user sees completion before smooth reveal
      setTimeout(() => {
        if (!cancelled) onComplete();
      }, 260);
    });

    return () => {
      cancelled = true;
    };
  }, [onComplete]);

  const isDone = progress.percent >= 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-[#1C1610] via-[#271F17] to-[#15110C] text-[#FFFDF7] p-4 sm:p-6">
      {/* Decorative warm ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-[#D4AF37]/15 blur-3xl" />
        <div className="absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div
        className={`relative w-full max-w-xl rounded-3xl border-2 border-[#D4AF37]/55 bg-[#241C14]/95 backdrop-blur-xl shadow-2xl ${
          isShortLandscape ? 'p-4 space-y-3' : 'p-6 sm:p-8 space-y-6'
        }`}
      >
        {/* Header */}
        <div className="flex items-center gap-3.5">
          <div
            className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E3BE4B] to-[#A67818] text-[#1C1409] shadow-lg ${
              isShortLandscape ? 'h-10 w-10' : 'h-14 w-14'
            }`}
          >
            {isDone ? (
              <CheckCircle2 className={isShortLandscape ? 'w-5 h-5' : 'w-7 h-7'} />
            ) : (
              <Sparkles className={isShortLandscape ? 'w-5 h-5 animate-pulse' : 'w-7 h-7 animate-pulse'} />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#E5C158]">
              Grand Open-Plan Luxury Hall · Draco 3D
            </div>
            <h1
              className={`font-display font-extrabold text-white truncate ${
                isShortLandscape ? 'text-lg' : 'text-2xl sm:text-3xl'
              }`}
            >
              Selamat Datang, {nickname || 'Tamu VIP'}!
            </h1>
          </div>
        </div>

        {/* Progress Bar 0% -> 100% */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
            <span className="inline-flex items-center gap-2 text-[#F5E7C4]">
              {!isDone && <Loader2 className="w-4 h-4 animate-spin text-[#E5C158]" />}
              {progress.label}
            </span>
            <span className="font-mono text-base sm:text-lg font-black text-[#FACC15]">
              {progress.percent}%
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-full overflow-hidden rounded-full bg-[#120E0A] border border-[#D4AF37]/40 p-0.5 shadow-inner">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#1E8E65] via-[#D4AF37] to-[#FDE047] transition-all duration-200 ease-out"
              style={{ width: `${Math.max(4, progress.percent)}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#C8B89A]">
            <span>Preload aset Blender terkompresi Draco</span>
            <span className="font-mono">
              {progress.loadedCount}/{progress.totalCount} paket
            </span>
          </div>
        </div>

        {/* Tips Bermain */}
        <div
          className={`rounded-2xl border border-[#D4AF37]/30 bg-[#1A140E]/85 ${
            isShortLandscape ? 'px-3.5 py-2.5' : 'px-4 py-3.5'
          }`}
        >
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#E5C158] mb-1">
            Tips Bermain
          </div>
          <p className="text-xs sm:text-[13px] text-[#EFE4CE] leading-relaxed">
            {GAMEPLAY_TIPS[tipIndex]}
          </p>
        </div>
      </div>
    </div>
  );
};
