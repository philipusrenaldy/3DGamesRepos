import React, { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SeatIndex } from '@3dgames/shared';

interface CameraRigProps {
  activeTablePosition: [number, number, number] | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
}

// Arah kursi di meja: 0 (+Z), 1 (+X), 2 (-Z), 3 (-X) — counter-clockwise dari atas
const SEAT_CAMERA_ANGLES: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

export const CameraRig: React.FC<CameraRigProps> = ({
  activeTablePosition,
  viewerSeat,
  isSpectator,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const isTransitioningRef = useRef(true);

  const desiredPos = useMemo(() => new THREE.Vector3(0, 7.6, 10.6), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 0.7, 0), []);

  useEffect(() => {
    isTransitioningRef.current = true;

    if (!activeTablePosition) {
      // Overview 3D Hall (melihat kedua meja)
      desiredPos.set(0, 7.4, 10.2);
      desiredTarget.set(0, 0.75, 0);
      return;
    }

    const [tx, ty, tz] = activeTablePosition;

    if (viewerSeat !== null) {
      // POV kursi pemain (melihat rak ubin & tengah meja)
      const angle = SEAT_CAMERA_ANGLES[viewerSeat];
      const radius = 2.65;
      desiredPos.set(tx + Math.sin(angle) * radius, ty + 2.55, tz + Math.cos(angle) * radius);
      desiredTarget.set(tx + Math.sin(angle) * 0.25, ty + 0.88, tz + Math.cos(angle) * 0.25);
    } else if (isSpectator) {
      // POV penonton (agak tinggi agar seluruh meja terlihat)
      desiredPos.set(tx, ty + 4.3, tz + 4.2);
      desiredTarget.set(tx, ty + 0.8, tz);
    }
  }, [activeTablePosition, viewerSeat, isSpectator, desiredPos, desiredTarget]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    const lerpSpeed = Math.min(1, delta * 4.2);

    if (viewerSeat !== null) {
      // Smooth glide & lock camera saat duduk agar klik ubin presisi
      camera.position.lerp(desiredPos, lerpSpeed);
      if (controls) {
        controls.target.lerp(desiredTarget, lerpSpeed);
        controls.update();
      } else {
        camera.lookAt(desiredTarget);
      }
      return;
    }

    if (isTransitioningRef.current) {
      camera.position.lerp(desiredPos, lerpSpeed);
      if (controls) {
        controls.target.lerp(desiredTarget, lerpSpeed);
        controls.update();
      }
      if (
        camera.position.distanceTo(desiredPos) < 0.04 &&
        (!controls || controls.target.distanceTo(desiredTarget) < 0.04)
      ) {
        isTransitioningRef.current = false;
      }
    }
  });

  const allowOrbit = viewerSeat === null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={allowOrbit}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={isSpectator ? 2.8 : 5.5}
      maxDistance={isSpectator ? 8.5 : 16}
      minPolarAngle={0.28}
      maxPolarAngle={Math.PI / 2.25}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
    />
  );
};
