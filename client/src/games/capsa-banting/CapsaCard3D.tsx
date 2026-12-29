import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayingCard } from '@3dgames/shared';
import {
  CardBackTheme,
  getPlayingCardBackTexture,
  getPlayingCardFaceTexture,
} from '../../core/assets/playingCards';

export const HAND_CARD_W = 0.255;
export const HAND_CARD_H = 0.36;
export const HAND_CARD_T = 0.008;

export const TABLE_CARD_W = 0.22;
export const TABLE_CARD_H = 0.31;
export const TABLE_CARD_T = 0.007;

const edgeMat = new THREE.MeshStandardMaterial({
  color: '#f2ece0',
  roughness: 0.5,
  metalness: 0.05,
});

const selectedEdgeMat = new THREE.MeshStandardMaterial({
  color: '#fbbf24',
  emissive: '#f59e0b',
  emissiveIntensity: 0.55,
  roughness: 0.3,
});

interface CapsaHandCard3DProps {
  card: PlayingCard;
  basePosition: [number, number, number];
  baseRotation: [number, number, number];
  isSelected: boolean;
  isDragging: boolean;
  dragPosition?: [number, number, number];
  isOverDropZone?: boolean;
  isHighlightHint?: boolean;
  interactive: boolean;
  touchEnlarged?: boolean;
  backTheme?: CardBackTheme;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}

/**
 * Kartu 3D di tangan pemain lokal (besar, terbaca jelas, mendukung hover, angkat seleksi, dan drag-and-drop).
 * Pada mode FPV Mobile/Tablet, hit-box diperbesar agar 13 kartu mudah dipilih tanpa salah tekan.
 */
