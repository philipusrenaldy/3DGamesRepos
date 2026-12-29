/**
 * State input WASD virtual untuk perangkat sentuh (HP & Tablet) di 3D Casino Lounge.
 * Disimpan di luar React state agar dapat dibaca langsung pada 60fps di dalam useFrame
 * tanpa memicu re-render komponen 3D.
 */
export interface VirtualWASDState {
  w: boolean;
  a: boolean;
  s: boolean;
  d: boolean;
}

export const virtualWASD: VirtualWASDState = {
  w: false,
  a: false,
  s: false,
  d: false,
};

export function setVirtualWASD(next: VirtualWASDState): void {
  virtualWASD.w = next.w;
  virtualWASD.a = next.a;
  virtualWASD.s = next.s;
  virtualWASD.d = next.d;
}

export function resetVirtualWASD(): void {
  virtualWASD.w = false;
  virtualWASD.a = false;
  virtualWASD.s = false;
  virtualWASD.d = false;
}
