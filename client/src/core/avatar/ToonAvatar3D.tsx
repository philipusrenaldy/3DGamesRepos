import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  FaceExpression,
  sanitizeAvatarConfig,
} from '@3dgames/shared';

const HEAD_RADIUS = 0.235;
const EYEWEAR_Z = HEAD_RADIUS + 0.035; // 0.270 — tepat di depan permukaan wajah (nol clipping!)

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

  // Diagonal parang subtle stripes
  ctx.strokeStyle = 'rgba(232, 194, 102, 0.34)';
  ctx.lineWidth = 4;
  for (let i = -S; i < S * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();
  }

  // Kawung diamond & petal ornaments
  const step = 32;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const cx = x + step / 2;
      const cy = y + step / 2;

      ctx.fillStyle = 'rgba(245, 212, 122, 0.55)';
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

      ctx.fillStyle = 'rgba(255, 244, 214, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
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
 * Tekstur wajah HD (1024x512) dengan mata berkilau berlapis, alis terukir,
 * bayangan hidung mungil, pipi hangat, dan mulut ekspresif.
 */
function getFaceTexture(
  expression: FaceExpression,
  skinColor: string,
  hairColor: string
): THREE.CanvasTexture {
  const key = `${expression}:${skinColor}:${hairColor}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base skin tone
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, W, H);

  // Soft painterly vertical warmth shading (forehead highlight -> chin warm shadow)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.45, 'rgba(255,250,242,0.03)');
  grad.addColorStop(0.75, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(72,34,14,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Face center mapped at u = 0.5, v = 0.51
  const cx = W * 0.5;
  const cy = H * 0.51;

  // Soft rosy cheeks with radial gradient
  [-1, 1].forEach((side) => {
    const chX = cx + side * 66;
    const chY = cy + 32;
    const blush = ctx.createRadialGradient(chX, chY, 3, chX, chY, 32);
    blush.addColorStop(0, 'rgba(238, 108, 108, 0.34)');
    blush.addColorStop(1, 'rgba(238, 108, 108, 0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(chX, chY, 34, 21, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const eyeY = cy - 10;
  const eyeOffsetX = 44;
  const browColor = shadeHex(hairColor, 0.72);

  const drawSparkleEye = (
    ex: number,
    ey: number,
    rx: number,
    ry: number,
    flatTop = false
  ) => {
    // Soft sclera white halo
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx + 3.2, ry + 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark iris
    ctx.fillStyle = '#241B17';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm subtle lower iris glow (gives liveliness)
    const irisGlow = ctx.createRadialGradient(ex, ey + ry * 0.32, 1, ex, ey + ry * 0.25, rx);
    irisGlow.addColorStop(0, 'rgba(132, 92, 62, 0.65)');
    irisGlow.addColorStop(1, 'rgba(30, 22, 18, 0)');
    ctx.fillStyle = irisGlow;
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx * 0.9, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil center
    ctx.fillStyle = '#0F0B0A';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx * 0.52, ry * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Primary bright white specular catchlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - rx * 0.34, ey - ry * 0.34, rx * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Secondary tiny sparkle catchlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(ex + rx * 0.3, ey + ry * 0.28, rx * 0.16, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid lash arc
    ctx.strokeStyle = '#1B1411';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    if (flatTop) {
      ctx.moveTo(ex - rx - 4, ey - ry * 0.45);
      ctx.lineTo(ex + rx + 4, ey - ry * 0.45);
    } else {
      ctx.arc(ex, ey + 2, rx + 4.5, Math.PI * 1.12, Math.PI * 1.88);
    }
    ctx.stroke();

    if (flatTop) {
      // Mask above upper eyelid with skin tone for cool half-lidded look
      ctx.fillStyle = skinColor;
      ctx.fillRect(ex - rx - 6, ey - ry - 8, (rx + 6) * 2, ry * 0.58 + 5);
      ctx.strokeStyle = '#1B1411';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - rx - 4, ey - ry * 0.42);
      ctx.lineTo(ex + rx + 4, ey - ry * 0.42);
      ctx.stroke();
    }
  };

  if (expression === 'cheerful') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawSparkleEye(ex, eyeY, 13, 16);

      // Expressive arched eyebrows
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 22, 18, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
    });

    // Warm cheerful open smile
    ctx.fillStyle = '#9E3E3B';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 32);
    ctx.quadraticCurveTo(cx, cy + 36, cx + 24, cy + 32);
    ctx.quadraticCurveTo(cx, cy + 56, cx - 24, cy + 32);
    ctx.closePath();
    ctx.fill();

    // Subtle teeth highlight
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 33);
    ctx.quadraticCurveTo(cx, cy + 37, cx + 17, cy + 33);
    ctx.quadraticCurveTo(cx, cy + 41, cx - 17, cy + 33);
    ctx.fill();

    // Smile outline
    ctx.strokeStyle = '#4A251B';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 31);
    ctx.quadraticCurveTo(cx, cy + 56, cx + 26, cy + 31);
    ctx.stroke();
  } else if (expression === 'relaxed') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      // Happy crescent smiling eyes
      ctx.strokeStyle = '#221814';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 5, 16, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Gentle eyebrows
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(ex - 16, eyeY - 25);
      ctx.quadraticCurveTo(ex, eyeY - 30, ex + 16, eyeY - 25);
      ctx.stroke();
    });

    // Peaceful gentle smile
    ctx.strokeStyle = '#4A251B';
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.arc(cx, cy + 24, 22, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (expression === 'cool') {
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawSparkleEye(ex, eyeY + 2, 13.5, 14, true);

      // Bold confident angled brows
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(ex - side * 20, eyeY - 21);
      ctx.lineTo(ex + side * 19, eyeY - 28);
      ctx.stroke();
    });

    // Confident smirk
    ctx.strokeStyle = '#44241A';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 39);
    ctx.quadraticCurveTo(cx + 6, cy + 45, cx + 28, cy + 29);
    ctx.stroke();
  } else {
    // Distinguished mustache gentleman
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      drawSparkleEye(ex, eyeY, 12, 14);

      ctx.strokeStyle = browColor;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(ex - 18, eyeY - 26);
      ctx.quadraticCurveTo(ex, eyeY - 30, ex + 18, eyeY - 25);
      ctx.stroke();
    });

    // Refined sculpted mustache tinted with hairColor
    ctx.fillStyle = browColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 24);
    ctx.bezierCurveTo(cx - 16, cy + 13, cx - 44, cy + 20, cx - 50, cy + 34);
    ctx.bezierCurveTo(cx - 36, cy + 45, cx - 12, cy + 38, cx, cy + 32);
    ctx.bezierCurveTo(cx + 12, cy + 38, cx + 36, cy + 45, cx + 50, cy + 34);
    ctx.bezierCurveTo(cx + 44, cy + 20, cx + 16, cy + 13, cx, cy + 24);
    ctx.closePath();
    ctx.fill();

    // Gentle smile under mustache
    ctx.strokeStyle = '#4A251B';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(cx, cy + 37, 15, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  }

  // Soft shading right beneath the 3D cute nose button
  ctx.fillStyle = 'rgba(120, 65, 38, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 10, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Gagang samping (temples) kacamata yang melengkung bersih mengelilingi kepala
 * dari engsel bingkai (z = EYEWEAR_Z) menuju puncak telinga (x = ±0.244, z = -0.025)
 * sehingga 100% bebas clipping dengan bola kepala & rambut samping.
 */
const GlassesTemples: React.FC<{
  color: string;
  metalness?: number;
  roughness?: number;
  thickness?: number;
  hingeX?: number;
  hingeY?: number;
}> = ({
  color,
  metalness = 0.65,
  roughness = 0.28,
  thickness = 0.011,
  hingeX = 0.162,
  hingeY = 0.02,
}) => {
  const matProps = { color, metalness, roughness };
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          {/* Engsel depan & sambungan keluar (z: 0.270 -> 0.175, x: 0.162 -> 0.244) */}
          <mesh
            position={[side * ((hingeX + 0.244) / 2), hingeY, (EYEWEAR_Z + 0.175) / 2]}
            rotation={[0, side * -0.71, 0]}
          >
            <boxGeometry args={[thickness, thickness * 1.15, 0.13]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Gagang lurus samping ke arah telinga (x = ±0.244, z: 0.178 -> -0.025) */}
          <mesh position={[side * 0.244, hingeY - 0.004, 0.076]}>
            <boxGeometry args={[thickness, thickness * 1.15, 0.21]} />
            <meshStandardMaterial {...matProps} />
          </mesh>
          {/* Pengait belakang telinga */}
          <mesh
            position={[side * 0.243, hingeY - 0.028, -0.036]}
            rotation={[0.75, 0, 0]}
          >
            <boxGeometry args={[thickness, thickness * 1.1, 0.056]} />
            <meshStandardMaterial {...matProps} />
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
}

/**
 * Stylized Toon Modular 3D Avatar (anatomi halus, bahu menyatu mulus,
 * 9 gaya atasan, 4 bawahan, sepatu sol kontras, 7 gaya rambut dinamis anti-clipping,
 * dan 2 slot aksesoris independen: Eyewear + Headwear).
 */
export const ToonAvatar3D: React.FC<ToonAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  isTurn = false,
  castShadow = true,
}) => {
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
    () => getFaceTexture(cfg.faceExpression, cfg.skinColor, cfg.hairColor),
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
    const dt = Math.min(delta, 0.08);
    const t = state.clock.elapsedTime;
    const lerpRate = 1 - Math.exp(-dt * 12);

    if (pose === 'seated') {
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.y = THREE.MathUtils.lerp(
          bodyGroupRef.current.position.y,
          0.08 + Math.sin(t * 2.2) * 0.008,
          lerpRate
        );
      }
      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
          leftLegRef.current.rotation.x,
          -1.42,
          lerpRate
        );
      }
      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
          rightLegRef.current.rotation.x,
          -1.42,
          lerpRate
        );
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.x,
          -0.55,
          lerpRate
        );
        leftArmRef.current.rotation.z = THREE.MathUtils.lerp(
          leftArmRef.current.rotation.z,
          0.12,
          lerpRate
        );
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.x,
          -0.55,
          lerpRate
        );
        rightArmRef.current.rotation.z = THREE.MathUtils.lerp(
          rightArmRef.current.rotation.z,
          -0.12,
          lerpRate
        );
      }
      if (headGroupRef.current) {
        headGroupRef.current.rotation.y = THREE.MathUtils.lerp(
          headGroupRef.current.rotation.y,
          Math.sin(t * 1.1) * 0.06,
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
          0.16,
          lerpRate
        );
      }
      return;
    }

    // Standing / Walking
    if (isMoving) {
      walkPhaseRef.current += dt * 9.5;
    }
    const phase = walkPhaseRef.current;
    const legSwing = isMoving ? Math.sin(phase) * 0.58 : 0;
    const armSwing = isMoving ? Math.sin(phase) * 0.48 : Math.sin(t * 2.0) * 0.035;
    const bounce = isMoving
      ? Math.abs(Math.sin(phase)) * 0.05
      : Math.sin(t * 2.4) * 0.01;

    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.y = THREE.MathUtils.lerp(
        bodyGroupRef.current.position.y,
        0.60 + bounce,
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
        0.09,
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
        -0.09,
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
        isMoving ? Math.sin(phase) * 0.04 : 0,
        lerpRate
      );
    }
    if (ponytailRef.current) {
      ponytailRef.current.rotation.x = THREE.MathUtils.lerp(
        ponytailRef.current.rotation.x,
        isMoving ? 0.34 + Math.abs(Math.sin(phase)) * 0.18 : 0.14,
        lerpRate
      );
    }
  });

  // Derivasi material pakaian & aksesoris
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
  const pantsCuffColor = useMemo(() => shadeHex(cfg.pantsColor, 1.28), [cfg.pantsColor]);
  const shoeSoleColor = isLightColor(cfg.shoeColor) ? '#2A2522' : '#F4EFE6';
  const shoeAccentColor = isLightColor(cfg.shoeColor) ? '#C8A26A' : '#EFE7D8';

  const isBareLowerLeg = cfg.bottomStyle === 'shorts' || cfg.bottomStyle === 'skirt';
  const isSkirt = cfg.bottomStyle === 'skirt';
  const isJeans = cfg.bottomStyle === 'jeans';

  // Deteksi penutup kepala agar rambut otomatis merapat / tidak pernah menembus topi
  const hasFullHat =
    cfg.headwear === 'fedora' ||
    cfg.headwear === 'beanie' ||
    cfg.headwear === 'baseball_cap';
  const hasHeadphones = cfg.headwear === 'headphones';
  const hasCrown = cfg.headwear === 'crown';

  const renderLeg = (side: -1 | 1, legRef: React.RefObject<THREE.Group>) => (
    <group ref={legRef} position={[side * 0.088, -0.02, 0]}>
      {/* Sendi pinggul bulat menyatu mulus ke pelvis */}
      <mesh position={[0, 0, 0]} castShadow={castShadow}>
        <sphereGeometry args={[0.074, 12, 12]} />
        <meshStandardMaterial color={cfg.pantsColor} roughness={0.72} />
      </mesh>

      {/* Paha atas */}
      <mesh position={[0, -0.125, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.068, 0.059, 0.22, 14]} />
        <meshStandardMaterial
          color={isSkirt ? cfg.skinColor : cfg.pantsColor}
          roughness={isSkirt ? 0.6 : 0.74}
        />
      </mesh>

      {/* Lipatan ujung celana pendek */}
      {cfg.bottomStyle === 'shorts' && (
        <mesh position={[0, -0.225, 0]}>
          <cylinderGeometry args={[0.064, 0.064, 0.03, 14]} />
          <meshStandardMaterial color={pantsDark} roughness={0.75} />
        </mesh>
      )}

      {/* Sendi lutut */}
      <mesh position={[0, -0.245, 0]} castShadow={castShadow}>
        <sphereGeometry args={[0.056, 12, 12]} />
        <meshStandardMaterial
          color={isBareLowerLeg ? cfg.skinColor : cfg.pantsColor}
          roughness={isBareLowerLeg ? 0.6 : 0.74}
        />
      </mesh>

      {/* Betis / kaki bawah */}
      <mesh position={[0, -0.355, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.055, 0.045, 0.21, 14]} />
        <meshStandardMaterial
          color={isBareLowerLeg ? cfg.skinColor : cfg.pantsColor}
          roughness={isBareLowerLeg ? 0.6 : 0.74}
        />
      </mesh>

      {/* Kaus kaki rapi untuk celana pendek / rok */}
      {isBareLowerLeg && (
        <mesh position={[0, -0.445, 0]}>
          <cylinderGeometry args={[0.049, 0.046, 0.075, 14]} />
          <meshStandardMaterial color="#F7F4EE" roughness={0.78} />
        </mesh>
      )}

      {/* Lipatan hem celana jeans */}
      {isJeans && (
        <mesh position={[0, -0.44, 0]}>
          <cylinderGeometry args={[0.054, 0.053, 0.048, 14]} />
          <meshStandardMaterial color={pantsCuffColor} roughness={0.8} />
        </mesh>
      )}

      {/* === SEPATU 3D DENGAN SOL KONTRAS === */}
      <group position={[0, -0.515, 0]}>
        {/* Tumit / bagian belakang sepatu */}
        <mesh position={[0, 0.008, -0.012]} castShadow={castShadow}>
          <cylinderGeometry args={[0.05, 0.057, 0.084, 14]} />
          <meshStandardMaterial color={cfg.shoeColor} roughness={0.5} />
        </mesh>
        {/* Badan tengah sepatu */}
        <mesh position={[0, -0.002, 0.044]} castShadow={castShadow}>
          <boxGeometry args={[0.112, 0.072, 0.132]} />
          <meshStandardMaterial color={cfg.shoeColor} roughness={0.5} />
        </mesh>
        {/* Ujung sepatu bulat (toe box) */}
        <mesh
          position={[0, -0.012, 0.106]}
          scale={[1.0, 0.66, 1.12]}
          castShadow={castShadow}
        >
          <sphereGeometry args={[0.056, 14, 12]} />
          <meshStandardMaterial color={cfg.shoeColor} roughness={0.48} />
        </mesh>
        {/* Lidah sepatu & tali kontras */}
        <mesh position={[0, 0.036, 0.045]} rotation={[0.25, 0, 0]}>
          <boxGeometry args={[0.068, 0.018, 0.075]} />
          <meshStandardMaterial color={shoeAccentColor} roughness={0.6} />
        </mesh>
        {/* Midsole kontras */}
        <mesh position={[0, -0.044, 0.042]} castShadow={castShadow}>
          <boxGeometry args={[0.122, 0.026, 0.215]} />
          <meshStandardMaterial color={shoeSoleColor} roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.044, 0.122]}>
          <cylinderGeometry args={[0.06, 0.061, 0.026, 14]} />
          <meshStandardMaterial color={shoeSoleColor} roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.044, -0.036]}>
          <cylinderGeometry args={[0.06, 0.061, 0.026, 14]} />
          <meshStandardMaterial color={shoeSoleColor} roughness={0.62} />
        </mesh>
        {/* Outsole tipis bagian bawah */}
        <mesh position={[0, -0.06, 0.042]}>
          <boxGeometry args={[0.124, 0.008, 0.22]} />
          <meshStandardMaterial color="#1F1B18" roughness={0.85} />
        </mesh>
      </group>
    </group>
  );

  const renderArm = (side: -1 | 1, armRef: React.RefObject<THREE.Group>) => (
    <group ref={armRef} position={[side * 0.202, 0.135, 0]}>
      {/* Bahu bulat (deltoid) yang menyatu mulus ke dada atas tanpa celah */}
      <mesh position={[0, 0, 0]} castShadow={castShadow}>
        <sphereGeometry args={[0.073, 14, 14]} />
        <meshStandardMaterial
          color={sleeveColor}
          map={cfg.outfitStyle === 'batik' ? batikTexture : null}
          roughness={0.62}
        />
      </mesh>

      {/* Lengan atas */}
      <mesh position={[0, -0.095, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.062, 0.052, 0.175, 14]} />
        <meshStandardMaterial
          color={sleeveColor}
          map={cfg.outfitStyle === 'batik' ? batikTexture : null}
          roughness={0.62}
        />
      </mesh>

      {/* Lis ujung lengan pendek (Polo / Kaos) */}
      {isShortSleeve && (
        <mesh position={[0, -0.17, 0]}>
          <cylinderGeometry args={[0.056, 0.056, 0.026, 14]} />
          <meshStandardMaterial
            color={cfg.outfitStyle === 'polo' ? outfitDark : sleeveColor}
            roughness={0.65}
          />
        </mesh>
      )}

      {/* Sendi siku halus */}
      <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
        <sphereGeometry args={[0.05, 12, 12]} />
        <meshStandardMaterial
          color={isShortSleeve ? cfg.skinColor : sleeveColor}
          map={!isShortSleeve && cfg.outfitStyle === 'batik' ? batikTexture : null}
          roughness={0.6}
        />
      </mesh>

      {/* Lengan bawah */}
      <mesh position={[0, -0.275, 0]} castShadow={castShadow}>
        <cylinderGeometry args={[0.049, 0.04, 0.165, 14]} />
        <meshStandardMaterial
          color={isShortSleeve ? cfg.skinColor : sleeveColor}
          map={!isShortSleeve && cfg.outfitStyle === 'batik' ? batikTexture : null}
          roughness={0.6}
        />
      </mesh>

      {/* Manset pergelangan (lengan panjang) */}
      {!isShortSleeve && (
        <mesh position={[0, -0.352, 0]}>
          <cylinderGeometry args={[0.045, 0.043, 0.036, 14]} />
          <meshStandardMaterial
            color={
              cfg.outfitStyle === 'tuxedo' || cfg.outfitStyle === 'vest'
                ? '#FAF7F0'
                : cfg.outfitStyle === 'bomber' || cfg.outfitStyle === 'sweater'
                ? outfitDark
                : sleeveColor
            }
            roughness={0.58}
          />
        </mesh>
      )}

      {/* Tangan lebih halus dengan telapak + ibu jari mungil */}
      <group position={[0, -0.398, 0.008]}>
        <mesh scale={[0.86, 1.08, 0.68]} castShadow={castShadow}>
          <sphereGeometry args={[0.052, 12, 12]} />
          <meshStandardMaterial color={cfg.skinColor} roughness={0.55} />
        </mesh>
        <mesh
          position={[side * -0.034, 0.006, 0.022]}
          rotation={[0.45, 0, side * -0.55]}
          castShadow={castShadow}
        >
          <capsuleGeometry args={[0.015, 0.025, 4, 8]} />
          <meshStandardMaterial color={cfg.skinColor} roughness={0.55} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group ref={rootRef} scale={scale}>
      {/* Halo giliran emas untuk mode duduk di meja */}
      {isTurn && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[0.31, 0.4, 32]} />
          <meshBasicMaterial
            color="#F59E0B"
            transparent
            opacity={0.92}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Pivot pinggul / tubuh */}
      <group ref={bodyGroupRef} position={[0, pose === 'seated' ? 0.08 : 0.6, 0]}>
        {/* === PINGGUL BULAT RAPI (BUKAN KOTAK KAKU) === */}
        <mesh position={[0, 0.02, 0]} scale={[1.06, 0.56, 0.78]} castShadow={castShadow}>
          <sphereGeometry args={[0.172, 18, 14]} />
          <meshStandardMaterial color={cfg.pantsColor} roughness={0.72} />
        </mesh>

        {/* Ikat pinggang elegan + gesper emas */}
        <mesh position={[0, 0.095, 0]} scale={[1.05, 1, 0.79]} castShadow={castShadow}>
          <cylinderGeometry args={[0.154, 0.165, 0.048, 20]} />
          <meshStandardMaterial
            color={cfg.outfitStyle === 'hoodie' ? cfg.outfitColor : '#2B211B'}
            roughness={0.55}
          />
        </mesh>
        {cfg.outfitStyle !== 'hoodie' && cfg.outfitStyle !== 'sweater' && (
          <mesh position={[0, 0.095, 0.132]}>
            <boxGeometry args={[0.056, 0.038, 0.02]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.26} />
          </mesh>
        )}

        {/* Rok A-Line jika bawahan = skirt */}
        {isSkirt && (
          <group
            position={pose === 'seated' ? [0, -0.04, 0.065] : [0, -0.095, 0]}
            rotation={[pose === 'seated' ? -0.35 : 0, 0, 0]}
          >
            <mesh scale={[1.04, 1, 0.86]} castShadow={castShadow}>
              <cylinderGeometry args={[0.162, 0.258, 0.31, 24]} />
              <meshStandardMaterial color={cfg.pantsColor} roughness={0.7} />
            </mesh>
            {/* Lis pinggir bawah rok */}
            <mesh position={[0, -0.142, 0]} scale={[1.04, 1, 0.86]}>
              <cylinderGeometry args={[0.254, 0.262, 0.028, 24]} />
              <meshStandardMaterial color={pantsDark} roughness={0.68} />
            </mesh>
          </group>
        )}

        {/* Kaki Kiri & Kanan */}
        {renderLeg(-1, leftLegRef)}
        {renderLeg(1, rightLegRef)}

        {/* === BADAN / TORSO MERUNCING KE PINGGANG === */}
        <group position={[0, 0.285, 0]}>
          {/* Torso utama meruncing halus (dada lebih lebar -> pinggang ramping) */}
          <mesh scale={[1.08, 1, 0.78]} castShadow={castShadow}>
            <cylinderGeometry args={[0.178, 0.146, 0.34, 22]} />
            <meshStandardMaterial
              color={cfg.outfitStyle === 'tuxedo' ? '#FAF8F3' : cfg.outfitColor}
              map={cfg.outfitStyle === 'batik' ? batikTexture : null}
              roughness={0.64}
            />
          </mesh>

          {/* Kubah bahu & dada atas agar transisi ke bahu + leher benar-benar mulus */}
          <mesh position={[0, 0.155, 0]} scale={[1.09, 0.44, 0.78]} castShadow={castShadow}>
            <sphereGeometry args={[0.176, 20, 14]} />
            <meshStandardMaterial
              color={cfg.outfitStyle === 'vest' ? '#FAF7F0' : cfg.outfitColor}
              map={cfg.outfitStyle === 'batik' ? batikTexture : null}
              roughness={0.62}
            />
          </mesh>

          {/* Transisi pinggang bawah ke ikat pinggang */}
          <mesh position={[0, -0.168, 0]} scale={[1.05, 1, 0.78]}>
            <cylinderGeometry args={[0.146, 0.156, 0.075, 18]} />
            <meshStandardMaterial
              color={cfg.outfitStyle === 'bomber' || cfg.outfitStyle === 'sweater' ? outfitDark : cfg.outfitColor}
              map={cfg.outfitStyle === 'batik' ? batikTexture : null}
              roughness={0.66}
            />
          </mesh>

          {/* === DETAIL 9 GAYA ATASAN === */}

          {/* 1. Kaos (T-Shirt) */}
          {cfg.outfitStyle === 'tshirt' && (
            <group>
              {/* Kerah rib bulat */}
              <mesh position={[0, 0.21, 0.015]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
                <torusGeometry args={[0.086, 0.016, 8, 20]} />
                <meshStandardMaterial color={outfitDark} roughness={0.68} />
              </mesh>
              {/* Aksen garis dada modern */}
              <mesh position={[0, 0.04, 0]} scale={[1.09, 1, 0.8]}>
                <cylinderGeometry args={[0.172, 0.166, 0.048, 22, 1, true]} />
                <meshStandardMaterial color={outfitLight} roughness={0.65} side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}

          {/* 2. Polo Shirt */}
          {cfg.outfitStyle === 'polo' && (
            <group>
              {/* Kerah lipat polo */}
              <mesh position={[0, 0.215, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.092, 0.022, 8, 20]} />
                <meshStandardMaterial color={outfitDark} roughness={0.6} />
              </mesh>
              {/* Placket kancing depan */}
              <mesh position={[0, 0.12, 0.14]}>
                <boxGeometry args={[0.044, 0.15, 0.016]} />
                <meshStandardMaterial color={outfitDark} roughness={0.62} />
              </mesh>
              {[0.15, 0.09].map((by, i) => (
                <mesh key={i} position={[0, by, 0.15]}>
                  <sphereGeometry args={[0.011, 8, 8]} />
                  <meshStandardMaterial color="#FAF7F0" roughness={0.35} />
                </mesh>
              ))}
            </group>
          )}

          {/* 3. Kemeja + Dasi */}
          {cfg.outfitStyle === 'shirt_tie' && (
            <group>
              {/* Kerah kemeja V-neck rapi */}
              {[-1, 1].map((s, i) => (
                <mesh
                  key={i}
                  position={[s * 0.056, 0.205, 0.085]}
                  rotation={[0.22, s * 0.32, s * -0.42]}
                >
                  <boxGeometry args={[0.078, 0.048, 0.022]} />
                  <meshStandardMaterial color={outfitLight} roughness={0.5} />
                </mesh>
              ))}
              {/* Simpul & bilah dasi kontras elegan */}
              <mesh position={[0, 0.185, 0.132]}>
                <boxGeometry args={[0.042, 0.04, 0.024]} />
                <meshStandardMaterial color="#9E1F2A" roughness={0.42} />
              </mesh>
              <mesh position={[0, 0.03, 0.138]}>
                <boxGeometry args={[0.048, 0.25, 0.016]} />
                <meshStandardMaterial color="#B52330" roughness={0.42} />
              </mesh>
              <mesh position={[0, -0.105, 0.138]} rotation={[0, 0, Math.PI]}>
                <coneGeometry args={[0.026, 0.045, 4]} />
                <meshStandardMaterial color="#B52330" roughness={0.42} />
              </mesh>
            </group>
          )}

          {/* 4. Rompi Kasino */}
          {cfg.outfitStyle === 'vest' && (
            <group>
              {/* Kerah kemeja putih */}
              <mesh position={[0, 0.205, 0.02]} scale={[1.02, 1, 0.85]}>
                <cylinderGeometry args={[0.095, 0.118, 0.075, 16]} />
                <meshStandardMaterial color="#FAF8F2" roughness={0.5} />
              </mesh>
              {/* Dasi kupu-kupu kasino merah + pin emas */}
              <mesh position={[-0.036, 0.195, 0.132]} rotation={[0, 0, 0.22]}>
                <boxGeometry args={[0.056, 0.038, 0.022]} />
                <meshStandardMaterial color="#B91C1C" roughness={0.42} />
              </mesh>
              <mesh position={[0.036, 0.195, 0.132]} rotation={[0, 0, -0.22]}>
                <boxGeometry args={[0.056, 0.038, 0.022]} />
                <meshStandardMaterial color="#B91C1C" roughness={0.42} />
              </mesh>
              <mesh position={[0, 0.195, 0.142]}>
                <sphereGeometry args={[0.018, 10, 10]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.25} />
              </mesh>
              {/* Kancing emas rompi */}
              {[0.09, 0.01, -0.07].map((by, i) => (
                <mesh key={i} position={[0, by, 0.142]}>
                  <sphereGeometry args={[0.014, 8, 8]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.25} />
                </mesh>
              ))}
              {/* Saku kecil kiri & kanan */}
              {[-0.088, 0.088].map((px, i) => (
                <mesh key={i} position={[px, -0.075, 0.128]}>
                  <boxGeometry args={[0.068, 0.014, 0.016]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.65} roughness={0.32} />
                </mesh>
              ))}
            </group>
          )}

          {/* 5. Jas Tuxedo VIP */}
          {cfg.outfitStyle === 'tuxedo' && (
            <group>
              {/* Panel jas kiri & kanan membungkus kemeja putih */}
              {[-0.096, 0.096].map((jx, i) => (
                <mesh key={i} position={[jx, -0.01, 0.008]} castShadow={castShadow}>
                  <boxGeometry args={[0.165, 0.36, 0.27]} />
                  <meshStandardMaterial color={cfg.outfitColor} roughness={0.48} />
                </mesh>
              ))}
              {/* Punggung jas */}
              <mesh position={[0, -0.01, -0.068]} castShadow={castShadow}>
                <boxGeometry args={[0.34, 0.36, 0.14]} />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.48} />
              </mesh>
              {/* Satin peak lapels */}
              {[-1, 1].map((s, i) => (
                <mesh
                  key={i}
                  position={[s * 0.062, 0.085, 0.142]}
                  rotation={[0, 0, s * -0.26]}
                >
                  <boxGeometry args={[0.056, 0.22, 0.016]} />
                  <meshStandardMaterial color="#18181D" metalness={0.25} roughness={0.32} />
                </mesh>
              ))}
              {/* Dasi kupu-kupu hitam + saputangan saku emas */}
              <mesh position={[0, 0.19, 0.145]}>
                <boxGeometry args={[0.105, 0.038, 0.024]} />
                <meshStandardMaterial color="#16161A" roughness={0.38} />
              </mesh>
              <mesh position={[0, 0.19, 0.155]}>
                <sphereGeometry args={[0.018, 10, 10]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.22} />
              </mesh>
              <mesh position={[0.095, 0.075, 0.148]} rotation={[0, 0, -0.18]}>
                <boxGeometry args={[0.042, 0.024, 0.012]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.6} roughness={0.3} />
              </mesh>
            </group>
          )}

          {/* 6. Jaket Bomber */}
          {cfg.outfitStyle === 'bomber' && (
            <group>
              {/* Kerah rib bomber */}
              <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.095, 0.022, 8, 20]} />
                <meshStandardMaterial color={outfitDark} roughness={0.72} />
              </mesh>
              {/* Garis resleting tengah metalik */}
              <mesh position={[0, 0, 0.142]}>
                <boxGeometry args={[0.018, 0.34, 0.014]} />
                <meshStandardMaterial color="#D9D5CC" metalness={0.75} roughness={0.28} />
              </mesh>
              {/* Saku samping miring */}
              {[-1, 1].map((s, i) => (
                <mesh
                  key={i}
                  position={[s * 0.1, -0.07, 0.128]}
                  rotation={[0, 0, s * 0.22]}
                >
                  <boxGeometry args={[0.056, 0.018, 0.016]} />
                  <meshStandardMaterial color={outfitDark} roughness={0.68} />
                </mesh>
              ))}
              {/* Emblem dada bomber */}
              <mesh position={[0.088, 0.07, 0.138]}>
                <circleGeometry args={[0.028, 14]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.5} roughness={0.35} />
              </mesh>
            </group>
          )}

          {/* 7. Hoodie */}
          {cfg.outfitStyle === 'hoodie' && (
            <group>
              {/* Saku kanguru depan */}
              <mesh position={[0, -0.09, 0.134]}>
                <boxGeometry args={[0.21, 0.12, 0.036]} />
                <meshStandardMaterial color={outfitDark} roughness={0.8} />
              </mesh>
              {/* Tali hoodie */}
              {[-0.04, 0.04].map((dx, i) => (
                <mesh key={i} position={[dx, 0.115, 0.145]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.135, 6]} />
                  <meshStandardMaterial color="#F7F3EB" roughness={0.6} />
                </mesh>
              ))}
              {/* Tudung hoodie di belakang leher */}
              <mesh
                position={[0, 0.21, -0.105]}
                rotation={[0.42, 0, 0]}
                castShadow={castShadow}
              >
                <sphereGeometry
                  args={[0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65]}
                />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.8} />
              </mesh>
            </group>
          )}

          {/* 8. Sweater Rajut */}
          {cfg.outfitStyle === 'sweater' && (
            <group>
              {/* Kerah kemeja putih mengintip di dalam kerah sweater */}
              <mesh position={[0, 0.222, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.082, 0.016, 8, 18]} />
                <meshStandardMaterial color="#FAF8F2" roughness={0.5} />
              </mesh>
              {/* Kerah rajut sweater */}
              <mesh position={[0, 0.198, 0.012]} rotation={[Math.PI / 2 + 0.1, 0, 0]}>
                <torusGeometry args={[0.094, 0.02, 8, 20]} />
                <meshStandardMaterial color={outfitDark} roughness={0.82} />
              </mesh>
              {/* Garis rajut dada kontras */}
              <mesh position={[0, 0.03, 0]} scale={[1.09, 1, 0.8]}>
                <cylinderGeometry args={[0.172, 0.164, 0.072, 22, 1, true]} />
                <meshStandardMaterial color="#F4EDE0" roughness={0.82} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0.03, 0]} scale={[1.095, 1, 0.805]}>
                <cylinderGeometry args={[0.173, 0.168, 0.022, 22, 1, true]} />
                <meshStandardMaterial color="#D4AF37" roughness={0.65} side={THREE.DoubleSide} />
              </mesh>
            </group>
          )}

          {/* 9. Batik Modern */}
          {cfg.outfitStyle === 'batik' && (
            <group>
              {/* Kerah Shanghai / Mandarin rapi */}
              <mesh position={[0, 0.21, 0]}>
                <cylinderGeometry args={[0.088, 0.098, 0.056, 18]} />
                <meshStandardMaterial color={outfitDark} roughness={0.55} />
              </mesh>
              {/* Placket & kancing emas batik */}
              <mesh position={[0, 0.03, 0.139]}>
                <boxGeometry args={[0.034, 0.32, 0.014]} />
                <meshStandardMaterial color={outfitDark} roughness={0.58} />
              </mesh>
              {[0.12, 0.04, -0.04, -0.12].map((by, i) => (
                <mesh key={i} position={[0, by, 0.148]}>
                  <sphereGeometry args={[0.011, 8, 8]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.28} />
                </mesh>
              ))}
            </group>
          )}

          {/* === LEHER PROPORSIONAL === */}
          <mesh position={[0, 0.262, 0]} castShadow={castShadow}>
            <cylinderGeometry args={[0.06, 0.076, 0.14, 16]} />
            <meshStandardMaterial color={cfg.skinColor} roughness={0.58} />
          </mesh>

          {/* === LENGAN KIRI & KANAN === */}
          {renderArm(-1, leftArmRef)}
          {renderArm(1, rightArmRef)}

          {/* === KEPALA, WAJAH, RAMBUT & 2 SLOT AKSESORIS INDEPENDEN === */}
          <group ref={headGroupRef} position={[0, 0.495, 0]}>
            {/* Bola kepala utama dengan CanvasTexture wajah HD */}
            <mesh rotation={[0, -Math.PI / 2, 0]} castShadow={castShadow}>
              <sphereGeometry args={[HEAD_RADIUS, 28, 24]} />
              <meshStandardMaterial map={faceTexture} roughness={0.5} />
            </mesh>

            {/* Hidung mungil 3D */}
            <mesh position={[0, -0.022, HEAD_RADIUS - 0.002]} scale={[1.0, 0.82, 0.85]}>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial color={cfg.skinColor} roughness={0.54} />
            </mesh>

            {/* Telinga kiri & kanan */}
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.228, -0.01, -0.014]}
                scale={[0.66, 1.05, 0.85]}
                castShadow={castShadow}
              >
                <sphereGeometry args={[0.046, 12, 12]} />
                <meshStandardMaterial color={cfg.skinColor} roughness={0.58} />
              </mesh>
            ))}

            {/* === 7 GAYA RAMBUT (OTOMATIS MENYESUAIKAN TOPI AGAR NOL CLIPPING) === */}
            {cfg.hairStyle !== 'bald' && (
              <group>
                {/* Kubah rambut dasar yang otomatis merapat saat memakai topi */}
                <mesh
                  position={[0, hasFullHat ? 0.022 : 0.04, -0.022]}
                  rotation={[-0.2, 0, 0]}
                  scale={[hasFullHat ? 0.985 : 1.0, hasFullHat ? 0.9 : 1.0, hasFullHat ? 0.985 : 1.0]}
                  castShadow={castShadow}
                >
                  <sphereGeometry
                    args={[0.246, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.61]}
                  />
                  <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                </mesh>

                {/* 1. Pendek Rapi */}
                {cfg.hairStyle === 'short' && (
                  <group>
                    <mesh
                      position={[0, hasFullHat ? 0.112 : 0.145, 0.155]}
                      rotation={[0.35, 0, 0]}
                      scale={[1, hasFullHat ? 0.72 : 1, 1]}
                      castShadow={castShadow}
                    >
                      <boxGeometry args={[0.31, 0.09, 0.11]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                    </mesh>
                    {[-0.195, 0.195].map((sx, i) => (
                      <mesh key={i} position={[sx, 0.04, 0.015]}>
                        <boxGeometry args={[0.065, 0.15, 0.13]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                      </mesh>
                    ))}
                  </group>
                )}

                {/* 2. Belah Tengah */}
                {cfg.hairStyle === 'parted' && (
                  <group>
                    {([-1, 1] as const).map((s) => (
                      <mesh
                        key={s}
                        position={[s * 0.105, hasFullHat ? 0.105 : 0.135, 0.156]}
                        rotation={[0.24, s * -0.22, s * -0.35]}
                        scale={[1, hasFullHat ? 0.75 : 1, 1]}
                        castShadow={castShadow}
                      >
                        <capsuleGeometry args={[0.064, 0.135, 6, 12]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                      </mesh>
                    ))}
                  </group>
                )}

                {/* 3. Spiky — helai atas otomatis tersembunyi/merapat saat memakai topi! */}
                {cfg.hairStyle === 'spiky' && (
                  <group>
                    {/* Poni spiky depan/samping selalu terlihat rapi di bawah brim topi */}
                    {[
                      { pos: [-0.14, 0.115, 0.13], rot: [0.65, 0, 0.45], sc: 0.78 },
                      { pos: [0.14, 0.115, 0.13], rot: [0.65, 0, -0.45], sc: 0.78 },
                      { pos: [-0.19, 0.05, 0.02], rot: [0.15, 0, 0.85], sc: 0.7 },
                      { pos: [0.19, 0.05, 0.02], rot: [0.15, 0, -0.85], sc: 0.7 },
                    ].map((s, i) => (
                      <mesh
                        key={`fringe-${i}`}
                        position={s.pos as [number, number, number]}
                        rotation={s.rot as [number, number, number]}
                        scale={s.sc}
                        castShadow={castShadow}
                      >
                        <coneGeometry args={[0.055, 0.13, 6]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                      </mesh>
                    ))}

                    {/* Helai puncak hanya tampil saat tidak memakai topi penuh;
                        sedikit merapat bila memakai Mahkota / Headphone */}
                    {!hasFullHat &&
                      [
                        { pos: [0, 0.275, 0.075], rot: [0.42, 0, 0], sc: hasCrown || hasHeadphones ? 0.72 : 1.0 },
                        { pos: [-0.105, 0.258, 0.065], rot: [0.36, 0, 0.42], sc: hasCrown || hasHeadphones ? 0.74 : 0.9 },
                        { pos: [0.105, 0.258, 0.065], rot: [0.36, 0, -0.42], sc: hasCrown || hasHeadphones ? 0.74 : 0.9 },
                        { pos: [0, 0.285, -0.05], rot: [-0.22, 0, 0], sc: hasCrown || hasHeadphones ? 0.68 : 0.95 },
                        { pos: [-0.135, 0.21, -0.05], rot: [-0.15, 0, 0.62], sc: 0.82 },
                        { pos: [0.135, 0.21, -0.05], rot: [-0.15, 0, -0.62], sc: 0.82 },
                      ].map((s, i) => (
                        <mesh
                          key={`top-${i}`}
                          position={s.pos as [number, number, number]}
                          rotation={s.rot as [number, number, number]}
                          scale={s.sc}
                          castShadow={castShadow}
                        >
                          <coneGeometry args={[0.072, 0.165, 6]} />
                          <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                        </mesh>
                      ))}
                  </group>
                )}

                {/* 4. Bob */}
                {cfg.hairStyle === 'bob' && (
                  <group>
                    {/* Poni lurus lembut */}
                    <mesh
                      position={[0, hasFullHat ? 0.108 : 0.135, 0.168]}
                      rotation={[0.25, 0, 0]}
                      castShadow={castShadow}
                    >
                      <boxGeometry args={[0.3, 0.075, 0.095]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                    </mesh>
                    {/* Sisi bob melengkung hingga dagu */}
                    {([-1, 1] as const).map((s) => (
                      <mesh
                        key={s}
                        position={[s * 0.205, -0.04, 0.015]}
                        rotation={[0.05, 0, s * -0.1]}
                        castShadow={castShadow}
                      >
                        <capsuleGeometry args={[0.074, 0.21, 6, 12]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                      </mesh>
                    ))}
                    {/* Bagian belakang bob */}
                    <mesh position={[0, -0.05, -0.155]} castShadow={castShadow}>
                      <cylinderGeometry args={[0.21, 0.23, 0.28, 18, 1, false, Math.PI * 0.55, Math.PI * 0.9]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.58} side={THREE.DoubleSide} />
                    </mesh>
                  </group>
                )}

                {/* 5. Panjang Bergelombang (Wavy) */}
                {cfg.hairStyle === 'wavy' && (
                  <group>
                    {/* Poni belah lembut di dahi */}
                    {([-1, 1] as const).map((s) => (
                      <mesh
                        key={`wbang-${s}`}
                        position={[s * 0.11, hasFullHat ? 0.105 : 0.132, 0.158]}
                        rotation={[0.2, s * -0.18, s * -0.32]}
                        castShadow={castShadow}
                      >
                        <capsuleGeometry args={[0.058, 0.125, 6, 10]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.56} />
                      </mesh>
                    ))}
                    {/* Gelombang samping jatuh hingga dada/bahu */}
                    {([-1, 1] as const).map((s) => (
                      <group key={`wside-${s}`}>
                        <mesh
                          position={[s * 0.205, -0.06, -0.02]}
                          rotation={[0.08, 0, s * -0.08]}
                          castShadow={castShadow}
                        >
                          <capsuleGeometry args={[0.074, 0.26, 6, 12]} />
                          <meshStandardMaterial color={cfg.hairColor} roughness={0.56} />
                        </mesh>
                        <mesh
                          position={[s * 0.215, -0.25, -0.06]}
                          rotation={[-0.1, 0, s * 0.12]}
                          castShadow={castShadow}
                        >
                          <capsuleGeometry args={[0.066, 0.2, 6, 10]} />
                          <meshStandardMaterial color={cfg.hairColor} roughness={0.56} />
                        </mesh>
                      </group>
                    ))}
                    {/* Tirai rambut bergelombang panjang di punggung */}
                    {[-0.11, 0, 0.11].map((wx, idx) => (
                      <group key={`wback-${idx}`} position={[wx, -0.17, -0.185]}>
                        <mesh position={[0, 0.04, 0]} castShadow={castShadow}>
                          <capsuleGeometry args={[0.075, 0.26, 6, 12]} />
                          <meshStandardMaterial color={cfg.hairColor} roughness={0.56} />
                        </mesh>
                        <mesh position={[0, -0.15, -0.02]} rotation={[-0.18, 0, 0]} castShadow={castShadow}>
                          <capsuleGeometry args={[0.068, 0.2, 6, 10]} />
                          <meshStandardMaterial color={cfg.hairColor} roughness={0.56} />
                        </mesh>
                      </group>
                    ))}
                  </group>
                )}

                {/* 6. Ponytail */}
                {cfg.hairStyle === 'ponytail' && (
                  <group>
                    {([-1, 1] as const).map((s) => (
                      <mesh
                        key={s}
                        position={[s * 0.1, hasFullHat ? 0.105 : 0.135, 0.152]}
                        rotation={[0.2, 0, s * -0.3]}
                      >
                        <capsuleGeometry args={[0.052, 0.105, 6, 10]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                      </mesh>
                    ))}
                    {/* Ikat rambut + ekor kuda tepat di bawah pinggir topi */}
                    <group
                      ref={ponytailRef}
                      position={[0, hasFullHat ? 0.045 : 0.08, -0.242]}
                      rotation={[0.18, 0, 0]}
                    >
                      <mesh rotation={[Math.PI / 2, 0, 0]}>
                        <torusGeometry args={[0.052, 0.016, 8, 16]} />
                        <meshStandardMaterial color="#D4AF37" metalness={0.6} roughness={0.32} />
                      </mesh>
                      <mesh
                        position={[0, -0.145, -0.048]}
                        rotation={[-0.25, 0, 0]}
                        castShadow={castShadow}
                      >
                        <capsuleGeometry args={[0.068, 0.22, 6, 12]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                      </mesh>
                    </group>
                  </group>
                )}
              </group>
            )}

            {/* === SLOT 1: AKSESORIS WAJAH / EYEWEAR (z = HEAD_RADIUS + 0.035 = 0.270) === */}

            {/* 1. Kacamata Hitam Aviator */}
            {cfg.eyewear === 'aviator' && (
              <group>
                {([-1, 1] as const).map((side) => (
                  <group key={side} position={[side * 0.08, 0.012, EYEWEAR_Z]}>
                    {/* Bingkai emas aviator */}
                    <mesh scale={[1.15, 0.96, 1]}>
                      <torusGeometry args={[0.056, 0.0085, 8, 22]} />
                      <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} />
                    </mesh>
                    {/* Lensa gelap reflektif (tepat di z = EYEWEAR_Z, nol clipping) */}
                    <mesh scale={[1.12, 0.93, 1]} position={[0, 0, -0.002]}>
                      <circleGeometry args={[0.053, 22]} />
                      <meshStandardMaterial
                        color="#141820"
                        metalness={0.72}
                        roughness={0.14}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  </group>
                ))}
                {/* Double bridge khas Aviator */}
                <mesh position={[0, 0.048, EYEWEAR_Z]}>
                  <boxGeometry args={[0.075, 0.01, 0.01]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} />
                </mesh>
                <mesh position={[0, 0.022, EYEWEAR_Z - 0.002]}>
                  <boxGeometry args={[0.045, 0.01, 0.01]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.85} roughness={0.22} />
                </mesh>
                <GlassesTemples color="#D4AF37" metalness={0.82} roughness={0.24} hingeX={0.146} hingeY={0.022} />
              </group>
            )}

            {/* 2. Kacamata Bulat */}
            {cfg.eyewear === 'round_glasses' && (
              <group>
                {([-1, 1] as const).map((side) => (
                  <group key={side} position={[side * 0.078, 0.016, EYEWEAR_Z]}>
                    <mesh>
                      <torusGeometry args={[0.056, 0.009, 10, 24]} />
                      <meshStandardMaterial color="#C89B3C" metalness={0.82} roughness={0.24} />
                    </mesh>
                    <mesh position={[0, 0, -0.001]}>
                      <circleGeometry args={[0.051, 22]} />
                      <meshStandardMaterial
                        color="#D9F0FF"
                        transparent
                        opacity={0.3}
                        roughness={0.08}
                        metalness={0.2}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  </group>
                ))}
                {/* Jembatan hidung melengkung */}
                <mesh position={[0, 0.022, EYEWEAR_Z - 0.002]}>
                  <torusGeometry args={[0.024, 0.006, 8, 14, Math.PI]} />
                  <meshStandardMaterial color="#C89B3C" metalness={0.82} roughness={0.24} />
                </mesh>
                <GlassesTemples color="#C89B3C" metalness={0.82} roughness={0.24} hingeX={0.136} hingeY={0.018} />
              </group>
            )}

            {/* 3. Kacamata Kotak Modern */}
            {cfg.eyewear === 'square_glasses' && (
              <group>
                {([-1, 1] as const).map((side) => (
                  <group key={side} position={[side * 0.082, 0.016, EYEWEAR_Z]}>
                    {/* Bingkai 4 sisi kokoh */}
                    <mesh position={[0, 0.044, 0]}>
                      <boxGeometry args={[0.126, 0.015, 0.016]} />
                      <meshStandardMaterial color="#1F1F26" roughness={0.34} metalness={0.2} />
                    </mesh>
                    <mesh position={[0, -0.044, 0]}>
                      <boxGeometry args={[0.126, 0.014, 0.016]} />
                      <meshStandardMaterial color="#1F1F26" roughness={0.34} metalness={0.2} />
                    </mesh>
                    <mesh position={[-0.056, 0, 0]}>
                      <boxGeometry args={[0.015, 0.088, 0.016]} />
                      <meshStandardMaterial color="#1F1F26" roughness={0.34} metalness={0.2} />
                    </mesh>
                    <mesh position={[0.056, 0, 0]}>
                      <boxGeometry args={[0.015, 0.088, 0.016]} />
                      <meshStandardMaterial color="#1F1F26" roughness={0.34} metalness={0.2} />
                    </mesh>
                    {/* Lensa bening */}
                    <mesh position={[0, 0, -0.002]}>
                      <planeGeometry args={[0.102, 0.076]} />
                      <meshStandardMaterial
                        color="#DCEEFF"
                        transparent
                        opacity={0.28}
                        roughness={0.08}
                        side={THREE.DoubleSide}
                      />
                    </mesh>
                  </group>
                ))}
                {/* Bridge tebal modern */}
                <mesh position={[0, 0.028, EYEWEAR_Z]}>
                  <boxGeometry args={[0.052, 0.016, 0.016]} />
                  <meshStandardMaterial color="#1F1F26" roughness={0.34} />
                </mesh>
                <GlassesTemples
                  color="#1F1F26"
                  metalness={0.22}
                  roughness={0.36}
                  thickness={0.014}
                  hingeX={0.145}
                  hingeY={0.026}
                />
              </group>
            )}

            {/* 4. Monokel VIP */}
            {cfg.eyewear === 'monocle' && (
              <group>
                <group position={[0.078, 0.016, EYEWEAR_Z]}>
                  <mesh>
                    <torusGeometry args={[0.057, 0.01, 10, 24]} />
                    <meshStandardMaterial color="#E2B93B" metalness={0.88} roughness={0.18} />
                  </mesh>
                  <mesh position={[0, 0, -0.001]}>
                    <circleGeometry args={[0.051, 22]} />
                    <meshStandardMaterial
                      color="#FFF7D6"
                      transparent
                      opacity={0.32}
                      roughness={0.08}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                  {/* Rantai emas menggantung elegan di sisi kanan pipi (tetap di luar radius kepala) */}
                  <mesh position={[0.062, -0.055, -0.018]} rotation={[0.18, 0, 0.34]}>
                    <cylinderGeometry args={[0.004, 0.004, 0.13, 8]} />
                    <meshStandardMaterial color="#E2B93B" metalness={0.86} roughness={0.22} />
                  </mesh>
                  <mesh position={[0.088, -0.145, -0.045]} rotation={[0.15, 0, 0.14]}>
                    <cylinderGeometry args={[0.004, 0.004, 0.095, 8]} />
                    <meshStandardMaterial color="#E2B93B" metalness={0.86} roughness={0.22} />
                  </mesh>
                </group>
              </group>
            )}

            {/* === SLOT 2: AKSESORIS KEPALA / HEADWEAR (DUDUK PAS DI PUNCAK KEPALA) === */}

            {/* 1. Topi Fedora */}
            {cfg.headwear === 'fedora' && (
              <group position={[0, 0.172, 0.006]} rotation={[-0.07, 0, 0]}>
                <mesh castShadow={castShadow}>
                  <cylinderGeometry args={[0.365, 0.385, 0.028, 28]} />
                  <meshStandardMaterial color="#3D3128" roughness={0.7} />
                </mesh>
                <mesh position={[0, 0.115, 0]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.218, 0.26, 0.21, 24]} />
                  <meshStandardMaterial color="#4A3B30" roughness={0.72} />
                </mesh>
                {/* Pita emas */}
                <mesh position={[0, 0.036, 0]}>
                  <cylinderGeometry args={[0.258, 0.263, 0.046, 24]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.7} roughness={0.28} />
                </mesh>
                {/* Aksen bulu kecil di samping */}
                <mesh position={[0.245, 0.095, 0.04]} rotation={[0.2, 0.1, -0.35]}>
                  <coneGeometry args={[0.022, 0.12, 6]} />
                  <meshStandardMaterial color="#C81E38" roughness={0.55} />
                </mesh>
              </group>
            )}

            {/* 2. Beanie Rajut */}
            {cfg.headwear === 'beanie' && (
              <group position={[0, 0.105, -0.008]} rotation={[-0.08, 0, 0]}>
                <mesh castShadow={castShadow}>
                  <sphereGeometry args={[0.268, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                  <meshStandardMaterial color={cfg.outfitColor} roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.015, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.254, 0.044, 10, 26]} />
                  <meshStandardMaterial color="#F3EDE2" roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.282, 0]} castShadow={castShadow}>
                  <sphereGeometry args={[0.062, 14, 14]} />
                  <meshStandardMaterial color="#F3EDE2" roughness={0.92} />
                </mesh>
              </group>
            )}

            {/* 3. Topi Baseball */}
            {cfg.headwear === 'baseball_cap' && (
              <group position={[0, 0.132, 0.002]} rotation={[-0.06, 0, 0]}>
                {/* Kubah topi */}
                <mesh castShadow={castShadow}>
                  <sphereGeometry args={[0.264, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshStandardMaterial color={cfg.outfitColor} roughness={0.7} />
                </mesh>
                {/* Kancing puncak topi */}
                <mesh position={[0, 0.268, 0]}>
                  <sphereGeometry args={[0.022, 10, 10]} />
                  <meshStandardMaterial color="#FAF7F0" roughness={0.5} />
                </mesh>
                {/* Emblem depan topi */}
                <mesh position={[0, 0.1, 0.245]} rotation={[-0.36, 0, 0]}>
                  <circleGeometry args={[0.045, 16]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.55} roughness={0.35} />
                </mesh>
                {/* Visor / lidah topi ke depan (+Z) */}
                <mesh
                  position={[0, 0.015, 0.235]}
                  rotation={[0.08, 0, 0]}
                  scale={[1.05, 0.16, 0.82]}
                  castShadow={castShadow}
                >
                  <cylinderGeometry args={[0.225, 0.24, 0.14, 24, 1, false, -Math.PI / 2, Math.PI]} />
                  <meshStandardMaterial color={outfitDark} roughness={0.68} />
                </mesh>
              </group>
            )}

            {/* 4. Mahkota Emas */}
            {cfg.headwear === 'crown' && (
              <group position={[0, cfg.hairStyle === 'spiky' ? 0.275 : 0.248, 0]}>
                <mesh castShadow={castShadow}>
                  <cylinderGeometry args={[0.168, 0.148, 0.105, 18]} />
                  <meshStandardMaterial color="#EAB308" metalness={0.82} roughness={0.2} />
                </mesh>
                {/* Bantalan beludru merah di dalam mahkota */}
                <mesh position={[0, 0.01, 0]}>
                  <sphereGeometry args={[0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                  <meshStandardMaterial color="#9F1239" roughness={0.82} />
                </mesh>
                {[0, 1, 2, 3, 4].map((i) => {
                  const a = (i / 5) * Math.PI * 2;
                  return (
                    <group key={i} position={[Math.sin(a) * 0.148, 0.088, Math.cos(a) * 0.148]}>
                      <mesh castShadow={castShadow}>
                        <coneGeometry args={[0.044, 0.098, 4]} />
                        <meshStandardMaterial color="#FACC15" metalness={0.84} roughness={0.18} />
                      </mesh>
                      <mesh position={[0, 0.054, 0]}>
                        <sphereGeometry args={[0.021, 10, 10]} />
                        <meshStandardMaterial
                          color={i % 2 === 0 ? '#E11D48' : '#10B981'}
                          metalness={0.45}
                          roughness={0.18}
                        />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            )}

            {/* 5. Headphone Studio */}
            {cfg.headwear === 'headphones' && (
              <group position={[0, 0.006, -0.012]}>
                {/* Bando melengkung lega di atas kepala & rambut */}
                <mesh position={[0, 0.015, 0]} castShadow={castShadow}>
                  <torusGeometry args={[0.285, 0.022, 10, 28, Math.PI]} />
                  <meshStandardMaterial color="#1F242D" roughness={0.42} metalness={0.3} />
                </mesh>
                {/* Bantalan puncak bando */}
                <mesh position={[0, 0.288, 0]}>
                  <boxGeometry args={[0.14, 0.024, 0.045]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.3} />
                </mesh>
                {/* Earcup kiri & kanan membungkus telinga dengan pas */}
                {([-1, 1] as const).map((side) => (
                  <group key={side} position={[side * 0.275, -0.008, 0]}>
                    {/* Bantalan lembut bagian dalam */}
                    <mesh position={[side * -0.016, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.082, 0.082, 0.032, 20]} />
                      <meshStandardMaterial color="#2D333E" roughness={0.82} />
                    </mesh>
                    {/* Cangkang luar headphone */}
                    <mesh
                      position={[side * 0.012, 0, 0]}
                      rotation={[0, 0, Math.PI / 2]}
                      castShadow={castShadow}
                    >
                      <cylinderGeometry args={[0.068, 0.082, 0.044, 20]} />
                      <meshStandardMaterial color="#181C24" metalness={0.45} roughness={0.32} />
                    </mesh>
                    {/* Ring emas aksen luar */}
                    <mesh
                      position={[side * 0.035, 0, 0]}
                      rotation={[0, side * (Math.PI / 2), 0]}
                    >
                      <torusGeometry args={[0.056, 0.008, 8, 20]} />
                      <meshStandardMaterial color="#D4AF37" metalness={0.82} roughness={0.22} />
                    </mesh>
                  </group>
                ))}
              </group>
            )}
          </group>
        </group>
      </group>
    </group>
  );
};
