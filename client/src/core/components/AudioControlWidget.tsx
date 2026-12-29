import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { AudioSettings, soundManager } from '../audio/SoundManager';
import { useDeviceMode } from '../useDeviceMode';

export interface AudioControlWidgetProps {
  /** Compact inline mode for tight HUD bars */
  compact?: boolean;
}

/**
 * Compact Mute / Volume HUD corner control synced with SoundManager & localStorage.
 */
export const AudioControlWidget: React.FC<AudioControlWidgetProps> = ({ compact }) => {
  const { isCompactHUD, isPhoneLandscape } = useDeviceMode();
  const isMini = compact ?? isCompactHUD;
  const [settings, setSettings] = useState<AudioSettings>(() => soundManager.getSettings());
  const [sliderOpen, setSliderOpen] = useState(false);

  useEffect(() => soundManager.subscribe(setSettings), []);

  const effectiveMuted = settings.muted || settings.volume <= 0.01;

  // Pada HP Landscape: cukup ikon speaker kecil (h-7 w-7) tanpa teks persentase
  if (isPhoneLandscape) {
    return (
      <div className="pointer-events-auto relative inline-flex items-center">
        <button
          type="button"
          onClick={() => soundManager.toggleMute()}
          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-md shadow-md transition active:scale-95 ${
            effectiveMuted
              ? 'bg-rose-50/95 border-rose-400/75 text-rose-600'
              : 'bg-[#FFFDF9]/95 border-[#D4AF37]/65 text-[#1C6E52]'
          }`}
          aria-label={effectiveMuted ? 'Aktifkan Audio' : 'Bisukan Audio'}
          title={effectiveMuted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {effectiveMuted ? (
            <VolumeX className="w-3.5 h-3.5" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto relative inline-flex items-center"
      onMouseEnter={() => {
        if (!isMini) setSliderOpen(true);
      }}
      onMouseLeave={() => {
        if (!isMini) setSliderOpen(false);
      }}
    >
      <div className="inline-flex items-center gap-1 rounded-xl bg-[#FFFDF9]/95 backdrop-blur-md border-2 border-[#D4AF37]/55 shadow-lg px-1.5 py-1 text-[#241D15]">
        <button
          type="button"
          onClick={() => soundManager.toggleMute()}
          className={`inline-flex items-center justify-center rounded-lg transition active:scale-95 ${
            isMini ? 'h-7 w-7' : 'h-8 w-8'
          } ${
            effectiveMuted
              ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
              : 'bg-[#F4ECE0] text-[#241D15] hover:bg-[#EAE0CE]'
          }`}
          aria-label={effectiveMuted ? 'Aktifkan Audio' : 'Bisukan Audio'}
          title={effectiveMuted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {effectiveMuted ? (
            <VolumeX className={isMini ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          ) : (
            <Volume2 className={isMini ? 'w-3.5 h-3.5 text-[#1C6E52]' : 'w-4 h-4 text-[#1C6E52]'} />
          )}
        </button>

        {/* Expandable mini volume slider */}
        {!isMini ? (
          <div
            className={`flex items-center overflow-hidden transition-all duration-200 ${
              sliderOpen ? 'w-20 pl-1 pr-1.5 opacity-100' : 'w-0 opacity-0'
            }`}
          >
            <input
              type="range"
              min={0}
              max={100}
              value={effectiveMuted ? 0 : Math.round(settings.volume * 100)}
              onChange={(e) => soundManager.setVolume(Number(e.target.value) / 100)}
              aria-label="Volume Audio"
              className="w-full h-1.5 accent-[#1C6E52] cursor-pointer"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSliderOpen((v) => !v)}
            className="px-1 text-[10px] font-mono font-extrabold text-[#5C4B38]"
            aria-label="Atur Volume"
          >
            {effectiveMuted ? '0%' : `${Math.round(settings.volume * 100)}%`}
          </button>
        )}
      </div>

      {/* Popover slider on compact touch screens */}
      {isMini && sliderOpen && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-36 rounded-2xl border-2 border-[#D4AF37]/65 bg-[#FFFDF9]/95 backdrop-blur-md p-2.5 shadow-2xl">
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-[#5C4B38] mb-1.5">
            <span>Volume</span>
            <span className="font-mono">{effectiveMuted ? 'Mute' : `${Math.round(settings.volume * 100)}%`}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={effectiveMuted ? 0 : Math.round(settings.volume * 100)}
            onChange={(e) => soundManager.setVolume(Number(e.target.value) / 100)}
            aria-label="Volume Audio"
            className="w-full h-2 accent-[#1C6E52] cursor-pointer"
          />
        </div>
      )}
    </div>
  );
};
