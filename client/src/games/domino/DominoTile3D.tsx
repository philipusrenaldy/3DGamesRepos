import React, { useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DOMINO_PIP_COLORS } from '@3dgames/shared';
import type { DominoPip } from '@3dgames/shared';
import {
  DOMINO_TILE_LENGTH,
  DOMINO_TILE_THICKNESS,
  DOMINO_TILE_WIDTH,
} from './dominoLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** Posisi relatif pip (u, v dalam -1..1) di dalam setengah kotak batu domino */
const PIP_PATTERNS: Record<DominoPip, readonly (readonly [number, number])[]> = {
  0: [],
  1: [[0, 0]],
  2: [
    [-0.56, -0.56],
    [0.56, 0.56],
  ],
  3: [
    [-0.58, -0.58],
    [0, 0],
    [0.58, 0.58],
  ],
  4: [
    [-0.56, -0.56],
    [0.56, -0.56],
    [-0.56, 0.56],
    [0.56, 0.56],
  ],
  5: [
    [-0.58, -0.58],
    [0.58, -0.58],
    [0, 0],
    [-0.58, 0.58],
    [0.58, 0.58],
  ],
  6: [
    [-0.58, -0.6],
    [0, -0.6],
    [0.58, -0.6],
    [-0.58, 0.6],
    [0, 0.6],
    [0.58, 0.6],
  ],
};

let cachedBeveledBodyGeo: THREE.BufferGeometry | null = null;

/** Geometri batu domino 3D berbevel rapi (dicache 1x di memori modul) */
function getBeveledDominoGeometry(): THREE.BufferGeometry {
  if (cachedBeveledBodyGeo) return cachedBeveledBodyGeo;

  const bevel = 0.0055;
  const w = DOMINO_TILE_LENGTH - bevel * 2;
  const h = DOMINO_TILE_WIDTH - bevel * 2;
  const depth = DOMINO_TILE_THICKNESS - bevel * 2;
  const r = 0.014;

  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });

  // Putar agar batu berbaring rata di bidang XZ dengan ketebalan di sumbu Y
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();

  cachedBeveledBodyGeo = geo;
  return geo;
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
let backTextureCache: THREE.CanvasTexture | null = null;

