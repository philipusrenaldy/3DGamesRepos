import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  FaceExpression,
  sanitizeAvatarConfig,
} from '@3dgames/shared';
import { GlbAvatarModel } from './GlbAvatarLoader';

// Proporsi Kenney Low-Poly Mini: mungil, kepala membulat rapi, tubuh kompak tanpa celah sendi
const HEAD_RADIUS = 0.272;
const EYEWEAR_Z = HEAD_RADIUS + 0.032; // 0.304 — tegas di depan wajah, 100% bebas clipping

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
const batikTextureCache = new Map<string, THREE.CanvasTexture>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = clamp(r * factor);
  const ng = clamp(g * factor);
  const nb = clamp(b * factor);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb
    .toString(16)
    .padStart(2, '0')}`;
}

function isLightColor(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 185;
}

/**
 * Tekstur Batik Modern prosedural (motif kawung & parang emas elegan) untuk atasan Batik Modern.
 */
function getBatikTexture(baseColor: string): THREE.CanvasTexture {
  const cached = batikTextureCache.get(baseColor);
  if (cached) return cached;

  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(232, 194, 102, 0.36)';
  ctx.lineWidth = 4;
  for (let i = -S; i < S * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
  }

  const step = 32;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;

      ctx.fillStyle = 'rgba(245, 212, 122, 0.58)';
      for (const [dx, dy] of [
        [0, -7],
        [7, 0],
        [0, 7],
        [-7, 0],
      ]) {
        ctx.beginPath();
        ctx.ellipse(cx + dx, cy + dy, 4.2, 2.4, dx === 0 ? Math.PI / 2 : 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(255, 244, 214, 0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  batikTextureCache.set(baseColor, tex);
  return tex;
}

/**
 * Tekstur wajah Kenney Mini (bersih, imut, ekspresif, ringan 512x256 untuk performa HP maksimal).
 */
function getKenneyFaceTexture(
  expression: FaceExpression,
  skinColor: string,
  hairColor: string
): THREE.CanvasTexture {
  const key = `kenney:${expression}:${skinColor}:${hairColor}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle flat-mini warm gradient on forehead/chin
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(65,30,12,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const cy = H * 0.52;
  const eyeY = cy - 6;
  const eyeOffsetX = 24;
  const browColor = shadeHex(hairColor, 0.72);

  // Rosy mini cheeks
  [-1, 1].forEach((side) => {
    ctx.fillStyle = 'rgba(240, 114, 114, 0.30)';
    ctx.beginPath();
    ctx.ellipse(cx + side * 36, cy + 14, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawKenneyEye = (ex: number, ey: number, rx: number, ry: number, halfLid = false) => {
    ctx.fillStyle = '#1D1816';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute white catchlight dot (Kenney mini charm)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - rx * 0.3, ey - ry * 0.28, rx * 0.36, 0, Math.PI * 2);
    ctx.fill();

    if (halfLid) {
      ctx.fillStyle = skinColor;
      ctx.fillRect(ex - rx - 2, ey - ry - 3, (rx + 2) * 2, ry * 0.65 + 2);
      ctx.strokeStyle = '#1D1816';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ex - rx - 1, ey - ry * 0.35);
      ctx.lineTo(ex + rx + 1, ey - ry * 0.35);
      ctx.stroke();
    }
  };

  if (expression === 'cheerful') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawKenneyEye(ex, eyeY, 6.5, 8.2);
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 10, 8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    });

    // Cute cheerful open smile
    ctx.fillStyle = '#A8423D';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 16, cx + 12, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 28, cx - 12, cy + 14);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3F2018';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy + 14);
    ctx.quadraticCurveTo(cx, cy + 27, cx + 13, cy + 14);
    ctx.stroke();
  } else if (expression === 'relaxed') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.strokeStyle = '#1D1816';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 3, 7.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.strokeStyle = browColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ex - 7, eyeY - 12);
      ctx.quadraticCurveTo(ex, eyeY - 14.5, ex + 7, eyeY - 12);
      ctx.stroke();
    });

    ctx.strokeStyle = '#3F2018';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy + 11, 10, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (expression === 'cool') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawKenneyEye(ex, eyeY + 1, 6.8, 7.2, true);
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - side * 9, eyeY - 10);
      ctx.lineTo(ex + side * 9, eyeY - 14);
      ctx.stroke();
    });

    ctx.strokeStyle = '#3A1E15';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 18);
    ctx.quadraticCurveTo(cx + 3, cy + 21, cx + 14, cy + 13);
    ctx.stroke();
  } else {
    // Mustache gentleman
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawKenneyEye(ex, eyeY, 6.2, 7.4);
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 8, eyeY - 12);
      ctx.quadraticCurveTo(ex, eyeY - 14.5, ex + 8, eyeY - 12);
      ctx.stroke();
    });

    ctx.fillStyle = browColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 11);
    ctx.bezierCurveTo(cx - 8, cy + 5, cx - 22, cy + 9, cx - 25, cy + 17);
    ctx.bezierCurveTo(cx - 17, cy + 22, cx - 6, cy + 18, cx, cy + 15);
    ctx.bezierCurveTo(cx + 6, cy + 18, cx + 17, cy + 22, cx + 25, cy + 17);
    ctx.bezierCurveTo(cx + 22, cy + 9, cx + 8, cy + 5, cx, cy + 11);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3F2018';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 18, 7, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Preset avatar NPC (Cashier, Bodyguard, Dealer) agar konsisten bergaya Kenney Low-Poly Mini.
 */
export const BODYGUARD_NPC_AVATAR: AvatarConfig = {
  skinColor: '#E8B48A',
  hairStyle: 'short',
  hairColor: '#1F1B18',
  faceExpression: 'cool',
  outfitStyle: 'tuxedo',
  outfitColor: '#181B22',
  bottomStyle: 'formal_pants',
  pantsColor: '#14171D',
  shoeColor: '#111216',
  eyewear: 'aviator',
  headwear: 'none',
};

