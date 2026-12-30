import React, { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  COLOR_CARDS_GAME_ID,
  CONNECT_FOUR_GAME_ID,
  DOMINO_GAME_ID,
  LUDO_GAME_ID,
  OTHELLO_GAME_ID,
  POKER_GAME_ID,
  SNAKES_LADDERS_GAME_ID,
} from '@3dgames/shared';
import type { RoomId, SeatIndex } from '@3dgames/shared';
import { BJ_ARC_CENTER_Z, BJ_SEAT_ANGLES } from '../../games/blackjack/blackjackLayout';
import { CAPSA_SEAT_ROTATIONS } from '../../games/capsa-banting/capsaLayout';
import { CC_SEAT_ROTATIONS } from '../../games/color-cards/colorCardsLayout';
import { C4_SEAT_ROTATIONS } from '../../games/connect-four/connectFourLayout';
import { DOMINO_SEAT_ROTATIONS } from '../../games/domino/dominoLayout';
import { LUDO_SEAT_ROTATIONS } from '../../games/ludo/ludoLayout';
import { OTHELLO_SEAT_ROTATIONS } from '../../games/othello/othelloLayout';
import { POKER_CHAIR_RX, POKER_CHAIR_RZ, POKER_SEAT_ANGLES } from '../../games/poker/pokerLayout';
import { SNAKES_SEAT_ROTATIONS } from '../../games/snakes-ladders/snakesLaddersLayout';
import type { CameraMode } from '../usePlatformStore';
import { sampleCameraShake } from './cameraShake';
import {
  getRoomCameraBounds,
  RoomCameraBounds,
  SOLO_CAMERA_BOUNDS,
} from './loungeLayout';

