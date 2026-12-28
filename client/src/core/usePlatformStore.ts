import { create } from 'zustand';
import type {
  ChatMessage,
  PlayerIdentity,
  SeatIndex,
  SessionOverview,
  TableJoinedPayload,
  TableSummary,
} from '@3dgames/shared';
import { getSocket, pingHealth } from './socketClient';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type PlatformView = 'hub' | 'hall';

const STORAGE_PLAYER_ID = '3dgames_player_id';
const STORAGE_NICKNAME = '3dgames_nickname';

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

interface PlatformState {
  connectionStatus: ConnectionStatus;
  connectStartedAt: number | null;
  player: PlayerIdentity | null;
  savedNickname: string;
  view: PlatformView;
  overview: SessionOverview | null;
  activeTableId: string | null;
  activeGameId: string | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  gameState: unknown | null;
  chatMessages: ChatMessage[];
  selectedTileId: string | null;
  toast: string | null;
  initialized: boolean;

  initSocket: () => void;
  retryConnect: () => void;
  registerAndEnterHall: (nickname: string) => Promise<boolean>;
  backToHub: () => void;
  sitAtTable: (tableId: string, seatIndex?: SeatIndex) => Promise<void>;
  quickJoin: (gameId?: string) => Promise<void>;
  spectateTable: (tableId: string) => Promise<void>;
  leaveTable: () => Promise<void>;
  fillBots: (tableId: string) => Promise<void>;
  startNextRound: () => Promise<void>;
  sendChat: (text: string) => void;
  sendGameAction: (action: unknown) => void;
  setSelectedTileId: (tileId: string | null) => void;
  showToast: (msg: string) => void;
  clearToast: () => void;
}

let toastTimeout: ReturnType<typeof setTimeout> | null = null;

export const usePlatformStore = create<PlatformState>((set, get) => {
  const applyJoinedTable = (joined: TableJoinedPayload) => {
    set((state) => ({
      view: 'hall',
      activeTableId: joined.tableId,
      activeGameId: joined.gameId,
      viewerSeat: joined.seatIndex,
      isSpectator: joined.isSpectator,
      chatMessages: joined.chatHistory,
      selectedTileId: null,
      overview: state.overview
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
    savedNickname: getSavedNickname(),
    view: 'hub',
    overview: null,
    activeTableId: null,
    activeGameId: null,
    viewerSeat: null,
    isSpectator: false,
    gameState: null,
    chatMessages: [],
    selectedTileId: null,
    toast: null,
    initialized: false,

    showToast: (msg) => {
      if (toastTimeout) clearTimeout(toastTimeout);
      set({ toast: msg });
      toastTimeout = setTimeout(() => set({ toast: null }), 3500);
    },

    clearToast: () => {
      if (toastTimeout) clearTimeout(toastTimeout);
      set({ toast: null });
    },

    setSelectedTileId: (tileId) => set({ selectedTileId: tileId }),

    initSocket: () => {
      if (get().initialized) return;
      set({ initialized: true, connectionStatus: 'connecting', connectStartedAt: Date.now() });

      const socket = getSocket();

      socket.on('connect', () => {
        set({ connectionStatus: 'connected', connectStartedAt: null });

        // Ambil overview terbaru segera saat terhubung
        socket.emit('hall:join', (overview) => {
          if (overview) set({ overview });
        });

        // Jika pemain sudah login sebelumnya, otomatis registrasi ulang (reconnect/takeover recovery)
        const currentPlayer = get().player;
        const nickname = currentPlayer?.nickname || get().savedNickname;
        if (currentPlayer && nickname) {
          socket.emit(
            'player:register',
            { playerId: currentPlayer.playerId, nickname },
            (res) => {
              if (res?.ok) {
                if (res.overview) set({ overview: res.overview });
                if (res.activeTable) {
                  applyJoinedTable(res.activeTable);
                  get().showToast('Berhasil terhubung kembali ke meja!');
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
        set({ overview });
      });

      socket.on('table:update', (updatedTable: TableSummary) => {
        set((state) => {
          if (!state.overview) return state;
          const exists = state.overview.tables.some((t) => t.tableId === updatedTable.tableId);
          return {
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

      // Bangunkan backend Render Free Tier dengan ping ringan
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

    registerAndEnterHall: async (rawNickname) => {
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
      try {
        localStorage.setItem(STORAGE_NICKNAME, nickname);
      } catch {
        // ignore storage errors
      }

      return new Promise<boolean>((resolve) => {
        socket.emit('player:register', { playerId, nickname }, (res) => {
          if (!res?.ok || !res.player) {
            get().showToast(res?.error || 'Gagal masuk ke 3D Hall.');
            resolve(false);
            return;
          }
          set({
            player: res.player,
            savedNickname: res.player.nickname,
            overview: res.overview ?? get().overview,
            view: 'hall',
          });
          if (res.activeTable) {
            applyJoinedTable(res.activeTable);
            get().showToast('Kembali ke meja aktif Anda.');
          }
          resolve(true);
        });
      });
    },

    backToHub: () => {
      const { activeTableId } = get();
      if (activeTableId) {
        getSocket().emit('table:leave', { tableId: activeTableId });
      }
      set({
        view: 'hub',
        activeTableId: null,
        activeGameId: null,
        viewerSeat: null,
        isSpectator: false,
        gameState: null,
        chatMessages: [],
        selectedTileId: null,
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
          get().showToast(res?.error || 'Gagal duduk di kursi tersebut.');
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
          get().showToast(res?.error || 'Semua meja sedang penuh.');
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
      const { activeTableId } = get();
      const socket = getSocket();
      if (activeTableId && socket.connected) {
        socket.emit('table:leave', { tableId: activeTableId });
      }
      set({
        activeTableId: null,
        activeGameId: null,
        viewerSeat: null,
        isSpectator: false,
        gameState: null,
        chatMessages: [],
        selectedTileId: null,
      });
    },

    fillBots: async (tableId) => {
      const socket = getSocket();
      if (!socket.connected) return;
      socket.emit('table:fill_bots', { tableId }, (res) => {
        if (!res?.ok) {
          get().showToast(res?.error || 'Gagal menambahkan Bot AI.');
        }
      });
    },

    startNextRound: async () => {
      const { activeTableId } = get();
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

    sendGameAction: (action) => {
      const { activeTableId } = get();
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
