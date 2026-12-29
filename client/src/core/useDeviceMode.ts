import { useEffect, useState } from 'react';

export type DeviceType = 'desktop' | 'tablet' | 'mobile';

export interface DeviceModeState {
  deviceType: DeviceType;
  isDesktop: boolean;
  isTablet: boolean;
  isMobile: boolean;
  /** True untuk HP dan Tablet (layar sentuh) */
  isTouchDevice: boolean;
  /** True saat tinggi layar melebihi lebar layar (innerHeight > innerWidth) */
  isPortrait: boolean;
  isLandscape: boolean;
  /** True pada layar pendek landscape (max-height <= 500px), mis. HP Landscape */
  isShortLandscape: boolean;
  /** True saat HUD perlu diringkas agar >= 75-80% area 3D tetap lega */
  isCompactHUD: boolean;
  /** True jika HP/Tablet sedang berada dalam orientasi Portrait dan harus diblokir */
  needsLandscapeLock: boolean;
  width: number;
  height: number;
}

function detectDeviceMode(): DeviceModeState {
  if (typeof window === 'undefined') {
    return {
      deviceType: 'desktop',
      isDesktop: true,
      isTablet: false,
      isMobile: false,
      isTouchDevice: false,
      isPortrait: false,
      isLandscape: true,
      isShortLandscape: false,
      isCompactHUD: false,
      needsLandscapeLock: false,
      width: 1280,
      height: 720,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);

  const previewParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('previewDevice')?.toLowerCase()
      : null;

  const hasCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasFinePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;
  const ua = navigator.userAgent || '';
  const isMobileOrTabletUA =
    /Android|webOS|iPhone|iPod|iPad|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua) ||
    (navigator.platform === 'MacIntel' && maxTouchPoints > 1);

  const hasTouchCapability =
    previewParam === 'mobile' ||
    previewParam === 'tablet' ||
    hasCoarsePointer ||
    isMobileOrTabletUA ||
    (maxTouchPoints > 0 && !hasFinePointer);

  let deviceType: DeviceType = 'desktop';
  if (previewParam === 'mobile') {
    deviceType = 'mobile';
  } else if (previewParam === 'tablet') {
    deviceType = 'tablet';
  } else if (hasTouchCapability) {
    if (minDim <= 540) {
      deviceType = 'mobile';
    } else if (minDim <= 1050 && maxDim <= 1450) {
      deviceType = 'tablet';
    } else {
      deviceType = 'desktop';
    }
  }

  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';
  const isDesktop = deviceType === 'desktop';
  const isTouchDevice = isMobile || isTablet;
  const isPortrait = height > width;
  const isLandscape = !isPortrait;
  const isShortLandscape = isLandscape && height <= 500;
  const isCompactHUD = isMobile || isShortLandscape || (isTablet && height <= 680);
  const needsLandscapeLock = isTouchDevice && isPortrait;

  return {
    deviceType,
    isDesktop,
    isTablet,
    isMobile,
    isTouchDevice,
    isPortrait,
    isLandscape,
    isShortLandscape,
    isCompactHUD,
    needsLandscapeLock,
    width,
    height,
  };
}

/**
 * Hook deteksi perangkat (Desktop vs Tablet vs Mobile Touch) & orientasi layar.
 * Merespons resize, orientationchange, serta perubahan media query pointer (termasuk DevTools).
 */
export function useDeviceMode(): DeviceModeState {
  const [mode, setMode] = useState<DeviceModeState>(() => detectDeviceMode());

  useEffect(() => {
    const update = () => {
      const next = detectDeviceMode();
      setMode((prev) =>
        prev.deviceType === next.deviceType &&
        prev.isPortrait === next.isPortrait &&
        prev.isShortLandscape === next.isShortLandscape &&
        prev.isCompactHUD === next.isCompactHUD &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const coarseMql = window.matchMedia?.('(pointer: coarse)');
    const fineMql = window.matchMedia?.('(pointer: fine)');
    coarseMql?.addEventListener?.('change', update);
    fineMql?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      coarseMql?.removeEventListener?.('change', update);
      fineMql?.removeEventListener?.('change', update);
    };
  }, []);

  return mode;
}
