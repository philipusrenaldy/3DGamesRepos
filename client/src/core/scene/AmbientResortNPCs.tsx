import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BLACKJACK_GAME_ID,
  CAPSA_BANTING_GAME_ID,
  CHESS_GAME_ID,
  MAHJONG_GAME_ID,
  POKER_GAME_ID,
} from '@3dgames/shared';
import type { AvatarConfig, ResortAnnouncement, RoomId } from '@3dgames/shared';
import { ToonAvatar3D } from '../avatar/ToonAvatar3D';
import { FloatingNameTag } from '../components/FloatingNameTag';
import { SpeechBubble3D } from '../components/SpeechBubble3D';
import {
  ATRIUM_SOFA_LOUNGES,
  getRoomStaticObstacles,
  getRoomWalkBounds,
  TablePlacement,
} from './loungeLayout';

type AmbientNpcBehavior = 'walk' | 'sit' | 'spectate';

interface AmbientNpcSpec {
  id: string;
  label: string;
  sublabel?: string;
  roomId: RoomId;
  behavior: AmbientNpcBehavior;
  avatar: AvatarConfig;
  scale?: number;
  /** Fixed position for sit / spectate NPCs */
  position?: [number, number, number];
  /** Fixed yaw for sit / spectate NPCs */
  rotationY?: number;
  /** Waypoints for walking NPCs */
  waypoints?: readonly [number, number][];
  walkSpeed?: number;
  /** Optional room/game interest so spectator claps enthusiastically on matching wins */
  watchesGameIds?: readonly string[];
}

const NPC_AVATAR_VIP_MAN: AvatarConfig = {
  gender: 'male',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#F5CFAF',
    hair: '#2B211A',
    eye: '#201916',
    top: '#1F4E8C',
    bottom: '#1A1E26',
    shoes: '#16181D',
  },
};

const NPC_AVATAR_VIP_WOMAN: AvatarConfig = {
  gender: 'female',
  headId: 'Formal',
  topId: 'Formal',
  bottomId: 'Formal',
  shoesId: 'Formal',
  colors: {
    skin: '#FCE3D2',
    hair: '#4A3123',
    eye: '#4A2E1B',
    top: '#9E2A2B',
    bottom: '#5B2E38',
    shoes: '#2B211B',
  },
};

const NPC_AVATAR_RESORT_MAN: AvatarConfig = {
  gender: 'male',
  headId: 'Beach',
  topId: 'Beach',
  bottomId: 'Casual_2',
  shoesId: 'Casual_2',
  colors: {
    skin: '#E8B48A',
    hair: '#1F1B18',
    eye: '#201916',
    top: '#237C7C',
    bottom: '#D8CEBC',
    shoes: '#F3EFE8',
  },
};

const NPC_AVATAR_CASUAL_WOMAN: AvatarConfig = {
  gender: 'female',
  headId: 'Suit',
  topId: 'Suit',
  bottomId: 'Suit',
  shoesId: 'Suit',
  colors: {
    skin: '#D69A6B',
    hair: '#1F1B18',
    eye: '#201916',
    top: '#C98A2C',
    bottom: '#2C3545',
    shoes: '#2B211B',
  },
};

const NPC_AVATAR_LOUNGE_MAN: AvatarConfig = {
  gender: 'male',
  headId: 'Casual_Hoodie',
  topId: 'Casual_Hoodie',
  bottomId: 'Casual_Hoodie',
  shoesId: 'Casual_Hoodie',
  colors: {
    skin: '#F5CFAF',
    hair: '#7A4B2A',
    eye: '#1D4E89',
    top: '#ECE5D8',
    bottom: '#2E517A',
    shoes: '#F3EFE8',
  },
};

const NPC_AVATAR_ADVENTURE_WOMAN: AvatarConfig = {
  gender: 'female',
  headId: 'Casual',
  topId: 'Casual',
  bottomId: 'Casual',
  shoesId: 'Casual',
  colors: {
    skin: '#E8B48A',
    hair: '#A63A2B',
    eye: '#1E6B52',
    top: '#1E6B52',
    bottom: '#3A4F41',
    shoes: '#F3EFE8',
  },
};

/**
 * Curated Ambient Resort NPCs across rooms (5-6 lively NPCs in Atrium & VIP Casino, plus spectators in Board/Card rooms).
 * Waypoints are carefully placed on open walkways with live obstacle/table avoidance.
 */
