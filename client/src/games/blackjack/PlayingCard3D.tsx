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

export const CARD_WIDTH_3D = 0.22;
export const CARD_HEIGHT_3D = 0.31;
export const CARD_THICKNESS_3D = 0.007;

const edgeMaterial = new THREE.MeshStandardMaterial({
  color: '#efeae0',
  roughness: 0.55,
  metalness: 0.04,
});

interface PlayingCard3DProps {
  card: VisiblePlayingCard;
  targetPosition: [number, number, number];
  spawnPosition: [number, number, number];
  rotationY?: number;
  backTheme?: CardBackTheme;
  highlight?: boolean;
}

/**
 * Kartu remi 3D dengan tekstur prosedural tajam + animasi deal dari shoe & animasi flip halus.
 */
export const PlayingCard3D: React.FC<PlayingCard3DProps> = ({
  card,
  targetPosition,
  spawnPosition,
  rotationY = 0,
  backTheme = 'crimson',
  highlight = false,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const flipGroupRef = useRef<THREE.Group>(null);

  const hidden = isHiddenCard(card);
  const initializedRef = useRef(false);
  const flipAngleRef = useRef(hidden ? Math.PI : 0);

  const materials = useMemo(() => {
    const backTex = getPlayingCardBackTexture(backTheme);
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.36,
      metalness: 0.08,
    });

    const faceMat = hidden
      ? backMat
      : new THREE.MeshStandardMaterial({
          map: getPlayingCardFaceTexture(card.suit, card.rank),
          roughness: 0.32,
          metalness: 0.04,
          emissive: highlight ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
          emissiveIntensity: highlight ? 0.14 : 0,
        });

    // BoxGeometry material order: [+X, -X, +Y (top/face), -Y (bottom/back), +Z, -Z]
    return [edgeMaterial, edgeMaterial, faceMat, backMat, edgeMaterial, edgeMaterial];
  }, [backTheme, card, hidden, highlight]);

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
    const flipGrp = flipGroupRef.current;
    if (!grp || !flipGrp) return;

    if (!initializedRef.current) {
      grp.position.set(spawnPosition[0], spawnPosition[1], spawnPosition[2]);
      grp.rotation.y = rotationY + 0.55;
      flipAngleRef.current = hidden ? Math.PI : 0;
      flipGrp.rotation.z = flipAngleRef.current;
      flightProgressRef.current = 0;
      initializedRef.current = true;
    }

    const dt = Math.min(delta, 0.08);
    if (flightProgressRef.current < 1) {
      flightProgressRef.current = Math.min(1, flightProgressRef.current + dt * 3.2);
      const p = flightProgressRef.current;
      const ease = 1 - Math.pow(1 - p, 3);
      grp.position.x = THREE.MathUtils.lerp(spawnPosition[0], targetPosition[0], ease);
      grp.position.z = THREE.MathUtils.lerp(spawnPosition[2], targetPosition[2], ease);
      grp.position.y =
        THREE.MathUtils.lerp(spawnPosition[1], targetPosition[1], ease) +
        Math.sin(p * Math.PI) * 0.24;
      grp.rotation.y = THREE.MathUtils.lerp(rotationY + 0.55, rotationY, ease);
    } else {
      const posAlpha = 1 - Math.exp(-dt * 11.5);
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetPosition[0], posAlpha);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetPosition[1], posAlpha);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetPosition[2], posAlpha);
      grp.rotation.y = THREE.MathUtils.lerp(grp.rotation.y, rotationY, posAlpha);
    }

    // Smooth 3D flip saat hole card Dealer terbuka (PI -> 0) dengan sedikit angkatan Y
    const targetFlip = hidden ? Math.PI : 0;
    const flipAlpha = 1 - Math.exp(-dt * 10);
    flipAngleRef.current = THREE.MathUtils.lerp(flipAngleRef.current, targetFlip, flipAlpha);
    flipGrp.rotation.z = flipAngleRef.current;

    // Angkat kartu saat berada di pertengahan rotasi flip agar tidak menembus meja
    const flipLift = Math.sin(flipAngleRef.current) * 0.13;
    flipGrp.position.y = flipLift;
  });

  return (
    <group ref={groupRef}>
      <group ref={flipGroupRef}>
        <mesh castShadow receiveShadow material={materials}>
          <boxGeometry args={[CARD_WIDTH_3D, CARD_THICKNESS_3D, CARD_HEIGHT_3D]} />
        </mesh>
      </group>
    </group>
  );
};
