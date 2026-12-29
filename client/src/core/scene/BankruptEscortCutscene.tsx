import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AvatarConfig, SeatIndex } from '@3dgames/shared';
import { POKER_GAME_ID } from '@3dgames/shared';
import { BJ_ARC_CENTER_Z, BJ_CHAIR_RADIUS, BJ_SEAT_ANGLES } from '../../games/blackjack/blackjackLayout';
import { getPokerSeatChairXZ, POKER_SEAT_ANGLES } from '../../games/poker/pokerLayout';
import { BODYGUARD_NPC_AVATAR, ToonAvatar3D } from '../avatar/ToonAvatar3D';
import { FloatingNameTag } from '../components/FloatingNameTag';

export interface BankruptEscortCutsceneProps {
  active: boolean;
  gameId?: string;
  seatIndex: SeatIndex;
  tablePosition: [number, number, number];
  isSoloRoom: boolean;
  playerNickname: string;
  playerAvatarConfig: AvatarConfig;
  cutsceneTargetRef: React.MutableRefObject<THREE.Vector3>;
  onPlayerStoodUp?: () => void;
  onComplete: () => void;
}

const PHASE1_APPROACH_END = 1.65; // Bodyguards walk briskly to left & right of chair
const PHASE2_STAND_END = 2.2;     // Player stands up between both bodyguards
const PHASE3_ESCORT_END = 4.3;    // All 3 walk together out the VIP Casino door

/**
 * Animasi / Cutscene 3D saat saldo pemain menjadi $0 di VIP Casino:
 * 1. 2 NPC Bodyguard bergaya Kenney (jas hitam, kacamata aviator, tubuh lebih lebar, hover name "Security")
 *    berjalan cepat mendekati kanan & kiri kursi pemain.
 * 2. Pemain otomatis berdiri dari kursi.
 * 3. Kedua Bodyguard mengawal pemain berjalan keluar melewati pintu VIP Casino kembali ke Grand Atrium.
 */
