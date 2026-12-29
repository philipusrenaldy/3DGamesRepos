import { create } from 'zustand';

export type MicPermissionStatus = 'idle' | 'requesting' | 'ready' | 'denied' | 'unavailable';
export type VoiceMode = 'ptt' | 'open';

export interface VoiceState {
  activeTableId: string | null;
  micStatus: MicPermissionStatus;
  micTooltip: string | null;
  voiceMode: VoiceMode;
  isPttPressed: boolean;
  isLocalSpeaking: boolean;
  muteAllRemote: boolean;
  mutedPlayers: Record<string, boolean>;
  speakingPlayers: Record<string, boolean>;
  connectedPeers: Record<string, boolean>;

  setSessionActive: (tableId: string | null) => void;
  setMicStatus: (status: MicPermissionStatus, tooltip?: string | null) => void;
  setVoiceMode: (mode: VoiceMode) => void;
  setPttPressed: (pressed: boolean) => void;
  setLocalSpeaking: (speaking: boolean, localPlayerId?: string | null) => void;
  setPlayerSpeaking: (playerId: string, isSpeaking: boolean) => void;
  setPeerConnected: (playerId: string, connected: boolean) => void;
  setMuteAllRemote: (muted: boolean) => void;
  toggleMuteAllRemote: () => void;
  toggleMutePlayer: (playerId: string) => void;
  resetTableSession: () => void;
}

export const useVoiceStore = create<VoiceState>((set) => ({
  activeTableId: null,
  micStatus: 'idle',
  micTooltip: null,
  voiceMode: 'ptt',
  isPttPressed: false,
  isLocalSpeaking: false,
  muteAllRemote: false,
  mutedPlayers: {},
  speakingPlayers: {},
  connectedPeers: {},

  setSessionActive: (activeTableId) => set({ activeTableId }),

  setMicStatus: (micStatus, micTooltip = null) => set({ micStatus, micTooltip }),

  setVoiceMode: (voiceMode) => set({ voiceMode }),

  setPttPressed: (isPttPressed) => set({ isPttPressed }),

  setLocalSpeaking: (isLocalSpeaking, localPlayerId) =>
    set((state) => {
      const nextSpeaking = { ...state.speakingPlayers };
      if (localPlayerId) {
        if (isLocalSpeaking) {
          nextSpeaking[localPlayerId] = true;
        } else {
          delete nextSpeaking[localPlayerId];
        }
      }
      return { isLocalSpeaking, speakingPlayers: nextSpeaking };
    }),

  setPlayerSpeaking: (playerId, isSpeaking) =>
    set((state) => {
      const current = Boolean(state.speakingPlayers[playerId]);
      if (current === isSpeaking) return state;
      const next = { ...state.speakingPlayers };
      if (isSpeaking) {
        next[playerId] = true;
      } else {
        delete next[playerId];
      }
      return { speakingPlayers: next };
    }),

  setPeerConnected: (playerId, connected) =>
    set((state) => {
      const next = { ...state.connectedPeers };
      if (connected) {
        next[playerId] = true;
      } else {
        delete next[playerId];
      }
      return { connectedPeers: next };
    }),

  setMuteAllRemote: (muteAllRemote) => set({ muteAllRemote }),

  toggleMuteAllRemote: () => set((state) => ({ muteAllRemote: !state.muteAllRemote })),

  toggleMutePlayer: (playerId) =>
    set((state) => {
      const next = { ...state.mutedPlayers };
      if (next[playerId]) {
        delete next[playerId];
      } else {
        next[playerId] = true;
      }
      return { mutedPlayers: next };
    }),

  resetTableSession: () =>
    set((state) => ({
      activeTableId: null,
      voiceMode: 'ptt',
      micStatus: state.micStatus === 'requesting' ? 'idle' : state.micStatus,
      isPttPressed: false,
      isLocalSpeaking: false,
      speakingPlayers: {},
      connectedPeers: {},
    })),
}));
