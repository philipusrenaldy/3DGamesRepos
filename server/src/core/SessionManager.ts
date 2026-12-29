import {
  AvatarConfig,
  DEFAULT_ROOM_ID,
  isValidRoomId,
  LobbyPlayerState,
  PlayerIdentity,
  RoomId,
  sanitizeAvatarConfig,
} from '@3dgames/shared';

export interface ConnectedPlayer extends PlayerIdentity {
  socketId: string;
  avatarConfig: AvatarConfig;
  activeTableId: string | null;
  inHall: boolean;
  roomId: RoomId;
  x: number;
  z: number;
  rotationY: number;
  isMoving: boolean;
}

const LOBBY_MIN_X = -26.6;
const LOBBY_MAX_X = 26.6;
const LOBBY_MIN_Z = -18.6;
const LOBBY_MAX_Z = 18.6;

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(min, Math.min(max, v));
}

export function sanitizeNickname(raw: string, playerId: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (cleaned.length >= 2) return cleaned;
  return `Pemain-${playerId.slice(0, 4).toUpperCase()}`;
}

export class SessionManager {
  private playersById = new Map<string, ConnectedPlayer>();
  private socketToPlayerId = new Map<string, string>();

  register(
    socketId: string,
    rawPlayerId: string,
    rawNickname: string,
    rawAvatarConfig?: unknown,
    casinoChips = 40
  ): ConnectedPlayer {
    const playerId = rawPlayerId.trim().slice(0, 64) || socketId;
    const nickname = sanitizeNickname(rawNickname, playerId);
    const avatarConfig = sanitizeAvatarConfig(rawAvatarConfig);

    const existing = this.playersById.get(playerId);
    if (existing) {
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToPlayerId.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.nickname = nickname;
      existing.casinoChips = casinoChips;
      if (rawAvatarConfig) {
        existing.avatarConfig = avatarConfig;
      }
      existing.inHall = true;
      this.socketToPlayerId.set(socketId, playerId);
      return existing;
    }

    // Spawn dekat Grand Atrium tengah dengan variasi kecil agar avatar tidak bertumpuk persis
    const jitterAngle = Math.random() * Math.PI * 2;
    const jitterRadius = 0.6 + Math.random() * 1.4;

    const player: ConnectedPlayer = {
      playerId,
      nickname,
      avatarConfig,
      casinoChips,
      socketId,
      activeTableId: null,
      inHall: true,
      roomId: DEFAULT_ROOM_ID,
      x: Math.cos(jitterAngle) * jitterRadius,
      z: Math.sin(jitterAngle) * jitterRadius + 5.5,
      rotationY: Math.PI,
      isMoving: false,
    };
    this.playersById.set(playerId, player);
    this.socketToPlayerId.set(socketId, playerId);
    return player;
  }

  updateAvatar(
    playerId: string,
    rawAvatarConfig: unknown,
    rawNickname?: string
  ): ConnectedPlayer | undefined {
    const player = this.playersById.get(playerId);
    if (!player) return undefined;
    player.avatarConfig = sanitizeAvatarConfig(rawAvatarConfig);
    if (typeof rawNickname === 'string' && rawNickname.trim().length >= 2) {
      player.nickname = sanitizeNickname(rawNickname, playerId);
    }
    return player;
  }

  setCasinoChips(playerId: string, casinoChips: number): void {
    const player = this.playersById.get(playerId);
    if (player) {
      player.casinoChips = casinoChips;
    }
  }

  setRoom(
    playerId: string,
    roomId: RoomId,
    spawnPos?: { x: number; z: number; rotationY?: number }
  ): ConnectedPlayer | undefined {
    const player = this.playersById.get(playerId);
    if (!player) return undefined;
    player.roomId = roomId;
    if (spawnPos) {
      player.x = clamp(spawnPos.x, LOBBY_MIN_X, LOBBY_MAX_X);
      player.z = clamp(spawnPos.z, LOBBY_MIN_Z, LOBBY_MAX_Z);
      if (spawnPos.rotationY !== undefined && Number.isFinite(spawnPos.rotationY)) {
        player.rotationY = spawnPos.rotationY;
      }
      player.isMoving = false;
    }
    return player;
  }

  updateLobbyPosition(
    playerId: string,
    x: number,
    z: number,
    rotationY: number,
    isMoving: boolean,
    roomId?: RoomId
  ): ConnectedPlayer | undefined {
    const player = this.playersById.get(playerId);
    if (!player) return undefined;

    const nextRoom = roomId && isValidRoomId(roomId) ? roomId : player.roomId;
    const nextX = Math.round(clamp(x, LOBBY_MIN_X, LOBBY_MAX_X) * 1000) / 1000;
    const nextZ = Math.round(clamp(z, LOBBY_MIN_Z, LOBBY_MAX_Z) * 1000) / 1000;
    const nextRotY = Number.isFinite(rotationY)
      ? Math.round(rotationY * 1000) / 1000
      : player.rotationY;
    const nextMoving = Boolean(isMoving);

    // Delta threshold: hanya broadcast jika pemain benar-benar berpindah, berputar, atau berganti status/ruangan
    const dx = nextX - player.x;
    const dz = nextZ - player.z;
    let dRot = nextRotY - player.rotationY;
    while (dRot > Math.PI) dRot -= Math.PI * 2;
    while (dRot < -Math.PI) dRot += Math.PI * 2;

    const changed =
      nextRoom !== player.roomId ||
      nextMoving !== player.isMoving ||
      dx * dx + dz * dz >= 0.0001 ||
      Math.abs(dRot) >= 0.015;

    if (!changed) return undefined;

    player.roomId = nextRoom;
    player.x = nextX;
    player.z = nextZ;
    player.rotationY = nextRotY;
    player.isMoving = nextMoving;
    return player;
  }

  toLobbyPlayerState(player: ConnectedPlayer): LobbyPlayerState {
    return {
      playerId: player.playerId,
      nickname: player.nickname,
      avatarConfig: player.avatarConfig,
      roomId: player.roomId,
      x: player.x,
      z: player.z,
      rotationY: player.rotationY,
      isMoving: player.isMoving,
      inTable: player.activeTableId !== null,
    };
  }

  getLobbyPlayers(): LobbyPlayerState[] {
    return Array.from(this.playersById.values()).map((p) => this.toLobbyPlayerState(p));
  }

  getBySocketId(socketId: string): ConnectedPlayer | undefined {
    const playerId = this.socketToPlayerId.get(socketId);
    if (!playerId) return undefined;
    return this.playersById.get(playerId);
  }

  getByPlayerId(playerId: string): ConnectedPlayer | undefined {
    return this.playersById.get(playerId);
  }

  setActiveTable(playerId: string, tableId: string | null): void {
    const player = this.playersById.get(playerId);
    if (player) {
      player.activeTableId = tableId;
      if (tableId !== null) {
        player.isMoving = false;
      }
    }
  }

  disconnect(socketId: string): ConnectedPlayer | undefined {
    const playerId = this.socketToPlayerId.get(socketId);
    if (!playerId) return undefined;
    this.socketToPlayerId.delete(socketId);

    const player = this.playersById.get(playerId);
    if (!player) return undefined;
    if (player.socketId === socketId) {
      this.playersById.delete(playerId);
      return player;
    }
    return undefined;
  }

  getOnlineCount(): number {
    return this.playersById.size;
  }

  getAllOnlinePlayers(): ConnectedPlayer[] {
    return Array.from(this.playersById.values());
  }
}