export const BankruptEscortCutscene: React.FC<BankruptEscortCutsceneProps> = ({
  active,
  gameId,
  seatIndex,
  tablePosition,
  isSoloRoom,
  playerNickname,
  playerAvatarConfig,
  cutsceneTargetRef,
  onPlayerStoodUp,
  onComplete,
}) => {
  const elapsedRef = useRef(0);
  const completedRef = useRef(false);
  const stoodRef = useRef(false);

  const leftGuardRef = useRef<THREE.Group>(null);
  const rightGuardRef = useRef<THREE.Group>(null);
  const escortedPlayerRef = useRef<THREE.Group>(null);

  const [showStandingPlayer, setShowStandingPlayer] = useState(false);
  const [guardsWalking, setGuardsWalking] = useState(true);
  const [playerWalking, setPlayerWalking] = useState(false);

  const waypoints = useMemo(() => {
    const [tx, , tz] = tablePosition;
    let seatX: number;
    let seatZ: number;

    if (gameId === POKER_GAME_ID) {
      const [localX, localZ] = getPokerSeatChairXZ(seatIndex);
      const angle = POKER_SEAT_ANGLES[seatIndex] ?? 0;
      seatX = tx + localX + Math.sin(angle) * 0.25;
      seatZ = tz + localZ + Math.cos(angle) * 0.25;
    } else {
      const angle = BJ_SEAT_ANGLES[seatIndex] ?? 0;
      const arcCenterZ = tz + BJ_ARC_CENTER_Z;
      seatX = tx + Math.sin(angle) * (BJ_CHAIR_RADIUS + 0.15);
      seatZ = arcCenterZ + Math.cos(angle) * (BJ_CHAIR_RADIUS + 0.15);
    }

    // Posisi berdiri tepat di belakang kursi pemain
    const standPos = new THREE.Vector3(seatX, 0, seatZ + 0.45);
    // Sisi kanan & kiri kursi pemain untuk 2 Bodyguard
    const leftArrive = new THREE.Vector3(standPos.x - 0.82, 0, standPos.z + 0.12);
    const rightArrive = new THREE.Vector3(standPos.x + 0.82, 0, standPos.z + 0.12);

    // Pintu keluar VIP Casino (selatan +Z)
    const doorZ = isSoloRoom ? 9.8 : 11.4;
    const doorCenter = new THREE.Vector3(isSoloRoom ? 0 : 0, 0, doorZ);
    const leftStart = new THREE.Vector3(isSoloRoom ? -2.2 : -2.35, 0, doorZ - 0.8);
    const rightStart = new THREE.Vector3(isSoloRoom ? 2.2 : 2.35, 0, doorZ - 0.8);

    const leftExit = new THREE.Vector3(doorCenter.x - 0.85, 0, doorCenter.z);
    const rightExit = new THREE.Vector3(doorCenter.x + 0.85, 0, doorCenter.z);

    return {
      standPos,
      leftStart,
      rightStart,
      leftArrive,
      rightArrive,
      doorCenter,
      leftExit,
      rightExit,
    };
  }, [gameId, seatIndex, tablePosition, isSoloRoom]);

  useEffect(() => {
    if (!active) return;
    elapsedRef.current = 0;
    completedRef.current = false;
    stoodRef.current = false;
    setShowStandingPlayer(false);
    setGuardsWalking(true);
    setPlayerWalking(false);
    cutsceneTargetRef.current.copy(waypoints.standPos);
  }, [active, waypoints, cutsceneTargetRef]);

  useFrame((_state, delta) => {
    if (!active || completedRef.current) return;

    const dt = Math.min(delta, 0.08);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    if (t < PHASE1_APPROACH_END) {
      // Fase 1: 2 Bodyguard berjalan cepat mendekati kanan & kiri kursi pemain
      const p = THREE.MathUtils.smoothstep(t / PHASE1_APPROACH_END, 0, 1);

      if (leftGuardRef.current) {
        leftGuardRef.current.position.lerpVectors(waypoints.leftStart, waypoints.leftArrive, p);
        leftGuardRef.current.rotation.y = Math.atan2(
          waypoints.leftArrive.x - waypoints.leftStart.x,
          waypoints.leftArrive.z - waypoints.leftStart.z
        );
      }
      if (rightGuardRef.current) {
        rightGuardRef.current.position.lerpVectors(waypoints.rightStart, waypoints.rightArrive, p);
        rightGuardRef.current.rotation.y = Math.atan2(
          waypoints.rightArrive.x - waypoints.rightStart.x,
          waypoints.rightArrive.z - waypoints.rightStart.z
        );
      }
      cutsceneTargetRef.current.copy(waypoints.standPos);
    } else if (t < PHASE2_STAND_END) {
      // Fase 2: Pemain otomatis berdiri di antara kedua Bodyguard
      if (!stoodRef.current) {
        stoodRef.current = true;
        setShowStandingPlayer(true);
        setGuardsWalking(false);
        setPlayerWalking(false);
        onPlayerStoodUp?.();
      }
      if (leftGuardRef.current) {
        leftGuardRef.current.position.copy(waypoints.leftArrive);
        leftGuardRef.current.rotation.y = Math.PI / 2;
      }
      if (rightGuardRef.current) {
        rightGuardRef.current.position.copy(waypoints.rightArrive);
        rightGuardRef.current.rotation.y = -Math.PI / 2;
      }
      if (escortedPlayerRef.current) {
        escortedPlayerRef.current.position.copy(waypoints.standPos);
        escortedPlayerRef.current.rotation.y = Math.atan2(
          waypoints.doorCenter.x - waypoints.standPos.x,
          waypoints.doorCenter.z - waypoints.standPos.z
        );
      }
      cutsceneTargetRef.current.copy(waypoints.standPos);
    } else if (t < PHASE3_ESCORT_END) {
      // Fase 3: Kedua Bodyguard mengawal pemain berjalan keluar melewati pintu VIP Casino
      if (!guardsWalking) setGuardsWalking(true);
      if (!playerWalking) setPlayerWalking(true);

      const p = THREE.MathUtils.smoothstep(
        (t - PHASE2_STAND_END) / (PHASE3_ESCORT_END - PHASE2_STAND_END),
        0,
        1
      );

      const curPlayer = new THREE.Vector3().lerpVectors(
        waypoints.standPos,
        waypoints.doorCenter,
        p
      );
      const walkRot = Math.atan2(
        waypoints.doorCenter.x - waypoints.standPos.x,
        waypoints.doorCenter.z - waypoints.standPos.z
      );

      if (escortedPlayerRef.current) {
        escortedPlayerRef.current.position.copy(curPlayer);
        escortedPlayerRef.current.rotation.y = walkRot;
      }
      if (leftGuardRef.current) {
        leftGuardRef.current.position.lerpVectors(waypoints.leftArrive, waypoints.leftExit, p);
        leftGuardRef.current.rotation.y = walkRot;
      }
      if (rightGuardRef.current) {
        rightGuardRef.current.position.lerpVectors(waypoints.rightArrive, waypoints.rightExit, p);
        rightGuardRef.current.rotation.y = walkRot;
      }
      cutsceneTargetRef.current.copy(curPlayer);
    } else {
      // Fase 4: Selesai — keluarkan pemain ke Grand Atrium
      completedRef.current = true;
      onComplete();
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Bodyguard Kiri */}
      <group ref={leftGuardRef} position={waypoints.leftStart.toArray()}>
        <ToonAvatar3D
          config={BODYGUARD_NPC_AVATAR}
          pose="standing"
          isMoving={guardsWalking}
          scale={1.06}
          bodyWidthScale={1.22}
          renderHeadOverlay={(headTopY) => (
            <FloatingNameTag
              name="Security"
              role="security"
              position={[0, headTopY + 0.18, 0]}
              hovered
              distanceFactor={9.2}
              zIndexRange={[14, 0]}
            />
          )}
        />
      </group>

      {/* Bodyguard Kanan */}
      <group ref={rightGuardRef} position={waypoints.rightStart.toArray()}>
        <ToonAvatar3D
          config={BODYGUARD_NPC_AVATAR}
          pose="standing"
          isMoving={guardsWalking}
          scale={1.06}
          bodyWidthScale={1.22}
          renderHeadOverlay={(headTopY) => (
            <FloatingNameTag
              name="Security"
              role="security"
              position={[0, headTopY + 0.18, 0]}
              hovered
              distanceFactor={9.2}
              zIndexRange={[14, 0]}
            />
          )}
        />
      </group>

      {/* Avatar Pemain yang dikawal berdiri & berjalan keluar */}
      {showStandingPlayer && (
        <group ref={escortedPlayerRef} position={waypoints.standPos.toArray()}>
          <ToonAvatar3D
            config={playerAvatarConfig}
            pose="standing"
            isMoving={playerWalking}
            scale={0.96}
            renderHeadOverlay={(headTopY) => (
              <FloatingNameTag
                name={playerNickname}
                role="self"
                subtext="$0"
                position={[0, headTopY + 0.18, 0]}
                hovered
                distanceFactor={9.2}
                zIndexRange={[14, 0]}
              />
            )}
          />
        </group>
      )}
    </group>
  );
};
