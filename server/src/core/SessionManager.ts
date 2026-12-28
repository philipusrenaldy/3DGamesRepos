import { PlayerIdentity } from '@3dgames/shared';

export interface ConnectedPlayer extends PlayerIdentity {
  socketId: string;
  activeTableId: string | null;
  inHall: boolean;
}

export function sanitizeNickname(raw: string, playerId: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (cleaned.length >= 2) return cleaned;
  return `Pemain-${playerId.slice(0, 4).toUpperCase()}`;
}

export class SessionManager {
  private playersById = new Map<string, ConnectedPlayer>();
  private socketToPlayerId = new Map<string, string>();

  register(socketId: string, rawPlayerId: string, rawNickname: string): ConnectedPlayer {
    const playerId = rawPlayerId.trim().slice(0, 64) || socketId;
    const nickname = sanitizeNickname(rawNickname, playerId);

    const existing = this.playersById.get(playerId);
    if (existing) {
      if (existing.socketId && existing.socketId !== socketId) {
        this.socketToPlayerId.delete(existing.socketId);
      }
      existing.socketId = socketId;
      existing.nickname = nickname;
      existing.inHall = true;
      this.socketToPlayerId.set(socketId, playerId);
      return existing;
    }

    const player: ConnectedPlayer = {
      playerId,
      nickname,
      socketId,
      activeTableId: null,
      inHall: true,
    };
    this.playersById.set(playerId, player);
    this.socketToPlayerId.set(socketId, playerId);
    return player;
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
