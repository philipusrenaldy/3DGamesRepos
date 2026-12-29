import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Hand } from 'lucide-react';
import type { NearbyInteractable } from '../scene/loungeLayout';
import { resetVirtualWASD, setVirtualWASD, VirtualWASDState } from '../scene/virtualInput';
import type { CameraMode } from '../usePlatformStore';

interface FloatingMobileControlsProps {
  visible: boolean;
  nearbyInteractable: NearbyInteractable | null;
  loungeCameraMode: CameraMode;
  isCompact: boolean;
  isPhoneLandscape?: boolean;
  onInteractNearby: (target: NearbyInteractable) => void;
  onToggleLoungeCamera: () => void;
}

const IDLE_KEYS: VirtualWASDState = { w: false, a: false, s: false, d: false };
const IDLE_FADE_DELAY_MS = 2400;

/**
 * Kontrol sentuh mengambang khusus HP & Tablet di Grand Resort Hub:
 * - Kiri Bawah: Floating WASD Pad mendukung multi-touch & diagonal (100px kompak pada HP Landscape)
 * - Kanan Bawah: Tombol E / Interaksi (Meja, Portal Ruangan, Counter Top Up) + FPV / TPV
 * - Auto-translucent: meredup halus ke opacity-65 (HP Landscape) saat diam agar tidak menghalangi pandangan
 */