export const CASHIER_NPC_AVATAR: AvatarConfig = {
  skinColor: '#F5CFAF',
  hairStyle: 'bob',
  hairColor: '#4A3123',
  faceExpression: 'cheerful',
  outfitStyle: 'vest',
  outfitColor: '#1E6B52',
  bottomStyle: 'formal_pants',
  pantsColor: '#242B38',
  shoeColor: '#2B211B',
  eyewear: 'round_glasses',
  headwear: 'none',
};

export const DEALER_NPC_AVATAR: AvatarConfig = {
  skinColor: '#F5CFAF',
  hairStyle: 'parted',
  hairColor: '#1F1B18',
  faceExpression: 'cool',
  outfitStyle: 'vest',
  outfitColor: '#9E2A2B',
  bottomStyle: 'formal_pants',
  pantsColor: '#1F242D',
  shoeColor: '#1C1D21',
  eyewear: 'none',
  headwear: 'none',
};

/**
 * Gagang samping kacamata low-poly yang melengkung bersih di luar kepala Kenney Mini (nol clipping).
 */
const KenneyGlassesTemples: React.FC<{
  color: string;
  hingeX?: number;
  hingeY?: number;
}> = ({ color, hingeX = 0.175, hingeY = 0.015 }) => {
  const sideX = HEAD_RADIUS + 0.012; // 0.284
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh
            position={[side * ((hingeX + sideX) / 2), hingeY, (EYEWEAR_Z + 0.17) / 2]}
            rotation={[0, side * -0.68, 0]}
          >
            <boxGeometry args={[0.014, 0.016, 0.165]} />
            <meshStandardMaterial color={color} flatShading metalness={0.55} roughness={0.35} />
          </mesh>
          <mesh position={[side * sideX, hingeY - 0.004, 0.07]}>
            <boxGeometry args={[0.014, 0.016, 0.22]} />
            <meshStandardMaterial color={color} flatShading metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export interface ToonAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated';
  isMoving?: boolean;
  scale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
  /** Skala lebar bahu/tubuh opsional (mis. 1.22 untuk Bodyguard agar tampak lebih tegap) */
  bodyWidthScale?: number;
  /** URL file `.glb` opsional (mis. "/models/character.glb") dengan fallback otomatis ke avatar prosedural Kenney */
  glbUrl?: string;
}

/**
 * Kenney Low-Poly Mini 3D Avatar:
 * - Proporsi mungil ikonik (kepala bulat faceted rapi, tubuh kompak tanpa celah sendi, tangan & kaki pendek imut)
 * - Flat-shaded ringan dengan jumlah poligon hemat untuk performa Desktop & HP maksimal
 * - Mendukung penuh 100% opsi Avatar Studio + 2 slot aksesoris independen bebas clipping + opsional loader `.glb`
 */
