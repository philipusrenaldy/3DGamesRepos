import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  DEFAULT_AVATAR_CONFIG,
  FaceExpression,
} from '@3dgames/shared';

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

function getFaceTexture(expression: FaceExpression, skinColor: string): THREE.CanvasTexture {
  const key = `${expression}:${skinColor}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Base skin fill
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle warm shading at top & chin
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(70,35,15,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Face center at u=0.5 (x=256), v=0.52 (y=133)
  const cx = W * 0.5;
  const cy = H * 0.52;

  // Soft rosy cheeks
  ctx.fillStyle = 'rgba(235, 115, 115, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx - 32, cy + 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 32, cy + 16, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const eyeY = cy - 4;
  const eyeOffsetX = 20;

  if (expression === 'cheerful') {
    // Bright cheerful eyes with white sparkle
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.fillStyle = '#1E1A18';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 6.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, eyeY - 3, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Happy arched eyebrows
      ctx.strokeStyle = '#2B2018';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 12, 9, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    });

    // Big friendly smile
    ctx.strokeStyle = '#3B231A';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 13, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (expression === 'relaxed') {
    // Calm half-lidded / smiling arc eyes
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.strokeStyle = '#221C18';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 2, 8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Relaxed eyebrows
      ctx.strokeStyle = '#382A20';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(ex - 8, eyeY - 13);
      ctx.lineTo(ex + 8, eyeY - 13);
      ctx.stroke();
    });

    // Gentle peaceful smile
    ctx.strokeStyle = '#3B231A';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 10, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (expression === 'cool') {
    // Confident eyes with flat upper lid
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.fillStyle = '#1B1817';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 1, 7, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, eyeY - 1, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Bold angled eyebrows
      ctx.strokeStyle = '#1E1713';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - side * 10, eyeY - 11);
      ctx.lineTo(ex + side * 9, eyeY - 15);
      ctx.stroke();
    });

    // Confident smirk
    ctx.strokeStyle = '#3B231A';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 19);
    ctx.quadraticCurveTo(cx + 3, cy + 23, cx + 14, cy + 14);
    ctx.stroke();
  } else {
    // Mustache gentleman expression
    [-1, 1].forEach((side) => {
      const ex = cx + side * eyeOffsetX;
      ctx.fillStyle = '#1E1A18';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 6, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 1.8, eyeY - 2.2, 2, 0, Math.PI * 2);
      ctx.fill();

      // Distinguished thick brows
      ctx.strokeStyle = '#2A1E17';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex - 9, eyeY - 13);
      ctx.lineTo(ex + 9, eyeY - 13);
      ctx.stroke();
    });

    // Stylized handlebar mustache
    ctx.fillStyle = '#2B1F18';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 13);
    ctx.bezierCurveTo(cx - 8, cy + 7, cx - 22, cy + 11, cx - 25, cy + 18);
    ctx.bezierCurveTo(cx - 18, cy + 23, cx - 6, cy + 20, cx, cy + 17);
    ctx.bezierCurveTo(cx + 6, cy + 20, cx + 18, cy + 23, cx + 25, cy + 18);
    ctx.bezierCurveTo(cx + 22, cy + 11, cx + 8, cy + 7, cx, cy + 13);
    ctx.closePath();
    ctx.fill();

    // Subtle smile beneath mustache
    ctx.strokeStyle = '#4A2B1F';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy + 19, 8, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  // Cute tiny nose dot
  ctx.fillStyle = 'rgba(120, 68, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 7, 3.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

export interface ToonAvatar3DProps {
  config?: AvatarConfig | null;
  pose?: 'standing' | 'seated';
  isMoving?: boolean;
  scale?: number;
  isTurn?: boolean;
  castShadow?: boolean;
}

/**
 * Stylized Toon Modular 3D Avatar prosedural (ringan, tanpa aset eksternal).
 * - Ketika pose="standing": kaki berpijak di y = 0, lengkap dengan animasi jalan & napas idle.
 * - Ketika pose="seated": pinggul duduk rapi di y = 0 (permukaan kursi), kaki menekuk ke depan (+Z).
 */
export const ToonAvatar3D: React.FC<ToonAvatar3DProps> = ({
  config,
  pose = 'standing',
  isMoving = false,
  scale = 1,
  isTurn = false,
  castShadow = true,
}) => {
  const cfg = config ?? DEFAULT_AVATAR_CONFIG;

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
    () => getFaceTexture(cfg.faceExpression, cfg.skinColor),
    [cfg.faceExpression, cfg.skinColor]
  );

  useEffect(() => {
    // Reset pose angles smoothly on mode change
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
          0.14,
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
          -0.14,
          lerpRate
        );
      }
      if (headGroupRef.current) {
        headGroupRef.current.rotation.y = THREE.MathUtils.lerp(
          headGroupRef.current.rotation.y,
          Math.sin(t * 1.1) * 0.06,
          lerpRate
        );
      }
      return;
    }

    // Standing / Walking animations
    if (isMoving) {
      walkPhaseRef.current += dt * 9.5;
    }
    const phase = walkPhaseRef.current;
    const legSwing = isMoving ? Math.sin(phase) * 0.62 : 0;
    const armSwing = isMoving ? Math.sin(phase) * 0.52 : Math.sin(t * 2.0) * 0.04;
    const bounce = isMoving
      ? Math.abs(Math.sin(phase)) * 0.055
      : Math.sin(t * 2.4) * 0.012;

    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.y = THREE.MathUtils.lerp(
        bodyGroupRef.current.position.y,
        0.58 + bounce,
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
        0.1,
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
        -0.1,
        lerpRate
      );
    }
    if (headGroupRef.current) {
      headGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        headGroupRef.current.rotation.z,
        isMoving ? Math.sin(phase) * 0.045 : 0,
        lerpRate
      );
    }
    if (ponytailRef.current) {
      ponytailRef.current.rotation.x = THREE.MathUtils.lerp(
        ponytailRef.current.rotation.x,
        isMoving ? 0.35 + Math.abs(Math.sin(phase)) * 0.18 : 0.15,
        lerpRate
      );
    }
  });

  const isShortSleeve = cfg.outfitStyle === 'tshirt';
  const sleeveColor = cfg.outfitStyle === 'vest' ? '#F8F5EE' : cfg.outfitColor;
  const shoeColor = '#2E231D';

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

      {/* Pivot pinggul/tubuh */}
      <group ref={bodyGroupRef} position={[0, pose === 'seated' ? 0.08 : 0.58, 0]}>
        {/* === PINGGUL & KAKI === */}
        <mesh position={[0, 0.02, 0]} castShadow={castShadow}>
          <boxGeometry args={[0.34, 0.12, 0.22]} />
          <meshStandardMaterial color={cfg.pantsColor} roughness={0.72} />
        </mesh>

        {/* Kaki Kiri */}
        <group ref={leftLegRef} position={[-0.095, -0.02, 0]}>
          <mesh position={[0, -0.23, 0]} castShadow={castShadow}>
            <capsuleGeometry args={[0.072, 0.3, 6, 12]} />
            <meshStandardMaterial color={cfg.pantsColor} roughness={0.74} />
          </mesh>
          <mesh position={[0, -0.47, 0.04]} castShadow={castShadow}>
            <boxGeometry args={[0.135, 0.095, 0.22]} />
            <meshStandardMaterial color={shoeColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.51, 0.04]}>
            <boxGeometry args={[0.142, 0.025, 0.228]} />
            <meshStandardMaterial color="#EFE7DA" roughness={0.65} />
          </mesh>
        </group>

        {/* Kaki Kanan */}
        <group ref={rightLegRef} position={[0.095, -0.02, 0]}>
          <mesh position={[0, -0.23, 0]} castShadow={castShadow}>
            <capsuleGeometry args={[0.072, 0.3, 6, 12]} />
            <meshStandardMaterial color={cfg.pantsColor} roughness={0.74} />
          </mesh>
          <mesh position={[0, -0.47, 0.04]} castShadow={castShadow}>
            <boxGeometry args={[0.135, 0.095, 0.22]} />
            <meshStandardMaterial color={shoeColor} roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.51, 0.04]}>
            <boxGeometry args={[0.142, 0.025, 0.228]} />
            <meshStandardMaterial color="#EFE7DA" roughness={0.65} />
          </mesh>
        </group>

        {/* === BADAN / TORSO === */}
        <group position={[0, 0.3, 0]}>
          {/* Torso utama */}
          <mesh castShadow={castShadow}>
            <capsuleGeometry args={[0.195, 0.26, 8, 16]} />
            <meshStandardMaterial
              color={cfg.outfitStyle === 'jacket' ? '#F6F1E7' : cfg.outfitColor}
              roughness={0.65}
            />
          </mesh>

          {/* Detail Pakaian: Rompi Kasino */}
          {cfg.outfitStyle === 'vest' && (
            <group>
              {/* Kerah kemeja putih di atas */}
              <mesh position={[0, 0.21, 0.06]}>
                <cylinderGeometry args={[0.115, 0.145, 0.09, 14]} />
                <meshStandardMaterial color="#FAF8F2" roughness={0.55} />
              </mesh>
              {/* Dasi kupu-kupu merah/emas elegan */}
              <mesh position={[0, 0.2, 0.185]}>
                <boxGeometry args={[0.11, 0.042, 0.025]} />
                <meshStandardMaterial color="#B91C1C" roughness={0.45} />
              </mesh>
              <mesh position={[0, 0.2, 0.195]}>
                <sphereGeometry args={[0.024, 10, 10]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.65} roughness={0.3} />
              </mesh>
              {/* Kancing emas rompi */}
              {[0.08, -0.01, -0.1].map((by, i) => (
                <mesh key={i} position={[0, by, 0.195]}>
                  <sphereGeometry args={[0.016, 8, 8]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.7} roughness={0.3} />
                </mesh>
              ))}
            </group>
          )}

          {/* Detail Pakaian: Jaket Terbuka */}
          {cfg.outfitStyle === 'jacket' && (
            <group>
              {/* Panel jaket kiri & kanan */}
              {[-0.105, 0.105].map((jx, i) => (
                <mesh key={i} position={[jx, -0.01, 0.02]} castShadow={castShadow}>
                  <boxGeometry args={[0.155, 0.44, 0.34]} />
                  <meshStandardMaterial color={cfg.outfitColor} roughness={0.58} />
                </mesh>
              ))}
              {/* Bagian punggung jaket */}
              <mesh position={[0, -0.01, -0.09]} castShadow={castShadow}>
                <boxGeometry args={[0.34, 0.44, 0.16]} />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.58} />
              </mesh>
              {/* Kerah jaket */}
              <mesh position={[0, 0.21, -0.02]}>
                <torusGeometry args={[0.12, 0.032, 8, 18, Math.PI * 1.4]} />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.55} />
              </mesh>
            </group>
          )}

          {/* Detail Pakaian: Hoodie */}
          {cfg.outfitStyle === 'hoodie' && (
            <group>
              {/* Saku kanguru depan */}
              <mesh position={[0, -0.1, 0.175]}>
                <boxGeometry args={[0.23, 0.13, 0.05]} />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.78} />
              </mesh>
              {/* Tali hoodie */}
              {[-0.045, 0.045].map((dx, i) => (
                <mesh key={i} position={[dx, 0.12, 0.19]}>
                  <cylinderGeometry args={[0.008, 0.008, 0.13, 6]} />
                  <meshStandardMaterial color="#F7F3EB" roughness={0.6} />
                </mesh>
              ))}
              {/* Tudung hoodie di belakang leher */}
              <mesh position={[0, 0.21, -0.12]} rotation={[0.45, 0, 0]} castShadow={castShadow}>
                <sphereGeometry args={[0.145, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
                <meshStandardMaterial color={cfg.outfitColor} roughness={0.78} />
              </mesh>
            </group>
          )}

          {/* Leher */}
          <mesh position={[0, 0.26, 0]} castShadow={castShadow}>
            <cylinderGeometry args={[0.068, 0.078, 0.11, 12]} />
            <meshStandardMaterial color={cfg.skinColor} roughness={0.6} />
          </mesh>

          {/* === LENGAN KIRI & KANAN === */}
          <group ref={leftArmRef} position={[-0.255, 0.15, 0]}>
            {/* Lengan atas / bahu */}
            <mesh position={[0, -0.09, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.062, 0.14, 6, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.65} />
            </mesh>
            {/* Lengan bawah */}
            <mesh position={[0, -0.24, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.054, 0.13, 6, 12]} />
              <meshStandardMaterial
                color={isShortSleeve ? cfg.skinColor : sleeveColor}
                roughness={0.62}
              />
            </mesh>
            {/* Tangan */}
            <mesh position={[0, -0.36, 0.01]} castShadow={castShadow}>
              <sphereGeometry args={[0.062, 12, 12]} />
              <meshStandardMaterial color={cfg.skinColor} roughness={0.55} />
            </mesh>
          </group>

          <group ref={rightArmRef} position={[0.255, 0.15, 0]}>
            <mesh position={[0, -0.09, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.062, 0.14, 6, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.24, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.054, 0.13, 6, 12]} />
              <meshStandardMaterial
                color={isShortSleeve ? cfg.skinColor : sleeveColor}
                roughness={0.62}
              />
            </mesh>
            <mesh position={[0, -0.36, 0.01]} castShadow={castShadow}>
              <sphereGeometry args={[0.062, 12, 12]} />
              <meshStandardMaterial color={cfg.skinColor} roughness={0.55} />
            </mesh>
          </group>

          {/* === KEPALA, WAJAH, RAMBUT & AKSESORIS === */}
          <group ref={headGroupRef} position={[0, 0.48, 0]}>
            {/* Bola kepala dengan CanvasTexture wajah menghadap +Z */}
            <mesh rotation={[0, -Math.PI / 2, 0]} castShadow={castShadow}>
              <sphereGeometry args={[0.235, 24, 20]} />
              <meshStandardMaterial map={faceTexture} roughness={0.52} />
            </mesh>

            {/* Telinga kiri & kanan */}
            {[-0.225, 0.225].map((ex, i) => (
              <mesh key={i} position={[ex, -0.01, -0.01]} castShadow={castShadow}>
                <sphereGeometry args={[0.048, 10, 10]} />
                <meshStandardMaterial color={cfg.skinColor} roughness={0.58} />
              </mesh>
            ))}

            {/* === GAYA RAMBUT === */}
            {cfg.hairStyle !== 'bald' && (
              <group>
                {/* Kubah rambut dasar di belakang & atas kepala */}
                <mesh
                  position={[0, 0.045, -0.025]}
                  rotation={[-0.22, 0, 0]}
                  castShadow={castShadow}
                >
                  <sphereGeometry
                    args={[0.248, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]}
                  />
                  <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                </mesh>

                {cfg.hairStyle === 'short' && (
                  <group>
                    {/* Poni pendek rapi */}
                    <mesh position={[0, 0.14, 0.155]} rotation={[0.35, 0, 0]} castShadow={castShadow}>
                      <boxGeometry args={[0.32, 0.095, 0.12]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                    </mesh>
                    {[-0.19, 0.19].map((sx, i) => (
                      <mesh key={i} position={[sx, 0.05, 0.02]}>
                        <boxGeometry args={[0.07, 0.16, 0.14]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.62} />
                      </mesh>
                    ))}
                  </group>
                )}

                {cfg.hairStyle === 'parted' && (
                  <group>
                    {/* Belah tengah kiri & kanan */}
                    <mesh
                      position={[-0.105, 0.135, 0.155]}
                      rotation={[0.25, 0.22, 0.35]}
                      castShadow={castShadow}
                    >
                      <capsuleGeometry args={[0.068, 0.14, 6, 12]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                    </mesh>
                    <mesh
                      position={[0.105, 0.135, 0.155]}
                      rotation={[0.25, -0.22, -0.35]}
                      castShadow={castShadow}
                    >
                      <capsuleGeometry args={[0.068, 0.14, 6, 12]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                    </mesh>
                  </group>
                )}

                {cfg.hairStyle === 'spiky' && (
                  <group>
                    {[
                      { pos: [0, 0.29, 0.08], rot: [0.45, 0, 0], scale: 1.05 },
                      { pos: [-0.11, 0.27, 0.07], rot: [0.38, 0, 0.42], scale: 0.92 },
                      { pos: [0.11, 0.27, 0.07], rot: [0.38, 0, -0.42], scale: 0.92 },
                      { pos: [0, 0.3, -0.05], rot: [-0.2, 0, 0], scale: 0.98 },
                      { pos: [-0.14, 0.22, -0.05], rot: [-0.15, 0, 0.65], scale: 0.85 },
                      { pos: [0.14, 0.22, -0.05], rot: [-0.15, 0, -0.65], scale: 0.85 },
                    ].map((s, i) => (
                      <mesh
                        key={i}
                        position={s.pos as [number, number, number]}
                        rotation={s.rot as [number, number, number]}
                        scale={s.scale}
                        castShadow={castShadow}
                      >
                        <coneGeometry args={[0.075, 0.18, 6]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.58} />
                      </mesh>
                    ))}
                  </group>
                )}

                {cfg.hairStyle === 'ponytail' && (
                  <group>
                    {/* Poni samping lembut */}
                    <mesh position={[-0.1, 0.14, 0.15]} rotation={[0.2, 0, 0.3]}>
                      <capsuleGeometry args={[0.055, 0.11, 6, 10]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                    </mesh>
                    <mesh position={[0.1, 0.14, 0.15]} rotation={[0.2, 0, -0.3]}>
                      <capsuleGeometry args={[0.055, 0.11, 6, 10]} />
                      <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                    </mesh>
                    {/* Ikat rambut + ekor kuda di belakang */}
                    <group ref={ponytailRef} position={[0, 0.09, -0.24]} rotation={[0.2, 0, 0]}>
                      <mesh rotation={[Math.PI / 2, 0, 0]}>
                        <torusGeometry args={[0.055, 0.018, 8, 16]} />
                        <meshStandardMaterial color="#D4AF37" metalness={0.5} roughness={0.35} />
                      </mesh>
                      <mesh position={[0, -0.14, -0.05]} rotation={[-0.25, 0, 0]} castShadow={castShadow}>
                        <capsuleGeometry args={[0.072, 0.22, 6, 12]} />
                        <meshStandardMaterial color={cfg.hairColor} roughness={0.6} />
                      </mesh>
                    </group>
                  </group>
                )}
              </group>
            )}

            {/* === AKSESORIS KEPALA / WAJAH === */}
            {cfg.accessory === 'sunglasses' && (
              <group position={[0, 0.015, 0.215]}>
                {[-0.085, 0.085].map((gx, i) => (
                  <mesh key={i} position={[gx, 0, 0]}>
                    <boxGeometry args={[0.125, 0.075, 0.024]} />
                    <meshStandardMaterial color="#141418" metalness={0.55} roughness={0.18} />
                  </mesh>
                ))}
                {/* Bridge & side temples */}
                <mesh position={[0, 0.012, 0]}>
                  <boxGeometry args={[0.06, 0.018, 0.02]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.25} />
                </mesh>
                {[-0.15, 0.15].map((tx, i) => (
                  <mesh key={i} position={[tx, 0.01, -0.11]}>
                    <boxGeometry args={[0.016, 0.018, 0.22]} />
                    <meshStandardMaterial color="#18181B" roughness={0.4} />
                  </mesh>
                ))}
              </group>
            )}

            {cfg.accessory === 'round_glasses' && (
              <group position={[0, 0.015, 0.22]}>
                {[-0.082, 0.082].map((gx, i) => (
                  <group key={i} position={[gx, 0, 0]}>
                    <mesh>
                      <torusGeometry args={[0.058, 0.009, 8, 22]} />
                      <meshStandardMaterial color="#C89B3C" metalness={0.8} roughness={0.25} />
                    </mesh>
                    <mesh>
                      <circleGeometry args={[0.053, 20]} />
                      <meshStandardMaterial
                        color="#CFE9FF"
                        transparent
                        opacity={0.28}
                        roughness={0.1}
                      />
                    </mesh>
                  </group>
                ))}
                <mesh position={[0, 0.005, 0]}>
                  <boxGeometry args={[0.05, 0.012, 0.012]} />
                  <meshStandardMaterial color="#C89B3C" metalness={0.8} roughness={0.25} />
                </mesh>
                {[-0.145, 0.145].map((tx, i) => (
                  <mesh key={i} position={[tx, 0.005, -0.11]}>
                    <boxGeometry args={[0.01, 0.012, 0.22]} />
                    <meshStandardMaterial color="#C89B3C" metalness={0.8} roughness={0.25} />
                  </mesh>
                ))}
              </group>
            )}

            {cfg.accessory === 'fedora' && (
              <group position={[0, 0.19, 0.01]} rotation={[-0.08, 0, 0]}>
                {/* Brim topi fedora */}
                <mesh castShadow={castShadow}>
                  <cylinderGeometry args={[0.36, 0.38, 0.028, 24]} />
                  <meshStandardMaterial color="#3E3228" roughness={0.7} />
                </mesh>
                {/* Mahkota topi */}
                <mesh position={[0, 0.11, 0]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.21, 0.245, 0.2, 20]} />
                  <meshStandardMaterial color="#4A3B30" roughness={0.72} />
                </mesh>
                {/* Pita emas mewah */}
                <mesh position={[0, 0.036, 0]}>
                  <cylinderGeometry args={[0.244, 0.248, 0.045, 20]} />
                  <meshStandardMaterial color="#D4AF37" metalness={0.65} roughness={0.32} />
                </mesh>
              </group>
            )}

            {cfg.accessory === 'beanie' && (
              <group position={[0, 0.13, -0.01]} rotation={[-0.1, 0, 0]}>
                <mesh castShadow={castShadow}>
                  <sphereGeometry args={[0.258, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
                  <meshStandardMaterial color={cfg.outfitColor} roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.245, 0.042, 10, 24]} />
                  <meshStandardMaterial color="#F3EDE2" roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.27, 0]} castShadow={castShadow}>
                  <sphereGeometry args={[0.062, 12, 12]} />
                  <meshStandardMaterial color="#F3EDE2" roughness={0.9} />
                </mesh>
              </group>
            )}

            {cfg.accessory === 'crown' && (
              <group position={[0, 0.245, 0]}>
                <mesh castShadow={castShadow}>
                  <cylinderGeometry args={[0.165, 0.145, 0.1, 16]} />
                  <meshStandardMaterial color="#EAB308" metalness={0.78} roughness={0.22} />
                </mesh>
                {[0, 1, 2, 3, 4].map((i) => {
                  const a = (i / 5) * Math.PI * 2;
                  return (
                    <group key={i} position={[Math.sin(a) * 0.145, 0.085, Math.cos(a) * 0.145]}>
                      <mesh castShadow={castShadow}>
                        <coneGeometry args={[0.045, 0.095, 4]} />
                        <meshStandardMaterial color="#FACC15" metalness={0.82} roughness={0.2} />
                      </mesh>
                      <mesh position={[0, 0.052, 0]}>
                        <sphereGeometry args={[0.02, 8, 8]} />
                        <meshStandardMaterial
                          color={i % 2 === 0 ? '#E11D48' : '#10B981'}
                          metalness={0.4}
                          roughness={0.2}
                        />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            )}
          </group>
        </group>
      </group>
    </group>
  );
};
