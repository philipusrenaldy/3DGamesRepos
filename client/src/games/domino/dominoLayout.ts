import type {
  DominoEnd,
  DominoPip,
  DominoPlacedTile,
  DominoTile,
  SeatIndex,
} from '@3dgames/shared';
import { isDominoDouble, orientDominoForEnd } from '@3dgames/shared';

/**
 * Dimensi Meja & Layer 3D Domino Gaple dengan jarak vertikal >= 0.02 m antar layer
 * agar 100% bebas Z-fighting pada GPU Desktop maupun Mobile.
 */
export const DOMINO_TABLE_FRAME_SIZE = 2.66;
export const DOMINO_TABLE_MARBLE_SIZE = 2.46;
export const DOMINO_FELT_SIZE = 2.22;

/** Layer vertikal meja (>= 0.02 m antar permukaan) */
export const DOMINO_SUBDECK_TOP_Y = 0.78;
export const DOMINO_MARBLE_TOP_Y = 0.805;
export const DOMINO_FELT_TOP_Y = 0.83;
export const DOMINO_RIM_TOP_Y = 0.865;

/** Dimensi Batu Domino 3D */
export const DOMINO_TILE_LENGTH = 0.194;
export const DOMINO_TILE_WIDTH = 0.102;
export const DOMINO_TILE_THICKNESS = 0.03;
export const DOMINO_TILE_GAP = 0.006;

/** Posisi Y pusat batu domino di atas felt (jarak layer felt -> pusat batu >= 0.022 m) */
export const DOMINO_TILE_CENTER_Y = DOMINO_FELT_TOP_Y + 0.022;
/** Posisi Y highlight / ghost drop zone di atas felt */
export const DOMINO_HIGHLIGHT_Y = DOMINO_FELT_TOP_Y + 0.02;

/** Posisi kursi counter-clockwise (0: +Z, 1: +X, 2: -Z, 3: -X) */
export const DOMINO_SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

export const DOMINO_CHAIR_RADIUS = 1.9;
export const DOMINO_HAND_RACK_Z = 0.92;

/** Batas area rantai ular di dalam permukaan felt (tidak pernah keluar meja!) */
const CHAIN_MAX_X = 0.74;
const CHAIN_ROW_STEP = 0.298;

export interface PlacedTileTransform {
  placed: DominoPlacedTile;
  x: number;
  z: number;
  rotY: number;
  /** Nilai pip yang ditampilkan pada sisi local -X batu */
  pipNegX: DominoPip;
  /** Nilai pip yang ditampilkan pada sisi local +X batu */
  pipPosX: DominoPip;
}

export interface DropTargetTransform {
  end: DominoEnd;
  x: number;
  z: number;
  rotY: number;
  /** Nilai pip sisi local -X untuk ghost preview */
  pipNegX: DominoPip;
  /** Nilai pip sisi local +X untuk ghost preview */
  pipPosX: DominoPip;
}

export interface DominoChainLayoutResult {
  tiles: PlacedTileTransform[];
  leftTarget: {
    x: number;
    z: number;
    rotY: number;
    dirX: number;
    dirZ: number;
    isCrosswiseIfDouble: boolean;
  };
  rightTarget: {
    x: number;
    z: number;
    rotY: number;
    dirX: number;
    dirZ: number;
    isCrosswiseIfDouble: boolean;
  };
}

interface BranchCursor {
  /** Koordinat ujung luar batu terakhir di cabang ini */
  tipX: number;
  tipZ: number;
  /** Arah gerak horizontal saat ini (+1 = +X, -1 = -X) */
  horizDir: 1 | -1;
  /** Arah belok vertikal cabang ini (-1 = Utara / -Z untuk kanan, +1 = Selatan / +Z untuk kiri) */
  turnSignZ: -1 | 1;
  /** State belokan ular: straight (horizontal) atau turning (sedang menaruh konektor vertikal) */
  pendingTurnRowZ: number | null;
}