const AMBIENT_NPC_SPECS: readonly AmbientNpcSpec[] = [
  // === GRAND ATRIUM (5 NPCs: 3 strolling + 2 seated on lounge sofas) ===
  {
    id: 'npc-atrium-walk-1',
    label: 'Tamu VIP',
    roomId: 'grand_atrium',
    behavior: 'walk',
    avatar: NPC_AVATAR_VIP_MAN,
    scale: 0.94,
    walkSpeed: 1.55,
    waypoints: [
      [-4.2, -3.5],
      [4.2, -3.2],
      [5.5, 1.8],
      [0.6, 4.6],
      [-5.2, 1.6],
    ],
  },
  {
    id: 'npc-atrium-walk-2',
    label: 'Pengunjung',
    roomId: 'grand_atrium',
    behavior: 'walk',
    avatar: NPC_AVATAR_VIP_WOMAN,
    scale: 0.92,
    walkSpeed: 1.42,
    waypoints: [
      [5.8, -5.2],
      [3.8, 0.2],
      [-3.5, 3.8],
      [-7.6, -1.8],
      [-2.2, -6.2],
    ],
  },
  {
    id: 'npc-atrium-walk-3',
    label: 'Tamu Resort',
    roomId: 'grand_atrium',
    behavior: 'walk',
    avatar: NPC_AVATAR_RESORT_MAN,
    scale: 0.95,
    walkSpeed: 1.38,
    waypoints: [
      [-9.6, -5.8],
      [-4.2, -5.2],
      [2.8, -6.8],
      [9.4, -3.6],
      [9.2, 0.6],
    ],
  },
  {
    id: 'npc-atrium-sit-west',
    label: 'Tamu VIP',
    roomId: 'grand_atrium',
    behavior: 'sit',
    avatar: NPC_AVATAR_CASUAL_WOMAN,
    scale: 0.93,
    position: ATRIUM_SOFA_LOUNGES[0].seatWorldPos,
    rotationY: ATRIUM_SOFA_LOUNGES[0].seatRotationY,
  },
  {
    id: 'npc-atrium-sit-east',
    label: 'Pengunjung',
    roomId: 'grand_atrium',
    behavior: 'sit',
    avatar: NPC_AVATAR_LOUNGE_MAN,
    scale: 0.94,
    position: ATRIUM_SOFA_LOUNGES[1].seatWorldPos,
    rotationY: ATRIUM_SOFA_LOUNGES[1].seatRotationY,
  },

  // === VIP CASINO ROOM (5 NPCs: 2 strolling + 3 watching Blackjack/Poker tables) ===
  {
    id: 'npc-vip-walk-1',
    label: 'Tamu VIP',
    roomId: 'vip_casino_room',
    behavior: 'walk',
    avatar: NPC_AVATAR_VIP_MAN,
    scale: 0.94,
    walkSpeed: 1.48,
    waypoints: [
      [-1.1, 7.6],
      [-1.2, 0.2],
      [-1.1, -7.8],
      [1.3, -7.4],
      [1.2, 0.6],
      [1.1, 7.2],
    ],
  },
  {
    id: 'npc-vip-walk-2',
    label: 'Pengunjung VIP',
    roomId: 'vip_casino_room',
    behavior: 'walk',
    avatar: NPC_AVATAR_VIP_WOMAN,
    scale: 0.92,
    walkSpeed: 1.36,
    waypoints: [
      [1.2, -0.4],
      [12.2, -0.4],
      [12.4, 8.6],
      [2.2, 8.6],
      [-11.8, 8.6],
      [-12.2, -0.3],
    ],
  },
  {
    id: 'npc-vip-spectate-bj1',
    label: 'Penonton VIP',
    roomId: 'vip_casino_room',
    behavior: 'spectate',
    avatar: NPC_AVATAR_CASUAL_WOMAN,
    scale: 0.93,
    position: [-10.2, 0, -4.4],
    rotationY: Math.PI / 2,
    watchesGameIds: [BLACKJACK_GAME_ID],
  },
  {
    id: 'npc-vip-spectate-pk1',
    label: 'Tamu VIP',
    roomId: 'vip_casino_room',
    behavior: 'spectate',
    avatar: NPC_AVATAR_RESORT_MAN,
    scale: 0.94,
    position: [-11.3, 0, 4.2],
    rotationY: Math.PI / 2,
    watchesGameIds: [POKER_GAME_ID],
  },
  {
    id: 'npc-vip-spectate-pk2',
    label: 'Pengunjung',
    roomId: 'vip_casino_room',
    behavior: 'spectate',
    avatar: NPC_AVATAR_ADVENTURE_WOMAN,
    scale: 0.92,
    position: [11.3, 0, 4.2],
    rotationY: -Math.PI / 2,
    watchesGameIds: [POKER_GAME_ID, BLACKJACK_GAME_ID],
  },

  // === CLASSIC BOARD LOUNGE (3 NPCs: 2 spectators + 1 stroller) ===
  {
    id: 'npc-board-walk-1',
    label: 'Pengunjung',
    roomId: 'classic_board_lounge',
    behavior: 'walk',
    avatar: NPC_AVATAR_LOUNGE_MAN,
    scale: 0.94,
    walkSpeed: 1.38,
    waypoints: [
      [-1.0, 6.2],
      [-1.2, -6.8],
      [1.2, -6.8],
      [1.0, 6.2],
    ],
  },
  {
    id: 'npc-board-spectate-mahjong',
    label: 'Penonton',
    roomId: 'classic_board_lounge',
    behavior: 'spectate',
    avatar: NPC_AVATAR_ADVENTURE_WOMAN,
    scale: 0.92,
    position: [11.4, 0, -3.6],
    rotationY: -Math.PI / 2,
    watchesGameIds: [MAHJONG_GAME_ID],
  },
  {
    id: 'npc-board-spectate-chess',
    label: 'Tamu Resort',
    roomId: 'classic_board_lounge',
    behavior: 'spectate',
    avatar: NPC_AVATAR_VIP_MAN,
    scale: 0.94,
    position: [-11.2, 0, -3.6],
    rotationY: Math.PI / 2,
    watchesGameIds: [CHESS_GAME_ID],
  },

  // === CARD CLUB ROOM (2 NPCs: 1 spectator + 1 stroller) ===
  {
    id: 'npc-card-walk-1',
    label: 'Pengunjung',
    roomId: 'card_club_room',
    behavior: 'walk',
    avatar: NPC_AVATAR_RESORT_MAN,
    scale: 0.94,
    walkSpeed: 1.36,
    waypoints: [
      [-1.0, 5.2],
      [-1.0, -6.4],
      [1.0, -6.4],
      [1.0, 5.2],
    ],
  },
  {
    id: 'npc-card-spectate-capsa',
    label: 'Penonton',
    roomId: 'card_club_room',
    behavior: 'spectate',
    avatar: NPC_AVATAR_CASUAL_WOMAN,
    scale: 0.92,
    position: [-9.2, 0, -1.6],
    rotationY: Math.PI / 2,
    watchesGameIds: [CAPSA_BANTING_GAME_ID],
  },
];

