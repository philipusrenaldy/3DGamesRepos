import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Hand } from 'lucide-react';
import type { TableSummary } from '@3dgames/shared';
import { GAME_LABELS_ID } from '../scene/loungeLayout';
import { resetVirtualWASD, setVirtualWASD, VirtualWASDState } from '../scene/virtualInput';
import type { CameraMode } from '../usePlatformStore';

interface FloatingMobileControlsProps {
  visible: boolean;
  nearbyTable: TableSummary | null;
  loungeCameraMode: CameraMode;
  isCompact: boolean;
  onInteractNearby: (tableId: string) => void;
  onToggleLoungeCamera: () => void;
}

const IDLE_KEYS: VirtualWASDState = { w: false, a: false, s: false, d: false };

/**
 * Kontrol sentuh mengambang khusus HP & Tablet di 3D Casino Lounge:
 * - Pojok Kiri Bawah: Floating WASD Pad (W/▲, A/◀, S/▼, D/▶) mendukung multi-touch & gerak diagonal
 * - Pojok Kanan Bawah: Tombol besar E / Interaksi (menyala saat dekat meja) + tombol cepat FPV / TPV
 */
export const FloatingMobileControls: React.FC<FloatingMobileControlsProps> = ({
  visible,
  nearbyTable,
  loungeCameraMode,
  isCompact,
  onInteractNearby,
  onToggleLoungeCamera,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const [pressed, setPressed] = useState<VirtualWASDState>(IDLE_KEYS);

  const recomputeKeys = useCallback(() => {
    const pad = padRef.current;
    if (!pad || pointersRef.current.size === 0) {
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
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
  }, []);

  // Reset tombol virtual saat kontrol disembunyikan, unmount, atau kehilangan fokus
  useEffect(() => {
    if (!visible) {
      pointersRef.current.clear();
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
    }
  }, [visible]);

  useEffect(() => {
    const handleBlur = () => {
      pointersRef.current.clear();
      resetVirtualWASD();
      setPressed(IDLE_KEYS);
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      pointersRef.current.clear();
      resetVirtualWASD();
    };
  }, []);

  if (!visible) return null;

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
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

  const stopTouchPropagation = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const padSizeClass = isCompact ? 'w-[144px] h-[144px]' : 'w-[168px] h-[168px]';
  const keyTextClass = isCompact ? 'text-[10px]' : 'text-[11px]';

  const keyBoxClass = (active: boolean) =>
    `pointer-events-none flex flex-col items-center justify-center rounded-2xl border backdrop-blur-md transition-transform duration-75 shadow-lg ${
      active
        ? 'bg-[#D4AF37]/95 border-[#FFF8DC] text-[#1A130B] scale-95 shadow-[#D4AF37]/50'
        : 'bg-[#1D1610]/65 border-[#D4AF37]/45 text-[#FFF8E7]/95'
    }`;

  return (
    <div className="pointer-events-none fixed inset-0 z-30">
      {/* Pojok Kiri Bawah: Floating WASD Pad (Multi-touch + Diagonal) */}
      <div
        className="pointer-events-auto fixed touch-none select-none"
        style={{
          left: 'max(0.75rem, env(safe-area-inset-left))',
          bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          ref={padRef}
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerEnd}
          onPointerCancel={handlePadPointerEnd}
          onLostPointerCapture={handlePadPointerEnd}
          className={`relative grid grid-cols-3 grid-rows-3 gap-1.5 rounded-full bg-[#19130D]/30 border border-[#D4AF37]/25 p-1.5 backdrop-blur-[2px] touch-none select-none ${padSizeClass}`}
          aria-label="Kontrol Arah WASD"
        >
          {/* Baris 1: [kosong] [W] [kosong] */}
          <div className="pointer-events-none" />
          <div className={keyBoxClass(pressed.w)}>
            <ChevronUp className="w-4 h-4 -mb-0.5 stroke-[2.75]" />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>W</span>
          </div>
          <div className="pointer-events-none" />

          {/* Baris 2: [A] [tengah indikator] [D] */}
          <div className={keyBoxClass(pressed.a)}>
            <ChevronLeft className="w-4 h-4 -mb-0.5 stroke-[2.75]" />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>A</span>
          </div>
          <div className="pointer-events-none flex items-center justify-center">
            <div
              className={`h-4 w-4 rounded-full border transition ${
                pressed.w || pressed.a || pressed.s || pressed.d
                  ? 'bg-[#FACC15]/80 border-white scale-110'
                  : 'bg-[#FFF8E7]/15 border-[#D4AF37]/35'
              }`}
            />
          </div>
          <div className={keyBoxClass(pressed.d)}>
            <ChevronRight className="w-4 h-4 -mb-0.5 stroke-[2.75]" />
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>D</span>
          </div>

          {/* Baris 3: [kosong] [S] [kosong] */}
          <div className="pointer-events-none" />
          <div className={keyBoxClass(pressed.s)}>
            <span className={`font-mono font-black leading-none ${keyTextClass}`}>S</span>
            <ChevronDown className="w-4 h-4 -mt-0.5 stroke-[2.75]" />
          </div>
          <div className="pointer-events-none" />
        </div>
      </div>

      {/* Pojok Kanan Bawah: Floating Action (E / Interaksi + FPV / TPV) */}
      <div
        className="pointer-events-auto fixed flex flex-col items-end gap-2.5 touch-none select-none"
        style={{
          right: 'max(0.75rem, env(safe-area-inset-right))',
          bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
        onPointerDown={stopTouchPropagation}
        onPointerMove={stopTouchPropagation}
        onPointerUp={stopTouchPropagation}
        onPointerCancel={stopTouchPropagation}
      >
        {/* Tombol Cepat FPV / TPV */}
        <button
          type="button"
          onClick={onToggleLoungeCamera}
          className="min-h-[46px] min-w-[96px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1D1610]/85 active:scale-95 backdrop-blur-md border-2 border-[#D4AF37]/65 px-3.5 py-2 text-xs font-extrabold text-[#FFF8E7] shadow-xl transition"
          aria-label="Ganti kamera FPV atau TPV"
        >
          <Camera className="w-4 h-4 text-[#FACC15]" />
          <span>{loungeCameraMode === 'fpv' ? 'FPV' : 'TPV'}</span>
        </button>

        {/* Tombol Aksi Besar E / Interaksi — otomatis menyala saat dekat meja */}
        <button
          type="button"
          disabled={!nearbyTable}
          onClick={() => {
            if (nearbyTable) onInteractNearby(nearbyTable.tableId);
          }}
          className={`min-h-[60px] rounded-2xl border-2 px-4 py-2.5 backdrop-blur-md shadow-2xl transition-all flex items-center gap-2.5 active:scale-95 ${
            nearbyTable
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#B8860B] border-[#FFF8DC] text-[#1A130B] shadow-amber-500/40 ring-2 ring-[#FACC15]/60 animate-pulse'
              : 'bg-[#1D1610]/55 border-[#D4AF37]/30 text-[#D8CBB8]/65 opacity-75'
          }`}
          aria-label="Interaksi dengan meja terdekat"
        >
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-base font-black ${
              nearbyTable
                ? 'bg-[#1A130B] text-[#FACC15]'
                : 'bg-white/10 text-[#D8CBB8]/70'
            }`}
          >
            E
          </span>
          <div className="text-left leading-tight">
            <div className="text-xs sm:text-sm font-black tracking-tight flex items-center gap-1">
              <Hand className="w-3.5 h-3.5" />
              <span>Interaksi</span>
            </div>
            <div
              className={`text-[10px] font-bold truncate max-w-[110px] ${
                nearbyTable ? 'text-[#2B1F08]' : 'text-[#BFB29F]/70'
              }`}
            >
              {nearbyTable
                ? `${nearbyTable.name} · ${GAME_LABELS_ID[nearbyTable.gameId] ?? nearbyTable.gameId}`
                : 'Dekati Meja'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
