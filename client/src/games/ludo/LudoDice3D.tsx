import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const DICE_SIZE = 0.2;

/**
 * Rotasi Euler [x, y, z] agar wajah angka `1..6` menghadap tepat ke atas (+Y):
 * Material array BoxGeometry: [0:+X=3, 1:-X=4, 2:+Y=1, 3:-Y=6, 4:+Z=2, 5:-Z=5]
 */
const DICE_FACE_ROTATIONS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  2: [-Math.PI / 2, 0, 0],
  3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2],
  5: [Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
};

function createDiceFaceTexture(value: number): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  // Wajah dadu putih gading cerah dengan sudut border halus
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = '#DFD2BC';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, S - 14, S - 14);

  const lo = S * 0.27;
  const mid = S * 0.5;
  const hi = S * 0.73;

  const pipPositions: Record<number, Array<[number, number]>> = {
    1: [[mid, mid]],
    2: [
      [lo, lo],
      [hi, hi],
    ],
    3: [
      [lo, lo],
      [mid, mid],
      [hi, hi],
    ],
    4: [
      [lo, lo],
      [hi, lo],
      [lo, hi],
      [hi, hi],
    ],
    5: [
      [lo, lo],
      [hi, lo],
      [mid, mid],
      [lo, hi],
      [hi, hi],
    ],
    6: [
      [lo, lo],
      [hi, lo],
      [lo, mid],
      [hi, mid],
      [lo, hi],
      [hi, hi],
    ],
  };

  const pips = pipPositions[value] ?? pipPositions[1];
  const radius = value === 1 ? 30 : 22;

  for (const [px, py] of pips) {
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = value === 1 || value === 6 ? '#DC2626' : '#1E293B';
    ctx.fill();

    // Kilau kecil di tepi pip agar terlihat 3D cekung
    ctx.beginPath();
    ctx.arc(px - radius * 0.28, py - radius * 0.28, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface LudoDice3DProps {
  /** Posisi dasar nampan dadu [x, y, z] di atas meja */
  position: [number, number, number];
  /** Angka dadu hasil server (1..6) */
  value: number;
  /** Bertambah setiap kali lemparan dadu baru terjadi -> memicu animasi lempar & pantulan */
  rollSeq: number;
  /** True jika pemain lokal boleh klik dadu 3D ini untuk melempar */
  canRoll: boolean;
  /** Warna aksen pemilik giliran saat ini */
  accentColor: string;
  onRoll: () => void;
}

export const LudoDice3D: React.FC<LudoDice3DProps> = ({
  position,
  value,
  rollSeq,
  canRoll,
  accentColor,
  onRoll,
}) => {
  const cubeRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const animRef = useRef({
    active: false,
    elapsed: 0,
    duration: 0.56,
    lastSeq: rollSeq,
    startRot: new THREE.Euler(0, 0, 0),
    spinTurns: [2, 2, 1] as [number, number, number],
  });

  // 6 material untuk 6 sisi dadu: [+X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5]
  const materials = useMemo(() => {
    const faceOrder = [3, 4, 1, 6, 2, 5];
    return faceOrder.map((num) => {
      const map = createDiceFaceTexture(num);
      return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.28,
        metalness: 0.04,
      });
    });
  }, []);

  useEffect(() => {
    return () => {
      materials.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    };
  }, [materials]);

  // Trigger animasi putar & pantul setiap kali rollSeq berubah
  useEffect(() => {
    if (rollSeq <= 0 || rollSeq === animRef.current.lastSeq) return;
    animRef.current.lastSeq = rollSeq;
    animRef.current.active = true;
    animRef.current.elapsed = 0;
    if (cubeRef.current) {
      animRef.current.startRot.copy(cubeRef.current.rotation);
    }
    // Jumlah putaran penuh acak agar setiap lemparan terasa hidup & alami
    animRef.current.spinTurns = [
      2 + (rollSeq % 2),
      1 + ((rollSeq + 1) % 3),
      1 + (rollSeq % 2),
    ];
  }, [rollSeq]);

  useFrame((state, delta) => {
    const cube = cubeRef.current;
    if (!cube) return;

    const dt = Math.min(delta, 0.05);
    const targetFace = DICE_FACE_ROTATIONS[value] ?? DICE_FACE_ROTATIONS[1];
    const restY = DICE_SIZE / 2 + 0.008;

    if (animRef.current.active) {
      animRef.current.elapsed += dt;
      const t = Math.min(1, animRef.current.elapsed / animRef.current.duration);
      const easeOut = 1 - Math.pow(1 - t, 3);

      // 3 pantulan melambat (bounce parabola bertahap)
      let bounceY = 0;
      if (t < 0.58) {
        const u = t / 0.58;
        bounceY = Math.sin(u * Math.PI) * 0.44;
      } else if (t < 0.84) {
        const u = (t - 0.58) / 0.26;
        bounceY = Math.sin(u * Math.PI) * 0.14;
      } else {
        const u = (t - 0.84) / 0.16;
        bounceY = Math.sin(u * Math.PI) * 0.045;
      }

      // Sedikit geser horizontal saat melompat lalu kembali presisi ke tengah nampan
      const wobble = Math.sin(t * Math.PI * 2) * (1 - t) * 0.06;
      cube.position.set(wobble, restY + bounceY, -wobble * 0.65);

      const [tx, ty, tz] = animRef.current.spinTurns;
      cube.rotation.set(
        THREE.MathUtils.lerp(
          animRef.current.startRot.x,
          targetFace[0] + Math.PI * 2 * tx,
          easeOut
        ),
        THREE.MathUtils.lerp(
          animRef.current.startRot.y,
          targetFace[1] + Math.PI * 2 * ty,
          easeOut
        ),
        THREE.MathUtils.lerp(
          animRef.current.startRot.z,
          targetFace[2] + Math.PI * 2 * tz,
          easeOut
        )
      );

      if (t >= 1) {
        animRef.current.active = false;
        cube.position.set(0, restY, 0);
        cube.rotation.set(targetFace[0], targetFace[1], targetFace[2]);
      }
    } else {
      // Idle: sedikit melayang ramah bila giliran pemain lokal untuk melempar
      const bob = canRoll
        ? (hovered ? 0.055 : 0.03) + Math.sin(state.clock.elapsedTime * 5.2) * 0.014
        : 0;
      cube.position.y = THREE.MathUtils.lerp(cube.position.y, restY + bob, 0.18);
      cube.position.x = THREE.MathUtils.lerp(cube.position.x, 0, 0.2);
      cube.position.z = THREE.MathUtils.lerp(cube.position.z, 0, 0.2);

      // Pastikan wajah akhir tepat pada angka dadu
      cube.rotation.set(
        targetFace[0],
        canRoll && hovered ? targetFace[1] + Math.sin(state.clock.elapsedTime * 3) * 0.14 : targetFace[1],
        targetFace[2]
      );
    }

    if (ringRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 5.8);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = canRoll ? 0.55 + pulse * 0.42 : 0.2;
      const sc = canRoll ? 0.96 + pulse * 0.1 : 1;
      ringRef.current.scale.set(sc, sc, 1);
    }
  });

  return (
    <group
      position={position}
      onClick={(e) => {
        if (!canRoll || e.button !== 0) return;
        e.stopPropagation();
        onRoll();
      }}
      onPointerOver={(e) => {
        if (!canRoll) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Alas nampan dadu kayu hangat dengan felt krem */}
      <mesh position={[0, 0.004, 0]} receiveShadow>
        <cylinderGeometry args={[0.21, 0.23, 0.012, 24]} />
        <meshStandardMaterial color="#8B5E34" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.011, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.18, 24]} />
        <meshStandardMaterial color="#F7EFE0" roughness={0.85} />
      </mesh>

      {/* Cincin sorot menyala saat giliran melempar */}
      <mesh ref={ringRef} position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.205, 28]} />
        <meshBasicMaterial
          color={canRoll ? '#FACC15' : accentColor}
          transparent
          opacity={canRoll ? 0.85 : 0.25}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {/* Kubus Dadu 3D 6-sisi */}
      <mesh
        ref={cubeRef}
        position={[0, DICE_SIZE / 2 + 0.008, 0]}
        material={materials}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[DICE_SIZE, DICE_SIZE, DICE_SIZE]} />
      </mesh>

      {/* Hitbox transparan ekstra lega agar mudah diklik/tap di HP */}
      {canRoll && (
        <mesh position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.28, 0.28, 0.32, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
};