const NPC_RADIUS = 0.44;
const CLAP_EMOTES = ['👏', '👏 Mantap!', '🔥', '👏 GG!'] as const;

const WalkingAmbientNpc: React.FC<{
  spec: AmbientNpcSpec;
  placements: TablePlacement[];
  castShadow: boolean;
}> = ({ spec, placements, castShadow }) => {
  const waypoints = spec.waypoints ?? [[0, 0]];
  const groupRef = useRef<THREE.Group>(null);
  const posRef = useRef(new THREE.Vector3(waypoints[0][0], 0, waypoints[0][1]));
  const rotYRef = useRef(0);
  const wpIndexRef = useRef(waypoints.length > 1 ? 1 : 0);
  const pauseTimerRef = useRef(0.6);
  const isMovingRef = useRef(false);
  const [isMoving, setIsMoving] = useState(false);
  const [hovered, setHovered] = useState(false);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.08);
    const bounds = getRoomWalkBounds(spec.roomId);
    const staticObstacles = getRoomStaticObstacles(spec.roomId);

    if (pauseTimerRef.current > 0) {
      pauseTimerRef.current -= dt;
      if (isMovingRef.current) {
        isMovingRef.current = false;
        setIsMoving(false);
      }
      if (groupRef.current) {
        groupRef.current.position.copy(posRef.current);
        groupRef.current.rotation.y = rotYRef.current;
      }
      return;
    }

    const [tx, tz] = waypoints[wpIndexRef.current];
    const toX = tx - posRef.current.x;
    const toZ = tz - posRef.current.z;
    const dist = Math.hypot(toX, toZ);

    if (dist < 0.35) {
      wpIndexRef.current = (wpIndexRef.current + 1) % waypoints.length;
      pauseTimerRef.current = 2.0 + Math.random() * 2.8;
      if (isMovingRef.current) {
        isMovingRef.current = false;
        setIsMoving(false);
      }
      return;
    }

    let dirX = toX / dist;
    let dirZ = toZ / dist;

    // Gentle tangential steering around tables & static obstacles before moving
    for (const p of placements) {
      const avoidDist = p.collisionRadius + NPC_RADIUS + 0.65;
      const dx = posRef.current.x - p.position[0];
      const dz = posRef.current.z - p.position[2];
      const d = Math.hypot(dx, dz);
      if (d < avoidDist && d > 0.001) {
        const push = (avoidDist - d) / avoidDist;
        dirX += (dx / d) * push * 1.65;
        dirZ += (dz / d) * push * 1.65;
      }
    }
    for (const obs of staticObstacles) {
      const avoidDist = obs.radius + NPC_RADIUS + 0.55;
      const dx = posRef.current.x - obs.x;
      const dz = posRef.current.z - obs.z;
      const d = Math.hypot(dx, dz);
      if (d < avoidDist && d > 0.001) {
        const push = (avoidDist - d) / avoidDist;
        dirX += (dx / d) * push * 1.65;
        dirZ += (dz / d) * push * 1.65;
      }
    }

    const dirLen = Math.hypot(dirX, dirZ) || 1;
    dirX /= dirLen;
    dirZ /= dirLen;

    const speed = spec.walkSpeed ?? 1.45;
    let nextX = posRef.current.x + dirX * speed * dt;
    let nextZ = posRef.current.z + dirZ * speed * dt;

    // Hard collision circle resolution (identical guarantee to LocalLobbyPlayer: never clips tables/furniture/walls)
    for (const p of placements) {
      const minDist = p.collisionRadius + NPC_RADIUS + 0.15;
      const dx = nextX - p.position[0];
      const dz = nextZ - p.position[2];
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const d = Math.sqrt(distSq) || 0.001;
        nextX = p.position[0] + (dx / d) * minDist;
        nextZ = p.position[2] + (dz / d) * minDist;
      }
    }
    for (const obs of staticObstacles) {
      const minDist = obs.radius + NPC_RADIUS + 0.12;
      const dx = nextX - obs.x;
      const dz = nextZ - obs.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const d = Math.sqrt(distSq) || 0.001;
        nextX = obs.x + (dx / d) * minDist;
        nextZ = obs.z + (dz / d) * minDist;
      }
    }

    nextX = THREE.MathUtils.clamp(nextX, bounds.minX + 0.3, bounds.maxX - 0.3);
    nextZ = THREE.MathUtils.clamp(nextZ, bounds.minZ + 0.3, bounds.maxZ - 0.3);

    const movedDist = Math.hypot(nextX - posRef.current.x, nextZ - posRef.current.z);
    posRef.current.set(nextX, 0, nextZ);

    const targetYaw = Math.atan2(dirX, dirZ);
    let diff = targetYaw - rotYRef.current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    rotYRef.current += diff * (1 - Math.exp(-dt * 8));

    const movingNow = movedDist > 0.002;
    if (isMovingRef.current !== movingNow) {
      isMovingRef.current = movingNow;
      setIsMoving(movingNow);
    }

    if (groupRef.current) {
      groupRef.current.position.copy(posRef.current);
      groupRef.current.rotation.y = rotYRef.current;
    }
  });

  return (
    <group
      ref={groupRef}
      position={[waypoints[0][0], 0, waypoints[0][1]]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <ToonAvatar3D
        config={spec.avatar}
        pose="standing"
        isMoving={isMoving}
        scale={spec.scale ?? 0.94}
        castShadow={castShadow}
        renderHeadOverlay={(headTopY) => (
          <FloatingNameTag
            name={spec.label}
            role="guest"
            position={[0, headTopY + 0.16, 0]}
            hovered={hovered}
            fadeStartDist={11}
            fadeEndDist={20}
            distanceFactor={9.4}
            zIndexRange={[6, 0]}
          />
        )}
      />
    </group>
  );
};

