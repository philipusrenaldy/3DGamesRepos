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
  /** True pada layar pendek landscape (max-height <= 520px), mis. HP Landscape */
  isShortLandscape: boolean;
  /** Alias eksplisit untuk mode Compact Phone Landscape (landscape & height <= 520px) */
  isPhoneLandscape: boolean;
  /** True saat HUD perlu diringkas agar >= 75-80% area 3D tetap lega */
  isCompactHUD: boolean;
  /** True jika HP/Tablet sedang berada dalam orientasi Portrait dan harus diblokir */
  needsLandscapeLock: boolean;
  width: number;
  height: number;
}

type NavigatorWithUAData = Navigator & {
  userAgentData?: {
    mobile?: boolean;
    platform?: string;
  };
};

/**
 * Status sentuhan runtime global (diperbarui saat pengguna menyentuh layar dengan jari
 * atau kembali memakai mouse fisik). Memastikan tablet beresolusi tinggi atau Chrome
 * mode "Desktop Site" (seperti Xiaomi Pad 6, Galaxy Tab, iPad Pro) tetap langsung
 * mengaktifkan Floating WASD dan kontrol sentuh begitu layar disentuh.
 */
let lastInputWasTouch: boolean | null = null;
let globalInputListenersBound = false;
const deviceModeSubscribers = new Set<() => void>();

function notifyDeviceModeSubscribers() {
  deviceModeSubscribers.forEach((cb) => cb());
}

function bindGlobalInputListeners() {
  if (globalInputListenersBound || typeof window === 'undefined') return;
  globalInputListenersBound = true;

  const handlePointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      if (lastInputWasTouch !== true) {
        lastInputWasTouch = true;
        notifyDeviceModeSubscribers();
      }
    } else if (e.pointerType === 'mouse') {
      if (lastInputWasTouch !== false) {
        lastInputWasTouch = false;
        notifyDeviceModeSubscribers();
      }
    }
  };

  const handleTouchStart = () => {
    if (lastInputWasTouch !== true) {
      lastInputWasTouch = true;
      notifyDeviceModeSubscribers();
    }
  };

  window.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
  window.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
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
      isPhoneLandscape: false,
      isCompactHUD: false,
      needsLandscapeLock: false,
      width: 1280,
      height: 720,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const minDim = Math.min(width, height);

  const previewParam = new URLSearchParams(window.location.search)
    .get('previewDevice')
    ?.toLowerCase();

  const hasCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasAnyCoarsePointer = window.matchMedia?.('(any-pointer: coarse)').matches ?? false;
  const hasFinePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const hasNoHover = window.matchMedia?.('(hover: none)').matches ?? false;
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;
  const hasTouchEventApi = 'ontouchstart' in window || maxTouchPoints > 0;

  const ua = navigator.userAgent || '';
  const uaData = (navigator as NavigatorWithUAData).userAgentData;
  const uaPlatform = uaData?.platform || '';

  const isAndroidOrIOSPlatform =
    /^Android$/i.test(uaPlatform) ||
    Boolean(uaData?.mobile) ||
    /Android|webOS|iPhone|iPod|iPad|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle|MIUI|Pad/i.test(
      ua
    ) ||
    (navigator.platform === 'MacIntel' && maxTouchPoints > 1);

  // Chrome di tablet Android layar besar (>= 10", mis. Xiaomi Pad 6) sering memakai UA Linux Desktop,
  // namun tetap melaporkan (pointer: coarse), (hover: none), atau maxTouchPoints > 0 + sentuhan jari.
  const isNativeTouchDevice =
    isAndroidOrIOSPlatform ||
    hasCoarsePointer ||
    (hasTouchEventApi && hasNoHover) ||
    (hasTouchEventApi && hasAnyCoarsePointer && !hasFinePointer);

  const hasTouchCapability =
    previewParam === 'mobile' ||
    previewParam === 'tablet' ||
    isNativeTouchDevice ||
    (lastInputWasTouch === true && hasTouchEventApi);

  let deviceType: DeviceType = 'desktop';
  if (previewParam === 'mobile') {
    deviceType = 'mobile';
  } else if (previewParam === 'tablet') {
    deviceType = 'tablet';
  } else if (hasTouchCapability) {
    // Jangan batasi resolusi maksimum tablet: tablet 2.8K/4K (Xiaomi Pad 6, iPad Pro 13",
    // Galaxy Tab Ultra) bisa memiliki CSS viewport > 1450px pada mode landscape/Desktop Site.
    deviceType = minDim <= 540 ? 'mobile' : 'tablet';
  }

  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';
  const isDesktop = deviceType === 'desktop';
  const isTouchDevice = isMobile || isTablet;
  const isPortrait = height > width;
  const isLandscape = !isPortrait;
  const isPhoneLandscape = isLandscape && height <= 520;
  const isShortLandscape = isPhoneLandscape;
  const isCompactHUD = isMobile || isPhoneLandscape || (isTablet && height <= 680);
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
    isPhoneLandscape,
    isCompactHUD,
    needsLandscapeLock,
    width,
    height,
  };
}

/**
 * Hook deteksi perangkat (Desktop vs Tablet vs Mobile Touch) & orientasi layar.
 * Merespons resize, orientationchange, media query pointer/hover, serta input sentuh aktual
 * sehingga tablet beresolusi tinggi (seperti Xiaomi Pad 6 di Chrome) tetap terdeteksi akurat.
 */
export function useDeviceMode(): DeviceModeState {
  const [mode, setMode] = useState<DeviceModeState>(() => detectDeviceMode());

  useEffect(() => {
    bindGlobalInputListeners();

    const update = () => {
      const next = detectDeviceMode();
      setMode((prev) =>
        prev.deviceType === next.deviceType &&
        prev.isTouchDevice === next.isTouchDevice &&
        prev.isPortrait === next.isPortrait &&
        prev.isShortLandscape === next.isShortLandscape &&
        prev.isPhoneLandscape === next.isPhoneLandscape &&
        prev.isCompactHUD === next.isCompactHUD &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };

    // Sinkronkan segera jika status sentuhan global berubah sebelum efek ini terpasang
    update();
    deviceModeSubscribers.add(update);

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const coarseMql = window.matchMedia?.('(pointer: coarse)');
    const anyCoarseMql = window.matchMedia?.('(any-pointer: coarse)');
    const fineMql = window.matchMedia?.('(pointer: fine)');
    const hoverMql = window.matchMedia?.('(hover: none)');
    coarseMql?.addEventListener?.('change', update);
    anyCoarseMql?.addEventListener?.('change', update);
    fineMql?.addEventListener?.('change', update);
    hoverMql?.addEventListener?.('change', update);

    return () => {
      deviceModeSubscribers.delete(update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      coarseMql?.removeEventListener?.('change', update);
      anyCoarseMql?.removeEventListener?.('change', update);
      fineMql?.removeEventListener?.('change', update);
      hoverMql?.removeEventListener?.('change', update);
    };
  }, []);

  return mode;
}
