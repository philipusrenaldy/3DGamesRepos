import { io, Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@3dgames/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001').replace(
  /\/+$/,
  ''
);

let socketInstance: TypedClientSocket | null = null;

export function getSocket(): TypedClientSocket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      upgrade: true,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 5000,
      timeout: 25000,
    });
  }
  return socketInstance;
}

export async function pingHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${SOCKET_URL}/health`, { method: 'GET' });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}
