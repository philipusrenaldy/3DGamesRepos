import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { VisiblePlayingCard } from '@3dgames/shared';
import { isHiddenCard } from '@3dgames/shared';
import {
  CardBackTheme,
  getPlayingCardBackTexture,
  getPlayingCardFaceTexture,
} from '../../core/assets/playingCards';

export const POKER_CARD_W = 0.22;
export const POKER_CARD_H = 0.31;
export const POKER_CARD_THICKNESS = 0.007;

const edgeMaterial = new THREE.MeshStandardMaterial({
  color: '#f2ece1',
  roughness: 0.55,
  metalness: 0.04,
});

export interface PokerCard3DProps {
  card: VisiblePlayingCard;
  targetPosition: [number, number, number];
  spawnPosition: [number, number, number];
  rotationY?: number;
  tiltX?: number;
  rotationZ?: number;
  scale?: number;
  backTheme?: CardBackTheme;
  highlight?: boolean;
  dimmed?: boolean;
  /** Memulai animasi flip dari tertutup (PI) lalu berputar terbuka (0) saat muncul */
  flipOnAppear?: boolean;
  flipDelaySec?: number;
}

/**
 * Kartu remi 3D Poker yang memakai ulang `core/assets/playingCards.ts`.
 * Mendukung animasi deal halus, animasi flip bertahap untuk Flop/Turn/River & Showdown,
 * serta mode besar & miring untuk 2 kartu hole pemain lokal di FPV.
 */
export const PokerCard3D: React.FC<PokerCard3DProps> = ({
  card,
  targetPosition,
  spawnPosition,
  rotationY = 0,
  tiltX = 0,
  rotationZ = 0,
  scale = 1,
  backTheme = 'navy',
  highlight = false,
  dimmed = false,
  flipOnAppear = false,
  flipDelaySec = 0,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const tiltGroupRef = useRef<THREE.Group>(null);
  const flipGroupRef = useRef<THREE.Group>(null);

  const hidden = isHiddenCard(card);
  const initializedRef = useRef(false);
  const elapsedRef = useRef(0);
  const flipAngleRef = useRef(hidden || flipOnAppear ? Math.PI : 0);

  const materials = useMemo(() => {
    const backTex = getPlayingCardBackTexture(backTheme);
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.36,
      metalness: 0.08,
      color: dimmed ? '#94a3b8' : '#ffffff',
    });

    const faceMat = hidden
      ? backMat
      : new THREE.MeshStandardMaterial({
          map: getPlayingCardFaceTexture(card.suit, card.rank),
          roughness: 0.3,
          metalness: 0.05,
          color: dimmed ? '#9ca3af' : '#ffffff',
          emissive: highlight ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
          emissiveIntensity: highlight ? 0.24 : 0,
        });

    // BoxGeometry material order: [+X, -X, +Y (face), -Y (back), +Z, -Z]
    return [edgeMaterial, edgeMaterial, faceMat, backMat, edgeMaterial, edgeMaterial];
  }, [backTheme, card, hidden, highlight, dimmed]);

  useEffect(() => {
    const faceMat = materials[2];
    const backMat = materials[3];
    return () => {
      backMat.dispose();
      if (faceMat !== backMat) {
        faceMat.dispose();
      }
    };
  }, [materials]);

  const flightProgressRef = useRef(0);

  useFrame((_state, delta) => {
    const grp = groupRef.current;
    const tiltGrp = tiltGroupRef.current;
    const flipGrp = flipGroupRef.current;
    if (!grp || !tiltGrp || !flipGrp) return;

    const dt = Math.min(delta, 0.08);
    elapsedRef.current += dt;

    if (!initializedRef.current) {
      grp.position.set(spawnPosition[0], spawnPosition[1], spawnPosition[2]);
      grp.rotation.set(0, rotationY + 0.35, 0);
      tiltGrp.rotation.set(tiltX, 0, rotationZ);
      flipAngleRef.current = hidden || flipOnAppear ? Math.PI : 0;
      flipGrp.rotation.z = flipAngleRef.current;
      flightProgressRef.current = 0;
      initializedRef.current = true;
    }

    const posAlpha = 1 - Math.exp(-dt * 11.5);
    if (flightProgressRef.current < 1) {
      flightProgressRef.current = Math.min(1, flightProgressRef.current + dt * 3.1);
      const p = flightProgressRef.current;
      const ease = 1 - Math.pow(1 - p, 3);
      grp.position.x = THREE.MathUtils.lerp(spawnPosition[0], targetPosition[0], ease);
      grp.position.z = THREE.MathUtils.lerp(spawnPosition[2], targetPosition[2], ease);
      grp.position.y =
        THREE.MathUtils.lerp(spawnPosition[1], targetPosition[1], ease) +
        Math.sin(p * Math.PI) * 0.24;
      grp.rotation.y = THREE.MathUtils.lerp(rotationY + 0.35, rotationY, ease);
    } else {
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetPosition[0], posAlpha);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetPosition[1], posAlpha);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetPosition[2], posAlpha);
      grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, rotationY, posAlpha);
    }

    tiltGrp.rotation.x = THREE.MathUtils.lerp(tiltGrp.rotation.x, tiltX, posAlpha);
    tiltGrp.rotation.z = THREE.MathUtils.lerp(tiltGrp.rotation.z, rotationZ, posAlpha);

    const shouldStayFlippedClosed =
      hidden || (flipOnAppear && elapsedRef.current < flipDelaySec);
    const targetFlip = shouldStayFlippedClosed ? Math.PI : 0;
    const flipAlpha = 1 - Math.exp(-dt * 9.5);
    flipAngleRef.current = THREE.MathUtils.lerp(flipAngleRef.current, targetFlip, flipAlpha);
    flipGrp.rotation.z = flipAngleRef.current;

    // Angkat kartu saat pertengahan flip agar tidak pernah menembus meja felt
    flipGrp.position.y = Math.sin(flipAngleRef.current) * 0.14;
  });

  return (
    <group ref={groupRef} scale={scale}>
      <group ref={tiltGroupRef}>
        <group ref={flipGroupRef}>
          <mesh castShadow receiveShadow material={materials}>
            <boxGeometry args={[POKER_CARD_W, POKER_CARD_THICKNESS, POKER_CARD_H]} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