export const FloatingMobileControls: React.FC<FloatingMobileControlsProps> = ({
  visible,
  nearbyInteractable,
  loungeCameraMode,
  isCompact,
  isPhoneLandscape = false,
  onInteractNearby,
  onToggleLoungeCamera,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const idleTimerRef = useRef<number | null>(null);
  const [pressed, setPressed] = useState<VirtualWASDState>(IDLE_KEYS);
  const [isIdleTranslucent, setIsIdleTranslucent] = useState(true);

  const isMoving = pressed.w || pressed.a || pressed.s || pressed.d;

  const scheduleIdleFade = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    idleTimerRef.current = window.setTimeout(() => {
      if (pointersRef.current.size === 0) {
        setIsIdleTranslucent(true);
      }
    }, IDLE_FADE_DELAY_MS);
  }, []);

  const wakeControls = useCallback(
    (autoFadeAfter = true) => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      setIsIdleTranslucent(false);
      if (autoFadeAfter) {
        scheduleIdleFade();
      }
    },
    [scheduleIdleFade]
  );

  const recomputeKeys = useCallback(() => {
    const pad = padRef.current;
    if (!pad || pointersRef.current.size === 0) {
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
      scheduleIdleFade();
      return;
    }

    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const deadzone = Math.min(rect.width, rect.height) * 0.08;

    const next: VirtualWASDState = { w: false, a: false, s: false, d: false };

    pointersRef.current.forEach((pt) => {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < deadzone) return;

      const nx = dx / dist;
      const ny = dy / dist;

      // Ambang 0.35 (~20.5°) membuat tombol utama akurat sekaligus diagonal (45°) sangat responsif
      if (ny < -0.35) next.w = true;
      if (ny > 0.35) next.s = true;
      if (nx < -0.35) next.a = true;
      if (nx > 0.35) next.d = true;
    });

    setVirtualWASD(next);
    setPressed((prev) =>
      prev.w === next.w && prev.a === next.a && prev.s === next.s && prev.d === next.d
        ? prev
        : next
    );
  }, [scheduleIdleFade]);

  // Mulai dalam kondisi hemat ruang (opacity-65 di HP Landscape) saat tampil; reset saat disembunyikan
  useEffect(() => {
    if (!visible) {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      pointersRef.current.clear();
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
      setIsIdleTranslucent(true);
      return;
    }

    if (isPhoneLandscape) {
      setIsIdleTranslucent(true);
    } else {
      wakeControls(true);
    }
  }, [visible, isPhoneLandscape, wakeControls]);

  useEffect(() => {
    const handleBlur = () => {
      pointersRef.current.clear();
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      pointersRef.current.clear();
      resetVirtualWASD();
    };
  }, []);

  if (!visible) return null;

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    wakeControls(false);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    recomputeKeys();
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    recomputeKeys();
  };

  const handlePadPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointersRef.current.delete(e.pointerId)) {
      recomputeKeys();
    }
  };

  const handleActionAreaPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    wakeControls(true);
  };

  const stopTouchPropagation = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  // HP Landscape: diameter 100px (tombol arah ~29px), margin rapat bottom-2 left-2, opacity-65 saat diam
  const padSizeClass = isPhoneLandscape
    ? 'w-[100px] h-[100px] gap-0.5 p-1'
    : isCompact
    ? 'w-[132px] h-[132px] gap-1 p-1.5'
    : 'w-[160px] h-[160px] gap-1.5 p-1.5';
  const keyTextClass = isPhoneLandscape ? 'text-[9px]' : isCompact ? 'text-[10px]' : 'text-[11px]';
  const chevronClass = isPhoneLandscape ? 'w-3 h-3 stroke-[2.5]' : 'w-4 h-4 stroke-[2.75]';

  const sideInset = isPhoneLandscape ? '0.5rem' : isCompact ? '1rem' : '2rem';
  const bottomLift = isPhoneLandscape
    ? '0.5rem'
    : isCompact
    ? 'clamp(1.25rem, 6vh, 2.25rem)'
    : 'clamp(3.25rem, 10vh, 5.5rem)';

  const padOpacityClass =
    isIdleTranslucent && !isMoving
      ? isPhoneLandscape
        ? 'opacity-65 transition-opacity duration-300'
        : 'opacity-40 transition-opacity duration-500'
      : 'opacity-100 transition-opacity duration-150';

  const actionOpacityClass =
    isIdleTranslucent && !isMoving && !nearbyInteractable
      ? isPhoneLandscape
        ? 'opacity-70 transition-opacity duration-300'
        : 'opacity-45 transition-opacity duration-500'
      : 'opacity-100 transition-opacity duration-150';

  const keyBoxClass = (active: boolean) =>
    `pointer-events-none flex flex-col items-center justify-center border backdrop-blur-md transition-transform duration-75 shadow-md ${
      isPhoneLandscape ? 'rounded-lg' : 'rounded-2xl'
    } ${
      active
        ? 'bg-[#D4AF37]/95 border-[#FFF8DC] text-[#1A130B] scale-95 shadow-[#D4AF37]/50'
        : 'bg-[#1D1610]/70 border-[#D4AF37]/45 text-[#FFF8E7]/95'
    }`;

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      {/* Kiri Bawah: Floating WASD Pad (Multi-touch + Diagonal + Compact 100px di HP Landscape) */}
      <div
        className={`pointer-events-auto fixed touch-none select-none ${padOpacityClass}`}
        style={{
          left: `max(${sideInset}, env(safe-area-inset-left))`,
          bottom: `calc(env(safe-area-inset-bottom) + ${bottomLift})`,
        }}
      >
        <div
          ref={padRef}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerEnd}
          onPointerCancel={handlePadPointerEnd}
          onLostPointerCapture={handlePadPointerEnd}
          className={`relative grid grid-cols-3 grid-rows-3 rounded-full bg-[#19130D]/32 border border-[#D4AF37]/30 backdrop-blur-[2px] touch-none select-none ${padSizeClass}`}
          aria-label="Kontrol Arah WASD"
        >
          {/* Baris 1: [kosong] [W] [kosong] */}
          <div className="pointer-events-none" />
          <div className={keyBoxClass(pressed.w)}>
            <ChevronUp className={`${chevronClass} -mb-0.5`} />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>W</span>
          </div>
          <div className="pointer-events-none" />

          {/* Baris 2: [A] [tengah indikator] [D] */}
          <div className={keyBoxClass(pressed.a)}>
            <ChevronLeft className={`${chevronClass} -mb-0.5`} />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>A</span>
          </div>
          <div className="pointer-events-none flex items-center justify-center">
            <div
              className={`rounded-full border transition ${
                isPhoneLandscape ? 'h-3 w-3' : 'h-4 w-4'
              } ${
                isMoving
                  ? 'bg-[#FACC15]/85 border-white scale-110'
                  : 'bg-[#FFF8E7]/15 border-[#D4AF37]/35'
              }`}
            />
          </div>
          <div className={keyBoxClass(pressed.d)}>
            <ChevronRight className={`${chevronClass} -mb-0.5`} />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>D</span>
          </div>

          {/* Baris 3: [kosong] [S] [kosong] */}
          <div className="pointer-events-none" />
          <div className={keyBoxClass(pressed.s)}>
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>S</span>
            <ChevronDown className={`${chevronClass} -mt-0.5`} />
          </div>
          <div className="pointer-events-none" />
        </div>
      </div>

      {/* Kanan Bawah: Floating Action (FPV / TPV + E / Interaksi) */}
      <div
        className={`pointer-events-auto fixed flex flex-col items-end touch-none select-none ${
          isPhoneLandscape ? 'gap-1.5' : 'gap-2.5'
        } ${actionOpacityClass}`}
        style={{
          right: `max(${sideInset}, env(safe-area-inset-right))`,
          bottom: `calc(env(safe-area-inset-bottom) + ${bottomLift})`,
        }}
        onPointerDown={handleActionAreaPointerDown}
        onPointerMove={stopTouchPropagation}
        onPointerUp={stopTouchPropagation}
        onPointerCancel={stopTouchPropagation}
      >
        {/* Tombol Cepat FPV / TPV */}
        <button
          type="button"
          onClick={() => {
            wakeControls(true);
            onToggleLoungeCamera();
          }}
          className={`inline-flex items-center justify-center gap-1.5 bg-[#1D1610]/88 active:scale-95 backdrop-blur-md border border-[#D4AF37]/65 font-extrabold text-[#FFF8E7] shadow-lg transition ${
            isPhoneLandscape
              ? 'h-7 px-2.5 rounded-lg text-[11px]'
              : 'min-h-[42px] min-w-[90px] rounded-2xl border-2 px-3.5 py-2 text-xs'
          }`}
          aria-label="Ganti kamera FPV atau TPV"
        >
          <Camera className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#FACC15]' : 'w-4 h-4 text-[#FACC15]'} />
          <span>{loungeCameraMode === 'fpv' ? 'FPV' : 'TPV'}</span>
        </button>

        {/* Tombol Interaksi [E] — kompak (h-9, text-xs, px-3) di HP Landscape */}
        <button
          type="button"
          disabled={!nearbyInteractable}
          onClick={() => {
            wakeControls(true);
            if (nearbyInteractable) onInteractNearby(nearbyInteractable);
          }}
          className={`backdrop-blur-md shadow-xl transition-all flex items-center active:scale-95 ${
            isPhoneLandscape
              ? 'h-9 rounded-xl border px-3 gap-1.5 text-xs'
              : 'min-h-[54px] rounded-2xl border-2 px-4 py-2 gap-2.5'
          } ${
            nearbyInteractable
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] border-[#FFF8DC] text-[#1A130B] shadow-amber-500/40 ring-2 ring-[#FACC15]/60 animate-pulse'
              : 'bg-[#1D1610]/60 border-[#D4AF37]/30 text-[#D8CBB8]/70 opacity-75'
          }`}
          aria-label="Interaksi dengan objek terdekat"
        >
          <span
            className={`inline-flex shrink-0 items-center justify-center font-mono font-black ${
              isPhoneLandscape ? 'h-5 w-5 rounded-md text-[11px]' : 'h-8 w-8 rounded-xl text-sm'
            } ${
              nearbyInteractable
                ? 'bg-[#1A130B] text-[#FACC15]'
                : 'bg-white/10 text-[#D8CBB8]/75'
            }`}
          >
            E
          </span>
          {isPhoneLandscape ? (
            <span className="font-extrabold truncate max-w-[118px]">
              {nearbyInteractable ? nearbyInteractable.label : 'Interaksi'}
            </span>
          ) : (
            <div className="text-left leading-tight">
              <div className="text-xs sm:text-sm font-black tracking-tight flex items-center gap-1">
                <Hand className="w-3.5 h-3.5" />
                <span>Interaksi</span>
              </div>
              <div
                className={`text-[10px] font-bold truncate max-w-[130px] ${
                  nearbyInteractable ? 'text-[#2B1F08]' : 'text-[#BFB29F]/70'
                }`}
              >
                {nearbyInteractable ? nearbyInteractable.label : 'Dekati Pintu / Meja'}
              </div>
            </div>
          )}
        </button>
      </div>
    </div>
  );
};
