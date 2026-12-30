import React, { useEffect, useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CONNECT_FOUR_COL_LABELS,
  CONNECT_FOUR_COLS,
  CONNECT_FOUR_ROWS,
} from '@3dgames/shared';
import type { ConnectFourColor } from '@3dgames/shared';
import {
  C4_BASE_HEIGHT,
  C4_BASE_TOP_Y,
  C4_CELL_SPACING,
  C4_CHANNEL_HALF_Z,
  C4_FRAME_HEIGHT,
  C4_FRAME_TOP_Y,
  C4_FRAME_WIDTH,
  C4_GRID_BOTTOM_Y,
  C4_GRID_CENTER_Y,
  C4_HOLE_RADIUS,
  C4_MAT_TOP_Y,
  C4_PLATE_THICKNESS,
  c4ColToLocalX,
  c4RowToLocalY,
} from './connectFourLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

let cachedPlateGeometry: THREE.ExtrudeGeometry | null = null;

/**
 * Plat depan/belakang bingkai vertikal 7×6 dengan 42 lubang lingkaran tembus presisi 3D!
 * Menggunakan THREE.Shape + 42 circular holes + ExtrudeGeometry ber-bevel halus.
 */
function getPerforatedPlateGeometry(): THREE.ExtrudeGeometry {
  if (cachedPlateGeometry) return cachedPlateGeometry;

  const halfW = C4_FRAME_WIDTH / 2 - 0.036;
  const bottomY = C4_BASE_TOP_Y;
  const topY = C4_FRAME_TOP_Y;
  const radius = 0.03;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW + radius, bottomY);
  shape.lineTo(halfW - radius, bottomY);
  shape.quadraticCurveTo(halfW, bottomY, halfW, bottomY + radius);
  shape.lineTo(halfW, topY - radius);
  shape.quadraticCurveTo(halfW, topY, halfW - radius, topY);
  shape.lineTo(-halfW + radius, topY);
  shape.quadraticCurveTo(-halfW, topY, -halfW, topY - radius);
  shape.lineTo(-halfW, bottomY + radius);
  shape.quadraticCurveTo(-halfW, bottomY, -halfW + radius, bottomY);

  for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
    const cy = c4RowToLocalY(row);
    for (let col = 0; col < CONNECT_FOUR_COLS; col++) {
      const cx = c4ColToLocalX(col);
      const hole = new THREE.Path();
      hole.absarc(cx, cy, C4_HOLE_RADIUS, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: C4_PLATE_THICKNESS,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.0035,
    bevelSegments: 2,
    curveSegments: 22,
  });
  // Pusatkan ketebalan ekstrusi di Z = 0
  extrude.translate(0, 0, -C4_PLATE_THICKNESS / 2);
  extrude.computeVertexNormals();
  cachedPlateGeometry = extrude;
  return extrude;
}