const StaticAmbientNpc: React.FC<{
  spec: AmbientNpcSpec;
  latestAnnouncement: ResortAnnouncement | null;
  castShadow: boolean;
}> = ({ spec, latestAnnouncement, castShadow }) => {
  const [hovered, setHovered] = useState(false);
  const [clapNonce, setClapNonce] = useState(0);
  const [clapBubble, setClapBubble] = useState<string | null>(null);
  const [lookYaw, setLookYaw] = useState(0);
  const lastHandledAnnouncementId = useRef<string | null>(null);

  // Subtle ambient head look-around so seated/spectator NPCs feel alive
  useEffect(() => {
    const interval = window.setInterval(() => {
      setLookYaw((Math.random() - 0.5) * 0.55);
    }, 3400 + Math.floor(Math.random() * 2400));
    return () => window.clearInterval(interval);
  }, []);

  // React with applause emote + wave/celebrate clip whenever a win announcement happens!
  useEffect(() => {
    if (!latestAnnouncement) return;
    if (lastHandledAnnouncementId.current === latestAnnouncement.id) return;
    lastHandledAnnouncementId.current = latestAnnouncement.id;

    const matchesInterest =
      !spec.watchesGameIds ||
      spec.watchesGameIds.includes(latestAnnouncement.gameId) ||
      latestAnnouncement.roomId === spec.roomId;

    // Spectators watching the winning game always applaud; seated Atrium guests applaud 70% of big wins
    if (!matchesInterest && spec.behavior === 'spectate') return;
    if (spec.behavior === 'sit' && Math.random() > 0.75) return;

    const delay = 180 + Math.floor(Math.random() * 550);
    const startTimer = window.setTimeout(() => {
      const bubble = CLAP_EMOTES[Math.floor(Math.random() * CLAP_EMOTES.length)];
      setClapNonce((n) => n + 1);
      setClapBubble(bubble);
    }, delay);
    const clearTimer = window.setTimeout(() => {
      setClapBubble(null);
    }, delay + 2900);

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(clearTimer);
    };
  }, [latestAnnouncement, spec.behavior, spec.roomId, spec.watchesGameIds]);

  const pos = spec.position ?? [0, 0, 0];
  const rotY = spec.rotationY ?? 0;

  return (
    <group
      position={pos}
      rotation={[0, rotY, 0]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <ToonAvatar3D
        config={spec.avatar}
        pose={spec.behavior === 'sit' ? 'seated' : 'standing'}
        scale={spec.scale ?? 0.93}
        castShadow={castShadow}
        lookAtYaw={lookYaw}
        reaction={clapNonce > 0 ? 'celebrate' : null}
        reactionNonce={clapNonce}
        renderHeadOverlay={(headTopY) => (
          <>
            <FloatingNameTag
              name={spec.label}
              role="guest"
              position={[0, headTopY + 0.16, 0]}
              hovered={hovered}
              fadeStartDist={11}
              fadeEndDist={20}
              distanceFactor={9.4}
              zIndexRange={[6, 0]}
            />
            {clapBubble && (
              <SpeechBubble3D
                key={`clap-${clapNonce}`}
                text={clapBubble}
                kind={clapBubble.length <= 2 ? 'icon' : 'text'}
                position={[0, headTopY + 0.5, 0]}
                distanceFactor={8.8}
              />
            )}
          </>
        )}
      />
    </group>
  );
};

export interface AmbientResortNPCsProps {
  currentRoom: RoomId;
  isSoloRoom: boolean;
  placements: TablePlacement[];
  latestAnnouncement: ResortAnnouncement | null;
  isMobileGPU?: boolean;
}

export const AmbientResortNPCs: React.FC<AmbientResortNPCsProps> = ({
  currentRoom,
  isSoloRoom,
  placements,
  latestAnnouncement,
  isMobileGPU = false,
}) => {
  const roomNpcs = useMemo(
    () => (isSoloRoom ? [] : AMBIENT_NPC_SPECS.filter((n) => n.roomId === currentRoom)),
    [currentRoom, isSoloRoom]
  );

  if (roomNpcs.length === 0) return null;

  return (
    <group>
      {roomNpcs.map((spec) =>
        spec.behavior === 'walk' ? (
          <WalkingAmbientNpc
            key={spec.id}
            spec={spec}
            placements={placements}
            castShadow={!isMobileGPU}
          />
        ) : (
          <StaticAmbientNpc
            key={spec.id}
            spec={spec}
            latestAnnouncement={latestAnnouncement}
            castShadow={!isMobileGPU}
          />
        )
      )}
    </group>
  );
};
