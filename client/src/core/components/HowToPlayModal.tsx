import React, { useState } from 'react';
import { BookOpen, CheckCircle2, PauseCircle, X } from 'lucide-react';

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
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
    >
      <div className="w-full max-w-2xl 2xl:max-w-3xl rounded-3xl border border-emerald-400/40 bg-[#081b15]/98 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/10 bg-gradient-to-r from-emerald-950/90 via-[#0b271e] to-amber-950/50">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="how-to-play-title"
                  className="font-display text-lg sm:text-xl 2xl:text-2xl font-extrabold text-white"
                >
                  Cara Bermain — {gameTitle}
                </h3>
                {isTimerPaused && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-400/50 px-3 py-0.5 text-xs font-bold text-amber-200">
                    <PauseCircle className="w-3.5 h-3.5" />
                    Timer Dijeda
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-[13px] sm:text-sm text-emerald-100/85 mt-1">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            onClick={handleConfirm}
            className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {sections.map((section, idx) => {
              const accentClass = ACCENT_CLASSES[section.accent ?? 'emerald'];
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border p-4 ${accentClass.split(' ').slice(0, 2).join(' ')}`}
                >
                  <h4
                    className={`font-display text-sm sm:text-[15px] font-extrabold uppercase tracking-wider mb-2.5 ${
                      accentClass.split(' ')[2]
                    }`}
                  >
                    {section.title}
                  </h4>
                  <ul className="space-y-2 text-sm sm:text-[15px] text-slate-100 leading-relaxed">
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
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/12 px-4 py-3 text-[13px] sm:text-sm text-amber-100 leading-relaxed">
              {pauseNotice ||
                'Timer giliran otomatis dijeda selama jendela panduan ini terbuka agar ubin Anda tidak terbuang otomatis. Timer akan lanjut begitu Anda menutup panduan.'}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-white/10 bg-black/25">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-4 w-4 rounded border-emerald-400/50 bg-black/40 text-emerald-500 focus:ring-emerald-400/60"
            />
            Jangan tampilkan lagi secara otomatis
          </label>

          <button
            onClick={handleConfirm}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-2.5 text-sm sm:text-[15px] font-extrabold text-[#041d14] shadow-lg transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            Mengerti, Mulai Main!
          </button>
        </div>
      </div>
    </div>
  );
};
