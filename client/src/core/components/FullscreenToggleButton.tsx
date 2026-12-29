import React, { useCallback, useEffect, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useDeviceMode } from '../useDeviceMode';

interface FullscreenToggleButtonProps {
  /** 'light' for Grand Resort HallHUD, 'dark' for dark table HUDs */
  variant?: 'light' | 'dark';
  compact?: boolean;
}

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

/**
 * Tombol 1-klik [⛶] untuk masuk/keluar mode Fullscreen (requestFullscreen / exitFullscreen),
 * sehingga pemain HP di Chrome Landscape dapat menyembunyikan address bar browser.
 */
export const FullscreenToggleButton: React.FC<FullscreenToggleButtonProps> = ({
  variant = 'dark',
  compact,
}) => {
  const { isCompactHUD, isPhoneLandscape } = useDeviceMode();
  const isMini = compact ?? (isCompactHUD || isPhoneLandscape);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const checkFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as FullscreenDoc;
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }, []);

  useEffect(() => {
    const sync = () => setIsFullscreen(checkFullscreen());
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [checkFullscreen]);

  const handleToggle = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const doc = document as FullscreenDoc;
    const el = document.documentElement as FullscreenEl;
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
    } catch {
      // Abaikan jika browser/perangkat (mis. iOS Safari) menolak Fullscreen API
    }
  }, []);

  const sizeClass = isPhoneLandscape
    ? 'h-7 w-7 rounded-lg'
    : isMini
    ? 'h-8 w-8 rounded-xl'
    : 'h-9 w-9 rounded-xl';

  const iconClass = isPhoneLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const themeClass =
    variant === 'light'
      ? isFullscreen
        ? 'bg-[#241D15]/95 border border-[#FACC15]/80 text-[#FACC15]'
        : 'bg-[#FFFDF9]/95 hover:bg-white border border-[#D4AF37]/65 text-[#241D15]'
      : isFullscreen
      ? 'bg-amber-400/25 border border-amber-300/75 text-amber-200'
      : 'bg-[#091511]/95 hover:bg-[#132922] border border-white/25 text-slate-100';

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      className={`inline-flex items-center justify-center backdrop-blur-md shadow-lg transition active:scale-95 ${sizeClass} ${themeClass}`}
      aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Masuk Layar Penuh'}
      title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh (Sembunyikan Address Bar)'}
    >
      {isFullscreen ? <Minimize2 className={iconClass} /> : <Maximize2 className={iconClass} />}
    </button>
  );
};