export interface CameraRigProps {
  currentRoom: RoomId;
  activeTablePosition: [number, number, number] | null;
  activeGameId?: string | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  loungeCameraMode?: CameraMode;
  disableOrbit?: boolean;
  seatCount?: number;
  isSoloRoom?: boolean;
  playerPositionRef?: React.MutableRefObject<THREE.Vector3>;
  teleportNonce?: number | null;
  /** Jika aktif, kamera mengikuti cutscene pengawalan 2 Bodyguard secara sinematik */
  cutsceneActive?: boolean;
  cutsceneTargetRef?: React.MutableRefObject<THREE.Vector3>;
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

function clampCameraToBounds(camPos: THREE.Vector3, bounds: RoomCameraBounds): void {
  camPos.x = THREE.MathUtils.clamp(camPos.x, bounds.minX, bounds.maxX);
  camPos.y = THREE.MathUtils.clamp(camPos.y, bounds.minY, bounds.maxY);
  camPos.z = THREE.MathUtils.clamp(camPos.z, bounds.minZ, bounds.maxZ);
}

/**
 * Menjaga posisi kamera tetap di dalam ruangan DENGAN mempertahankan sudut pandang (yaw/pitch)
 * sepanjang sinar dari target ke kamera. Mencegah OrbitControls terkunci pada satu sudut saat
 * karakter menempel dinding atau sudut ruangan.
 */
function clampCameraAlongRay(
  camPos: THREE.Vector3,
  target: THREE.Vector3,
  bounds: RoomCameraBounds
): void {
  const dx = camPos.x - target.x;
  const dy = camPos.y - target.y;
  const dz = camPos.z - target.z;

  let tMax = 1;

  if (dx > 1e-6 && camPos.x > bounds.maxX) {
    tMax = Math.min(tMax, (bounds.maxX - target.x) / dx);
  } else if (dx < -1e-6 && camPos.x < bounds.minX) {
    tMax = Math.min(tMax, (bounds.minX - target.x) / dx);
  }

  if (dy > 1e-6 && camPos.y > bounds.maxY) {
    tMax = Math.min(tMax, (bounds.maxY - target.y) / dy);
  } else if (dy < -1e-6 && camPos.y < bounds.minY) {
    tMax = Math.min(tMax, (bounds.minY - target.y) / dy);
  }

  if (dz > 1e-6 && camPos.z > bounds.maxZ) {
    tMax = Math.min(tMax, (bounds.maxZ - target.z) / dz);
  } else if (dz < -1e-6 && camPos.z < bounds.minZ) {
    tMax = Math.min(tMax, (bounds.minZ - target.z) / dz);
  }

  if (tMax < 1) {
    const safeT = Math.max(tMax, 0.02);
    camPos.set(target.x + dx * safeT, target.y + dy * safeT, target.z + dz * safeT);
  }

  clampCameraToBounds(camPos, bounds);
}

export const CameraRig: React.FC<CameraRigProps> = ({
  currentRoom,
  activeTablePosition,
  activeGameId,
  viewerSeat,
  isSpectator,
  cameraMode,
  loungeCameraMode = 'tpv',
  disableOrbit = false,
  seatCount = 4,
  isSoloRoom = false,
  playerPositionRef,
  teleportNonce = null,
  cutsceneActive = false,
  cutsceneTargetRef,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const isTransitioningRef = useRef(true);
  const lastTrackedPlayerPos = useRef(new THREE.Vector3(0, 0, 0));
  const appliedShakeRef = useRef(new THREE.Vector3(0, 0, 0));
  const nextShakeRef = useRef(new THREE.Vector3(0, 0, 0));
  const cutsceneCamGoalRef = useRef(new THREE.Vector3());
  const cutsceneLookGoalRef = useRef(new THREE.Vector3());

  const desiredPos = useMemo(() => new THREE.Vector3(0, 4.4, 7.2), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 1.35, 0), []);

  const roomBounds = useMemo(
    () => (isSoloRoom ? SOLO_CAMERA_BOUNDS : getRoomCameraBounds(currentRoom)),
    [isSoloRoom, currentRoom]
  );
  const isLoungeWalk = !activeTablePosition;

  // Mapping mouse Desktop: Klik Kanan = Rotate, Scroll = Dolly, Klik Kiri = NONE (100% interaksi objek 3D)
  const mouseButtons = useMemo(
    () => ({
      LEFT: -1 as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    }),
    []
  );

  // Mapping touch Mobile/Tablet:
  // - Lounge: 1 jari = Putar kamera, 2 jari = Pinch zoom & putar
  // - Di dalam meja game: 1 jari = NONE (bebas tap/drag ubin, kartu, bidak, chip!), 2 jari = Putar & pinch zoom
  const touches = useMemo(
    () =>
      isLoungeWalk
        ? {
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_ROTATE,
          }
        : {
            ONE: -1 as unknown as THREE.TOUCH,
            TWO: THREE.TOUCH.DOLLY_ROTATE,
          },
    [isLoungeWalk]
  );

  useEffect(() => {
    isTransitioningRef.current = true;

    if (!activeTablePosition) {
      const px = playerPositionRef?.current.x ?? 0;
      const pz = playerPositionRef?.current.z ?? 0;
      lastTrackedPlayerPos.current.set(px, 0, pz);

      // Pertahankan arah pandang horizontal saat berganti FPV <-> TPV agar tidak tersentak
      let backX = 0;
      let backZ = 1;
      const controls = controlsRef.current;
      if (controls) {
        const vx = camera.position.x - controls.target.x;
        const vz = camera.position.z - controls.target.z;
        const len = Math.hypot(vx, vz);
        if (len > 1e-4) {
          backX = vx / len;
          backZ = vz / len;
        }
      }

      if (loungeCameraMode === 'fpv') {
        desiredTarget.set(px, 1.58, pz);
        desiredPos.set(px + backX * 0.08, 1.58, pz + backZ * 0.08);
        clampCameraAlongRay(desiredPos, desiredTarget, roomBounds);
      } else {
        desiredTarget.set(px, 1.35, pz);
        desiredPos.set(px + backX * 6.4, 4.35, pz + backZ * 6.4);
        clampCameraAlongRay(desiredPos, desiredTarget, roomBounds);
      }
      return;
    }

    const [tx, ty, tz] = activeTablePosition;

    if (viewerSeat !== null) {
      const isBlackjack = activeGameId === BLACKJACK_GAME_ID;
      const isPoker = activeGameId === POKER_GAME_ID;
      const isCapsa = activeGameId === CAPSA_BANTING_GAME_ID;
      const isColorCards = activeGameId === COLOR_CARDS_GAME_ID;
      const isLudo = activeGameId === LUDO_GAME_ID;
      const isSnakesLadders = activeGameId === SNAKES_LADDERS_GAME_ID;
      const isOthello = activeGameId === OTHELLO_GAME_ID;
      const isConnectFour = activeGameId === CONNECT_FOUR_GAME_ID;
      const isDomino = activeGameId === DOMINO_GAME_ID;
      const isTwoPlayer = seatCount === 2;

      if (isBlackjack) {
        const angle = BJ_SEAT_ANGLES[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);
        const arcCenterZ = tz + BJ_ARC_CENTER_Z;

        if (cameraMode === 'fpv') {
          const radius = 2.38;
          const height = 2.02;
          desiredPos.set(tx + sinA * radius, ty + height, arcCenterZ + cosA * radius);
          desiredTarget.set(tx + sinA * 0.42, ty + 0.9, arcCenterZ + cosA * 0.42);
        } else {
          const radius = 3.55;
          const height = 3.12;
          desiredPos.set(tx + sinA * radius, ty + height, arcCenterZ + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz + 0.05);
        }
      } else if (isPoker) {
        const angle = POKER_SEAT_ANGLES[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // Duduk tepat di belakang 2 kartu hole besar, memandang Community Cards & Pot tengah
          const rx = POKER_CHAIR_RX + 0.25;
          const rz = POKER_CHAIR_RZ + 0.56;
          desiredPos.set(tx + sinA * rx, ty + 2.12, tz + cosA * rz);
          desiredTarget.set(tx + sinA * 0.26, ty + 0.92, tz + cosA * 0.24);
        } else {
          // TPV mewah memperlihatkan seluruh meja oval & avatar pemain
          const rx = POKER_CHAIR_RX + 1.55;
          const rz = POKER_CHAIR_RZ + 1.95;
          desiredPos.set(tx + sinA * rx, ty + 3.25, tz + cosA * rz);
          desiredTarget.set(tx, ty + 0.9, tz);
        }
      } else if (isCapsa) {
        const angle = CAPSA_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          const radius = 2.86;
          const height = 2.26;
          const targetOffset = 0.24;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx + sinA * targetOffset, ty + 0.96, tz + cosA * targetOffset);
        } else {
          const radius = 3.85;
          const height = 3.45;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz);
        }
      } else if (isColorCards) {
        const angle = CC_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // FPV nyaman memperlihatkan Draw/Discard Pile, Cincin Warna Aktif, Panah Arah & Kipas Kartu Tangan 3D
          const radius = 2.74;
          const height = 2.34;
          const targetOffset = 0.2;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx + sinA * targetOffset, ty + 0.94, tz + cosA * targetOffset);
        } else {
          // TPV lega memperlihatkan 4 avatar duduk di chair_luxury & seluruh meja 3D Kartu Warna
          const radius = 3.82;
          const height = 3.42;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz);
        }
      } else if (isLudo) {
        const angle = LUDO_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // Sudut pandang atas-miring nyaman melihat seluruh 15x15 papan Ludo + dadu 3D
          const radius = 2.28;
          const height = 2.68;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.9, tz);
        } else {
          // TPV lega melihat keempat avatar duduk mengelilingi papan Ludo
          const radius = 3.68;
          const height = 3.42;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz);
        }
      } else if (isSnakesLadders) {
        const angle = SNAKES_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // Sudut pandang jelas melihat seluruh papan 10x10 Ular Tangga, tangga kayu, ular 3D & dadu
          const radius = 2.34;
          const height = 2.74;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.9, tz);
        } else {
          // TPV lega melihat keempat avatar duduk mengelilingi meja Ular Tangga
          const radius = 3.72;
          const height = 3.46;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz);
        }
      } else if (isOthello) {
        const angle = OTHELLO_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // FPV nyaman memperlihatkan seluruh papan 8x8 hijau zamrud + baki keping cadangan di pinggir meja
          const radius = 2.26;
          const height = 2.58;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.91, tz);
        } else {
          // TPV lega memperlihatkan kedua avatar Quaternius di kursi & seluruh meja Othello
          const radius = 3.6;
          const height = 3.32;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.88, tz);
        }
      } else if (isConnectFour) {
        const angle = C4_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // FPV ergonomis menghadap papan vertikal 7x6 penuh (aman & tidak terpotong di HP Landscape 915x300px)
          const radius = 2.22;
          const height = 1.82;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 1.36, tz);
        } else {
          // TPV lega melihat kedua avatar duduk berhadapan & seluruh bingkai 3D Connect Four (Klik Kanan untuk putar)
          const radius = 3.38;
          const height = 2.52;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 1.24, tz);
        }
      } else if (isDomino) {
        const angle = DOMINO_SEAT_ROTATIONS[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          // FPV jelas melihat seluruh rantai ular domino di tengah meja + rak tangan 3D di tepi bawah
          const radius = 2.28;
          const height = 2.56;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx + sinA * 0.08, ty + 0.86, tz + cosA * 0.08);
        } else {
          // TPV lega memperlihatkan 4 avatar Pixar duduk & seluruh meja Domino Gaple (Klik Kanan untuk putar)
          const radius = 3.68;
          const height = 3.38;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.86, tz);
        }
      } else {
        const angle = isTwoPlayer
          ? SEAT_CAMERA_ANGLES_2[viewerSeat]
          : SEAT_CAMERA_ANGLES_4[viewerSeat];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);

        if (cameraMode === 'fpv') {
          if (isTwoPlayer) {
            const radius = 2.18;
            const height = 2.34;
            const targetOffset = 0.02;
            desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
            desiredTarget.set(tx + sinA * targetOffset, ty + 0.9, tz + cosA * targetOffset);
          } else {
            const radius = 2.34;
            const height = 2.04;
            const targetOffset = 0.14;
            desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
            desiredTarget.set(tx + sinA * targetOffset, ty + 0.89, tz + cosA * targetOffset);
          }
        } else {
          const radius = isTwoPlayer ? 3.55 : 3.65;
          const height = isTwoPlayer ? 3.28 : 3.35;
          desiredPos.set(tx + sinA * radius, ty + height, tz + cosA * radius);
          desiredTarget.set(tx, ty + 0.85, tz);
        }
      }
    } else if (isSpectator) {
      desiredPos.set(tx, ty + 4.3, tz + 4.2);
      desiredTarget.set(tx, ty + 0.8, tz);
    }

    clampCameraToBounds(desiredPos, roomBounds);
  }, [
    activeTablePosition,
    activeGameId,
    viewerSeat,
    isSpectator,
    cameraMode,
    loungeCameraMode,
    seatCount,
    roomBounds,
    teleportNonce,
    playerPositionRef,
    desiredPos,
    desiredTarget,
  ]);

  useFrame((_state, delta) => {
    // Undo previous frame's temporary shake offset so OrbitControls never drifts
    if (appliedShakeRef.current.lengthSq() > 0) {
      camera.position.sub(appliedShakeRef.current);
      appliedShakeRef.current.set(0, 0, 0);
    }

    const controls = controlsRef.current;
    const isLoungeFpv = isLoungeWalk && loungeCameraMode === 'fpv';

    // Mode Cutscene Sinematik (2 Bodyguard mengawal pemain bangkrut keluar VIP Casino)
    if (cutsceneActive && cutsceneTargetRef) {
      const target = cutsceneTargetRef.current;
      const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 5.2);
      const camGoal = cutsceneCamGoalRef.current.set(target.x + 2.8, 3.25, target.z + 4.4);
      clampCameraToBounds(camGoal, roomBounds);
      camera.position.lerp(camGoal, alpha);
      if (controls) {
        cutsceneLookGoalRef.current.set(target.x, 1.05, target.z);
        controls.target.lerp(cutsceneLookGoalRef.current, alpha);
        controls.update();
      } else {
        camera.lookAt(target.x, 1.05, target.z);
      }
      return;
    }

    if (isTransitioningRef.current) {
      // Jika pemain mulai berjalan saat transisi FPV/TPV, geser target transisi agar tidak ditarik mundur
      if (isLoungeWalk && playerPositionRef) {
        const cur = playerPositionRef.current;
        const dx = cur.x - lastTrackedPlayerPos.current.x;
        const dz = cur.z - lastTrackedPlayerPos.current.z;
        if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
          desiredPos.x += dx;
          desiredPos.z += dz;
          desiredTarget.x += dx;
          desiredTarget.z += dz;
          lastTrackedPlayerPos.current.copy(cur);
          clampCameraAlongRay(desiredPos, desiredTarget, roomBounds);
        }
      }

      const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * 7.2);
      camera.position.lerp(desiredPos, alpha);

      if (controls) {
        controls.target.lerp(desiredTarget, alpha);
        controls.update();
        clampCameraAlongRay(camera.position, controls.target, roomBounds);
      } else {
        clampCameraToBounds(camera.position, roomBounds);
        camera.lookAt(desiredTarget);
      }

      if (
        camera.position.distanceTo(desiredPos) < 0.02 &&
        (!controls || controls.target.distanceTo(desiredTarget) < 0.02)
      ) {
        camera.position.copy(desiredPos);
        if (controls) {
          controls.target.copy(desiredTarget);
          controls.update();
          clampCameraAlongRay(camera.position, controls.target, roomBounds);
        }
        isTransitioningRef.current = false;
      }
    } else {
      // Mode Casino Lounge (WASD Follow Camera): geser kamera & target seiring langkah karakter
      if (isLoungeWalk && playerPositionRef && controls) {
        const cur = playerPositionRef.current;
        const dx = cur.x - lastTrackedPlayerPos.current.x;
        const dz = cur.z - lastTrackedPlayerPos.current.z;
        const followTargetY = isLoungeFpv ? 1.58 : 1.35;

        if (Math.abs(dx) > 1e-5 || Math.abs(dz) > 1e-5) {
          camera.position.x += dx;
          camera.position.z += dz;
          controls.target.set(cur.x, followTargetY, cur.z);
          lastTrackedPlayerPos.current.copy(cur);
        } else {
          controls.target.y = THREE.MathUtils.lerp(controls.target.y, followTargetY, 0.15);
        }
        controls.update();
      }

      // Camera Wall Collision: clamp sepanjang sinar target->kamera agar sudut pandang (yaw/pitch)
      // tidak pernah terkunci saat karakter menempel tembok atau sudut ruangan
      if (controls) {
        clampCameraAlongRay(camera.position, controls.target, roomBounds);
      } else {
        clampCameraToBounds(camera.position, roomBounds);
      }
    }

    // Apply subtle damped camera shake for climax tabletop moments
    if (sampleCameraShake(delta, nextShakeRef.current)) {
      camera.position.add(nextShakeRef.current);
      appliedShakeRef.current.copy(nextShakeRef.current);
    }
  });

  const isSeated = viewerSeat !== null;
  const isLoungeFpv = isLoungeWalk && loungeCameraMode === 'fpv';
  const controlsEnabled = !disableOrbit;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={controlsEnabled}
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      enableZoom={!isLoungeFpv}
      mouseButtons={mouseButtons}
      touches={touches}
      minDistance={
        isLoungeWalk
          ? isLoungeFpv
            ? 0.06
            : 0.45
          : isSeated
          ? cameraMode === 'fpv'
            ? 1.85
            : 2.5
          : isSpectator
          ? 2.8
          : 4.0
      }
      maxDistance={
        isLoungeWalk
          ? isLoungeFpv
            ? 0.14
            : 10.5
          : isSeated
          ? cameraMode === 'fpv'
            ? 3.6
            : 6.2
          : isSpectator
          ? 7.8
          : 11.0
      }
      minPolarAngle={isLoungeFpv ? 0.68 : isLoungeWalk ? 0.35 : 0.32}
      maxPolarAngle={isLoungeFpv ? Math.PI - 0.85 : Math.PI / 2.28}
      onStart={() => {
        // Izinkan pemain memutar kamera manual dengan Klik Kanan / Sentuh tanpa ditarik kembali
        isTransitioningRef.current = false;
      }}
    />
  );
};