function advanceBranchCursor(
  cursor: BranchCursor,
  isDouble: boolean
): {
  x: number;
  z: number;
  rotY: number;
  dirX: number;
  dirZ: number;
  isCrosswise: boolean;
  nextCursor: BranchCursor;
} {
  // Jika sebelumnya baru saja membelok vertikal, sekarang lanjut lurus di baris baru ke arah sebaliknya
  if (cursor.pendingTurnRowZ !== null) {
    const newHorizDir: 1 | -1 = cursor.horizDir === 1 ? -1 : 1;
    const targetZ = cursor.pendingTurnRowZ;
    // Batu horizontal pertama pada baris baru (pasang sejajar sumbu X agar pojok rapi)
    const halfSpan = DOMINO_TILE_LENGTH / 2;
    const x = cursor.tipX + newHorizDir * (halfSpan + DOMINO_TILE_GAP);
    const z = targetZ;
    const rotY = newHorizDir === 1 ? 0 : Math.PI;
    return {
      x,
      z,
      rotY,
      dirX: newHorizDir,
      dirZ: 0,
      isCrosswise: false,
      nextCursor: {
        tipX: x + newHorizDir * halfSpan,
        tipZ: z,
        horizDir: newHorizDir,
        turnSignZ: cursor.turnSignZ,
        pendingTurnRowZ: null,
      },
    };
  }

  // Cek apakah langkah horizontal berikutnya melampaui batas meja -> belok 90° secara vertikal!
  const stepSpan = isDouble ? DOMINO_TILE_WIDTH : DOMINO_TILE_LENGTH;
  const projectedEnd = cursor.tipX + cursor.horizDir * (stepSpan + DOMINO_TILE_GAP);

  if (Math.abs(projectedEnd) > CHAIN_MAX_X) {
    // Letakkan batu konektor vertikal di ujung baris mengarah ke turnSignZ (-Z atau +Z)
    const dirZ = cursor.turnSignZ;
    const x = cursor.tipX - cursor.horizDir * (DOMINO_TILE_WIDTH * 0.5);
    const nextRowZ = cursor.tipZ + dirZ * CHAIN_ROW_STEP;
    const z = (cursor.tipZ + nextRowZ) / 2;
    // Local +X mengarah ke dirZ: rotY = atan2(-dirZ, 0) -> -Z => +PI/2, +Z => -PI/2
    const rotY = dirZ < 0 ? Math.PI / 2 : -Math.PI / 2;

    return {
      x,
      z,
      rotY,
      dirX: 0,
      dirZ,
      isCrosswise: false,
      nextCursor: {
        tipX: x + cursor.horizDir * (DOMINO_TILE_WIDTH * 0.5),
        tipZ: nextRowZ,
        horizDir: cursor.horizDir,
        turnSignZ: cursor.turnSignZ,
        pendingTurnRowZ: nextRowZ,
      },
    };
  }

  // Lanjut lurus horizontal sepanjang baris saat ini
  const canPlaceCrosswise =
    isDouble && Math.abs(cursor.tipX + cursor.horizDir * (DOMINO_TILE_WIDTH + 0.08)) < CHAIN_MAX_X;
  const halfAdvance = (canPlaceCrosswise ? DOMINO_TILE_WIDTH : DOMINO_TILE_LENGTH) / 2;
  const x = cursor.tipX + cursor.horizDir * (halfAdvance + DOMINO_TILE_GAP);
  const z = cursor.tipZ;
  const baseRotY = cursor.horizDir === 1 ? 0 : Math.PI;
  const rotY = canPlaceCrosswise ? baseRotY + Math.PI / 2 : baseRotY;

  return {
    x,
    z,
    rotY,
    dirX: cursor.horizDir,
    dirZ: 0,
    isCrosswise: canPlaceCrosswise,
    nextCursor: {
      tipX: x + cursor.horizDir * halfAdvance,
      tipZ: z,
      horizDir: cursor.horizDir,
      turnSignZ: cursor.turnSignZ,
      pendingTurnRowZ: null,
    },
  };
}

/**
 * Hitung koordinat 3D & rotasi presisi seluruh rantai domino dengan pola ular/zigzag:
 * - Batu pembuka (anchorIndex) selalu diam stabil di pusat meja (0, 0).
 * - Cabang kanan tumbuh ke +X lalu berbelok rapi ke -Z (Utara) dan zig-zag.
 * - Cabang kiri tumbuh ke -X lalu berbelok rapi ke +Z (Selatan) dan zig-zag.
 * - Kedua cabang berada di belahan Z berbeda sehingga 100% bebas tabrakan hingga 28 batu penuh!
 */
