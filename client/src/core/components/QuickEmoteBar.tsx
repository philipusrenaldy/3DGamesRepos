import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Smile, X } from 'lucide-react';
import { QUICK_EMOTES, QuickEmoteId } from '@3dgames/shared';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';

/**
 * 1-Click Quick Emote & Quick Chat bar:
 * - Icons: 😂 😱 👏 🤔 🔥 😤
 * - Quick texts: "Gaskeun!", "Waduh!", "Santai bos", "GG!"
 * - Thumb-friendly floating toggle in HP Landscape + Desktop number shortcuts (1-6, 7-0)
 * - Works seamlessly both in the 3D Resort Lounge and inside all 5 Game Tables
 */
export const QuickEmoteBar: React.FC = () => {
  const { isCompactHUD, isPhoneLandscape, isTouchDevice } = useDeviceMode();
  const sendEmote = usePlatformStore((s) => s.sendEmote);
  const activeTableId = usePlatformStore((s) => s.activeTableId);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const isTopUpModalOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const isHowToPlayOpen = usePlatformStore((s) => s.isHowToPlayOpen);
  const isLoungeGuideOpen = usePlatformStore((s) => s.isLoungeGuideOpen);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const securityBlockMessage = usePlatformStore((s) => s.securityBlockMessage);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const isPortraitBlocked = usePlatformStore((s) => s.isPortraitBlocked);

  const [open, setOpen] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const cooldownRef = useRef(false);

  const modalBlocking = Boolean(
    isEditingAvatar ||
      isPauseMenuOpen ||
      isTopUpModalOpen ||
      isHowToPlayOpen ||
      isLoungeGuideOpen ||
      selectedLobbyTableId ||
      securityBlockMessage ||
      bankruptCutscene ||
      isPortraitBlocked
  );

  const triggerEmote = useCallback(
    (emoteId: QuickEmoteId) => {
      if (cooldownRef.current) return;
      sendEmote(emoteId);
      cooldownRef.current = true;
      setCooldown(true);
      if (isCompactHUD) setOpen(false);
      window.setTimeout(() => {
        cooldownRef.current = false;
        setCooldown(false);
      }, 550);
    },
    [sendEmote, isCompactHUD]
  );

  // Desktop number key shortcuts: 1-6 (icons), 7-0 (quick texts)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (modalBlocking || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const match = QUICK_EMOTES.find((em) => em.shortcut === e.key);
      if (match) {
        e.preventDefault();
        triggerEmote(match.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalBlocking, triggerEmote]);

  if (modalBlocking) return null;

  const iconEmotes = QUICK_EMOTES.filter((e) => e.kind === 'icon');
  const textEmotes = QUICK_EMOTES.filter((e) => e.kind === 'text');

  // Position thoughtfully so it never collides with Mobile WASD, bottom-left Othello TableChat, or bottom-center Table Action buttons
  const positionStyle: React.CSSProperties = isPhoneLandscape
    ? {
        left: 'max(0.35rem, env(safe-area-inset-left))',
        top: '2.35rem',
      }
    : isCompactHUD
    ? {
        left: 'max(0.55rem, env(safe-area-inset-left))',
        top: activeTableId ? '3.35rem' : '3.65rem',
      }
    : activeTableId
    ? {
        left: '1.25rem',
        top: '4.5rem',
      }
    : {
        left: '1.25rem',
        bottom: '1.25rem',
      };

  return (
    <div
      className="pointer-events-auto fixed z-30 flex flex-col items-start gap-1 select-none"
      style={positionStyle}
    >
      {/* Toggle pill button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1 backdrop-blur-md shadow-lg font-extrabold transition active:scale-95 ${
          isPhoneLandscape
            ? 'h-7 px-2.5 text-[11px] rounded-lg border'
            : isCompactHUD
            ? 'h-8 px-2.5 text-xs rounded-xl border-2'
            : 'px-3.5 py-2 text-xs sm:text-sm rounded-2xl border-2'
        } ${
          open
            ? 'bg-[#241D15] border-[#FACC15] text-[#FFF8E7]'
            : 'bg-[#FFFDF9]/90 hover:bg-white border-[#D4AF37]/65 text-[#241D15]'
        }`}
        aria-label="Emote & Quick Chat"
        title="Emote & Quick Chat (Tombol angka 1-0)"
      >
        {open ? (
          <X className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#FACC15]' : 'w-4 h-4 text-[#FACC15]'} />
        ) : (
          <Smile className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'} />
        )}
        <span>Emote</span>
      </button>

      {/* Expandable 1-Click Emote + Quick Chat Drawer */}
      {open && (
        <div
          className={`rounded-2xl border border-[#D4AF37]/70 bg-[#FFFDF9]/95 backdrop-blur-md shadow-2xl text-[#241D15] overflow-y-auto ${
            isPhoneLandscape
              ? 'p-1.5 max-w-[240px] max-h-[calc(100dvh-5.2rem)]'
              : isCompactHUD
              ? 'p-2 max-w-[270px]'
              : 'p-2.5 max-w-[330px] border-2'
          }`}
        >
          {/* Row 1: 6 Emoji icons */}
          <div className="grid grid-cols-6 gap-1">
            {iconEmotes.map((em) => (
              <button
                key={em.id}
                type="button"
                disabled={cooldown}
                onClick={() => triggerEmote(em.id)}
                className={`relative flex items-center justify-center rounded-lg bg-[#F6EFE2] hover:bg-[#EFE2CB] active:scale-90 border border-[#E2D4BC] transition ${
                  isPhoneLandscape ? 'h-7 text-base' : isCompactHUD ? 'h-9 text-lg' : 'h-10 text-xl'
                }`}
                title={`${em.label} (Tombol ${em.shortcut})`}
              >
                <span>{em.icon}</span>
                {!isTouchDevice && (
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-mono font-bold text-[#7A6244]">
                    {em.shortcut}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Row 2: 4 Quick Chat Texts */}
          <div className="mt-1 grid grid-cols-2 gap-1">
            {textEmotes.map((em) => (
              <button
                key={em.id}
                type="button"
                disabled={cooldown}
                onClick={() => triggerEmote(em.id)}
                className={`flex items-center justify-between gap-1 rounded-lg bg-[#241D15] hover:bg-[#3A2E21] active:scale-95 text-[#FFF8E7] font-bold transition ${
                  isPhoneLandscape
                    ? 'px-2 py-1 text-[10px] h-7'
                    : isCompactHUD
                    ? 'px-2.5 py-1.5 text-[11px] min-h-[34px]'
                    : 'px-3 py-1.5 text-xs'
                }`}
                title={`${em.label} (Tombol ${em.shortcut})`}
              >
                <span className="truncate">{em.label}</span>
                {!isTouchDevice && (
                  <kbd className="rounded bg-white/15 px-1 text-[9px] font-mono text-[#FACC15]">
                    {em.shortcut}
                  </kbd>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
