import React from 'react';
import { Trophy } from 'lucide-react';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

/**
 * Slim, non-blocking top announcement ticker toast shown when a big win happens
 * while the player is in another room (outside Grand Atrium) or seated at a table.
 */
export const ResortAnnouncementToast: React.FC = () => {
  const { isCompactHUD } = useDeviceMode();
  const announcement = usePlatformStore((s) => s.announcementToast);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const isPortraitBlocked = usePlatformStore((s) => s.isPortraitBlocked);

  if (!announcement || bankruptCutscene || isPortraitBlocked) return null;

  return (
    <div
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 max-w-[92vw]"
      style={{
        top: isCompactHUD ? 'max(0.45rem, env(safe-area-inset-top))' : '4.5rem',
      }}
    >
      <div
        key={announcement.id}
        className={`flex items-center gap-2 rounded-full border border-[#D4AF37]/75 bg-[#1D160F]/90 text-[#FFF8E7] shadow-2xl backdrop-blur-md ${
          isCompactHUD ? 'px-3 py-1 text-[11px]' : 'px-4 py-1.5 text-xs'
        }`}
        style={{
          animation: 'speechBubblePop 260ms cubic-bezier(0.22, 1.25, 0.36, 1) forwards',
        }}
      >
        <span
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
          style={{
            backgroundColor: `${announcement.accentColor}2A`,
            color: announcement.accentColor,
          }}
        >
          <Trophy className="w-3 h-3" />
        </span>
        <span className="font-bold tracking-wide truncate max-w-[74vw] sm:max-w-[540px]">
          {announcement.headline}
        </span>
      </div>
    </div>
  );
};
