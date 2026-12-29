import React, { useEffect, useMemo, useRef } from 'react';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ChessColor, ChessPieceType } from '@3dgames/shared';
import { getChessPieceGeometries } from './chessPieceGeometries';

export interface ChessPiece3DProps {
  type: ChessPieceType;
  color: ChessColor;
  squareAlg?: string;
  targetPosition: [number, number, number];
  isSelected?: boolean;
  isDragging?: boolean;
  isHovered?: boolean;
  isInCheck?: boolean;
  isCaptureTarget?: boolean;
  interactive?: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerUp?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: () => void;
}

const ROOK_MERLON_ANGLES = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI * 2) / 6);
const QUEEN_PEARL_ANGLES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI * 2) / 8);

export const ChessPiece3D: React.FC<ChessPiece3DProps> = ({
  type,
  color,
  squareAlg,
  targetPosition,
  isSelected = false,
  isDragging = false,
  isHovered = false,
  isInCheck = false,
  isCaptureTarget = false,
  interactive = false,
  onPointerDown,
  onPointerUp,
  onClick,
  onPointerOver,
  onPointerOut,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const geos = useMemo(() => getChessPieceGeometries(), []);

  // Keep current animated position so pieces glide smoothly on moves & snap back cleanly after illegal drags
  const posRef = useRef(new THREE.Vector3(...targetPosition));
  const targetVecRef = useRef(new THREE.Vector3());
  const initializedRef = useRef(false);

  const pieceMaterial = useMemo(() => {
    const isWhite = color === 'w';
    return new THREE.MeshStandardMaterial({
      color: isWhite ? '#f4ebd9' : '#26232b',
      roughness: isWhite ? 0.28 : 0.26,
      metalness: isWhite ? 0.08 : 0.24,
    });
  }, [color]);

  const accentMaterial = useMemo(() => {
    const isWhite = color === 'w';
    return new THREE.MeshStandardMaterial({
      color: isWhite ? '#d6b675' : '#9c7d42',
      roughness: 0.32,
      metalness: 0.55,
    });
  }, [color]);

  useEffect(() => {
    return () => {
      pieceMaterial.dispose();
    };
  }, [pieceMaterial]);

  useEffect(() => {
    return () => {
      accentMaterial.dispose();
    };
  }, [accentMaterial]);

  // Update emissive state cleanly when selection/check/capture/hover changes
  useFrame((state, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const liftY = isDragging ? 0 : isSelected ? 0.055 : isHovered && interactive ? 0.024 : 0;
    const tx = targetPosition[0];
    const ty = targetPosition[1] + liftY;
    const tz = targetPosition[2];

    if (!initializedRef.current) {
      posRef.current.set(tx, ty, tz);
      g.position.copy(posRef.current);
      initializedRef.current = true;
    } else if (isDragging) {
      // Follow cursor responsively while dragging
      const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 32);
      targetVecRef.current.set(tx, ty, tz);
      posRef.current.lerp(targetVecRef.current, alpha);
      g.position.copy(posRef.current);
    } else {
      const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 16);
      targetVecRef.current.set(tx, ty, tz);
      posRef.current.lerp(targetVecRef.current, alpha);
      g.position.copy(posRef.current);
    }

    if (isCaptureTarget) {
      const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6);
      pieceMaterial.emissive.set(isHovered ? '#f97316' : '#ef4444');
      pieceMaterial.emissiveIntensity = isHovered ? 0.45 : 0.18 + pulse * 0.18;
    } else if (isInCheck) {
      pieceMaterial.emissive.set('#dc2626');
      pieceMaterial.emissiveIntensity = 0.38;
    } else if (isDragging || isSelected) {
      pieceMaterial.emissive.set('#f59e0b');
      pieceMaterial.emissiveIntensity = isDragging ? 0.34 : 0.24;
    } else if (isHovered && interactive) {
      pieceMaterial.emissive.set('#34d399');
      pieceMaterial.emissiveIntensity = 0.14;
    } else {
      pieceMaterial.emissive.set('#000000');
      pieceMaterial.emissiveIntensity = 0;
    }
  });

  // Knights face toward opponent: White faces -Z (rotY = 0), Black faces +Z (rotY = Math.PI)
  const facingRotY = color === 'w' ? 0 : Math.PI;

  return (
    <group
      ref={groupRef}
      userData={{ chessSquare: squareAlg, isChessPiece: true }}
      rotation={[0, facingRotY, 0]}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onClick={onClick}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
    >
      {/* Subtle dark green felt pad under base */}
      <mesh geometry={geos.feltBase} position={[0, 0.0025, 0]} receiveShadow>
        <meshStandardMaterial color="#0f4732" roughness={0.95} />
      </mesh>

      {type === 'p' && (
        <>
          <mesh geometry={geos.pawnBody} material={pieceMaterial} castShadow receiveShadow />
          <mesh
            geometry={geos.pawnHead}
            material={pieceMaterial}
            position={[0, 0.194, 0]}
            castShadow
            receiveShadow
          />
        </>
      )}

      {type === 'r' && (
        <>
          <mesh geometry={geos.rookBody} material={pieceMaterial} castShadow receiveShadow />
          {ROOK_MERLON_ANGLES.map((angle, i) => (
            <mesh
              key={i}
              geometry={geos.rookMerlon}
              material={pieceMaterial}
              position={[Math.cos(angle) * 0.06, 0.258, Math.sin(angle) * 0.06]}
              rotation={[0, -angle, 0]}
              castShadow
              receiveShadow
            />
          ))}
        </>
      )}

      {type === 'n' && (
        <>
          <mesh geometry={geos.knightBase} material={pieceMaterial} castShadow receiveShadow />
          <mesh
            geometry={geos.knightHead}
            material={pieceMaterial}
            position={[0, 0.075, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={geos.knightEar}
            material={pieceMaterial}
            position={[-0.018, 0.282, 0.012]}
            rotation={[-0.18, 0, 0.14]}
            castShadow
          />
          <mesh
            geometry={geos.knightEar}
            material={pieceMaterial}
            position={[0.018, 0.282, 0.012]}
            rotation={[-0.18, 0, -0.14]}
            castShadow
          />
        </>
      )}

      {type === 'b' && (
        <>
          <mesh geometry={geos.bishopBody} material={pieceMaterial} castShadow receiveShadow />
          <mesh
            geometry={geos.bishopMitre}
            material={pieceMaterial}
            position={[0, 0.252, 0]}
            castShadow
            receiveShadow
          />
          {/* Decorative brass collar ring */}
          <mesh position={[0, 0.182, 0]} rotation={[Math.PI / 2, 0, 0]} material={accentMaterial}>
            <torusGeometry args={[0.049, 0.005, 8, 20]} />
          </mesh>
          <mesh
            geometry={geos.bishopFinial}
            material={accentMaterial}
            position={[0, 0.324, 0]}
            castShadow
          />
        </>
      )}

      {type === 'q' && (
        <>
          <mesh geometry={geos.queenBody} material={pieceMaterial} castShadow receiveShadow />
          {QUEEN_PEARL_ANGLES.map((angle, i) => (
            <mesh
              key={i}
              geometry={geos.queenCrownPearl}
              material={accentMaterial}
              position={[Math.cos(angle) * 0.066, 0.322, Math.sin(angle) * 0.066]}
              castShadow
            />
          ))}
          <mesh
            geometry={geos.queenOrb}
            material={accentMaterial}
            position={[0, 0.335, 0]}
            castShadow
          />
        </>
      )}

      {type === 'k' && (
        <>
          <mesh geometry={geos.kingBody} material={pieceMaterial} castShadow receiveShadow />
          {/* Regal brass collar */}
          <mesh position={[0, 0.244, 0]} rotation={[Math.PI / 2, 0, 0]} material={accentMaterial}>
            <torusGeometry args={[0.064, 0.006, 8, 22]} />
          </mesh>
          {/* Iconic 3D Cross finial */}
          <mesh
            geometry={geos.kingCrossV}
            material={accentMaterial}
            position={[0, 0.398, 0]}
            castShadow
          />
          <mesh
            geometry={geos.kingCrossH}
            material={accentMaterial}
            position={[0, 0.408, 0]}
            castShadow
          />
        </>
      )}
    </group>
  );
};
