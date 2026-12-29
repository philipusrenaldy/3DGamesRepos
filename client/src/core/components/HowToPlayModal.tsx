import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Monitor, PauseCircle, Smartphone, X } from 'lucide-react';
import { useDeviceMode } from '../useDeviceMode';

const STORAGE_PREFIX = '3dgames_how_to_play_dismissed_';

export function getHowToPlayDismissed(gameId: string): boolean {
  try {
    return localStorage.getItem(`${STORAGE_PREFIX}${gameId}`) === '1';
  } catch {
    return false;
  }
}

export function setHowToPlayDismissed(gameId: string, dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(`${STORAGE_PREFIX}${gameId}`, '1');
    } else {
      localStorage.removeItem(`${STORAGE_PREFIX}${gameId}`);
    }
  } catch {
    // ignore storage errors
  }
}

export interface HowToPlaySection {
  title: string;
  accent?: 'emerald' | 'amber' | 'sky' | 'purple';
  items: string[];
}

export interface HowToPlayModalProps {
  isOpen: boolean;
  gameId: string;
  gameTitle: string;
  subtitle?: string;
  sections: HowToPlaySection[];
  isTimerPaused?: boolean;
  pauseNotice?: string;
  onClose: (dontShowAgain: boolean) => void;
}

const ACCENT_CLASSES: Record<NonNullable<HowToPlaySection['accent']>, string> = {
  emerald: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-400/35 bg-amber-500/10 text-amber-300',
  sky: 'border-sky-400/35 bg-sky-500/10 text-sky-300',
  purple: 'border-purple-400/35 bg-purple-500/10 text-purple-300',
};

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  isOpen,
  gameId,
  gameTitle,
  subtitle,
  sections,
  isTimerPaused = false,
  pauseNotice,
  onClose,
}) => {
  const { isTouchDevice, isShortLandscape } = useDeviceMode();
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() =>
    getHowToPlayDismissed(gameId)
  );

  if (!isOpen) return null;

  const handleConfirm = () => {
    setHowToPlayDismissed(gameId, dontShowAgain);
    onClose(dontShowAgain);
  };

  return (
    <div
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm ${
        isShortLandscape ? 'p-2' : 'p-4 sm:p-6'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
    >
      <div
        className={`w-full max-w-2xl 2xl:max-w-3xl border border-emerald-400/40 bg-[#081b15]/95 shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[92dvh] ${
          isShortLandscape ? 'rounded-2xl' : 'rounded-3xl'
        }`}
      >
        {/* Header */}
        <div
          className={`shrink-0 flex items-start justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-emerald-950/90 via-[#0b271e] to-amber-950/50 ${
            isShortLandscape ? 'px-4 py-2.5' : 'px-5 sm:px-6 py-4'
          }`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div
              className={`flex shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 ${
                isShortLandscape ? 'h-8 w-8' : 'h-10 w-10'
              }`}
            >
              <BookOpen className={isShortLandscape ? 'w-4 h-4' : 'w-5 h-5'} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h3
                  id="how-to-play-title"
                  className={`font-display font-extrabold text-white ${
                    isShortLandscape ? 'text-base' : 'text-lg sm:text-xl 2xl:text-2xl'
                  }`}
                >
                  Cara Bermain — {gameTitle}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  {isTouchDevice ? (
                    <>
                      <Smartphone className="w-3 h-3" />
                      Mode Sentuh
                    </>
                  ) : (
                    <>
                      <Monitor className="w-3 h-3" />
                      Mode Desktop
                    </>
                  )}
                </span>
                {isTimerPaused && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-400/50 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                    <PauseCircle className="w-3 h-3" />
                    Timer Dijeda
                  </span>
                )}
              </div>
              {subtitle && !isShortLandscape && (
                <p className="text-[13px] sm:text-sm text-emerald-100/85 mt-1">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            onClick={handleConfirm}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto ${
            isShortLandscape ? 'p-3 space-y-2.5' : 'p-5 sm:p-6 space-y-4'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sections.map((section, idx) => {
              const accentClass = ACCENT_CLASSES[section.accent ?? 'emerald'];
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border ${
                    isShortLandscape ? 'p-3' : 'p-4'
                  } ${accentClass.split(' ').slice(0, 2).join(' ')}`}
                >
                  <h4
                    className={`font-display font-extrabold uppercase tracking-wider mb-1.5 sm:mb-2.5 ${
                      isShortLandscape ? 'text-xs' : 'text-sm sm:text-[15px]'
                    } ${accentClass.split(' ')[2]}`}
                  >
                    {section.title}
                  </h4>
                  <ul
                    className={`space-y-1.5 sm:space-y-2 text-slate-100 leading-relaxed ${
                      isShortLandscape ? 'text-xs' : 'text-sm sm:text-[15px]'
                    }`}
                  >
                    {section.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-75" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {isTimerPaused && (
            <div
              className={`rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-100 leading-relaxed ${
                isShortLandscape ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-[13px] sm:text-sm'
              }`}
            >
              {pauseNotice ||
                'Timer giliran otomatis dijeda selama jendela panduan ini terbuka agar langkah Anda tidak terlewat otomatis. Timer akan lanjut begitu Anda menutup panduan.'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`shrink-0 flex flex-row flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/25 ${
            isShortLandscape ? 'px-3.5 py-2' : 'px-5 sm:px-6 py-4'
          }`}
        >
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 rounded border-emerald-400/50 bg-black/40 text-emerald-500 focus:ring-emerald-400/60"
            />
            Jangan tampilkan lagi otomatis
          </label>

          <button
            onClick={handleConfirm}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 font-extrabold text-[#041d14] shadow-lg transition ${
              isShortLandscape ? 'h-8 px-3.5 text-xs' : 'min-h-[42px] px-5 py-2 text-[15px]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Mengerti, Mulai Main!
          </button>
        </div>
      </div>
    </div>
  );
};
