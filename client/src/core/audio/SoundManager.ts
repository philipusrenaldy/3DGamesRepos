import type { RoomId } from '@3dgames/shared';

export interface AudioSettings {
  muted: boolean;
  volume: number; // 0..1 master volume
}

type AmbientMood = 'lounge_jazz' | 'calm_club';

const STORAGE_AUDIO_KEY = '3dgames_audio_settings_v1';

function loadSavedAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(STORAGE_AUDIO_KEY);
    if (!raw) return { muted: false, volume: 0.65 };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    const muted = Boolean(parsed.muted);
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 0.65;
    return { muted, volume };
  } catch {
    return { muted: false, volume: 0.65 };
  }
}

function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(STORAGE_AUDIO_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

function roomToMood(roomId: RoomId): AmbientMood {
  if (roomId === 'grand_atrium' || roomId === 'vip_casino_room') {
    return 'lounge_jazz';
  }
  return 'calm_club';
}

/**
 * Procedural Web Audio API SoundManager:
 * - Zero external MP3 files (instant load, works offline & on mobile browsers)
 * - Auto-unlocks cleanly on first pointer/touch/keyboard gesture
 * - Tactile tabletop SFX (Mahjong klak, Card slap, Chip clink, Chess wood tuk, Footstep, Turn chime, Win fanfare, Climax burst)
 * - Smooth crossfading per-room procedural ambient music (Lounge Jazz for Atrium/VIP Casino; Calm Acoustic Pad for Board Lounge/Card Club)
 */
class SoundManagerImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings = loadSavedAudioSettings();
  private listeners = new Set<(s: AudioSettings) => void>();

  private currentRoom: RoomId = 'grand_atrium';
  private activeMood: AmbientMood | null = null;
  private ambientTimer: number | null = null;
  private ambientStep = 0;
  private stepParity = 0;
  private unlocked = false;
  private unlockBound = false;
  private isTabHidden = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindAutoUnlock();
      document.addEventListener('visibilitychange', () => {
        this.isTabHidden = document.hidden;
        this.syncMasterGain();
      });
    }
  }

  private bindAutoUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          this.unlocked = true;
          this.syncMasterGain();
          this.ensureAmbientLoop();
        });
      } else if (this.ctx && this.ctx.state === 'running') {
        this.unlocked = true;
        this.syncMasterGain();
        this.ensureAmbientLoop();
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const sfx = ctx.createGain();
      const ambient = ctx.createGain();

      sfx.gain.value = 0.85;
      ambient.gain.value = 0.24;

      sfx.connect(master);
      ambient.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.sfxGain = sfx;
      this.ambientGain = ambient;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      this.syncMasterGain();
      return ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.settings.muted || this.isTabHidden ? 0.0001 : Math.max(0.0001, this.settings.volume);
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(target, now, 0.05);
    } catch {
      this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.volume;
    }
  }

  private canPlay(): boolean {
    if (this.settings.muted || this.settings.volume <= 0.001 || this.isTabHidden) {
      return false;
    }
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
      return false;
    }
    return true;
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  subscribe(listener: (settings: AudioSettings) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitSettings(): void {
    saveAudioSettings(this.settings);
    this.syncMasterGain();
    const snapshot = { ...this.settings };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.emitSettings();
    if (!muted) {
      this.ensureContext();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().then(() => this.ensureAmbientLoop());
      } else {
        this.ensureAmbientLoop();
      }
    }
  }

  toggleMute(): void {
    this.setMuted(!this.settings.muted);
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.settings.volume = clamped;
    if (clamped > 0.01 && this.settings.muted) {
      this.settings.muted = false;
    }
    this.emitSettings();
  }

  /**
   * Switch ambient music mood smoothly when player moves between rooms.
   */
  setRoom(roomId: RoomId): void {
    this.currentRoom = roomId;
    const nextMood = roomToMood(roomId);

    if (this.activeMood === nextMood && this.ambientTimer !== null) {
      return;
    }

    if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      // Smooth fade-out -> switch mood -> fade-in
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.001, now, 0.25);
      window.setTimeout(() => {
        this.activeMood = nextMood;
        this.ambientStep = 0;
        if (this.ctx && this.ambientGain) {
          this.ambientGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.45);
        }
        this.ensureAmbientLoop();
      }, 420);
    } else {
      this.activeMood = nextMood;
      this.ensureAmbientLoop();
    }
  }

  private ensureAmbientLoop(): void {
    if (typeof window === 'undefined') return;
    if (this.ambientTimer !== null) return;

    this.activeMood = this.activeMood ?? roomToMood(this.currentRoom);
    const tick = () => {
      if (this.unlocked && this.canPlay()) {
        this.playAmbientChordStep(this.activeMood ?? 'lounge_jazz', this.ambientStep);
        this.ambientStep = (this.ambientStep + 1) % 8;
      }
    };

    // Play an initial warm chord gently after unlock, then every 2.8 seconds
    window.setTimeout(tick, 350);
    this.ambientTimer = window.setInterval(tick, 2800);
  }

  private playAmbientChordStep(mood: AmbientMood, step: number): void {
    const ctx = this.ctx;
    const out = this.ambientGain;
    if (!ctx || !out) return;

    const now = ctx.currentTime;

    if (mood === 'lounge_jazz') {
      // Warm Lounge Jazz progression: Fmaj7 -> Dm9 -> Gm9 -> C13 (each held across 2 beats)
      const jazzChords: number[][] = [
        [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
        [174.61, 220.0, 261.63, 329.63],        // Fmaj7 soft repeat
        [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
        [146.83, 220.0, 261.63, 329.63],        // Dm7
        [196.0, 233.08, 293.66, 349.23, 440.0], // Gm9
        [196.0, 233.08, 293.66, 349.23],        // Gm7
        [130.81, 233.08, 293.66, 329.63, 440.0], // C13
        [130.81, 246.94, 293.66, 329.63],        // Cmaj9 resolve
      ];
      const chord = jazzChords[step % jazzChords.length];
      const isDownbeat = step % 2 === 0;

      // Soft warm Rhodes electric piano voices
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isDownbeat ? 1150 : 880, now);
      filter.connect(out);

      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.045);

        const peak = idx === 0 ? 0.14 : isDownbeat ? 0.075 : 0.048;
        const t0 = now + idx * 0.045;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);

        osc.connect(gain);
        gain.connect(filter);
        osc.start(t0);
        osc.stop(t0 + 2.65);
      });

      // Subtle jazz brush shimmer on offbeats
      if (this.noiseBuffer && !isDownbeat) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.016, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        src.connect(hp);
        hp.connect(g);
        g.connect(out);
        src.start(now);
        src.stop(now + 0.3);
      }
    } else {
      // Calm Classic Board Lounge / Card Club: soothing acoustic pentatonic warm chords
      const calmChords: number[][] = [
        [130.81, 196.0, 261.63, 329.63], // Cadd9-ish
        [196.0, 293.66, 392.0],          // gentle arpeggio fifth
        [110.0, 164.81, 220.0, 261.63],  // Am7
        [164.81, 246.94, 329.63],        // Em breath
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [220.0, 261.63, 329.63],         // Am soft
        [196.0, 246.94, 293.66, 392.0],  // G6
        [196.0, 293.66, 329.63],         // Gsus
      ];
      const chord = calmChords[step % calmChords.length];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(820, now);
      filter.connect(out);

      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + idx * 0.14;
        osc.frequency.setValueAtTime(freq, t0);

        const peak = idx === 0 ? 0.11 : 0.06;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.5);

        osc.connect(gain);
        gain.connect(filter);
        osc.start(t0);
        osc.stop(t0 + 2.55);
      });
    }
  }

  // ===================== TACTILE SFX =====================

  /** Crisp ceramic/bone Mahjong tile "klak!" */
  playMahjongClick(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Short bandpassed noise transient (hard tile impact)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + Math.random() * 400, now);
      bp.Q.value = 3.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.38, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.04);
    }

    // 2. Dual resonant ivory/ceramic pings
    const freqs = [1780 + Math.random() * 140, 3150 + Math.random() * 220];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.045);
      g.gain.setValueAtTime(idx === 0 ? 0.24 : 0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (idx === 0 ? 0.048 : 0.03));
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.055);
    });
  }

  /** Snappy card "slap!" for Capsa Banting / Poker / Blackjack */
  playCardSlap(intensity = 1): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const boost = Math.min(1.4, Math.max(0.6, intensity));

    // Crisp card snap noise
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 + Math.random() * 350, now);
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.42 * boost, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.07);
    }

    // Soft felt table thump
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);
    g.gain.setValueAtTime(0.28 * boost, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /** Light paper card slide / deal flick */
  playCardFlip(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    noise.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.065);
  }

  /** Ceramic/clay poker & blackjack chip clink */
  playChipClink(count = 2): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const hits = Math.max(1, Math.min(4, count));

    for (let i = 0; i < hits; i++) {
      const t0 = now + i * 0.042;
      const base = 2750 + Math.random() * 520 + i * 160;

      [base, base * 1.48].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.09, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);
        osc.connect(g);
        g.connect(this.sfxGain!);
        osc.start(t0);
        osc.stop(t0 + 0.095);
      });
    }
  }

  /** Warm hollow wooden "tuk!" for Chess piece placement */
  playChessWood(isCapture = false): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(isCapture ? 360 : 300, now);
    osc1.frequency.exponentialRampToValueAtTime(115, now + 0.065);
    g1.gain.setValueAtTime(isCapture ? 0.42 : 0.3, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc1.connect(g1);
    g1.connect(this.sfxGain);
    osc1.start(now);
    osc1.stop(now + 0.08);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(isCapture ? 790 : 640, now);
    osc2.frequency.exponentialRampToValueAtTime(340, now + 0.04);
    g2.gain.setValueAtTime(0.18, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc2.connect(g2);
    g2.connect(this.sfxGain);
    osc2.start(now);
    osc2.stop(now + 0.05);
  }

  /** Subtle warm footstep while walking in the Resort Hub */
  playFootstep(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.stepParity = 1 - this.stepParity;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(this.stepParity === 0 ? 340 : 410, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    noise.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.07);
  }

  /** Soft welcoming two-note chime when your turn arrives */
  playTurnChime(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const notes = [659.25, 987.77]; // E5 -> B5
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  }

  /** Brief celebratory fanfare on round win */
  playWinFanfare(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const arpeggio = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    arpeggio.forEach((freq, i) => {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === arpeggio.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(i === arpeggio.length - 1 ? 0.22 : 0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (i === arpeggio.length - 1 ? 0.72 : 0.34));
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.75);
    });
  }

  /** Dramatic golden climax burst (Hu / Capsa Bomb / Checkmate / Blackjack 21 / All-In Win) */
  playClimaxBurst(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Warm low impact swell
    const bass = ctx.createOscillator();
    const bg = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(130.81, now);
    bass.frequency.exponentialRampToValueAtTime(65.41, now + 0.35);
    bg.gain.setValueAtTime(0.32, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    bass.connect(bg);
    bg.connect(this.sfxGain);
    bass.start(now);
    bass.stop(now + 0.45);

    // Golden sparkling chord shimmer
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.88);
    });
  }

  /** Soft muted descending tone on Fold / Bust */
  playLossSoft(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [349.23, 293.66].forEach((freq, i) => {
      const t0 = now + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.13, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  /** Crisp bubble pop when a 3D emote / quick chat appears */
  playEmotePop(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.075);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Tactile wooden/plastic dice rattle & table bounces for 3D Ludo */
  playDiceRoll(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bounces = [0, 0.068, 0.142, 0.23, 0.33];

    bounces.forEach((offset, idx) => {
      const t0 = now + offset;
      const decay = 1 - idx * 0.16;

      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900 + Math.random() * 650 + idx * 120, t0);
        bp.Q.value = 2.8;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.28 * decay, t0);
        ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.032);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain!);
        noise.start(t0);
        noise.stop(t0 + 0.036);
      }

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 460 + Math.random() * 140 + idx * 35;
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t0 + 0.038);
      g.gain.setValueAtTime(0.22 * decay, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.044);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.05);
    });
  }

  /** Playful wooden pawn hop "tok!" per tile step in 3D Ludo */
  playPawnHop(stepIndex = 0): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitchScale = 1 + Math.min(6, stepIndex) * 0.055;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(590 * pitchScale, now + 0.042);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Punchy comic kick thump + boing when sending an opponent pawn back to base */
  playPawnKick(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Punchy low impact
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(220, now);
    thump.frequency.exponentialRampToValueAtTime(62, now + 0.14);
    tg.gain.setValueAtTime(0.42, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thump.connect(tg);
    tg.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.17);

    // Rising celebratory snap
    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      const t0 = now + 0.04 + i * 0.048;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  /** Bright star sparkle chime when landing on a Safe Zone or entering Home Stretch */
  playSafeZoneChime(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [783.99, 1174.66].forEach((freq, i) => {
      const t0 = now + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.28);
    });
  }

  /** Cheerful rising wooden-xylophone arpeggio when climbing a 3D ladder in Snakes & Ladders */
  playLadderClimb(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // C5 -> D5 -> E5 -> G5 -> A5 -> C6 joyful major pentatonic climb
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, t0);

      const og = ctx.createGain();
      og.gain.setValueAtTime(0.07, t0);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);

      g.gain.setValueAtTime(0.22, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);

      osc.connect(g);
      overtone.connect(og);
      og.connect(g);
      g.connect(this.sfxGain!);

      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + 0.24);
      overtone.stop(t0 + 0.16);
    });
  }

  /** Funny cartoonish descending slide-whistle + playful boing when sliding down a 3D snake */
  playSnakeSlide(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Cartoon slide whistle sweeping downward with playful vibrato
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.68);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(14, now);
    lfoGain.gain.setValueAtTime(24, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.04);
    g.gain.setValueAtTime(0.2, now + 0.52);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.74);
    lfo.stop(now + 0.74);

    // Cute rubbery "boing" thud at the bottom of the snake tail
    const boingT = now + 0.64;
    const boing = ctx.createOscillator();
    const bg = ctx.createGain();
    boing.type = 'triangle';
    boing.frequency.setValueAtTime(150, boingT);
    boing.frequency.exponentialRampToValueAtTime(290, boingT + 0.08);
    boing.frequency.exponentialRampToValueAtTime(115, boingT + 0.22);
    bg.gain.setValueAtTime(0.26, boingT);
    bg.gain.exponentialRampToValueAtTime(0.001, boingT + 0.25);
    boing.connect(bg);
    bg.connect(this.sfxGain);
    boing.start(boingT);
    boing.stop(boingT + 0.27);
  }

  /** Crisp magical swoosh chime when activating a Reroll Card */
  playRerollCard(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [440, 659.25, 987.77].forEach((freq, idx) => {
      const t0 = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t0 + 0.14);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    });
  }

  /** Warm tactile resin-on-felt "tok!" when placing a 3D Othello disc */
  playOthelloPlace(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Short resin click transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950 + Math.random() * 260, now);
      bp.Q.value = 2.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.042);
    }

    // Warm hollow wood/resin knock resonance
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(340 + Math.random() * 35, now);
    body.frequency.exponentialRampToValueAtTime(145, now + 0.068);
    bg.gain.setValueAtTime(0.34, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    body.connect(bg);
    bg.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.08);
  }

  /** Crisp cascading disc flip click for 180-degree Othello wave-flip animation */
  playOthelloFlip(waveStep = 1): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pitchScale = 1 + Math.min(waveStep - 1, 6) * 0.075;

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((2350 + Math.random() * 180) * pitchScale, now);
      bp.Q.value = 3.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.03);
    }

    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(520 * pitchScale, now);
    ping.frequency.exponentialRampToValueAtTime(280 * pitchScale, now + 0.055);
    pg.gain.setValueAtTime(0.18, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    ping.connect(pg);
    pg.connect(this.sfxGain);
    ping.start(now);
    ping.stop(now + 0.065);
  }

  /** Gentle double-chime notification when an Othello player is auto-passed */
  playOthelloPass(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [523.25, 392.0].forEach((freq, idx) => {
      const t0 = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /** Crisp ivory/resin domino clack onto felt-lined wood table (extra resonant for doubles/balak) */
  playDominoClack(isDouble = false): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isDouble ? 2450 : 2100 + Math.random() * 240, now);
      bp.Q.value = 3.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isDouble ? 0.36 : 0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.048);
    }

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(isDouble ? 420 : 355 + Math.random() * 30, now);
    body.frequency.exponentialRampToValueAtTime(155, now + 0.068);
    bg.gain.setValueAtTime(isDouble ? 0.38 : 0.28, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.078);
    body.connect(bg);
    bg.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.085);

    if (isDouble) {
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(740, now + 0.025);
      chime.frequency.exponentialRampToValueAtTime(520, now + 0.14);
      cg.gain.setValueAtTime(0.14, now + 0.025);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      chime.connect(cg);
      cg.connect(this.sfxGain);
      chime.start(now + 0.025);
      chime.stop(now + 0.17);
    }
  }

  /** Soft wooden slide & tap when drawing a tile from the domino boneyard */
  playDominoDraw(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.075);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  /** Soft descending two-tone cue when a Domino player passes */
  playDominoPass(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [440, 330].forEach((freq, idx) => {
      const t0 = now + idx * 0.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    });
  }

  /** Crisp snappy card flick onto the Color Cards discard pile */
  playColorCardFlick(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600 + Math.random() * 350, now);
      bp.Q.value = 1.9;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.06);
    }

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(320 + Math.random() * 45, now);
    body.frequency.exponentialRampToValueAtTime(140, now + 0.055);
    bg.gain.setValueAtTime(0.24, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    body.connect(bg);
    bg.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.07);
  }

  /** Light paper slide when drawing from the Color Cards draw pile */
  playColorCardDraw(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1800, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.16, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      noise.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.085);
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.065);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /** Sharp double-tone block cue for Skip card */
  playColorCardSkip(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [660, 420].forEach((freq, i) => {
      const t0 = now + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, t0 + 0.09);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  /** Energetic dual-sweep whoosh for Reverse card */
  playColorCardReverse(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(720, now + 0.04);
    osc2.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    g2.gain.setValueAtTime(0.14, now + 0.04);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc2.connect(g2);
    g2.connect(this.sfxGain);
    osc2.start(now + 0.04);
    osc2.stop(now + 0.26);
  }

  /** Shimmering prism arpeggio for Wild color change */
  playColorCardWild(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /** Punchy bass impact + stinger for +2 (and explosive multi-chord slam for Wild +4!) */
  playColorCardDrawPenalty(isPlusFour: boolean): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Deep punchy thump
    const bass = ctx.createOscillator();
    const bg = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(isPlusFour ? 165 : 140, now);
    bass.frequency.exponentialRampToValueAtTime(42, now + (isPlusFour ? 0.32 : 0.2));
    bg.gain.setValueAtTime(isPlusFour ? 0.45 : 0.32, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (isPlusFour ? 0.36 : 0.22));
    bass.connect(bg);
    bg.connect(this.sfxGain);
    bass.start(now);
    bass.stop(now + (isPlusFour ? 0.38 : 0.24));

    const stabs = isPlusFour ? [392, 493.88, 587.33, 783.99] : [440, 587.33];
    stabs.forEach((freq, i) => {
      const t0 = now + i * 0.05;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t0);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isPlusFour ? 2600 : 1900, t0);
      g.gain.setValueAtTime(isPlusFour ? 0.17 : 0.13, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + (isPlusFour ? 0.28 : 0.18));
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + (isPlusFour ? 0.3 : 0.2));
    });
  }

  /** Energetic two-note brassy fanfare when pressing "UNO!" */
  playColorCardUno(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [
      { freq: 587.33, t: 0, dur: 0.16 },
      { freq: 880.0, t: 0.13, dur: 0.32 },
    ].forEach(({ freq, t, dur }) => {
      const t0 = now + t;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.28, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    });
  }

  /** Alert whistle + penalty thud when catching an opponent who forgot UNO! */
  playColorCardCatch(): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [880, 622.25, 440].forEach((freq, i) => {
      const t0 = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t0);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1700;
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }

  /** Tactile metallic-wood clack when a Connect Four coin lands & bounces in the vertical slot */
  playConnectFourClack(bounceIndex = 0): void {
    if (!this.canPlay() || !this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = bounceIndex === 0 ? 1.0 : 0.42;

    // 1. Resonant plastic/wood slot impact body
    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    const baseFreq = bounceIndex === 0 ? 310 : 395;
    body.frequency.setValueAtTime(baseFreq, now);
    body.frequency.exponentialRampToValueAtTime(baseFreq * 0.48, now + 0.055);
    bodyGain.gain.setValueAtTime(0.28 * scale, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    body.connect(bodyGain);
    bodyGain.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.07);

    // 2. Crisp metallic coin rim clink
    const rim = ctx.createOscillator();
    const rimGain = ctx.createGain();
    rim.type = 'sine';
    const rimFreq = bounceIndex === 0 ? 1320 : 1620;
    rim.frequency.setValueAtTime(rimFreq, now);
    rim.frequency.exponentialRampToValueAtTime(rimFreq * 0.86, now + 0.045);
    rimGain.gain.setValueAtTime(0.11 * scale, now);
    rimGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    rim.connect(rimGain);
    rimGain.connect(this.sfxGain);
    rim.start(now);
    rim.stop(now + 0.055);

    // 3. Short filtered noise burst for authentic clack transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = bounceIndex === 0 ? 2200 : 2750;
      bp.Q.value = 3.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18 * scale, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.032);
    }
  }
}

export const soundManager = new SoundManagerImpl();
