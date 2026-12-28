import React, { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SeatIndex } from '@3dgames/shared';
import type { CameraMode } from '../usePlatformStore';

export interface CameraRigProps {
  activeTablePosition: [number, number, number] | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  disableOrbit?: boolean;
  seatCount?: number;
}

// Arah kursi di meja 4 pemain: 0 (+Z), 1 (+X), 2 (-Z), 3 (-X) — counter-clockwise dari atas
const SEAT_CAMERA_ANGLES_4: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

// Arah kursi di meja 2 pemain (Catur): 0 Putih (+Z), 1 Hitam (-Z)
const SEAT_CAMERA_ANGLES_2: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI,
  2: Math.PI,
  3: 0,
};

/**
 * Reusable 3D CameraRig untuk seluruh game di platform:
 * - Hall Overview saat belum duduk
 * - FPV (Default saat duduk): posisi mata pemain sedikit menunduk ke rak ubin & tengah meja
 * - TPV: kamera lebih tinggi di belakang kursi pemain untuk melihat meja penuh & avatar
 * - Smooth lerp pada setiap transisi FPV <-> TPV atau pergantian kursi
 * - Otomatis menonaktifkan OrbitControls sementara saat pemain melakukan Drag-and-Drop 3D
 */
export const CameraRig: React.FC<CameraRigProps> = ({
  activeTablePosition,
  viewerSeat,
  isSpectator,
  cameraMode,
  disableOrbit = false,
  seatCount = 4,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const isTransitioningRef = useRef(true);

  const desiredPos = useMemo(() => new THREE.Vector3(0, 7.4, 10.2), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 0.75, 0), []);

  useEffect(() => {
    isTransitioningRef.current = true;

    if (!activeTablePosition) {
      // Overview 3D Hall (melihat seluruh meja hall)
      desiredPos.set(0, 7.4, 10.2);
      desiredTarget.set(0, 0.75, 0);
      return;
    }

    const [tx, ty, tz] = activeTablePosition;

    if (viewerSeat !== null) {
      const isTwoPlayer = seatCount === 2;
      const angle = isTwoPlayer
        ? SEAT_CAMERA_ANGLES_2[viewerSeat]
        : SEAT_CAMERA_ANGLES_4[viewerSeat];
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);

      if (cameraMode === 'fpv') {
        if (isTwoPlayer) {
          // FPV 3D Catur: posisi mata pemain tepat menghadap warna bidak sendiri (Putih/Hitam)
          const radius = 2.18;
          const height = 2.34;
          const targetOffset = 0.02;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx + sinA * targetOffset, ty + 0.9, tz + cosA * targetOffset);
        } else {
          // First Person View (FPV) Mahjong: posisi mata pemain duduk, sedikit menunduk ke rak ubin & meja
          const radius = 2.34;
          const height = 2.04;
          const targetOffset = 0.14;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx + sinA * targetOffset, ty + 0.89, tz + cosA * targetOffset);
        }
      } else {
        // Third Person View (TPV): agak tinggi di belakang kursi pemain, melihat seluruh meja & avatar
        const radius = isTwoPlayer ? 3.55 : 3.65;
        const height = isTwoPlayer ? 3.28 : 3.35;
        desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
        desiredTarget.set(tx, ty + 0.85, tz);
      }
    } else if (isSpectator) {
      // POV penonton (agak tinggi agar seluruh meja terlihat)
      desiredPos.set(tx, ty + 4.3, tz + 4.2);
      desiredTarget.set(tx, ty + 0.8, tz);
    }
  }, [activeTablePosition, viewerSeat, isSpectator, cameraMode, seatCount, desiredPos, desiredTarget]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    if (!isTransitioningRef.current) return;

    // Framerate-independent smooth exponential lerp untuk transisi mulus FPV <-> TPV
    const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 7.2);
    camera.position.lerp(desiredPos, alpha);

    if (controls) {
      controls.target.lerp(desiredTarget, alpha);
      controls.update();
    } else {
      camera.lookAt(desiredTarget);
    }

    if (
      camera.position.distanceTo(desiredPos) < 0.015 &&
      (!controls || controls.target.distanceTo(desiredTarget) < 0.015)
    ) {
      camera.position.copy(desiredPos);
      if (controls) {
        controls.target.copy(desiredTarget);
        controls.update();
      }
      isTransitioningRef.current = false;
    }
  });

  const isSeated = viewerSeat !== null;
  const controlsEnabled = !disableOrbit;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={controlsEnabled}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={isSeated ? (cameraMode === 'fpv' ? 1.85 : 2.5) : isSpectator ? 2.8 : 5.5}
      maxDistance={isSeated ? (cameraMode === 'fpv' ? 3.2 : 6.2) : isSpectator ? 8.5 : 16}
      minPolarAngle={isSeated ? 0.35 : 0.28}
      maxPolarAngle={isSeated ? Math.PI / 2.25 : Math.PI / 2.25}
      onStart={() => {
        // Biarkan pemain menggeser sudut pandang secara manual tanpa ditarik balik
        isTransitioningRef.current = false;
      }}
    />
  );
};