/** Tekstur angka kolom 1–7 emas rapi untuk lis atas bingkai */
function createColumnNumberTexture(reversed = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 46px "Plus Jakarta Sans", ui-monospace, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const labels = reversed ? [...CONNECT_FOUR_COL_LABELS].reverse() : CONNECT_FOUR_COL_LABELS;
  const step = canvas.width / CONNECT_FOUR_COLS;
  for (let i = 0; i < CONNECT_FOUR_COLS; i++) {
    ctx.fillText(labels[i], step * i + step / 2, 50);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface ConnectFourBoard3DProps {
  validColumns: number[];
  hoveredCol: number | null;
  canInteract: boolean;
  activeColor: ConnectFourColor;
  onHoverCol: (col: number | null) => void;
  onColumnPointerDown: (e: ThreeEvent<PointerEvent>, col: number) => void;
  onColumnPointerUp: (e: ThreeEvent<PointerEvent>, col: number) => void;
  onColumnClick: (e: ThreeEvent<MouseEvent>, col: number) => void;
}

/**
 * Bingkai Vertikal 3D Connect Four:
 * - Panel depan & belakang biru safir metalik berlubang presisi 7×6 (42 lubang tembus)
 * - Tiang samping kayu walnut mewah + aksen kuningan emas + kaki penyangga kokoh
 * - Strip nomor kolom 1–7 terbaca dari kedua sisi
 * - Kolom interaktif dengan sorotan vertikal halus saat hover/drag
 */
export const ConnectFourBoard3D: React.FC<ConnectFourBoard3DProps> = ({
  validColumns,
  hoveredCol,
  canInteract,
  activeColor,
  onHoverCol,
  onColumnPointerDown,
  onColumnPointerUp,
  onColumnClick,
}) => {
  const plateGeom = useMemo(() => getPerforatedPlateGeometry(), []);
  const validSet = useMemo(() => new Set(validColumns), [validColumns]);

  const frontNumTex = useMemo(() => createColumnNumberTexture(false), []);
  const backNumTex = useMemo(() => createColumnNumberTexture(true), []);

  useEffect(() => {
    return () => {
      frontNumTex.dispose();
      backNumTex.dispose();
    };
  }, [frontNumTex, backNumTex]);

  const plateZOffset = C4_CHANNEL_HALF_Z + C4_PLATE_THICKNESS / 2; // 0.025
  const pillarX = C4_FRAME_WIDTH / 2 - 0.012;
  const dividerOffsets = useMemo(() => {
    const arr: number[] = [];
    for (let i = 1; i < CONNECT_FOUR_COLS; i++) {
      arr.push((i - CONNECT_FOUR_COLS / 2) * C4_CELL_SPACING);
    }
    return arr;
  }, []);

  const highlightHex = activeColor === 'R' ? '#F87171' : '#FDE047';

  return (
    <group>
      {/* === 1. ALAS PENYANGGA & KAKI KOKOH DI ATAS MEJA (Y >= C4_MAT_TOP_Y, 0 Z-FIGHTING) === */}
      {/* Balok alas bawah utama (kayu walnut mewah dengan lis emas) */}
      <mesh
        position={[0, C4_MAT_TOP_Y + C4_BASE_HEIGHT / 2, 0]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[C4_FRAME_WIDTH + 0.14, C4_BASE_HEIGHT, 0.14]} />
        <meshStandardMaterial color="#4B2B15" roughness={0.38} metalness={0.12} />
      </mesh>

      {/* Lis emas tipis di tepi atas alas bawah */}
      <mesh
        position={[0, C4_BASE_TOP_Y + 0.004, 0]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[C4_FRAME_WIDTH + 0.08, 0.008, 0.095]} />
        <meshStandardMaterial color="#D4AF37" roughness={0.28} metalness={0.76} />
      </mesh>

      {/* Dua kaki penyangga melintang kiri & kanan agar bingkai berdiri kokoh di atas meja */}
      {([-1, 1] as const).map((side) => (
        <group key={`leg-${side}`} position={[side * (pillarX + 0.018), C4_MAT_TOP_Y, 0]}>
          {/* Tapak kaki panjang arah Z */}
          <mesh position={[0, 0.022, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.095, 0.044, 0.48]} />
            <meshStandardMaterial color="#4B2B15" roughness={0.4} metalness={0.1} />
          </mesh>
          {/* Siku penyangga depan & belakang */}
          <mesh position={[0, 0.078, 0.14]} rotation={[-0.42, 0, 0]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.068, 0.11, 0.042]} />
            <meshStandardMaterial color="#5E371B" roughness={0.42} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.078, -0.14]} rotation={[0.42, 0, 0]} castShadow raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.068, 0.11, 0.042]} />
            <meshStandardMaterial color="#5E371B" roughness={0.42} metalness={0.08} />
          </mesh>
          {/* Ujung kaki kuningan emas */}
          <mesh position={[0, 0.012, 0.238]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.102, 0.022, 0.018]} />
            <meshStandardMaterial color="#D4AF37" roughness={0.28} metalness={0.78} />
          </mesh>
          <mesh position={[0, 0.012, -0.238]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[0.102, 0.022, 0.018]} />
            <meshStandardMaterial color="#D4AF37" roughness={0.28} metalness={0.78} />
          </mesh>
        </group>
      ))}

      {/* === 2. DUA PLAT BIRU SAFIR BERLUBANG PRESISI 7×6 (DEPAN & BELAKANG) === */}
      <mesh
        geometry={plateGeom}
        position={[0, 0, plateZOffset]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#1D4ED8"
          roughness={0.26}
          metalness={0.34}
        />
      </mesh>
      <mesh
        geometry={plateGeom}
        position={[0, 0, -plateZOffset]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <meshStandardMaterial
          color="#1D4ED8"
          roughness={0.26}
          metalness={0.34}
        />
      </mesh>

      {/* Sekat vertikal tipis di dalam celah antar kolom (membuat kanal koin terlihat nyata) */}
      {dividerOffsets.map((dx, i) => (
        <mesh
          key={`div-${i}`}
          position={[dx, C4_GRID_CENTER_Y, 0]}
          raycast={NOOP_RAYCAST}
        >
          <boxGeometry args={[0.008, C4_FRAME_HEIGHT - 0.04, C4_CHANNEL_HALF_Z * 2]} />
          <meshStandardMaterial color="#173BA3" roughness={0.35} metalness={0.25} />
        </mesh>
      ))}

      {/* === 3. TIANG SAMPING KAYU WALNUT MEWAH + RING EMAS ATAS === */}
      {([-1, 1] as const).map((side) => (
        <group key={`pillar-${side}`} position={[side * pillarX, 0, 0]}>
          <mesh
            position={[0, C4_BASE_TOP_Y + C4_FRAME_HEIGHT / 2 + 0.01, 0]}
            castShadow
            receiveShadow
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[0.064, C4_FRAME_HEIGHT + 0.04, 0.088]} />
            <meshStandardMaterial color="#5A3318" roughness={0.38} metalness={0.12} />
          </mesh>
          {/* Mahkota kuningan emas di puncak tiang */}
          <mesh
            position={[0, C4_FRAME_TOP_Y + 0.036, 0]}
            castShadow
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[0.078, 0.022, 0.1]} />
            <meshStandardMaterial color="#D4AF37" roughness={0.25} metalness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Strip nomor kolom 1–7 di bingkai atas (depan +Z dan belakang -Z) */}
      <mesh position={[0, C4_FRAME_TOP_Y - 0.024, plateZOffset + C4_PLATE_THICKNESS / 2 + 0.005]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[CONNECT_FOUR_COLS * C4_CELL_SPACING, 0.065]} />
        <meshBasicMaterial map={frontNumTex} transparent />
      </mesh>
      <mesh
        position={[0, C4_FRAME_TOP_Y - 0.024, -(plateZOffset + C4_PLATE_THICKNESS / 2 + 0.005)]}
        rotation={[0, Math.PI, 0]}
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[CONNECT_FOUR_COLS * C4_CELL_SPACING, 0.065]} />
        <meshBasicMaterial map={backNumTex} transparent />
      </mesh>

      {/* === 4. ZONA INTERAKSI 7 KOLOM (HOVER, 1-TAP / 1-KLIK, DRAG) === */}
      {Array.from({ length: CONNECT_FOUR_COLS }, (_, col) => {
        const cx = c4ColToLocalX(col);
        const isValid = validSet.has(col);
        const isHovered = canInteract && isValid && hoveredCol === col;

        return (
          <group key={`col-zone-${col}`} position={[cx, 0, 0]}>
            {/* Sorotan kolom vertikal lembut saat di-hover / target drag */}
            {isHovered && (
              <>
                <mesh
                  position={[0, C4_GRID_CENTER_Y + 0.02, plateZOffset + C4_PLATE_THICKNESS / 2 + 0.004]}
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[C4_CELL_SPACING * 0.92, C4_FRAME_HEIGHT - 0.02]} />
                  <meshBasicMaterial
                    color={highlightHex}
                    transparent
                    opacity={0.18}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                  />
                </mesh>
                <mesh
                  position={[0, C4_GRID_CENTER_Y + 0.02, -(plateZOffset + C4_PLATE_THICKNESS / 2 + 0.004)]}
                  rotation={[0, Math.PI, 0]}
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[C4_CELL_SPACING * 0.92, C4_FRAME_HEIGHT - 0.02]} />
                  <meshBasicMaterial
                    color={highlightHex}
                    transparent
                    opacity={0.18}
                    depthWrite={false}
                    blending={THREE.AdditiveBlending}
                  />
                </mesh>
              </>
            )}

            {/* Hitbox kolom vertikal penuh (mencakup seluruh slot 0..5 + area ghost coin di atas) */}
            <mesh
              position={[0, (C4_GRID_BOTTOM_Y + C4_FRAME_TOP_Y + 0.24) / 2, 0]}
              visible={false}
              onPointerOver={(e) => {
                if (!canInteract || !isValid) return;
                e.stopPropagation();
                onHoverCol(col);
                document.body.style.cursor = 'pointer';
              }}
              onPointerMove={(e) => {
                if (!canInteract || !isValid) return;
                e.stopPropagation();
                if (hoveredCol !== col) onHoverCol(col);
              }}
              onPointerOut={() => {
                if (hoveredCol === col) {
                  onHoverCol(null);
                }
                document.body.style.cursor = 'auto';
              }}
              onPointerDown={(e) => onColumnPointerDown(e, col)}
              onPointerUp={(e) => onColumnPointerUp(e, col)}
              onClick={(e) => onColumnClick(e, col)}
            >
              <boxGeometry args={[C4_CELL_SPACING * 0.98, C4_FRAME_HEIGHT + 0.28, 0.14]} />
              <meshBasicMaterial transparent opacity={0} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};