export const ToonAvatar3D: React.FC<ToonAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  isTurn = false,
  castShadow = true,
  bodyWidthScale = 1,
  glbUrl,
}) => {
  const [glbFailed, setGlbFailed] = useState(false);

  useEffect(() => {
    setGlbFailed(false);
  }, [glbUrl]);

  const cfg = useMemo(
    () => (config ? sanitizeAvatarConfig(config) : DEFAULT_AVATAR_CONFIG),
    [config]
  );

  const rootRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const ponytailRef = useRef<THREE.Group>(null);
  const walkPhaseRef = useRef(0);

  const faceTexture = useMemo(
    () => getKenneyFaceTexture(cfg.faceExpression, cfg.skinColor, cfg.hairColor),
    [cfg.faceExpression, cfg.skinColor, cfg.hairColor]
  );

  const batikTexture = useMemo(
    () => (cfg.outfitStyle === 'batik' ? getBatikTexture(cfg.outfitColor) : null),
    [cfg.outfitStyle, cfg.outfitColor]
  );

  useEffect(() => {
    if (pose === 'seated') {
      walkPhaseRef.current = 0;
    }
  }, [pose]);

  useFrame((state, delta) => {
    if (glbUrl && !glbFailed) return;

    const dt = Math.min(delta, 0.08);
    const t = state.clock.elapsedTime;
    const lerpRate = 1 - Math.exp(-dt * 14);

    if (pose === 'seated') {
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = THREE.MathUtils.lerp(
          bodyGroupRef.current.position.y,
          0.1 + Math.sin(t * 2.2) * 0.008,
          lerpRate
        );
        bodyGroupRef.current.rotation.z = THREE.MathUtils.lerp(
          bodyGroupRef.current.rotation.z,
          0,
          lerpRate
        );
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
          leftLegRef.current.rotation.x,
          -1.35,
          lerpRate
        );
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
          rightLegRef.current.rotation.x,
          -1.35,
          lerpRate
        );
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.x,
          -0.62,
          lerpRate
        );
        leftArmRef.current.rotation.z = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.z,
          0.14,
          lerpRate
        );
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          -0.62,
          lerpRate
        );
        rightArmRef.current.rotation.z = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.z,
          -0.14,
          lerpRate
        );
      }
      if (headGroupRef.current) {
        headGroupRef.current.rotation.y = THREE.MathUtils.lerp(
          headGroupRef.current.rotation.y,
          Math.sin(t * 1.15) * 0.07,
          lerpRate
        );
        headGroupRef.current.rotation.z = THREE.MathUtils.lerp(
          headGroupRef.current.rotation.z,
          0,
          lerpRate
        );
      }
      if (ponytailRef.current) {
        ponytailRef.current.rotation.x = THREE.MathUtils.lerp(
          ponytailRef.current.rotation.x,
          0.15,
          lerpRate
        );
      }
      return;
    }

    // Standing / Walking (energetic Kenney Mini waddle-bounce!)
    if (isMoving) {
      walkPhaseRef.current += dt * 11.2;
    }
    const phase = walkPhaseRef.current;
    const legSwing = isMoving ? Math.sin(phase) * 0.72 : 0;
    const armSwing = isMoving ? Math.sin(phase) * 0.62 : Math.sin(t * 2.2) * 0.04;
    const bounce = isMoving
      ? Math.abs(Math.sin(phase)) * 0.055
      : Math.sin(t * 2.5) * 0.01;
    const waddle = isMoving ? Math.sin(phase) * 0.055 : 0;

    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.y = THREE.MathUtils.lerp(
        bodyGroupRef.current.position.y,
        0.38 + bounce,
        lerpRate
      );
      bodyGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        bodyGroupRef.current.rotation.z,
        waddle,
        lerpRate
      );
    }
    if (leftLegRef.current) {
      leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
        leftLegRef.current.rotation.x,
        legSwing,
        lerpRate
      );
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
        rightLegRef.current.rotation.x,
        -legSwing,
        lerpRate
      );
    }
    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
        leftArmRef.current.rotation.x,
        -armSwing,
        lerpRate
      );
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(
        leftArmRef.current.rotation.z,
        0.16,
        lerpRate
      );
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
        rightArmRef.current.rotation.x,
        armSwing,
        lerpRate
      );
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(
        rightArmRef.current.rotation.z,
        -0.16,
        lerpRate
      );
    }
    if (headGroupRef.current) {
      headGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        headGroupRef.current.rotation.y,
        0,
        lerpRate
      );
      headGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        headGroupRef.current.rotation.z,
        isMoving ? -waddle * 0.55 : 0,
        lerpRate
      );
    }
    if (ponytailRef.current) {
      ponytailRef.current.rotation.x = THREE.MathUtils.lerp(
        ponytailRef.current.rotation.x,
        isMoving ? 0.35 + Math.abs(Math.sin(phase)) * 0.22 : 0.14,
        lerpRate
      );
    }
  });

  // Jika glbUrl disuplai dan belum gagal muat, render loader GLB opsional
  if (glbUrl && !glbFailed) {
    return (
      <GlbAvatarModel
        url={glbUrl}
        pose={pose}
        isMoving={isMoving}
        scale={scale}
        castShadow={castShadow}
        onFallback={() => setGlbFailed(true)}
      />
    );
  }

  // Derivasi warna pakaian & sepatu
  const isShortSleeve = cfg.outfitStyle === 'tshirt' || cfg.outfitStyle === 'polo';
  const sleeveColor =
    cfg.outfitStyle === 'vest'
      ? '#FAF7F0'
      : cfg.outfitStyle === 'bomber'
      ? '#F2ECE0'
      : cfg.outfitColor;
  const outfitDark = useMemo(() => shadeHex(cfg.outfitColor, 0.72), [cfg.outfitColor]);
  const outfitLight = useMemo(() => shadeHex(cfg.outfitColor, 1.24), [cfg.outfitColor]);
  const pantsDark = useMemo(() => shadeHex(cfg.pantsColor, 0.78), [cfg.pantsColor]);
  const pantsCuffColor = useMemo(() => shadeHex(cfg.pantsColor, 1.26), [cfg.pantsColor]);
  const shoeSoleColor = isLightColor(cfg.shoeColor) ? '#272320' : '#F4EFE6';

  const isBareLowerLeg = cfg.bottomStyle === 'shorts' || cfg.bottomStyle === 'skirt';
  const isSkirt = cfg.bottomStyle === 'skirt';
  const isJeans = cfg.bottomStyle === 'jeans';

  const hasFullHat =
    cfg.headwear === 'fedora' ||
    cfg.headwear === 'beanie' ||
    cfg.headwear === 'baseball_cap';
  const hasHeadphones = cfg.headwear === 'headphones';
  const hasCrown = cfg.headwear === 'crown';

  const legX = 0.095 * bodyWidthScale;
  const armX = 0.215 * bodyWidthScale;

  const renderLeg = (side: -1 | 1, legRef: React.RefObject<THREE.Group>) => (
    <group ref={legRef} position={[side * legX, 0.02, 0]}>
      {/* Pinggul menyatu rapat ke pelvis (tanpa celah sendi) */}
      <mesh position={[0, -0.02, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.076, 0.07, 0.14, 7]} />
        <meshStandardMaterial
          color={isSkirt ? cfg.skinColor : cfg.pantsColor}
          flatShading
          roughness={0.78}
        />
      </mesh>

      {/* Lipatan ujung celana pendek */}
      {cfg.bottomStyle === 'shorts' && (
        <mesh position={[0, -0.095, 0]}>
          <cylinderGeometry args={[0.074, 0.074, 0.032, 7]} />
          <meshStandardMaterial color={pantsDark} flatShading roughness={0.8} />
        </mesh>
      )}

      {/* Kaki pendek bawah */}
      <mesh position={[0, -0.165, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.068, 0.058, 0.165, 7]} />
        <meshStandardMaterial
          color={isBareLowerLeg ? cfg.skinColor : cfg.pantsColor}
          flatShading
          roughness={0.75}
        />
      </mesh>

      {/* Kaus kaki rapi untuk celana pendek / rok */}
      {isBareLowerLeg && (
        <mesh position={[0, -0.225, 0]}>
          <cylinderGeometry args={[0.062, 0.059, 0.062, 7]} />
          <meshStandardMaterial color="#F7F4EE" flatShading roughness={0.82} />
        </mesh>
      )}

      {/* Lipatan hem celana jeans */}
      {isJeans && (
        <mesh position={[0, -0.22, 0]}>
          <cylinderGeometry args={[0.065, 0.064, 0.045, 7]} />
          <meshStandardMaterial color={pantsCuffColor} flatShading roughness={0.82} />
        </mesh>
      )}

      {/* Sepatu low-poly mini chunky dengan sol kontras */}
      <group position={[0, -0.315, 0.028]}>
        <mesh position={[0, 0.012, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.132, 0.092, 0.21]} />
          <meshStandardMaterial color={cfg.shoeColor} flatShading roughness={0.58} />
        </mesh>
        {/* Sol kontras tegas */}
        <mesh position={[0, -0.044, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.142, 0.034, 0.224]} />
          <meshStandardMaterial color={shoeSoleColor} flatShading roughness={0.68} />
        </mesh>
      </group>
    </group>
  );

  const renderArm = (side: -1 | 1, armRef: React.RefObject<THREE.Group>) => (
    <group ref={armRef} position={[side * armX, 0.34, 0]}>
      {/* Sendi bahu kompak menempel langsung ke tubuh */}
      <mesh position={[0, 0, 0]} castShadow={castShadow}>
        <icosahedronGeometry args={[0.072, 1]} />
        <meshStandardMaterial
          color={sleeveColor}
          map={cfg.outfitStyle === 'batik' ? batikTexture : null}
          flatShading
          roughness={0.72}
        />
      </mesh>

      {/* Lengan atas pendek imut */}
      <mesh position={[0, -0.085, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.064, 0.056, 0.145, 7]} />
        <meshStandardMaterial
          color={sleeveColor}
          map={cfg.outfitStyle === 'batik' ? batikTexture : null}
          flatShading
          roughness={0.72}
        />
      </mesh>

      {/* Lis ujung lengan pendek */}
      {isShortSleeve && (
        <mesh position={[0, -0.15, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.025, 7]} />
          <meshStandardMaterial
            color={cfg.outfitStyle === 'polo' ? outfitDark : sleeveColor}
            flatShading
            roughness={0.74}
          />
        </mesh>
      )}

      {/* Lengan bawah pendek */}
      <mesh position={[0, -0.195, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.055, 0.048, 0.115, 7]} />
        <meshStandardMaterial
          color={isShortSleeve ? cfg.skinColor : sleeveColor}
          map={!isShortSleeve && cfg.outfitStyle === 'batik' ? batikTexture : null}
          flatShading
          roughness={0.7}
        />
      </mesh>

      {/* Manset lengan panjang */}
      {!isShortSleeve && (
        <mesh position={[0, -0.245, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.026, 7]} />
          <meshStandardMaterial
            color={
              cfg.outfitStyle === 'bomber' || cfg.outfitStyle === 'hoodie'
                ? outfitDark
                : '#F5F1E8'
            }
            flatShading
            roughness={0.7}
          />
        </mesh>
      )}

      {/* Tangan bulat mitten imut gaya Kenney */}
      <mesh position={[0, -0.285, 0.008]} castShadow={castShadow}>
        <icosahedronGeometry args={[0.055, 1]} />
        <meshStandardMaterial color={cfg.skinColor} flatShading roughness={0.65} />
      </mesh>
    </group>
  );

  return (
    <group ref={rootRef} scale={scale}>
      {/* Aura lembut di kaki saat giliran aktif di meja */}
      {isTurn && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[0.32, 0.42, 16]} />
          <meshBasicMaterial color="#FACC15" transparent opacity={0.72} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Grup Tubuh Utama (y = 0.38 saat berdiri -> kaki menyentuh y = 0 tepat) */}
      <group ref={bodyGroupRef} position={[0, pose === 'seated' ? 0.1 : 0.38, 0]}>
        {/* === PELVIS & BAWAHAN (TERHUBUNG RAPAT KE TORSO) === */}
        <mesh position={[0, 0.03, 0]} scale={[bodyWidthScale, 1, 1]} castShadow={castShadow}>
          <cylinderGeometry args={[0.175, 0.165, 0.14, 8]} />
          <meshStandardMaterial color={cfg.pantsColor} flatShading roughness={0.78} />
        </mesh>

        {/* Rok low-poly mengembang rapi */}
        {isSkirt && (
          <mesh position={[0, -0.06, 0]} scale={[bodyWidthScale, 1, 1]} castShadow={castShadow}>
            <cylinderGeometry args={[0.172, 0.245, 0.21, 8]} />
            <meshStandardMaterial color={cfg.pantsColor} flatShading roughness={0.74} />
          </mesh>
        )}

        {/* Ikat pinggang elegan */}
        <mesh position={[0, 0.095, 0]} scale={[bodyWidthScale, 1, 1]}>
          <cylinderGeometry args={[0.18, 0.18, 0.035, 8]} />
          <meshStandardMaterial color="#271F1A" flatShading roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.095, 0.178]}>
          <boxGeometry args={[0.056, 0.038, 0.022]} />
          <meshStandardMaterial color="#D4AF37" flatShading metalness={0.7} roughness={0.3} />
        </mesh>

        {/* === TORSO KOMPAK KENNEY MINI === */}
        <group position={[0, 0.255, 0]} scale={[bodyWidthScale, 1, 1]}>
          <mesh castShadow={castShadow}>
            <cylinderGeometry args={[0.162, 0.185, 0.33, 8]} />
            <meshStandardMaterial
              color={cfg.outfitColor}
              map={cfg.outfitStyle === 'batik' ? batikTexture : null}
              flatShading
              roughness={0.72}
            />
          </mesh>
          {/* Bahu membulat kompak menutup pertemuan dada & leher tanpa celah */}
          <mesh position={[0, 0.145, 0]} scale={[1.18, 0.55, 0.92]} castShadow={castShadow}>
            <icosahedronGeometry args={[0.155, 1]} />
            <meshStandardMaterial
              color={cfg.outfitColor}
              map={cfg.outfitStyle === 'batik' ? batikTexture : null}
              flatShading
              roughness={0.72}
            />
          </mesh>

          {/* Detail per gaya atasan (9 gaya) */}
          {cfg.outfitStyle === 'polo' && (
            <group position={[0, 0.14, 0.12]}>
              <mesh position={[-0.045, 0.03, 0]} rotation={[0, 0, -0.35]}>
                <boxGeometry args={[0.07, 0.04, 0.04]} />
                <meshStandardMaterial color="#FFFDF7" flatShading roughness={0.65} />
              </mesh>
              <mesh position={[0.045, 0.03, 0]} rotation={[0, 0, 0.35]}>
                <boxGeometry args={[0.07, 0.04, 0.04]} />
                <meshStandardMaterial color="#FFFDF7" flatShading roughness={0.65} />
              </mesh>
              <mesh position={[0, -0.05, 0.045]}>
                <boxGeometry args={[0.038, 0.11, 0.015]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.7} />
              </mesh>
            </group>
          )}

          {cfg.outfitStyle === 'shirt_tie' && (
            <group position={[0, 0.04, 0.165]}>
              {/* Kerah kemeja putih */}
              <mesh position={[0, 0.12, -0.025]}>
                <cylinderGeometry args={[0.095, 0.11, 0.05, 8]} />
                <meshStandardMaterial color="#FFFDF8" flatShading roughness={0.65} />
              </mesh>
              {/* Dasi low-poly */}
              <mesh position={[0, 0.09, 0.01]}>
                <boxGeometry args={[0.045, 0.04, 0.022]} />
                <meshStandardMaterial color="#B91C1C" flatShading roughness={0.55} />
              </mesh>
              <mesh position={[0, -0.025, 0.01]}>
                <boxGeometry args={[0.042, 0.19, 0.018]} />
                <meshStandardMaterial color="#B91C1C" flatShading roughness={0.55} />
              </mesh>
            </group>
          )}

          {cfg.outfitStyle === 'vest' && (
            <group position={[0, 0.03, 0.162]}>
              {/* Panel kemeja putih dalam */}
              <mesh position={[0, 0.075, -0.008]}>
                <boxGeometry args={[0.105, 0.18, 0.02]} />
                <meshStandardMaterial color="#FAF7F0" flatShading roughness={0.65} />
              </mesh>
              {/* Dasi kupu-kupu */}
              <mesh position={[-0.03, 0.11, 0.012]}>
                <boxGeometry args={[0.048, 0.03, 0.02]} />
                <meshStandardMaterial color="#D4AF37" flatShading roughness={0.45} />
              </mesh>
              <mesh position={[0.03, 0.11, 0.012]}>
                <boxGeometry args={[0.048, 0.03, 0.02]} />
                <meshStandardMaterial color="#D4AF37" flatShading roughness={0.45} />
              </mesh>
              {/* Kancing emas rompi */}
              {[-0.02, -0.085].map((by, idx) => (
                <mesh key={idx} position={[0, by, 0.012]}>
                  <boxGeometry args={[0.02, 0.02, 0.016]} />
                  <meshStandardMaterial
                    color="#D4AF37"
                    flatShading
                    metalness={0.7}
                    roughness={0.3}
                  />
                </mesh>
              ))}
            </group>
          )}

          {cfg.outfitStyle === 'tuxedo' && (
            <group position={[0, 0.03, 0.164]}>
              {/* V-shirt putih bersih */}
              <mesh position={[0, 0.065, -0.006]}>
                <boxGeometry args={[0.095, 0.19, 0.02]} />
                <meshStandardMaterial color="#FFFDF9" flatShading roughness={0.6} />
              </mesh>
              {/* Lapel jas kiri & kanan */}
              <mesh position={[-0.065, 0.055, 0.008]} rotation={[0, 0, -0.22]}>
                <boxGeometry args={[0.048, 0.18, 0.022]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.45} />
              </mesh>
              <mesh position={[0.065, 0.055, 0.008]} rotation={[0, 0, 0.22]}>
                <boxGeometry args={[0.048, 0.18, 0.022]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.45} />
              </mesh>
              {/* Dasi kupu-kupu hitam/emas */}
              <mesh position={[0, 0.115, 0.015]}>
                <boxGeometry args={[0.088, 0.032, 0.02]} />
                <meshStandardMaterial color="#111318" flatShading roughness={0.45} />
              </mesh>
              {/* Pocket square emas kecil */}
              <mesh position={[0.092, 0.045, -0.004]}>
                <boxGeometry args={[0.038, 0.018, 0.02]} />
                <meshStandardMaterial color="#D4AF37" flatShading metalness={0.6} roughness={0.3} />
              </mesh>
            </group>
          )}

          {cfg.outfitStyle === 'bomber' && (
            <group>
              {/* Resleting tengah & trim pinggang kontras */}
              <mesh position={[0, 0.0, 0.172]}>
                <boxGeometry args={[0.026, 0.31, 0.016]} />
                <meshStandardMaterial color="#E5E0D5" flatShading metalness={0.4} roughness={0.4} />
              </mesh>
              <mesh position={[0, -0.145, 0]}>
                <cylinderGeometry args={[0.188, 0.184, 0.045, 8]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.8} />
              </mesh>
            </group>
          )}

          {cfg.outfitStyle === 'hoodie' && (
            <group>
              {/* Kantong depan hoodie */}
              <mesh position={[0, -0.075, 0.17]}>
                <boxGeometry args={[0.18, 0.105, 0.032]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.82} />
              </mesh>
              {/* Tali hoodie putih */}
              {[-0.035, 0.035].map((tx, idx) => (
                <mesh key={idx} position={[tx, 0.075, 0.175]}>
                  <boxGeometry args={[0.014, 0.12, 0.014]} />
                  <meshStandardMaterial color="#F8F5EE" flatShading roughness={0.75} />
                </mesh>
              ))}
              {/* Tudung belakang hoodie */}
              <mesh position={[0, 0.14, -0.145]} rotation={[0.25, 0, 0]}>
                <boxGeometry args={[0.21, 0.12, 0.11]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.82} />
              </mesh>
            </group>
          )}

          {cfg.outfitStyle === 'sweater' && (
            <group>
              {/* Strip aksen dada */}
              <mesh position={[0, 0.02, 0]}>
                <cylinderGeometry args={[0.178, 0.184, 0.075, 8]} />
                <meshStandardMaterial color={outfitLight} flatShading roughness={0.86} />
              </mesh>
              {/* Kerah turtleneck pendek */}
              <mesh position={[0, 0.17, 0]}>
                <cylinderGeometry args={[0.105, 0.12, 0.065, 8]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.86} />
              </mesh>
            </group>
          )}
        </group>

        {/* Leher pendek kompak menyambung kepala tanpa celah */}
        <mesh position={[0, 0.44, 0]} castShadow={castShadow}>
          <cylinderGeometry args={[0.078, 0.088, 0.09, 7]} />
          <meshStandardMaterial color={cfg.skinColor} flatShading roughness={0.68} />
        </mesh>

        {/* === KEPALA KENNEY LOW-POLY MINI === */}
        <group ref={headGroupRef} position={[0, 0.67, 0]}>
          {/* Bola kepala low-poly membulat rapi dengan tekstur wajah depan */}
          <mesh rotation={[0, -Math.PI / 2, 0]} castShadow={castShadow}>
            <sphereGeometry args={[HEAD_RADIUS, 12, 10]} />
            <meshStandardMaterial map={faceTexture} roughness={0.66} />
          </mesh>

          {/* Telinga mungil low-poly di sisi kepala */}
          {([-1, 1] as const).map((side) => (
            <mesh
              key={side}
              position={[side * (HEAD_RADIUS - 0.008), -0.015, -0.01]}
              castShadow={castShadow}
            >
              <icosahedronGeometry args={[0.048, 0]} />
              <meshStandardMaterial color={cfg.skinColor} flatShading roughness={0.68} />
            </mesh>
          ))}

          {/* === GAYA RAMBUT KENNEY LOW-POLY (7 PILIHAN, ANTI-CLIPPING TOPI) === */}
          {cfg.hairStyle !== 'bald' && (
            <group>
              {/* Base hair cap membulat rapi di belakang & atas kepala */}
              <mesh
                position={[0, hasFullHat ? 0.005 : 0.03, -0.032]}
                scale={[1.05, hasFullHat ? 0.88 : 1.04, 1.05]}
                castShadow={castShadow}
              >
                <sphereGeometry
                  args={[HEAD_RADIUS * 0.99, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62]}
                />
                <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
              </mesh>

              {/* Bagian rambut belakang */}
              <mesh position={[0, -0.02, -0.155]} castShadow={castShadow}>
                <boxGeometry args={[0.42, 0.28, 0.22]} />
                <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
              </mesh>

              {!hasFullHat && cfg.hairStyle === 'short' && (
                <mesh position={[0, 0.175, 0.14]} rotation={[0.25, 0, 0]} castShadow={castShadow}>
                  <boxGeometry args={[0.36, 0.11, 0.14]} />
                  <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                </mesh>
              )}

              {!hasFullHat && cfg.hairStyle === 'parted' && (
                <group>
                  <mesh
                    position={[-0.1, 0.155, 0.17]}
                    rotation={[0.22, 0.18, 0.25]}
                    castShadow={castShadow}
                  >
                    <boxGeometry args={[0.18, 0.105, 0.12]} />
                    <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                  </mesh>
                  <mesh
                    position={[0.1, 0.155, 0.17]}
                    rotation={[0.22, -0.18, -0.25]}
                    castShadow={castShadow}
                  >
                    <boxGeometry args={[0.18, 0.105, 0.12]} />
                    <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                  </mesh>
                </group>
              )}

              {!hasFullHat && cfg.hairStyle === 'spiky' && (
                <group>
                  {[
                    [0, 0.31, 0.08, 0.2, 0, 0],
                    [-0.11, 0.28, 0.05, 0.15, 0, 0.38],
                    [0.11, 0.28, 0.05, 0.15, 0, -0.38],
                    [0, 0.29, -0.06, -0.25, 0, 0],
                  ].map(([x, y, z, rx, ry, rz], idx) => (
                    <mesh
                      key={idx}
                      position={[x, y, z]}
                      rotation={[rx, ry, rz]}
                      castShadow={castShadow}
                    >
                      <coneGeometry args={[0.082, 0.18, 5]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.8} />
                    </mesh>
                  ))}
                </group>
              )}

              {cfg.hairStyle === 'bob' && (
                <group>
                  {([-1, 1] as const).map((side) => (
                    <mesh
                      key={side}
                      position={[side * (hasHeadphones ? 0.235 : 0.255), -0.05, -0.02]}
                      castShadow={castShadow}
                    >
                      <boxGeometry args={[0.095, 0.32, 0.25]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  ))}
                  {!hasFullHat && (
                    <mesh position={[0, 0.155, 0.185]} rotation={[0.2, 0, 0]}>
                      <boxGeometry args={[0.38, 0.095, 0.1]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  )}
                </group>
              )}

              {cfg.hairStyle === 'wavy' && (
                <group>
                  {([-1, 1] as const).map((side) => (
                    <mesh
                      key={side}
                      position={[side * (hasHeadphones ? 0.235 : 0.258), -0.11, -0.04]}
                      castShadow={castShadow}
                    >
                      <boxGeometry args={[0.105, 0.44, 0.24]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  ))}
                  <mesh position={[0, -0.15, -0.21]} castShadow={castShadow}>
                    <boxGeometry args={[0.46, 0.36, 0.14]} />
                    <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                  </mesh>
                  {!hasFullHat && (
                    <mesh position={[0, 0.16, 0.175]} rotation={[0.2, 0, 0]}>
                      <boxGeometry args={[0.36, 0.09, 0.1]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  )}
                </group>
              )}

              {cfg.hairStyle === 'ponytail' && (
                <group>
                  {!hasFullHat && (
                    <mesh position={[0, 0.165, 0.16]} rotation={[0.22, 0, 0]}>
                      <boxGeometry args={[0.34, 0.085, 0.1]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  )}
                  <group ref={ponytailRef} position={[0, 0.08, -0.275]}>
                    {/* Ikat rambut emas */}
                    <mesh rotation={[Math.PI / 2, 0, 0]}>
                      <cylinderGeometry args={[0.055, 0.055, 0.04, 6]} />
                      <meshStandardMaterial color="#D4AF37" flatShading roughness={0.4} />
                    </mesh>
                    {/* Ekor kuda low-poly berayun */}
                    <mesh position={[0, -0.13, -0.06]} rotation={[-0.28, 0, 0]} castShadow={castShadow}>
                      <coneGeometry args={[0.095, 0.3, 6]} />
                      <meshStandardMaterial color={cfg.hairColor} flatShading roughness={0.82} />
                    </mesh>
                  </group>
                </group>
              )}
            </group>
          )}

          {/* === SLOT 1: EYEWEAR (TEGAS DI DEPAN WAJAH, 0% CLIPPING) === */}
          {cfg.eyewear === 'aviator' && (
            <group>
              {([-1, 1] as const).map((side) => (
                <group key={side} position={[side * 0.095, 0.01, EYEWEAR_Z]}>
                  <mesh>
                    <boxGeometry args={[0.135, 0.092, 0.022]} />
                    <meshStandardMaterial
                      color="#111827"
                      flatShading
                      metalness={0.65}
                      roughness={0.2}
                    />
                  </mesh>
                  <mesh position={[0, 0.048, 0]}>
                    <boxGeometry args={[0.145, 0.014, 0.025]} />
                    <meshStandardMaterial color="#D4AF37" flatShading metalness={0.8} roughness={0.25} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.03, EYEWEAR_Z]}>
                <boxGeometry args={[0.07, 0.015, 0.022]} />
                <meshStandardMaterial color="#D4AF37" flatShading metalness={0.8} roughness={0.25} />
              </mesh>
              <KenneyGlassesTemples color="#D4AF37" hingeX={0.165} hingeY={0.025} />
            </group>
          )}

          {cfg.eyewear === 'round_glasses' && (
            <group>
              {([-1, 1] as const).map((side) => (
                <group key={side} position={[side * 0.095, 0.012, EYEWEAR_Z]}>
                  <mesh>
                    <torusGeometry args={[0.062, 0.012, 6, 12]} />
                    <meshStandardMaterial color="#3B2A1E" flatShading roughness={0.4} />
                  </mesh>
                  <mesh position={[0, 0, -0.002]}>
                    <circleGeometry args={[0.056, 10]} />
                    <meshStandardMaterial
                      color="#E0F2FE"
                      transparent
                      opacity={0.35}
                      roughness={0.15}
                    />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.015, EYEWEAR_Z]}>
                <boxGeometry args={[0.065, 0.012, 0.016]} />
                <meshStandardMaterial color="#3B2A1E" flatShading roughness={0.4} />
              </mesh>
              <KenneyGlassesTemples color="#3B2A1E" hingeX={0.162} hingeY={0.016} />
            </group>
          )}

          {cfg.eyewear === 'square_glasses' && (
            <group>
              {([-1, 1] as const).map((side) => (
                <group key={side} position={[side * 0.095, 0.012, EYEWEAR_Z]}>
                  {/* Frame 4 sisi */}
                  <mesh position={[0, 0.044, 0]}>
                    <boxGeometry args={[0.132, 0.015, 0.02]} />
                    <meshStandardMaterial color="#1F2937" flatShading roughness={0.38} />
                  </mesh>
                  <mesh position={[0, -0.044, 0]}>
                    <boxGeometry args={[0.132, 0.015, 0.02]} />
                    <meshStandardMaterial color="#1F2937" flatShading roughness={0.38} />
                  </mesh>
                  <mesh position={[-0.06, 0, 0]}>
                    <boxGeometry args={[0.015, 0.095, 0.02]} />
                    <meshStandardMaterial color="#1F2937" flatShading roughness={0.38} />
                  </mesh>
                  <mesh position={[0.06, 0, 0]}>
                    <boxGeometry args={[0.015, 0.095, 0.02]} />
                    <meshStandardMaterial color="#1F2937" flatShading roughness={0.38} />
                  </mesh>
                  <mesh position={[0, 0, -0.002]}>
                    <planeGeometry args={[0.11, 0.075]} />
                    <meshStandardMaterial color="#DBEAFE" transparent opacity={0.3} roughness={0.12} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.022, EYEWEAR_Z]}>
                <boxGeometry args={[0.068, 0.014, 0.018]} />
                <meshStandardMaterial color="#1F2937" flatShading roughness={0.38} />
              </mesh>
              <KenneyGlassesTemples color="#1F2937" hingeX={0.16} hingeY={0.02} />
            </group>
          )}

          {cfg.eyewear === 'monocle' && (
            <group position={[0.095, 0.012, EYEWEAR_Z]}>
              <mesh>
                <torusGeometry args={[0.064, 0.012, 6, 12]} />
                <meshStandardMaterial color="#D4AF37" flatShading metalness={0.82} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0, -0.002]}>
                <circleGeometry args={[0.056, 10]} />
                <meshStandardMaterial color="#FEF9C3" transparent opacity={0.3} roughness={0.1} />
              </mesh>
              {/* Rantai monokel */}
              <mesh position={[0.065, -0.075, -0.02]} rotation={[0, 0, 0.15]}>
                <boxGeometry args={[0.01, 0.14, 0.01]} />
                <meshStandardMaterial color="#D4AF37" flatShading metalness={0.82} roughness={0.25} />
              </mesh>
            </group>
          )}

          {/* === SLOT 2: HEADWEAR (BEBAS CLIPPING DENGAN EYEWEAR & RAMBUT) === */}
          {cfg.headwear === 'fedora' && (
            <group position={[0, HEAD_RADIUS - 0.035, 0]} rotation={[-0.08, 0, 0]}>
              <mesh castShadow={castShadow}>
                <cylinderGeometry args={[0.37, 0.39, 0.036, 10]} />
                <meshStandardMaterial color="#2C241E" flatShading roughness={0.76} />
              </mesh>
              <mesh position={[0, 0.095, 0]} castShadow={castShadow}>
                <cylinderGeometry args={[0.21, 0.255, 0.18, 8]} />
                <meshStandardMaterial color="#2C241E" flatShading roughness={0.76} />
              </mesh>
              <mesh position={[0, 0.04, 0]}>
                <cylinderGeometry args={[0.252, 0.258, 0.042, 8]} />
                <meshStandardMaterial color="#D4AF37" flatShading metalness={0.55} roughness={0.38} />
              </mesh>
            </group>
          )}

          {cfg.headwear === 'beanie' && (
            <group position={[0, HEAD_RADIUS - 0.06, -0.015]} rotation={[-0.12, 0, 0]}>
              <mesh castShadow={castShadow}>
                <cylinderGeometry args={[0.285, 0.295, 0.085, 9]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.095, 0]} castShadow={castShadow}>
                <sphereGeometry args={[0.268, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
                <meshStandardMaterial color={cfg.outfitColor} flatShading roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.255, 0]} castShadow={castShadow}>
                <icosahedronGeometry args={[0.062, 0]} />
                <meshStandardMaterial color="#FFFDF7" flatShading roughness={0.85} />
              </mesh>
            </group>
          )}

          {cfg.headwear === 'baseball_cap' && (
            <group position={[0, HEAD_RADIUS - 0.05, -0.01]} rotation={[-0.08, 0, 0]}>
              <mesh castShadow={castShadow}>
                <sphereGeometry args={[0.285, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
                <meshStandardMaterial color={cfg.outfitColor} flatShading roughness={0.74} />
              </mesh>
              {/* Visor depan */}
              <mesh position={[0, 0.012, 0.24]} rotation={[0.14, 0, 0]} castShadow={castShadow}>
                <boxGeometry args={[0.31, 0.028, 0.24]} />
                <meshStandardMaterial color={outfitDark} flatShading roughness={0.74} />
              </mesh>
              <mesh position={[0, 0.285, 0]}>
                <icosahedronGeometry args={[0.028, 0]} />
                <meshStandardMaterial color="#FFFDF7" flatShading roughness={0.6} />
              </mesh>
            </group>
          )}

          {hasCrown && (
            <group position={[0, HEAD_RADIUS + 0.045, 0]}>
              <mesh castShadow={castShadow}>
                <cylinderGeometry args={[0.18, 0.165, 0.085, 6]} />
                <meshStandardMaterial color="#F59E0B" flatShading metalness={0.78} roughness={0.22} />
              </mesh>
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const a = (i / 6) * Math.PI * 2;
                return (
                  <mesh
                    key={i}
                    position={[Math.sin(a) * 0.155, 0.085, Math.cos(a) * 0.155]}
                    castShadow={castShadow}
                  >
                    <coneGeometry args={[0.044, 0.095, 4]} />
                    <meshStandardMaterial
                      color="#FBBF24"
                      flatShading
                      metalness={0.82}
                      roughness={0.2}
                    />
                  </mesh>
                );
              })}
              <mesh position={[0, 0.015, 0.172]}>
                <octahedronGeometry args={[0.028, 0]} />
                <meshStandardMaterial color="#EF4444" flatShading metalness={0.2} roughness={0.2} />
              </mesh>
            </group>
          )}

          {hasHeadphones && (
            <group position={[0, 0.01, -0.01]}>
              <mesh rotation={[0, 0, 0]} position={[0, 0.02, 0]} castShadow={castShadow}>
                <torusGeometry args={[HEAD_RADIUS + 0.045, 0.026, 6, 14, Math.PI]} />
                <meshStandardMaterial color="#1F2937" flatShading roughness={0.45} />
              </mesh>
              {([-1, 1] as const).map((side) => (
                <group key={side} position={[side * (HEAD_RADIUS + 0.042), -0.005, 0]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} castShadow={castShadow}>
                    <cylinderGeometry args={[0.082, 0.075, 0.068, 8]} />
                    <meshStandardMaterial color="#1F2937" flatShading roughness={0.42} />
                  </mesh>
                  <mesh
                    position={[side * 0.036, 0, 0]}
                    rotation={[0, 0, Math.PI / 2]}
                  >
                    <cylinderGeometry args={[0.056, 0.056, 0.016, 8]} />
                    <meshStandardMaterial
                      color="#D4AF37"
                      flatShading
                      metalness={0.75}
                      roughness={0.28}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          )}
        </group>

        {/* Lengan & Kaki pendek gaya Kenney Mini */}
        {renderArm(-1, leftArmRef)}
        {renderArm(1, rightArmRef)}
        {renderLeg(-1, leftLegRef)}
        {renderLeg(1, rightLegRef)}
      </group>
    </group>
  );
};

export const KenneyAvatar3D = ToonAvatar3D;