export function computeDominoChainLayout(
  chain: readonly DominoPlacedTile[],
  anchorIndex: number
): DominoChainLayoutResult {
  if (chain.length === 0) {
    return {
      tiles: [],
      leftTarget: {
        x: 0,
        z: 0,
        rotY: 0,
        dirX: 1,
        dirZ: 0,
        isCrosswiseIfDouble: true,
      },
      rightTarget: {
        x: 0,
        z: 0,
        rotY: 0,
        dirX: 1,
        dirZ: 0,
        isCrosswiseIfDouble: true,
      },
    };
  }

  const safeAnchor = Math.max(0, Math.min(chain.length - 1, anchorIndex));
  const anchorTile = chain[safeAnchor];
  const anchorCrosswise = anchorTile.isDouble;
  const anchorHalfX = (anchorCrosswise ? DOMINO_TILE_WIDTH : DOMINO_TILE_LENGTH) / 2;

  const resultTiles: PlacedTileTransform[] = [];

  // 1. Batu jangkar di pusat (0, 0)
  resultTiles.push({
    placed: anchorTile,
    x: 0,
    z: 0,
    rotY: anchorCrosswise ? Math.PI / 2 : 0,
    pipNegX: anchorTile.leftValue,
    pipPosX: anchorTile.rightValue,
  });

  // 2. Cabang KANAN: anchorIndex + 1 .. chain.length - 1 (tumbuh +X, belok ke -Z)
  let rightCursor: BranchCursor = {
    tipX: anchorHalfX,
    tipZ: 0,
    horizDir: 1,
    turnSignZ: -1,
    pendingTurnRowZ: null,
  };

  for (let i = safeAnchor + 1; i < chain.length; i++) {
    const placed = chain[i];
    const step = advanceBranchCursor(rightCursor, placed.isDouble);
    rightCursor = step.nextCursor;
    resultTiles.push({
      placed,
      x: step.x,
      z: step.z,
      rotY: step.rotY,
      // Local -X menghadap ke belakang (batu sebelumnya -> leftValue), local +X menghadap ke ujung baru (rightValue)
      pipNegX: placed.leftValue,
      pipPosX: placed.rightValue,
    });
  }

  // 3. Cabang KIRI: anchorIndex - 1 .. 0 (tumbuh -X, belok ke +Z)
  let leftCursor: BranchCursor = {
    tipX: -anchorHalfX,
    tipZ: 0,
    horizDir: -1,
    turnSignZ: 1,
    pendingTurnRowZ: null,
  };

  for (let i = safeAnchor - 1; i >= 0; i--) {
    const placed = chain[i];
    const step = advanceBranchCursor(leftCursor, placed.isDouble);
    leftCursor = step.nextCursor;
    resultTiles.push({
      placed,
      x: step.x,
      z: step.z,
      rotY: step.rotY,
      // Cabang kiri bergerak ke arah ujung kiri: local -X menghadap batu sebelumnya (rightValue), local +X menghadap ujung kiri baru (leftValue)
      pipNegX: placed.rightValue,
      pipPosX: placed.leftValue,
    });
  }

  // 4. Posisi target drop ujung kiri & kanan berikutnya
  const nextLeftStep = advanceBranchCursor(leftCursor, false);
  const nextRightStep = advanceBranchCursor(rightCursor, false);

  return {
    tiles: resultTiles,
    leftTarget: {
      x: nextLeftStep.x,
      z: nextLeftStep.z,
      rotY: nextLeftStep.rotY,
      dirX: nextLeftStep.dirX,
      dirZ: nextLeftStep.dirZ,
      isCrosswiseIfDouble:
        nextLeftStep.dirZ === 0 &&
        Math.abs(leftCursor.tipX + leftCursor.horizDir * (DOMINO_TILE_WIDTH + 0.08)) < CHAIN_MAX_X,
    },
    rightTarget: {
      x: nextRightStep.x,
      z: nextRightStep.z,
      rotY: nextRightStep.rotY,
      dirX: nextRightStep.dirX,
      dirZ: nextRightStep.dirZ,
      isCrosswiseIfDouble:
        nextRightStep.dirZ === 0 &&
        Math.abs(rightCursor.tipX + rightCursor.horizDir * (DOMINO_TILE_WIDTH + 0.08)) < CHAIN_MAX_X,
    },
  };
}

/** Hitung transformasi tepat Ghost Preview batu kandidat di ujung kiri atau kanan */
export function computeGhostTransformForTile(
  tile: DominoTile,
  end: DominoEnd,
  chain: readonly DominoPlacedTile[],
  anchorIndex: number,
  leftEnd: DominoPip | null,
  rightEnd: DominoPip | null
): DropTargetTransform | null {
  const oriented = orientDominoForEnd(tile, end, leftEnd, rightEnd);
  if (!oriented) return null;

  const isDbl = isDominoDouble(tile);

  if (chain.length === 0) {
    return {
      end: 'left',
      x: 0,
      z: 0,
      rotY: isDbl ? Math.PI / 2 : 0,
      pipNegX: oriented.leftValue,
      pipPosX: oriented.rightValue,
    };
  }

  // Simulasikan penempatan pada rantai sementara agar posisi balak/belokan 100% akurat
  const simulatedPlaced: DominoPlacedTile = {
    tile,
    leftValue: oriented.leftValue,
    rightValue: oriented.rightValue,
    placedBy: 0,
    end,
    seq: -1,
    isDouble: isDbl,
  };

  const simChain =
    end === 'left' ? [simulatedPlaced, ...chain] : [...chain, simulatedPlaced];
  const simAnchor = end === 'left' ? anchorIndex + 1 : anchorIndex;
  const layout = computeDominoChainLayout(simChain, simAnchor);
  const found = layout.tiles.find((t) => t.placed.seq === -1);
  if (!found) return null;

  return {
    end,
    x: found.x,
    z: found.z,
    rotY: found.rotY,
    pipNegX: found.pipNegX,
    pipPosX: found.pipPosX,
  };
}

export function getDominoSeatWorldXZ(seatIndex: SeatIndex, radius: number): [number, number] {
  const a = DOMINO_SEAT_ROTATIONS[seatIndex];
  return [Math.sin(a) * radius, Math.cos(a) * radius];
}
