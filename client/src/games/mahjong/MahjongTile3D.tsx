import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  isDragging?: boolean;
  dragPosition?: [number, number, number] | null;
  dragOverDropZone?: boolean;
  scale?: number;
  onClick?: () => void;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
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
  isDragging = false,
  dragPosition = null,
  dragOverDropZone = false,
  scale = 1,
  onClick,
  onPointerDown,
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

    const emissiveColor = isDragging
      ? dragOverDropZone
        ? new THREE.Color('#10b981')
        : new THREE.Color('#f59e0b')
      : highlighted
      ? new THREE.Color('#f59e0b')
      : new THREE.Color('#000000');

    const emissiveIntensity = isDragging
      ? dragOverDropZone
        ? 0.48
        : 0.26
      : highlighted
      ? 0.28
      : 0;

    const frontMat =
      !faceDown && code
        ? new THREE.MeshStandardMaterial({
            map: getTileFrontTexture(code),
            roughness: 0.36,
            metalness: 0.02,
            emissive: emissiveColor,
            emissiveIntensity,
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
  }, [code, faceDown, highlighted, isDragging, dragOverDropZone]);

  useEffect(() => {
    const frontMat = materials[4];
    const backMat = materials[5];
    return () => {
      backMat.dispose();
      if (frontMat !== backMat) {
        frontMat.dispose();
      }
    };
  }, [materials]);

  const baseRotX = flat ? rotation[0] - Math.PI / 2 : rotation[0];
  const baseRotY = rotation[1];
  const baseRotZ = rotation[2];

  useFrame((_state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const speed = isDragging ? 24 : 15;
    const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * speed);

    if (isDragging && dragPosition) {
      mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, dragPosition[0], alpha);
      mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, dragPosition[1], alpha);
      mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, dragPosition[2], alpha);

      // Miringkan ubin seperti sedang diangkat dan diarahkan ke tengah meja
      const targetDragRotX = dragOverDropZone ? -Math.PI / 2.25 : -Math.PI / 3.4;
      mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, targetDragRotX, alpha);
      mesh.rotation.y = THREE.MathUtils.lerp(mesh.rotation.y, 0, alpha);
      mesh.rotation.z = THREE.MathUtils.lerp(mesh.rotation.z, 0, alpha);

      const targetScale = scale * (dragOverDropZone ? 1.09 : 1.05);
      mesh.scale.setScalar(THREE.MathUtils.lerp(mesh.scale.x, targetScale, alpha));
      return;
    }

    const lift = selected ? 0.095 : interactive && hovered ? 0.045 : 0;
    mesh.position.x = THREE.MathUtils.lerp(mesh.position.x, position[0], alpha);
    mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, position[1] + lift, alpha);
    mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, position[2], alpha);

    mesh.rotation.x = THREE.MathUtils.lerp(mesh.rotation.x, baseRotX, alpha);
    mesh.rotation.y = THREE.MathUtils.lerp(mesh.rotation.y, baseRotY, alpha);
    mesh.rotation.z = THREE.MathUtils.lerp(mesh.rotation.z, baseRotZ, alpha);
    mesh.scale.setScalar(THREE.MathUtils.lerp(mesh.scale.x, scale, alpha));
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || !onClick) return;
    e.stopPropagation();
    onClick();
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive || !onPointerDown) return;
    e.stopPropagation();
    onPointerDown(e);
  };

  return (
    <mesh
      ref={meshRef}
      geometry={sharedGeometry}
      material={materials}
      position={position}
      rotation={[baseRotX, baseRotY, baseRotZ]}
      scale={scale}
      castShadow
      receiveShadow
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = isDragging ? 'grabbing' : 'grab';
      }}
      onPointerOut={() => {
        if (!interactive) return;
        setHovered(false);
        if (!isDragging) {
          document.body.style.cursor = 'auto';
        }
      }}
    />
  );
};
