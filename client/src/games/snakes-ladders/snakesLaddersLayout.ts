import * as THREE from 'three';
import {
  SNAKES_BOARD_SIZE,
  snakesSquareToGrid,
} from '@3dgames/shared';
import type { SeatIndex, SnakesBoardPortal } from '@3dgames/shared';

export const SNAKES_TABLE_Y = 0.82;
export const SNAKES_TABLE_TOP_SIZE = 3.12;
export const SNAKES_BOARD_FRAME_THICKNESS = 0.036;
export const SNAKES_BOARD_SURFACE_THICKNESS = 0.022;
/** Permukaan atas papan 10x10 tegas di atas rangka meja (0 Z-fighting) */
export const SNAKES_BOARD_TOP_Y =
  SNAKES_TABLE_Y + SNAKES_BOARD_FRAME_THICKNESS + SNAKES_BOARD_SURFACE_THICKNESS; // 0.878

export const SNAKES_BOARD_PLAY_SIZE = 2.12; // 10 petak * 0.212
export const SNAKES_CELL_SIZE = SNAKES_BOARD_PLAY_SIZE / SNAKES_BOARD_SIZE; // 0.212
export const SNAKES_BOARD_FRAME_SIZE = 2.32;

/** Posisi nampan Dadu 3D di pojok kanan-depan meja (rata di atas tabletop 0.820m) */
export const SNAKES_DICE_TRAY_POS: [number, number, number] = [
  1.33,
  SNAKES_TABLE_Y + 0.004,
  1.18,
];

/**
 * Sudut kursi mengelilingi meja Ular Tangga (searah jarum jam dari atas):
 * Seat 0 (Merah)  : Selatan (+Z) -> angle 0
 * Seat 1 (Hijau)  : Barat   (-X) -> angle -PI/2
 * Seat 2 (Kuning) : Utara   (-Z) -> angle PI
 * Seat 3 (Biru)   : Timur   (+X) -> angle +PI/2
 */
export const SNAKES_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: -Math.PI / 2,
  2: Math.PI,
  3: Math.PI / 2,
};

export const SNAKES_CHAIR_RADIUS = 1.98;

/**
 * Konversi koordinat grid 10x10 [row 0..9 Utara->Selatan, col 0..9 Barat->Timur]
 * ke koordinat lokal meja [x, z].
 */
export function snakesGridToLocalXZ(row: number, col: number): [number, number] {
  const x = (col - 4.5) * SNAKES_CELL_SIZE;
  const z = (row - 4.5) * SNAKES_CELL_SIZE;
  return [x, z];
}

/**
 * Posisi lokal [x, z] untuk petak 0 (pad Start di samping Petak 1) atau petak 1..100.
 */
export function snakesSquareToLocalXZ(
  square: number,
  seatIndex: SeatIndex = 0
): [number, number] {
  if (square <= 0) {
    // 4 slot rapi di area Start sebelah kiri Petak 1 (row 9, col 0)
    const offsets: Record<SeatIndex, [number, number]> = {
      0: [-1.34, 0.84],
      1: [-1.22, 0.84],
      2: [-1.34, 1.04],
      3: [-1.22, 1.04],
    };
    return offsets[seatIndex] ?? [-1.28, 0.94];
  }
  const [row, col] = snakesSquareToGrid(square);
  return snakesGridToLocalXZ(row, col);
}

/**
 * Menghitung titik tengah 3D tangga kayu pada parameter t ∈ [0, 1] (0 = bawah, 1 = atas).
 * Dipakai bersamaan oleh geometri tangga 3D & animasi pion memanjat tangga!
 */
export function sampleLadderCenterPoint(
  portal: SnakesBoardPortal,
  t: number
): THREE.Vector3 {
  const [x1, z1] = snakesSquareToLocalXZ(portal.from);
  const [x2, z2] = snakesSquareToLocalXZ(portal.to);
  const clampedT = Math.max(0, Math.min(1, t));
  const x = THREE.MathUtils.lerp(x1, x2, clampedT);
  const z = THREE.MathUtils.lerp(z1, z2, clampedT);
  // Sedikit lengkungan jembatan halus agar tangga 3D bervolume & tidak menembus papan
  const baseLift = 0.026;
  const arch = Math.sin(clampedT * Math.PI) * 0.032;
  return new THREE.Vector3(x, SNAKES_BOARD_TOP_Y + baseLift + arch, z);
}

/**
 * Membangun CatmullRomCurve3 melengkung S untuk ular 3D dari Kepala (`from`) ke Ekor (`to`).
 * Dipakai bersamaan oleh TubeGeometry ular 3D & animasi pion meluncur turun!
 */
export function buildSnakeCurve(portal: SnakesBoardPortal): THREE.CatmullRomCurve3 {
  const [x1, z1] = snakesSquareToLocalXZ(portal.from);
  const [x2, z2] = snakesSquareToLocalXZ(portal.to);

  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz) || 0.001;
  // Vektor tegak lurus di bidang XZ untuk lekukan badan ular
  const px = -dz / dist;
  const pz = dx / dist;

  const sign = portal.curveSign ?? 1;
  const waves = dist > 0.95 ? 2.2 : dist > 0.55 ? 1.5 : 1.0;
  const amp = Math.min(0.16, Math.max(0.085, dist * 0.16));

  const controlCount = 10;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= controlCount; i += 1) {
    const t = i / controlCount;
    // Envelope agar kepala (t=0) dan ekor (t=1) mendarat persis di tengah petaknya
    const env = Math.sin(t * Math.PI);
    const waveOffset = Math.sin(t * Math.PI * 2 * waves) * amp * env * sign;
    const x = x1 + dx * t + px * waveOffset;
    const z = z1 + dz * t + pz * waveOffset;

    // Elevasi badan ular sedikit lebih tinggi di tengah supaya melengkung melewati tangga dengan bersih
    const yBase = SNAKES_BOARD_TOP_Y + 0.03;
    const yArch = Math.sin(t * Math.PI) * 0.048 + Math.abs(Math.sin(t * Math.PI * 2 * waves)) * 0.012;
    // Kepala sedikit terangkat penuh karakter
    const headLift = i === 0 ? 0.022 : 0;
    points.push(new THREE.Vector3(x, yBase + yArch + headLift, z));
  }

  return new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);
}

const snakeCurveCache = new Map<string, THREE.CatmullRomCurve3>();

export function getCachedSnakeCurve(portal: SnakesBoardPortal): THREE.CatmullRomCurve3 {
  let curve = snakeCurveCache.get(portal.id);
  if (!curve) {
    curve = buildSnakeCurve(portal);
    snakeCurveCache.set(portal.id, curve);
  }
  return curve;
}