export const CapsaHandCard3D: React.FC<CapsaHandCard3DProps> = ({
  card,
  basePosition,
  baseRotation,
  isSelected,
  isDragging,
  dragPosition,
  isOverDropZone = false,
  isHighlightHint = false,
  interactive,
  touchEnlarged = false,
  backTheme = 'navy',
  onPointerDown,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const materials = useMemo(() => {
    const faceTex = getPlayingCardFaceTexture(card.suit, card.rank);
    const backTex = getPlayingCardBackTexture(backTheme);

    const emissiveHex = isDragging
      ? isOverDropZone
        ? '#10b981'
        : '#f59e0b'
      : isSelected
      ? '#f59e0b'
      : isHighlightHint
      ? '#38bdf8'
      : '#000000';

    const emissiveIntensity = isDragging
      ? 0.22
      : isSelected
      ? 0.14
      : isHighlightHint
      ? 0.12
      : 0;

    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.28,
      metalness: 0.04,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity,
    });

    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.36,
      metalness: 0.08,
    });

    const side = isSelected || isDragging ? selectedEdgeMat : edgeMat;
    // BoxGeometry material order: [+X, -X, +Y (face), -Y (back), +Z, -Z]
    return [side, side, faceMat, backMat, side, side];
  }, [backTheme, card.rank, card.suit, isDragging, isHighlightHint, isOverDropZone, isSelected]);

  useEffect(() => {
    const faceMat = materials[2];
    const backMat = materials[3];
    return () => {
      faceMat.dispose();
      backMat.dispose();
    };
  }, [materials]);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.08);
    const lerpSpeed = isDragging ? 24 : 15;
    const alpha = 1 - Math.exp(-dt * lerpSpeed);

    let tx = basePosition[0];
    let ty = basePosition[1];
    let tz = basePosition[2];
    let rx = baseRotation[0];
    let ry = baseRotation[1];
    let rz = baseRotation[2];
    const baseScale = touchEnlarged ? 1.08 : 1;
    let scale = baseScale;

    if (isDragging && dragPosition) {
      tx = dragPosition[0];
      ty = dragPosition[1];
      tz = dragPosition[2];
      // Miringkan kartu lebih datar menghadap meja saat diseret
      rx = isOverDropZone ? 0.16 : 0.42;
      ry = 0;
      rz = 0;
      scale = isOverDropZone ? 1.04 : 1.08;
    } else {
      if (isSelected) {
        ty += touchEnlarged ? 0.13 : 0.115;
        tz += 0.032;
        scale = baseScale * 1.04;
      } else if (hovered && interactive) {
        ty += 0.045;
        tz += 0.014;
      }
    }

    grp.position.x = THREE.MathUtils.lerp(grp.position.x, tx, alpha);
    grp.position.y = THREE.MathUtils.lerp(grp.position.y, ty, alpha);
    grp.position.z = THREE.MathUtils.lerp(grp.position.z, tz, alpha);

    grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, rx, alpha);
    grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, ry, alpha);
    grp.rotation.z = THREE.MathUtils.lerp(grp.rotation.z, rz, alpha);

    const nextScale = THREE.MathUtils.lerp(grp.scale.x, scale, alpha);
    grp.scale.setScalar(nextScale);
  });

  return (
    <group
      ref={groupRef}
      position={basePosition}
      rotation={baseRotation}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        onPointerDown(e);
      }}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        setHovered(true);
        if (!isDragging) document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!isDragging) document.body.style.cursor = 'auto';
      }}
    >
      <mesh castShadow receiveShadow material={materials}>
        <boxGeometry args={[HAND_CARD_W, HAND_CARD_T, HAND_CARD_H]} />
      </mesh>
      {/* Hit-box sentuh ekstra di mode FPV mobile (lebih tinggi & tebal agar jempol akurat memilih 1 dari 13 kartu) */}
      {touchEnlarged && interactive && (
        <mesh position={[0, 0.008, -0.025]}>
          <boxGeometry args={[HAND_CARD_W * 1.02, 0.036, HAND_CARD_H * 1.18]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
    </group>
  );
};

interface CapsaSlamCard3DProps {
  card: PlayingCard;
  spawnPosition: [number, number, number];
  targetPosition: [number, number, number];
  targetRotationY: number;
  isLatest: boolean;
  isBomb?: boolean;
  backTheme?: CardBackTheme;
}

/**
 * Kartu 3D yang terbanting ("slam") ke tengah meja dengan efek benturan & scale punch.
 */
export const CapsaSlamCard3D: React.FC<CapsaSlamCard3DProps> = ({
  card,
  spawnPosition,
  targetPosition,
  targetRotationY,
  isLatest,
  isBomb = false,
  backTheme = 'navy',
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const progressRef = useRef(0);
  const initializedRef = useRef(false);

  const materials = useMemo(() => {
    const faceTex = getPlayingCardFaceTexture(card.suit, card.rank);
    const backTex = getPlayingCardBackTexture(backTheme);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      color: isLatest ? '#ffffff' : '#b8c0c8',
      roughness: 0.3,
      metalness: 0.05,
      emissive: isLatest && isBomb ? new THREE.Color('#f43f5e') : new THREE.Color('#000000'),
      emissiveIntensity: isLatest && isBomb ? 0.22 : 0,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.36,
      metalness: 0.08,
    });
    const side = isLatest && isBomb ? selectedEdgeMat : edgeMat;
    return [side, side, faceMat, backMat, side, side];
  }, [backTheme, card.rank, card.suit, isBomb, isLatest]);

  useEffect(() => {
    const faceMat = materials[2];
    const backMat = materials[3];
    return () => {
      faceMat.dispose();
      backMat.dispose();
    };
  }, [materials]);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    if (!initializedRef.current) {
      grp.position.set(spawnPosition[0], spawnPosition[1], spawnPosition[2]);
      grp.rotation.set(-0.35, targetRotationY + 0.35, 0);
      grp.scale.setScalar(1.18);
      initializedRef.current = true;
    }

    const dt = Math.min(delta, 0.08);
    if (progressRef.current < 1) {
      // Kurva cepat untuk efek "banting" (slam) ~0.24 detik
      progressRef.current = Math.min(1, progressRef.current + dt * 4.4);
      const t = progressRef.current;
      // Cubic ease-in-out yang agresif di akhir (slam impact)
      const ease = t < 0.7 ? Math.pow(t / 0.7, 1.55) : 1;

      grp.position.x = THREE.MathUtils.lerp(spawnPosition[0], targetPosition[0], ease);
      grp.position.z = THREE.MathUtils.lerp(spawnPosition[2], targetPosition[2], ease);

      // Lintasan melambung singkat lalu menghantam meja + pantulan kecil di 0.7..1.0
      let y = THREE.MathUtils.lerp(spawnPosition[1], targetPosition[1], ease);
      if (t < 0.7) {
        y += Math.sin((t / 0.7) * Math.PI) * 0.22;
      } else {
        const bouncePhase = (t - 0.7) / 0.3;
        y += Math.sin(bouncePhase * Math.PI) * 0.028;
      }
      grp.position.y = y;

      grp.rotation.x = THREE.MathUtils.lerp(-0.35, 0, ease);
      grp.rotation.y = THREE.MathUtils.lerp(targetRotationY + 0.35, targetRotationY, ease);

      // Efek impact punch scale
      const punch = t >= 0.7 ? 1 + Math.sin(((t - 0.7) / 0.3) * Math.PI) * (isBomb ? 0.14 : 0.06) : THREE.MathUtils.lerp(1.18, 1.0, ease);
      grp.scale.setScalar(punch);
    } else {
      const alpha = 1 - Math.exp(-dt * 10);
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetPosition[0], alpha);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetPosition[1], alpha);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetPosition[2], alpha);
      grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, targetRotationY, alpha);
      grp.rotation.x = THREE.MathUtils.lerp(grp.rotation.x, 0, alpha);
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, alpha));
    }
  });

  return (
    <group ref={groupRef}>
      <mesh castShadow receiveShadow material={materials}>
        <boxGeometry args={[TABLE_CARD_W, TABLE_CARD_T, TABLE_CARD_H]} />
      </mesh>
    </group>
  );
};

interface OpponentCardBackProps {
  position: [number, number, number];
  rotation: [number, number, number];
  backTheme?: CardBackTheme;
}

/**
 * Kartu tertutup (face-down) yang berdiri di depan lawan untuk memperlihatkan jumlah kartu secara visual.
 */
export const OpponentCardBack3D: React.FC<OpponentCardBackProps> = ({
  position,
  rotation,
  backTheme = 'navy',
}) => {
  const materials = useMemo(() => {
    const backTex = getPlayingCardBackTexture(backTheme);
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.4,
      metalness: 0.08,
    });
    return [edgeMat, edgeMat, backMat, backMat, edgeMat, edgeMat];
  }, [backTheme]);

  useEffect(() => {
    const backMat = materials[2];
    return () => {
      backMat.dispose();
    };
  }, [materials]);

  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow material={materials}>
      <boxGeometry args={[0.145, 0.006, 0.21]} />
    </mesh>
  );
};
