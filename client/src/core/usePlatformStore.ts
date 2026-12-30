import { create } from 'zustand';
import {
  CASINO_DOOR_GUARD_MESSAGE,
  DEFAULT_AVATAR_CONFIG,
  DEFAULT_CASINO_CHIPS,
  DEFAULT_ROOM_ID,
  getRoomForGame,
  MAHJONG_GAME_ID,
  QUICK_EMOTE_MAP,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import type {
  AvatarConfig,
  BankruptKickPayload,
  CasinoTopupAmount,
  ChatMessage,
  ChessColor,
  ConnectFourColor,
  CpuDifficulty,
  LobbyPlayerState,
  OthelloDisc,
  PlayerEmotePayload,
  PlayerIdentity,
  QuickEmoteId,
  ResortAnnouncement,
  RoomId,
  SeatIndex,
  SessionOverview,
  TableJoinedPayload,
  TableSummary,
} from '@3dgames/shared';
import { isBlenderAssetsPreloaded } from './assets/blenderAssets';
import { soundManager } from './audio/SoundManager';
import type { NearbyInteractable } from './scene/loungeLayout';
import { ROOM_DIMENSIONS } from './scene/loungeLayout';
import { getSocket, pingHealth } from './socketClient';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type PlatformView = 'hub' | 'preloading' | 'hall';
export type CameraMode = 'fpv' | 'tpv';
export type GraphicsQuality = 'high' | 'medium';

const STORAGE_PLAYER_ID = '3dgames_player_id';
const STORAGE_NICKNAME = '3dgames_nickname';
const STORAGE_AVATAR_CONFIG = '3dgames_avatar_config';
const STORAGE_CPU_DIFFICULTY = '3dgames_cpu_difficulty';
const STORAGE_CHESS_COLOR = '3dgames_chess_color';
const STORAGE_OTHELLO_COLOR = '3dgames_othello_color';
const STORAGE_CONNECT_FOUR_COLOR = '3dgames_connect_four_color';
const STORAGE_BJ_CPU_COUNT = '3dgames_blackjack_cpu_count';
const STORAGE_GRAPHICS_QUALITY = '3dgames_graphics_quality';

function getSavedGraphicsQuality(): GraphicsQuality {
  try {
    const raw = localStorage.getItem(STORAGE_GRAPHICS_QUALITY);
    return raw === 'medium' ? 'medium' : 'high';
  } catch {
    return 'high';
  }
}

function getOrCreatePlayerId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_PLAYER_ID);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `p-${Math.random().toString(36).slice(2, 11)}`;
    localStorage.setItem(STORAGE_PLAYER_ID, generated);
    return generated;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 11)}`;
  }
}

function getSavedNickname(): string {
  try {
    return localStorage.getItem(STORAGE_NICKNAME) || '';
  } catch {
    return '';
  }
}

function getSavedAvatarConfig(): AvatarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_AVATAR_CONFIG);
    if (!raw) {
      return { ...DEFAULT_AVATAR_CONFIG, colors: { ...DEFAULT_AVATAR_CONFIG.colors } };
    }
    return sanitizeAvatarConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AVATAR_CONFIG, colors: { ...DEFAULT_AVATAR_CONFIG.colors } };
  }
}

function persistAvatarConfig(config: AvatarConfig): void {
  try {
    localStorage.setItem(STORAGE_AVATAR_CONFIG, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

function getSavedCpuDifficulty(): CpuDifficulty {
  try {
    const raw = localStorage.getItem(STORAGE_CPU_DIFFICULTY);
    if (raw === 'easy' || raw === 'medium' || raw === 'hard' || raw === 'unbeatable') {
      return raw;
    }
    return 'medium';
  } catch {
    return 'medium';
  }
}

function getSavedChessColor(): ChessColor {
  try {
    const raw = localStorage.getItem(STORAGE_CHESS_COLOR);
    return raw === 'b' ? 'b' : 'w';
  } catch {
    return 'w';
  }
}

function getSavedOthelloColor(): OthelloDisc {
  try {
    const raw = localStorage.getItem(STORAGE_OTHELLO_COLOR);
    return raw === 'W' ? 'W' : 'B';
  } catch {
    return 'B';
  }
}

function getSavedConnectFourColor(): ConnectFourColor {
  try {
    const raw = localStorage.getItem(STORAGE_CONNECT_FOUR_COLOR);
    return raw === 'Y' ? 'Y' : 'R';
  } catch {
    return 'R';
  }
}

function getSavedBlackjackCpuCount(): 1 | 2 | 3 {
  try {
    const raw = Number(localStorage.getItem(STORAGE_BJ_CPU_COUNT));
    if (raw === 1 || raw === 2 || raw === 3) return raw;
    return 3;
  } catch {
    return 3;
  }
}

export interface TeleportTarget {
  x: number;
  z: number;
  rotationY?: number;
  nonce: number;
}

interface PlatformState {
  connectionStatus: ConnectionStatus;
  connectStartedAt: number | null;
  player: PlayerIdentity | null;
  casinoChips: number;
  savedNickname: string;
  avatarConfig: AvatarConfig;
  view: PlatformView;
  currentRoom: RoomId;
  hallGameId: string;
  overview: SessionOverview | null;
  lobbyPlayers: Record<string, LobbyPlayerState>;
  nearbyInteractable: NearbyInteractable | null;
  selectedLobbyTableId: string | null;
  isTopUpModalOpen: boolean;
  securityBlockMessage: string | null;
  bankruptCutscene: BankruptKickPayload | null;
  bankruptPlayerStoodUp: boolean;
  isEditingAvatar: boolean;
  isPauseMenuOpen: boolean;
  isHowToPlayOpen: boolean;
  isLoungeGuideOpen: boolean;
  isPortraitBlocked: boolean;
  teleportTarget: TeleportTarget | null;
  activeTableId: string | null;
  activeTable: TableSummary | null;
  activeGameId: string | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  gameState: unknown | null;
  chatMessages: ChatMessage[];
  activeEmotes: Record<string, PlayerEmotePayload>;
  resortAnnouncements: ResortAnnouncement[];
  announcementToast: ResortAnnouncement | null;
  selectedTileId: string | null;
  cameraMode: CameraMode;
  loungeCameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  isDraggingTile: boolean;
  preferredCpuDifficulty: CpuDifficulty;
  preferredChessColor: ChessColor;
  preferredOthelloColor: OthelloDisc;
  preferredConnectFourColor: ConnectFourColor;
  preferredBlackjackCpuCount: 1 | 2 | 3;
  toast: string | null;
  initialized: boolean;

  initSocket: () => void;
  retryConnect: () => void;
  setHallGameId: (gameId: string) => void;
  setNearbyInteractable: (target: NearbyInteractable | null) => void;
  setSelectedLobbyTableId: (tableId: string | null) => void;
  setTopUpModalOpen: (open: boolean) => void;
  setSecurityBlockMessage: (msg: string | null) => void;
  setBankruptPlayerStoodUp: (stood: boolean) => void;
  completeBankruptCutscene: () => void;
  setIsEditingAvatar: (editing: boolean) => void;
  setPauseMenuOpen: (open: boolean) => void;
  togglePauseMenu: () => void;
  setHowToPlayOpen: (open: boolean) => void;
  setLoungeGuideOpen: (open: boolean) => void;
  setPortraitBlocked: (blocked: boolean) => void;
  finishAssetPreload: () => void;
  setCurrentZone: (zoneId: RoomId) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  toggleGraphicsQuality: () => void;
  requestTeleport: (x: number, z: number, rotationY?: number) => void;
  changeRoom: (
    roomId: RoomId,
    customSpawn?: { x: number; z: number; rotationY?: number }
  ) => Promise<boolean>;
  topUpMockChips: (amount: CasinoTopupAmount) => Promise<boolean>;
  emitLobbyMove: (
    x: number,
    z: number,
    rotationY: number,
    isMoving: boolean,
    roomId?: RoomId
  ) => void;
  registerAndEnterHall: (
    nickname: string,
    gameId?: string,
    avatarConfig?: AvatarConfig
  ) => Promise<boolean>;
  updateAvatarProfile: (nickname: string, avatarConfig: AvatarConfig) => Promise<boolean>;
  startSoloGame: (
    difficulty: CpuDifficulty,
    nickname?: string,
    gameId?: string,
    preferredSeat?: SeatIndex,
    cpuCount?: number
  ) => Promise<boolean>;
  backToHub: () => void;
  sitAtTable: (tableId: string, seatIndex?: SeatIndex) => Promise<void>;
  quickJoin: (gameId?: string) => Promise<void>;
  spectateTable: (tableId: string) => Promise<void>;
  leaveTable: () => Promise<void>;
  fillBots: (tableId: string, difficulty?: CpuDifficulty) => Promise<void>;
  setTimerPaused: (paused: boolean, reason?: string) => void;
  startNextRound: () => Promise<void>;
  sendChat: (text: string) => void;
  sendEmote: (emoteId: QuickEmoteId) => void;
  sendGameAction: (action: unknown) => void;
  setSelectedTileId: (tileId: string | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setLoungeCameraMode: (mode: CameraMode) => void;
  toggleLoungeCameraMode: () => void;
  setIsDraggingTile: (dragging: boolean) => void;
  setPreferredCpuDifficulty: (difficulty: CpuDifficulty) => void;
  setPreferredChessColor: (color: ChessColor) => void;
  setPreferredOthelloColor: (color: OthelloDisc) => void;
  setPreferredConnectFourColor: (color: ConnectFourColor) => void;
  setPreferredBlackjackCpuCount: (count: 1 | 2 | 3) => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
}

let toastTimeout: ReturnType<typeof setTimeout> | null = null;
let announcementToastTimeout: ReturnType<typeof setTimeout> | null = null;
const emoteTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

function emitWithTimeout<TRes>(
  emitFn: (ack: (res: TRes) => void) => void,
  timeoutMs = 8000
): Promise<TRes | null> {
  const socket = getSocket();
  return new Promise<TRes | null>((resolve) => {
    let settled = false;
    const finish = (val: TRes | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off('disconnect', onDisconnect);
      resolve(val);
    };
    const onDisconnect = () => finish(null);
    const timer = setTimeout(() => finish(null), timeoutMs);
    socket.once('disconnect', onDisconnect);
    emitFn((res) => finish(res));
  });
}

export const usePlatformStore = create<PlatformState>((set, get) => {
  const pushEmoteBubble = (emote: PlayerEmotePayload) => {
    const prevTimer = emoteTimeouts.get(emote.playerId);
    if (prevTimer) clearTimeout(prevTimer);

    set((state) => ({
      activeEmotes: {
        ...state.activeEmotes,
        [emote.playerId]: emote,
      },
    }));

    const timer = setTimeout(() => {
      emoteTimeouts.delete(emote.playerId);
      set((state) => {
        const cur = state.activeEmotes[emote.playerId];
        if (!cur || cur.id !== emote.id) return state;
        const next = { ...state.activeEmotes };
        delete next[emote.playerId];
        return { activeEmotes: next };
      });
    }, 3000);
    emoteTimeouts.set(emote.playerId, timer);
  };

  const applyJoinedTable = (joined: TableJoinedPayload, preservePreloading = false) => {
    const targetRoom = getRoomForGame(joined.gameId);
    set((state) => ({
      view: preservePreloading && !isBlenderAssetsPreloaded() ? 'preloading' : 'hall',
      currentRoom: targetRoom,
      hallGameId: joined.gameId,
      activeTableId: joined.tableId,
      activeTable: joined.table,
      activeGameId: joined.gameId,
      viewerSeat: joined.seatIndex,
      isSpectator: joined.isSpectator,
      ...(joined.gameState !== undefined ? { gameState: joined.gameState } : {}),
      chatMessages: joined.chatHistory,
      selectedTileId: null,
      selectedLobbyTableId: null,
      isTopUpModalOpen: false,
      securityBlockMessage: null,
      bankruptCutscene: null,
      bankruptPlayerStoodUp: false,
      cameraMode: 'fpv',
      isDraggingTile: false,
      overview:
        state.overview && !joined.table.isSoloTable
          ? {
              ...state.overview,
              tables: state.overview.tables.map((t) =>
                t.tableId === joined.table.tableId ? joined.table : t
              ),
            }
          : state.overview,
    }));
  };

  return {
    connectionStatus: 'connecting',
    connectStartedAt: Date.now(),
    player: null,
    casinoChips: DEFAULT_CASINO_CHIPS,
    savedNickname: getSavedNickname(),
    avatarConfig: getSavedAvatarConfig(),
    view: 'hub',
    currentRoom: DEFAULT_ROOM_ID,
    hallGameId: MAHJONG_GAME_ID,
    overview: null,
    lobbyPlayers: {},
    nearbyInteractable: null,
    selectedLobbyTableId: null,
    isTopUpModalOpen: false,
    securityBlockMessage: null,
    bankruptCutscene: null,
    bankruptPlayerStoodUp: false,
    isEditingAvatar: false,
    isPauseMenuOpen: false,
    isHowToPlayOpen: false,
    isLoungeGuideOpen: false,
    isPortraitBlocked: false,
    teleportTarget: null,
    activeTableId: null,
    activeTable: null,
    activeGameId: null,
    viewerSeat: null,
    isSpectator: false,
    gameState: null,
    chatMessages: [],
    activeEmotes: {},
    resortAnnouncements: [],
    announcementToast: null,
    selectedTileId: null,
    cameraMode: 'fpv',
    loungeCameraMode: 'tpv',
    graphicsQuality: getSavedGraphicsQuality(),
    isDraggingTile: false,
    preferredCpuDifficulty: getSavedCpuDifficulty(),
    preferredChessColor: getSavedChessColor(),
    preferredOthelloColor: getSavedOthelloColor(),
    preferredConnectFourColor: getSavedConnectFourColor(),
    preferredBlackjackCpuCount: getSavedBlackjackCpuCount(),
    toast: null,
    initialized: false,

    showToast: (msg) => {
      if (toastTimeout) clearTimeout(toastTimeout);
      set({ toast: msg });
      toastTimeout = setTimeout(() => set({ toast: null }), 4000);
    },

    clearToast: () => {
      if (toastTimeout) clearTimeout(toastTimeout);
      set({ toast: null });
    },

    setSelectedTileId: (tileId) => set({ selectedTileId: tileId }),

    setCameraMode: (mode) => set({ cameraMode: mode }),

    toggleCameraMode: () =>
      set((state) => ({
        cameraMode: state.cameraMode === 'fpv' ? 'tpv' : 'fpv',
      })),

    setLoungeCameraMode: (mode) => set({ loungeCameraMode: mode }),

    toggleLoungeCameraMode: () =>
      set((state) => ({
        loungeCameraMode: state.loungeCameraMode === 'fpv' ? 'tpv' : 'fpv',
      })),

    setIsDraggingTile: (dragging) => set({ isDraggingTile: dragging }),

    setHallGameId: (hallGameId) => set({ hallGameId }),

    setNearbyInteractable: (nearbyInteractable) => {
      const prev = get().nearbyInteractable;
      const same =
        prev === nearbyInteractable ||
        (prev !== null &&
          nearbyInteractable !== null &&
          prev.kind === nearbyInteractable.kind &&
          prev.label === nearbyInteractable.label);
      if (!same) {
        set({ nearbyInteractable });
      }
    },

    setSelectedLobbyTableId: (selectedLobbyTableId) => set({ selectedLobbyTableId }),

    setTopUpModalOpen: (isTopUpModalOpen) => set({ isTopUpModalOpen }),

    setSecurityBlockMessage: (securityBlockMessage) => set({ securityBlockMessage }),

    setBankruptPlayerStoodUp: (bankruptPlayerStoodUp) => set({ bankruptPlayerStoodUp }),

    completeBankruptCutscene: () => {
      const { activeTableId } = get();
      const socket = getSocket();
      if (socket.connected) {
        if (activeTableId) {
          socket.emit('table:leave', { tableId: activeTableId });
        }
        socket.emit('lobby:change_room', { roomId: 'grand_atrium' });
      }
      set({
        activeTableId: null,
        activeTable: null,
        activeGameId: null,
        viewerSeat: null,
        isSpectator: false,
        gameState: null,
        chatMessages: [],
        selectedTileId: null,
        selectedLobbyTableId: null,
        bankruptCutscene: null,
        bankruptPlayerStoodUp: false,
        currentRoom: 'grand_atrium',
        nearbyInteractable: null,
        teleportTarget: {
          x: 4.2,
          z: -9.0,
          rotationY: -Math.PI / 2,
          nonce: Date.now() + Math.random(),
        },
      });
      get().showToast(
        'Anda dikawal keluar gerbang VIP Casino ke Atrium Tengah. Isi chip simulasi gratis di Counter Top Up, atau main game gratis di zona lain!'
      );
    },

    finishAssetPreload: () => {
      if (get().view === 'preloading') {
        set({ view: 'hall' });
      }
    },

    setCurrentZone: (zoneId) => {
      if (get().currentRoom !== zoneId) {
        set({ currentRoom: zoneId });
      }
    },

    setGraphicsQuality: (graphicsQuality) => {
      try {
        localStorage.setItem(STORAGE_GRAPHICS_QUALITY, graphicsQuality);
      } catch {
        // ignore storage errors
      }
      set({ graphicsQuality });
    },

    toggleGraphicsQuality: () => {
      const next: GraphicsQuality = get().graphicsQuality === 'high' ? 'medium' : 'high';
      get().setGraphicsQuality(next);
    },

    setIsEditingAvatar: (isEditingAvatar) => set({ isEditingAvatar }),

    setPauseMenuOpen: (isPauseMenuOpen) => set({ isPauseMenuOpen }),

    togglePauseMenu: () => set((state) => ({ isPauseMenuOpen: !state.isPauseMenuOpen })),

    setHowToPlayOpen: (isHowToPlayOpen) => set({ isHowToPlayOpen }),

    setLoungeGuideOpen: (isLoungeGuideOpen) => set({ isLoungeGuideOpen }),

    setPortraitBlocked: (isPortraitBlocked) => {
      if (get().isPortraitBlocked === isPortraitBlocked) return;
      set({ isPortraitBlocked });
    },

    requestTeleport: (x, z, rotationY) =>
      set({
        teleportTarget: { x, z, rotationY, nonce: Date.now() + Math.random() },
        selectedLobbyTableId: null,
      }),

    changeRoom: async (roomId, customSpawn) => {
      // Cek cepat sisi client agar Security Guard langsung merespons mulus
      if (roomId === 'vip_casino_room' && get().casinoChips <= 0) {
        set({ securityBlockMessage: CASINO_DOOR_GUARD_MESSAGE });
        return false;
      }

      const socket = getSocket();
      const spawn = customSpawn ?? ROOM_DIMENSIONS[roomId].spawn;

      if (!socket.connected) {
        set({
          currentRoom: roomId,
          selectedLobbyTableId: null,
          nearbyInteractable: null,
          teleportTarget: {
            x: spawn.x,
            z: spawn.z,
            rotationY: spawn.rotationY,
            nonce: Date.now() + Math.random(),
          },
        });
        return true;
      }

      const res = await emitWithTimeout<{
        ok: boolean;
        error?: string;
        blockedBySecurity?: boolean;
      }>((ack) => {
        socket.emit('lobby:change_room', { roomId }, ack);
      });

      if (!res) {
        get().showToast('Koneksi terputus saat berpindah zona. Silakan coba lagi.');
        return false;
      }
      if (!res.ok) {
        if (res.blockedBySecurity) {
          set({ securityBlockMessage: res.error || CASINO_DOOR_GUARD_MESSAGE });
        } else {
          get().showToast(res.error || 'Gagal berpindah ruangan.');
        }
        return false;
      }
      set({
        currentRoom: roomId,
        selectedLobbyTableId: null,
        nearbyInteractable: null,
        teleportTarget: {
          x: spawn.x,
          z: spawn.z,
          rotationY: spawn.rotationY,
          nonce: Date.now() + Math.random(),
        },
      });
      return true;
    },

    topUpMockChips: async (amount) => {
      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Tidak terhubung ke server.');
        return false;
      }
      const res = await emitWithTimeout<{
        ok: boolean;
        casinoChips?: number;
        error?: string;
      }>((ack) => {
        socket.emit('wallet:topup', { amount, acknowledgedWarning: true }, ack);
      });
      if (!res) {
        get().showToast('Koneksi terputus saat Top Up chip. Silakan coba lagi.');
        return false;
      }
      if (!res.ok || res.casinoChips === undefined) {
        get().showToast(res.error || 'Gagal menambah chip simulasi.');
        return false;
      }
      set((state) => ({
        casinoChips: res.casinoChips!,
        player: state.player
          ? { ...state.player, casinoChips: res.casinoChips! }
          : state.player,
        isTopUpModalOpen: false,
      }));
      get().showToast(
        `+$${amount} chip simulasi ditambahkan! Total saldo hiburan Anda: $${res.casinoChips}.`
      );
      return true;
    },

    emitLobbyMove: (x, z, rotationY, isMoving, roomId) => {
      const socket = getSocket();
      if (!socket.connected) return;
      socket.emit('lobby:move', {
        x,
        z,
        rotationY,
        isMoving,
        roomId: roomId ?? get().currentRoom,
      });
    },

    setPreferredCpuDifficulty: (difficulty) => {
      try {
        localStorage.setItem(STORAGE_CPU_DIFFICULTY, difficulty);
      } catch {
        // ignore storage errors
      }
      set({ preferredCpuDifficulty: difficulty });
    },

    setPreferredChessColor: (color) => {
      try {
        localStorage.setItem(STORAGE_CHESS_COLOR, color);
      } catch {
        // ignore storage errors
      }
      set({ preferredChessColor: color });
    },

    setPreferredOthelloColor: (color) => {
      try {
        localStorage.setItem(STORAGE_OTHELLO_COLOR, color);
      } catch {
        // ignore storage errors
      }
      set({ preferredOthelloColor: color });
    },

    setPreferredConnectFourColor: (color) => {
      try {
        localStorage.setItem(STORAGE_CONNECT_FOUR_COLOR, color);
      } catch {
        // ignore storage errors
      }
      set({ preferredConnectFourColor: color });
    },

    setPreferredBlackjackCpuCount: (count) => {
      try {
        localStorage.setItem(STORAGE_BJ_CPU_COUNT, String(count));
      } catch {
        // ignore storage errors
      }
      set({ preferredBlackjackCpuCount: count });
    },

    initSocket: () => {
      if (get().initialized) return;
      set({ initialized: true, connectionStatus: 'connecting', connectStartedAt: Date.now() });

      const socket = getSocket();

      socket.on('connect', () => {
        set({ connectionStatus: 'connected', connectStartedAt: null });

        socket.emit('hall:join', (overview) => {
          if (overview) set({ overview });
        });

        const currentPlayer = get().player;
        const nickname = currentPlayer?.nickname || get().savedNickname;
        if (currentPlayer && nickname) {
          socket.emit(
            'player:register',
            {
              playerId: currentPlayer.playerId,
              nickname,
              avatarConfig: get().avatarConfig,
            },
            (res) => {
              if (res?.ok) {
                if (res.overview) set({ overview: res.overview });
                if (res.player) {
                  set({
                    player: res.player,
                    casinoChips: res.player.casinoChips ?? DEFAULT_CASINO_CHIPS,
                  });
                }
                if (res.lobbyPlayers) {
                  const map: Record<string, LobbyPlayerState> = {};
                  for (const lp of res.lobbyPlayers) map[lp.playerId] = lp;
                  set({ lobbyPlayers: map });
                }
                if (res.announcements) {
                  set({ resortAnnouncements: res.announcements.slice(0, 5) });
                }
                if (res.roomId) {
                  set({ currentRoom: res.roomId });
                }
                if (res.activeTable) {
                  applyJoinedTable(res.activeTable, get().view === 'preloading');
                  get().showToast('Berhasil terhubung kembali ke meja!');
                } else if (get().activeTableId !== null) {
                  set({
                    activeTableId: null,
                    activeTable: null,
                    activeGameId: null,
                    viewerSeat: null,
                    isSpectator: false,
                    gameState: null,
                    chatMessages: [],
                    selectedTileId: null,
                    bankruptCutscene: null,
                    bankruptPlayerStoodUp: false,
                  });
                  get().showToast('Sesi meja sebelumnya telah berakhir.');
                }
              }
            }
          );
        }
      });

      socket.on('disconnect', () => {
        set({ connectionStatus: 'reconnecting', connectStartedAt: Date.now() });
      });

      socket.on('connect_error', () => {
        set((state) => ({
          connectionStatus: state.player ? 'reconnecting' : 'connecting',
          connectStartedAt: state.connectStartedAt ?? Date.now(),
        }));
      });

      socket.io.on('reconnect_attempt', () => {
        set((state) => ({
          connectionStatus: 'reconnecting',
          connectStartedAt: state.connectStartedAt ?? Date.now(),
        }));
      });

      socket.on('hall:overview', (overview) => {
        set((state) => {
          const updatedActive =
            state.activeTableId && !state.activeTable?.isSoloTable
              ? overview.tables.find((t) => t.tableId === state.activeTableId) ?? state.activeTable
              : state.activeTable;
          return { overview, activeTable: updatedActive };
        });
      });

      socket.on('lobby:players', (players) => {
        const map: Record<string, LobbyPlayerState> = {};
        for (const p of players) {
          map[p.playerId] = p;
        }
        set({ lobbyPlayers: map });
      });

      socket.on('lobby:player_update', (player) => {
        set((state) => ({
          lobbyPlayers: {
            ...state.lobbyPlayers,
            [player.playerId]: player,
          },
        }));
      });

      socket.on('lobby:player_leave', ({ playerId }) => {
        set((state) => {
          if (!state.lobbyPlayers[playerId]) return state;
          const next = { ...state.lobbyPlayers };
          delete next[playerId];
          return { lobbyPlayers: next };
        });
      });

      socket.on('wallet:update', ({ casinoChips }) => {
        set((state) => ({
          casinoChips,
          player: state.player ? { ...state.player, casinoChips } : state.player,
        }));
      });

      socket.on('casino:bankrupt_kick', (payload) => {
        set({
          casinoChips: 0,
          bankruptCutscene: payload,
          bankruptPlayerStoodUp: false,
          cameraMode: 'tpv',
          isPauseMenuOpen: false,
          isHowToPlayOpen: false,
          isTopUpModalOpen: false,
        });
      });

      socket.on('table:update', (updatedTable: TableSummary) => {
        set((state) => {
          const nextActive =
            state.activeTableId === updatedTable.tableId ? updatedTable : state.activeTable;

          if (!state.overview || updatedTable.isSoloTable) {
            return { activeTable: nextActive };
          }
          const exists = state.overview.tables.some((t) => t.tableId === updatedTable.tableId);
          return {
            activeTable: nextActive,
            overview: {
              ...state.overview,
              tables: exists
                ? state.overview.tables.map((t) =>
                    t.tableId === updatedTable.tableId ? updatedTable : t
                  )
                : [...state.overview.tables, updatedTable],
            },
          };
        });
      });

      socket.on('table:chat', (message: ChatMessage) => {
        set((state) => {
          if (state.activeTableId !== message.tableId) return state;
          return { chatMessages: [...state.chatMessages.slice(-59), message] };
        });
      });

      socket.on('player:emote', (emote: PlayerEmotePayload) => {
        const state = get();
        // Ignore echoed self-emotes (already pushed optimistically on send)
        if (emote.playerId === state.player?.playerId) return;
        // Show table emotes only for the active table, or lounge emotes across all wings in the Grand Open-Plan Hall
        if (emote.tableId) {
          if (state.activeTableId !== emote.tableId) return;
        } else if (state.activeTableId) {
          return;
        }
        pushEmoteBubble(emote);
        soundManager.playEmotePop();
      });

      socket.on('resort:announcements', (announcements: ResortAnnouncement[]) => {
        if (!Array.isArray(announcements)) return;
        set({ resortAnnouncements: announcements.slice(0, 5) });
      });

      socket.on('resort:announcement', (announcement: ResortAnnouncement) => {
        set((state) => {
          const deduped = state.resortAnnouncements.filter((a) => a.id !== announcement.id);
          return {
            resortAnnouncements: [announcement, ...deduped].slice(0, 5),
          };
        });

        // Tampilkan toast tipis non-intrusif saat berada di ruangan lain (di luar Grand Atrium) atau sedang di meja
        const { view, currentRoom, activeTableId } = get();
        if (view === 'hall' && (currentRoom !== 'grand_atrium' || activeTableId !== null)) {
          if (announcementToastTimeout) clearTimeout(announcementToastTimeout);
          set({ announcementToast: announcement });
          announcementToastTimeout = setTimeout(() => {
            set((s) =>
              s.announcementToast?.id === announcement.id ? { announcementToast: null } : s
            );
          }, 4600);
        }
      });

      socket.on('game:state', (payload) => {
        set((state) => {
          if (state.activeTableId !== payload.tableId) return state;
          return {
            gameState: payload.state,
            viewerSeat: payload.viewerSeat,
          };
        });
      });

      socket.on('platform:error', ({ message }) => {
        get().showToast(message);
      });

      void pingHealth();
      socket.connect();
    },

    retryConnect: () => {
      const socket = getSocket();
      set({ connectionStatus: 'connecting', connectStartedAt: Date.now() });
      void pingHealth();
      if (!socket.connected) {
        socket.connect();
      }
    },

    registerAndEnterHall: async (rawNickname, gameId, rawAvatarConfig) => {
      const nickname = rawNickname.trim();
      if (nickname.length < 2) {
        get().showToast('Nickname minimal 2 karakter.');
        return false;
      }

      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Menunggu koneksi server. Silakan coba sesaat lagi...');
        return false;
      }

      const playerId = get().player?.playerId || getOrCreatePlayerId();
      const chosenAvatar = sanitizeAvatarConfig(rawAvatarConfig ?? get().avatarConfig);
      try {
        localStorage.setItem(STORAGE_NICKNAME, nickname);
      } catch {
        // ignore storage errors
      }
      persistAvatarConfig(chosenAvatar);

      const res = await emitWithTimeout<{
        ok: boolean;
        player?: PlayerIdentity;
        overview?: SessionOverview;
        lobbyPlayers?: LobbyPlayerState[];
        announcements?: ResortAnnouncement[];
        roomId?: RoomId;
        activeTable?: TableJoinedPayload | null;
        error?: string;
      }>((ack) => {
        socket.emit('player:register', { playerId, nickname, avatarConfig: chosenAvatar }, ack);
      });

      if (!res) {
        get().showToast('Koneksi server terputus atau waktu habis. Silakan coba lagi.');
        return false;
      }
      if (!res.ok || !res.player) {
        get().showToast(res.error || 'Gagal masuk ke Grand Resort Hub.');
        return false;
      }
      const nextLobbyMap: Record<string, LobbyPlayerState> = { ...get().lobbyPlayers };
      if (res.lobbyPlayers) {
        for (const lp of res.lobbyPlayers) {
          nextLobbyMap[lp.playerId] = lp;
        }
      }
      const startRoom: RoomId = res.roomId ?? DEFAULT_ROOM_ID;
      const spawn = ROOM_DIMENSIONS[startRoom].spawn;
      set({
        player: res.player,
        casinoChips: res.player.casinoChips ?? DEFAULT_CASINO_CHIPS,
        savedNickname: res.player.nickname,
        avatarConfig: res.player.avatarConfig ?? chosenAvatar,
        overview: res.overview ?? get().overview,
        lobbyPlayers: nextLobbyMap,
        resortAnnouncements: res.announcements ?? get().resortAnnouncements,
        hallGameId: gameId ?? get().hallGameId,
        currentRoom: startRoom,
        view: isBlenderAssetsPreloaded() ? 'hall' : 'preloading',
        teleportTarget: {
          x: spawn.x,
          z: spawn.z,
          rotationY: spawn.rotationY,
          nonce: Date.now() + Math.random(),
        },
      });
      if (res.activeTable) {
        applyJoinedTable(res.activeTable, true);
        get().showToast('Kembali ke meja aktif Anda.');
      }
      return true;
    },

    updateAvatarProfile: async (rawNickname, rawAvatarConfig) => {
      const nickname = rawNickname.trim();
      if (nickname.length < 2) {
        get().showToast('Nickname minimal 2 karakter.');
        return false;
      }
      const chosenAvatar = sanitizeAvatarConfig(rawAvatarConfig);
      try {
        localStorage.setItem(STORAGE_NICKNAME, nickname);
      } catch {
        // ignore
      }
      persistAvatarConfig(chosenAvatar);

      const socket = getSocket();
      if (!socket.connected || !get().player) {
        set({
          savedNickname: nickname,
          avatarConfig: chosenAvatar,
          isEditingAvatar: false,
        });
        return true;
      }

      const res = await emitWithTimeout<{
        ok: boolean;
        player?: PlayerIdentity;
        error?: string;
      }>((ack) => {
        socket.emit('player:update_avatar', { nickname, avatarConfig: chosenAvatar }, ack);
      });

      if (!res) {
        get().showToast('Koneksi server terputus saat menyimpan avatar. Silakan coba lagi.');
        return false;
      }
      if (!res.ok || !res.player) {
        get().showToast(res.error || 'Gagal menyimpan avatar.');
        return false;
      }
      set({
        player: res.player,
        casinoChips: res.player.casinoChips ?? get().casinoChips,
        savedNickname: res.player.nickname,
        avatarConfig: res.player.avatarConfig ?? chosenAvatar,
        isEditingAvatar: false,
      });
      get().showToast('Avatar berhasil diperbarui!');
      return true;
    },

    startSoloGame: async (
      difficulty,
      rawNickname,
      gameId = MAHJONG_GAME_ID,
      preferredSeat,
      cpuCount
    ) => {
      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Menunggu koneksi server. Silakan coba sesaat lagi...');
        return false;
      }

      get().setPreferredCpuDifficulty(difficulty);
      set({ hallGameId: gameId });

      if (!get().player) {
        const nick =
          (
            rawNickname ||
            get().savedNickname ||
            `Pemain-${Math.floor(100 + Math.random() * 899)}`
          ).trim();
        const registered = await get().registerAndEnterHall(nick, gameId, get().avatarConfig);
        if (!registered) return false;
      }

      const res = await emitWithTimeout<{
        ok: boolean;
        joined?: TableJoinedPayload;
        blockedBySecurity?: boolean;
        error?: string;
      }>((ack) => {
        socket.emit('table:start_solo', { gameId, difficulty, preferredSeat, cpuCount }, ack);
      });

      if (!res) {
        get().showToast('Koneksi server terputus saat memulai mode Solo. Silakan coba lagi.');
        return false;
      }
      if (!res.ok || !res.joined) {
        if (res.blockedBySecurity) {
          set({
            selectedLobbyTableId: null,
            securityBlockMessage: res.error || CASINO_DOOR_GUARD_MESSAGE,
          });
        } else {
          get().showToast(res.error || 'Gagal memulai mode Solo VS CPU.');
        }
        return false;
      }
      applyJoinedTable(res.joined, get().view === 'preloading');
      return true;
    },

    backToHub: () => {
      const { activeTableId } = get();
      const socket = getSocket();
      if (socket.connected) {
        if (activeTableId) {
          socket.emit('table:leave', { tableId: activeTableId });
        }
        socket.emit('lobby:leave');
      }
      for (const timer of emoteTimeouts.values()) {
        clearTimeout(timer);
      }
      emoteTimeouts.clear();
      set({
        view: 'hub',
        player: null,
        currentRoom: DEFAULT_ROOM_ID,
        activeTableId: null,
        activeTable: null,
        activeGameId: null,
        viewerSeat: null,
        isSpectator: false,
        gameState: null,
        chatMessages: [],
        activeEmotes: {},
        selectedTileId: null,
        nearbyInteractable: null,
        selectedLobbyTableId: null,
        isTopUpModalOpen: false,
        securityBlockMessage: null,
        bankruptCutscene: null,
        bankruptPlayerStoodUp: false,
        isEditingAvatar: false,
        isPauseMenuOpen: false,
        isHowToPlayOpen: false,
        isLoungeGuideOpen: false,
        isDraggingTile: false,
      });
    },

    sitAtTable: async (tableId, seatIndex) => {
      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Tidak terhubung ke server.');
        return;
      }
      socket.emit('table:sit', { tableId, seatIndex }, (res) => {
        if (!res?.ok || !res.joined) {
          if (res?.blockedBySecurity) {
            set({
              selectedLobbyTableId: null,
              securityBlockMessage: res.error || CASINO_DOOR_GUARD_MESSAGE,
            });
          } else {
            get().showToast(res?.error || 'Gagal duduk di kursi tersebut.');
          }
          return;
        }
        applyJoinedTable(res.joined);
      });
    },

    quickJoin: async (gameId) => {
      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Tidak terhubung ke server.');
        return;
      }
      socket.emit('table:quick_join', { gameId }, (res) => {
        if (!res?.ok || !res.joined) {
          if (res?.blockedBySecurity) {
            set({ securityBlockMessage: res.error || CASINO_DOOR_GUARD_MESSAGE });
          } else {
            get().showToast(res?.error || 'Semua meja sedang penuh.');
          }
          return;
        }
        applyJoinedTable(res.joined);
      });
    },

    spectateTable: async (tableId) => {
      const socket = getSocket();
      if (!socket.connected) {
        get().showToast('Tidak terhubung ke server.');
        return;
      }
      socket.emit('table:spectate', { tableId }, (res) => {
        if (!res?.ok || !res.joined) {
          get().showToast(res?.error || 'Gagal menonton meja.');
          return;
        }
        applyJoinedTable(res.joined);
      });
    },

    leaveTable: async () => {
      const { activeTableId, currentRoom, casinoChips } = get();
      const socket = getSocket();
      if (activeTableId && socket.connected) {
        socket.emit('table:leave', { tableId: activeTableId });
      }
      // Jika meninggalkan meja kasino dalam keadaan saldo $0, kembalikan ke Grand Atrium
      const nextRoom: RoomId =
        currentRoom === 'vip_casino_room' && casinoChips <= 0 ? 'grand_atrium' : currentRoom;
      if (nextRoom !== currentRoom && socket.connected) {
        socket.emit('lobby:change_room', { roomId: nextRoom });
      }
      const spawn = ROOM_DIMENSIONS[nextRoom].spawn;
      set({
        activeTableId: null,
        activeTable: null,
        activeGameId: null,
        viewerSeat: null,
        isSpectator: false,
        gameState: null,
        chatMessages: [],
        selectedTileId: null,
        selectedLobbyTableId: null,
        bankruptCutscene: null,
        bankruptPlayerStoodUp: false,
        currentRoom: nextRoom,
        isPauseMenuOpen: false,
        isHowToPlayOpen: false,
        isDraggingTile: false,
        teleportTarget: {
          x: spawn.x,
          z: spawn.z,
          rotationY: spawn.rotationY,
          nonce: Date.now() + Math.random(),
        },
      });
    },

    fillBots: async (tableId, difficulty) => {
      const socket = getSocket();
      if (!socket.connected) return;
      const chosen = difficulty ?? get().preferredCpuDifficulty;
      socket.emit('table:fill_bots', { tableId, difficulty: chosen }, (res) => {
        if (!res?.ok) {
          get().showToast(res?.error || 'Gagal menambahkan Bot AI.');
        }
      });
    },

    setTimerPaused: (paused, reason) => {
      const {
        activeTableId,
        isPortraitBlocked,
        isPauseMenuOpen,
        isHowToPlayOpen,
        isEditingAvatar,
      } = get();
      const socket = getSocket();
      if (!activeTableId || !socket.connected) return;
      if (
        !paused &&
        (isPortraitBlocked || isPauseMenuOpen || isHowToPlayOpen || isEditingAvatar)
      ) {
        return;
      }
      socket.emit('table:pause_timer', { tableId: activeTableId, paused, reason });
    },

    startNextRound: async () => {
      const { activeTableId, bankruptCutscene } = get();
      if (bankruptCutscene) return;
      const socket = getSocket();
      if (!activeTableId || !socket.connected) return;
      socket.emit('table:start_next_round', { tableId: activeTableId }, (res) => {
        if (!res?.ok) {
          get().showToast(res?.error || 'Gagal memulai ronde berikutnya.');
        }
      });
    },

    sendChat: (text) => {
      const { activeTableId } = get();
      const socket = getSocket();
      if (!activeTableId || !socket.connected || !text.trim()) return;
      socket.emit('table:chat', { tableId: activeTableId, text }, (res) => {
        if (!res?.ok && res?.error) {
          get().showToast(res.error);
        }
      });
    },

    sendEmote: (emoteId) => {
      const def = QUICK_EMOTE_MAP[emoteId];
      if (!def) return;
      const { player, activeTableId, currentRoom, viewerSeat } = get();
      const playerId = player?.playerId ?? 'local';
      const now = Date.now();

      // Immediate local 3D speech bubble + reaction + pop sound
      pushEmoteBubble({
        id: `local-${now}-${Math.random().toString(36).slice(2, 6)}`,
        playerId,
        nickname: player?.nickname ?? 'Pemain',
        emoteId: def.id,
        bubbleText: def.bubbleText,
        kind: def.kind,
        reaction: def.reaction,
        tableId: activeTableId,
        roomId: currentRoom,
        seatIndex: viewerSeat,
        timestamp: now,
      });
      soundManager.playEmotePop();

      const socket = getSocket();
      if (socket.connected) {
        socket.emit('player:emote', {
          emoteId,
          tableId: activeTableId,
          roomId: currentRoom,
        });
      }
    },

    sendGameAction: (action) => {
      const { activeTableId, bankruptCutscene } = get();
      if (bankruptCutscene) return;
      const socket = getSocket();
      if (!activeTableId || !socket.connected) return;
      socket.emit('game:action', { tableId: activeTableId, action }, (res) => {
        if (!res?.ok && res?.error) {
          get().showToast(res.error);
        } else {
          set({ selectedTileId: null });
        }
      });
    },
  };
});