function drawHalfPips(
  ctx: CanvasRenderingContext2D,
  pip: DominoPip,
  centerX: number,
  centerY: number,
  halfSpan: number
): void {
  const pts = PIP_PATTERNS[pip];
  const color = DOMINO_PIP_COLORS[pip];
  const radius = pip === 1 ? 24 : pip >= 5 ? 16.5 : 18.5;

  for (const [u, v] of pts) {
    const px = centerX + u * halfSpan;
    const py = centerY + v * halfSpan;

    // Cekungan pip lembut (recess shadow)
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py + 1.8, radius + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    const grad = ctx.createRadialGradient(
      px - radius * 0.28,
      py - radius * 0.28,
      radius * 0.12,
      px,
      py,
      radius
    );
    grad.addColorStop(0, color);
    grad.addColorStop(0.78, color);
    grad.addColorStop(1, '#0B0F17');

    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Kilau specular kecil di pojok atas pip
    ctx.beginPath();
    ctx.arc(px - radius * 0.3, py - radius * 0.32, radius * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Tekstur wajah atas batu domino 512x256 resolusi tinggi:
 * - Gading/putih glossy hangat
 * - Garis pemisah metalik emas-perunggu + pin spinner tengah
 * - Pip berwarna kontras per angka (mudah dibaca di layar HP kecil!)
 */
function getDominoFaceTexture(pipNegX: DominoPip, pipPosX: DominoPip): THREE.CanvasTexture {
  const key = `${pipNegX}-${pipPosX}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Latar gading/ivory glossy lembut
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#FFFDF8');
  bg.addColorStop(0.5, '#FAF4E8');
  bg.addColorStop(1, '#EFE5D3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Bingkai dalam tipis elegan
  ctx.strokeStyle = 'rgba(180, 148, 92, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, W - 24, H - 24);

  // Garis pemisah metalik emas di tengah
  const divGrad = ctx.createLinearGradient(W / 2 - 6, 18, W / 2 + 6, H - 18);
  divGrad.addColorStop(0, '#9E782B');
  divGrad.addColorStop(0.5, '#F3D27A');
  divGrad.addColorStop(1, '#8C6520');
  ctx.fillStyle = divGrad;
  ctx.fillRect(W / 2 - 5, 22, 10, H - 44);

  // Pin spinner kuningan halus di tengah garis
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#D9B154';
  ctx.fill();
  ctx.strokeStyle = '#78561A';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Gambar pip sisi kiri (local -X) dan sisi kanan (local +X)
  drawHalfPips(ctx, pipNegX, W * 0.25, H * 0.5, 76);
  drawHalfPips(ctx, pipPosX, W * 0.75, H * 0.5, 76);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

function getDominoBackTexture(): THREE.CanvasTexture {
  if (backTextureCache) return backTextureCache;

  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1B4332');
  grad.addColorStop(0.5, '#133225');
  grad.addColorStop(1, '#0D241B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Ornamen wajik emas tipis di punggung batu
  ctx.strokeStyle = 'rgba(243, 210, 122, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2, 26);
  ctx.lineTo(W / 2 + 46, H / 2);
  ctx.lineTo(W / 2, H - 26);
  ctx.lineTo(W / 2 - 46, H / 2);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  backTextureCache = tex;
  return tex;
}

export interface DominoTile3DProps {
  pipNegX: DominoPip;
  pipPosX: DominoPip;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  faceDown?: boolean;
  isGhost?: boolean;
  ghostValid?: boolean;
  isSelected?: boolean;
  isPlayable?: boolean;
  isRecommended?: boolean;
  isLastPlaced?: boolean;
  disableRaycast?: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: () => void;
}

export const DominoTile3D: React.FC<DominoTile3DProps> = ({
  pipNegX,
  pipPosX,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  faceDown = false,
  isGhost = false,
  ghostValid = true,
  isSelected = false,
  isPlayable = false,
  isRecommended = false,
  isLastPlaced = false,
  disableRaycast = false,
  onPointerDown,
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const animGroupRef = useRef<THREE.Group>(null);
  const entranceRef = useRef(isLastPlaced ? 0 : 1);

  const bodyGeo = useMemo(() => getBeveledDominoGeometry(), []);
  const faceTex = useMemo(
    () => (faceDown ? getDominoBackTexture() : getDominoFaceTexture(pipNegX, pipPosX)),
    [faceDown, pipNegX, pipPosX]
  );

  useFrame((state, delta) => {
    if (!animGroupRef.current) return;
    if (isLastPlaced && entranceRef.current < 1) {
      entranceRef.current = Math.min(1, entranceRef.current + Math.min(delta, 0.06) * 4.8);
      const t = entranceRef.current;
      const ease = 1 - Math.pow(1 - t, 3);
      animGroupRef.current.position.y = (1 - ease) * 0.14;
    } else if (isGhost) {
      const pulse = Math.sin(state.clock.elapsedTime * 5.2) * 0.008;
      animGroupRef.current.position.y = 0.012 + pulse;
    } else if (isSelected) {
      animGroupRef.current.position.y = 0.032;
    } else {
      animGroupRef.current.position.y = 0;
    }
  });

  const bodyColor = isGhost
    ? ghostValid
      ? '#34D399'
      : '#F87171'
    : faceDown
    ? '#163A2B'
    : '#F8F2E6';

  const emissiveColor = isGhost
    ? ghostValid
      ? '#10B981'
      : '#EF4444'
    : isSelected
    ? '#F59E0B'
    : isRecommended
    ? '#FBBF24'
    : isLastPlaced
    ? '#D97706'
    : isPlayable
    ? '#10B981'
    : '#000000';

  const emissiveIntensity = isGhost
    ? 0.55
    : isSelected
    ? 0.32
    : isRecommended
    ? 0.24
    : isLastPlaced
    ? 0.16
    : isPlayable
    ? 0.1
    : 0;

  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onPointerDown={disableRaycast ? undefined : onPointerDown}
      onClick={disableRaycast ? undefined : onClick}
      onPointerOver={disableRaycast ? undefined : onPointerOver}
      onPointerOut={disableRaycast ? undefined : onPointerOut}
    >
      <group ref={animGroupRef}>
        {/* Bodi Batu Domino 3D Berbevel Glossy */}
        <mesh
          geometry={bodyGeo}
          castShadow={!isGhost}
          receiveShadow={!isGhost}
          raycast={disableRaycast ? NOOP_RAYCAST : undefined}
        >
          <meshStandardMaterial
            color={bodyColor}
            roughness={isGhost ? 0.3 : 0.18}
            metalness={isGhost ? 0.15 : 0.06}
            emissive={emissiveColor}
            emissiveIntensity={emissiveIntensity}
            transparent={isGhost}
            opacity={isGhost ? 0.62 : 1}
          />
        </mesh>

        {/* Wajah Atas Pip Berwarna + Garis Pemisah Metalik (terpisah +0.0018 di atas bodi) */}
        <mesh
          position={[0, DOMINO_TILE_THICKNESS / 2 + 0.0012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[DOMINO_TILE_LENGTH - 0.014, DOMINO_TILE_WIDTH - 0.014]} />
          <meshStandardMaterial
            map={faceTex}
            roughness={0.22}
            metalness={0.08}
            color={isGhost ? (ghostValid ? '#A7F3D0' : '#FECACA') : '#FFFFFF'}
            transparent={isGhost}
            opacity={isGhost ? 0.84 : 1}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        {/* Garis Pemisah Metalik 3D nyata pada permukaan batu (non-faceDown) */}
        {!faceDown && !isGhost && (
          <mesh
            position={[0, DOMINO_TILE_THICKNESS / 2 + 0.0022, 0]}
            raycast={NOOP_RAYCAST}
          >
            <boxGeometry args={[0.0045, 0.0022, DOMINO_TILE_WIDTH - 0.022]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.82} roughness={0.24} />
          </mesh>
        )}

        {/* Cincin sorot tipis saat terpilih atau langkah terakhir */}
        {(isSelected || isLastPlaced || (isGhost && ghostValid)) && (
          <mesh
            position={[0, -DOMINO_TILE_THICKNESS / 2 + 0.002, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NOOP_RAYCAST}
          >
            <planeGeometry args={[DOMINO_TILE_LENGTH + 0.024, DOMINO_TILE_WIDTH + 0.024]} />
            <meshBasicMaterial
              color={isGhost ? '#34D399' : isSelected ? '#FACC15' : '#F59E0B'}
              transparent
              opacity={isGhost ? 0.42 : isSelected ? 0.45 : 0.28}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        )}
      </group>
    </group>
  );
};
