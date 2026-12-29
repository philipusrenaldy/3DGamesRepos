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

const PHASE1_APPROACH_END = 1.65;
const PHASE2_STAND_END = 2.2;
const PHASE3_ESCORT_END = 4.3;

/**
 * 3D Cutscene when player reaches $0 in VIP Casino Wing:
 * 2 Security Bodyguards walk in from the open Velvet-Rope Gate, stand the player up,
 * and escort them back out through the open gate into Central Atrium!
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
  const curPlayerRef = useRef(new THREE.Vector3());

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

    const standPos = new THREE.Vector3(seatX, 0, seatZ + 0.45);
    const leftArrive = new THREE.Vector3(standPos.x - 0.82, 0, standPos.z + 0.12);
    const rightArrive = new THREE.Vector3(standPos.x + 0.82, 0, standPos.z + 0.12);

    // Exit through the open VIP Velvet-Rope Gate (X = 8.4, Z = -9.0) into Central Atrium (X = 4.6, Z = -9.0)
    const gateExit = isSoloRoom
      ? new THREE.Vector3(0, 0, 9.6)
      : new THREE.Vector3(4.8, 0, -9.0);
    const leftStart = isSoloRoom
      ? new THREE.Vector3(-2.2, 0, 8.8)
      : new THREE.Vector3(7.75, 0, -11.4);
    const rightStart = isSoloRoom
      ? new THREE.Vector3(2.2, 0, 8.8)
      : new THREE.Vector3(7.75, 0, -6.6);

    const leftExit = new THREE.Vector3(gateExit.x, 0, gateExit.z - 0.85);
    const rightExit = new THREE.Vector3(gateExit.x, 0, gateExit.z + 0.85);

    return {
      standPos,
      leftStart,
      rightStart,
      leftArrive,
      rightArrive,
      doorCenter: gateExit,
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
      if (!guardsWalking) setGuardsWalking(true);
      if (!playerWalking) setPlayerWalking(true);

      const p = THREE.MathUtils.smoothstep(
        (t - PHASE2_STAND_END) / (PHASE3_ESCORT_END - PHASE2_STAND_END),
        0,
        1
      );

      const curPlayer = curPlayerRef.current.lerpVectors(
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
      completedRef.current = true;
      onComplete();
    }
  });

  if (!active) return null;

  return (
    <group>
      <group ref={leftGuardRef} position={waypoints.leftStart.toArray()}>
        <ToonAvatar3D
          config={BODYGUARD_NPC_AVATAR}
          pose="standing"
          isMoving={guardsWalking}
          scale={1.06}
          bodyWidthScale={1.18}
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

      <group ref={rightGuardRef} position={waypoints.rightStart.toArray()}>
        <ToonAvatar3D
          config={BODYGUARD_NPC_AVATAR}
          pose="standing"
          isMoving={guardsWalking}
          scale={1.06}
          bodyWidthScale={1.18}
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
