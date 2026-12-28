import React, { useMemo, useRef, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { TileCode } from '@3dgames/shared';
import { getTileBackTexture, getTileFrontTexture } from './tileTextures';

export const TILE_WIDTH = 0.145;
export const TILE_HEIGHT = 0.2;
export const TILE_DEPTH = 0.088;

const sharedGeometry = new THREE.BoxGeometry(TILE_WIDTH, TILE_HEIGHT, TILE_DEPTH);

const ivorySideMaterial = new THREE.MeshStandardMaterial({
  color: '#efe7d4',
  roughness: 0.42,
  metalness: 0.02,
});

interface MahjongTile3DProps {
  code?: TileCode;
  position: [number, number, number];
  rotation?: [number, number, number];
  faceDown?: boolean;
  flat?: boolean;
  interactive?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  scale?: number;
  onClick?: () => void;
}

export const MahjongTile3D: React.FC<MahjongTile3DProps> = ({
  code,
  position,
  rotation = [0, 0, 0],
  faceDown = false,
  flat = false,
  interactive = false,
  selected = false,
  highlighted = false,
  scale = 1,
  onClick,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const materials = useMemo(() => {
    const backTex = getTileBackTexture();
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.35,
      metalness: 0.05,
    });

    const frontMat =
      !faceDown && code
        ? new THREE.MeshStandardMaterial({
            map: getTileFrontTexture(code),
            roughness: 0.36,
            metalness: 0.02,
            emissive: highlighted ? new THREE.Color('#f59e0b') : new THREE.Color('#000000'),
            emissiveIntensity: highlighted ? 0.28 : 0,
          })
        : backMat;

    // BoxGeometry material order: +X, -X, +Y, -Y, +Z (depan), -Z (belakang)
    return [
      ivorySideMaterial,
      ivorySideMaterial,
      ivorySideMaterial,
      ivorySideMaterial,
      frontMat,
      backMat,
    ];
  }, [code, faceDown, highlighted]);

  const baseY = position[1];

  useFrame((_state, delta) => {
    if (!meshRef.current) return;
    const lift = selected ? 0.09 : interactive && hovered ? 0.045 : 0;
    meshRef.current.position.y = THREE.MathUtils.lerp(
      meshRef.current.position.y,
      baseY + lift,
      Math.min(1, delta * 14)
    );
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || !onClick) return;
    e.stopPropagation();
    onClick();
  };

  const finalRotation: [number, number, number] = flat
    ? [rotation[0] - Math.PI / 2, rotation[1], rotation[2]]
    : rotation;

  return (
    <mesh
      ref={meshRef}
      geometry={sharedGeometry}
      material={materials}
      position={position}
      rotation={finalRotation}
      scale={scale}
      castShadow
      receiveShadow
      onClick={handleClick}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        if (!interactive) return;
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    />
  );
};
