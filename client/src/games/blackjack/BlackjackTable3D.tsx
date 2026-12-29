import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  BLACKJACK_CHIP_DENOMINATIONS,
  BLACKJACK_MAX_BET,
  BlackjackChipDenomination,
  BlackjackClientState,
  BlackjackHandOutcome,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  generateRandomAvatarConfig,
  SeatIndex,
} from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import { DEALER_NPC_AVATAR, ToonAvatar3D } from '../../core/avatar/ToonAvatar3D';
import { FloatingNameTag } from '../../core/components/FloatingNameTag';
import { SpeechBubble3D } from '../../core/components/SpeechBubble3D';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { triggerCameraShake } from '../../core/scene/cameraShake';
import {
  ClimaxGoldenBurst3D,
  computeSeatLookAtYaw,
  FlyingArcItem,
  TableFlyingArcs3D,
  TurnSpotlight3D,
} from '../../core/scene/TableJuiceEffects';
import { usePlatformStore } from '../../core/usePlatformStore';
import {
  BJ_ARC_CENTER_Z,
  BJ_BET_CIRCLE_RADIUS,
  BJ_CARD_ZONE_RADIUS,
  BJ_CHAIR_RADIUS,
  BJ_CHIP_RACK_RADIUS,
  BJ_DISCARD_POS,
  BJ_FELT_RADIUS,
  BJ_RAIL_OUTER_RADIUS,
  BJ_SEAT_ANGLES,
  BJ_SHOE_POS,
  BJ_TABLE_Y,
  seatArcPoint,
} from './blackjackLayout';
import {
  CasinoChipStack3D,
  CHIP_HEIGHT,
  DraggableChipPile3D,
  SingleCasinoChip3D,
} from './BlackjackChip3D';
import { PlayingCard3D } from './PlayingCard3D';

const DRAG_THRESHOLD_PX = 6;
const BET_DROP_RADIUS = 0.52;

const DEALER_AVATAR_CONFIG = DEALER_NPC_AVATAR;

const OUTCOME_BADGE_MAP: Record<
  Exclude<BlackjackHandOutcome, 'pending'>,
  { label: string; className: string }
> = {
  blackjack: {
    label: 'BLACKJACK 3:2!',
    className: 'bg-amber-400 text-[#1c1202] border-amber-200',
  },
  win: {
    label: 'MENANG',
    className: 'bg-emerald-500 text-[#041d14] border-emerald-200',
  },
  push: {
    label: 'SERI (PUSH)',
    className: 'bg-sky-400 text-slate-950 border-sky-200',
  },
  lose: {
    label: 'KALAH',
    className: 'bg-rose-600 text-white border-rose-300',
  },
  bust: {
    label: 'BUST',
    className: 'bg-rose-700 text-white border-rose-300',
  },
};

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  spreadRad: number,
  font: string,
  color: string
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = text.split('');
  const step = spreadRad / Math.max(1, chars.length - 1);
  const startAngle = Math.PI / 2 + spreadRad / 2;

  for (let i = 0; i < chars.length; i++) {
    const angle = startAngle - i * step;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle - Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Tekstur felt kasino prosedural (hijau zamrud atau merah ruby) lengkap dengan teks aturan lengkung.
 */
function createFeltMarkingsTexture(isRedFelt: boolean): THREE.CanvasTexture {
  const W = 1024;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Plane mencakup world X in [-1.7, 1.7] (width 3.4) dan world Z in [-0.82, 1.18] (height 2.0)
  const worldToCanvas = (wx: number, wz: number): [number, number] => {
    const u = (wx + 1.7) / 3.4;
    const v = (wz + 0.82) / 2.0;
    return [u * W, v * H];
  };

  ctx.clearRect(0, 0, W, H);

  // Clip ke bentuk meja melengkung agar sudut di luar meja transparan
  const [cx, cy] = worldToCanvas(0, BJ_ARC_CENTER_Z);
  const rPx = (BJ_FELT_RADIUS / 3.4) * W;
  const [, backY] = worldToCanvas(0, -0.82);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx + rPx, backY);
  ctx.lineTo(cx + rPx, cy);
  ctx.arc(cx, cy, rPx, 0, Math.PI, false);
  ctx.lineTo(cx - rPx, backY);
  ctx.closePath();
  ctx.clip();

  // Gradasi felt kasino mewah
  const grad = ctx.createRadialGradient(cx, cy + rPx * 0.25, 30, cx, cy + rPx * 0.2, rPx * 1.15);
  if (isRedFelt) {
    grad.addColorStop(0, '#9b1c2e');
    grad.addColorStop(0.6, '#741322');
    grad.addColorStop(1, '#4c0b16');
  } else {
    grad.addColorStop(0, '#147a52');
    grad.addColorStop(0.6, '#0d5a3c');
    grad.addColorStop(1, '#073b27');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Garis hias emas lengkung di dalam meja
  ctx.strokeStyle = 'rgba(232, 196, 108, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.94, 0.08, Math.PI - 0.08, false);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 196, 108, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.44, 0.14, Math.PI - 0.14, false);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.58, 0.12, Math.PI - 0.12, false);
  ctx.stroke();

  // Teks lengkung kasino klasik
  drawArcText(
    ctx,
    'BLACKJACK PAYS 3 TO 2',
    cx,
    cy,
    rPx * 0.36,
    1.55,
    '800 22px "Trebuchet MS", system-ui, sans-serif',
    'rgba(244, 214, 134, 0.9)'
  );
  drawArcText(
    ctx,
    'DEALER MUST STAND ON ALL 17s',
    cx,
    cy,
    rPx * 0.51,
    1.42,
    '700 17px "Trebuchet MS", system-ui, sans-serif',
    'rgba(245, 240, 224, 0.78)'
  );

  // 4 Lingkaran Taruhan (Betting Circles) di felt
  ([0, 1, 2, 3] as SeatIndex[]).forEach((seatIdx) => {
    const [bx, bz] = seatArcPoint(seatIdx, BJ_BET_CIRCLE_RADIUS);
    const [px, py] = worldToCanvas(bx, bz);
    const circleR = (0.145 / 3.4) * W;

    ctx.beginPath();
    ctx.arc(px, py, circleR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(234, 197, 106, 0.85)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, circleR * 0.74, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(234, 197, 106, 0.45)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(245, 224, 160, 0.75)';
    ctx.font = '700 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BET', px, py);
  });

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cincin Betting Circle bercahaya yang berdenyut saat fase taruhan atau saat chip 3D diseret di atasnya.
 */
const BettingCircleHighlight: React.FC<{
  position: [number, number, number];
  isDropHover: boolean;
  isDragging: boolean;
}> = ({ position, isDropHover, isDragging }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * (isDropHover ? 9 : 4.5));
    if (ringRef.current) {
      const s = isDropHover ? 1.14 + pulse * 0.06 : isDragging ? 1.06 + pulse * 0.04 : 1 + pulse * 0.03;
      ringRef.current.scale.set(s, s, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.95 : isDragging ? 0.82 : 0.45 + pulse * 0.3;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.42 : isDragging ? 0.24 : 0.12 + pulse * 0.08;
    }
  });

  const color = isDropHover ? '#fbbf24' : '#34d399';

  return (
    <group position={position}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.155, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.2}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <ringGeometry args={[0.15, 0.195, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.7}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
    </group>
  );
};

const BlackjackChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  chips: number;
  isTurn: boolean;
  isLocalPlayer: boolean;
  hideAvatarMesh: boolean;
  showOpponentBadge: boolean;
  lookAtYaw: number;
  gameReaction: AvatarReactionType | null;
  gameReactionNonce: number;
}> = ({
  seatIndex,
  playerId,
  nickname,
  avatarConfig,
  isBot,
  botDifficulty,
  botTakeover,
  connected,
  chips,
  isTurn,
  isLocalPlayer,
  hideAvatarMesh,
  showOpponentBadge,
  lookAtYaw,
  gameReaction,
  gameReactionNonce,
}) => {
  const occupied = nickname !== null;
  const [hovered, setHovered] = useState(false);
  const emote = usePlatformStore((s) => (playerId ? s.activeEmotes[playerId] ?? null : null));
  const angle = BJ_SEAT_ANGLES[seatIndex];
  const [cx, cz] = seatArcPoint(seatIndex, BJ_CHAIR_RADIUS);
  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`bj-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  // Anti-overlap: JANGAN pernah merender label 3D melayang untuk pemain lokal!
  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    isBot ? (botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU') : null,
    botTakeover ? 'AUTO' : null,
    !connected && !isBot ? 'OFF' : null,
    `$${chips.toLocaleString('id-ID')}`,
  ].filter(Boolean);

  return (
    <group position={[cx, 0, cz]} rotation={[0, angle, 0]}>
      {/* Kursi kasino Bright Luxury */}
      <group>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.3, 0.28, 0.09, 20]} />
          <meshStandardMaterial
            color={isTurn ? '#D97706' : '#244F8C'}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 0.84, 0.24]} castShadow>
          <boxGeometry args={[0.54, 0.66, 0.08]} />
          <meshStandardMaterial color="#8A5A38" roughness={0.55} />
        </mesh>
        {/* Tiang penyangga kursi kasino beraksen kuningan */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.06, 0.42, 12]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.055, 0]} receiveShadow>
          <cylinderGeometry args={[0.24, 0.26, 0.05, 18]} />
          <meshStandardMaterial color="#70462A" metalness={0.25} roughness={0.5} />
        </mesh>
      </group>

      {/* Avatar 3D Modular Quaternius — disembunyikan pada FPV lokal agar kartu & chip bebas halangan */}
      {occupied && !hideAvatarMesh && (
        <group
          position={[0, 0.49, 0.02]}
          rotation={[0, Math.PI, 0]}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <ToonAvatar3D
            config={avatarConfig ?? fallbackAvatar}
            pose="seated"
            isTurn={isTurn}
            scale={0.95}
            lookAtYaw={lookAtYaw}
            reaction={effectiveReaction}
            reactionNonce={effectiveReactionNonce}
            renderHeadOverlay={(headTopY) => (
              <>
                {shouldRender3DBadge && nickname && (
                  <FloatingNameTag
                    name={nickname}
                    role={isBot ? 'bot' : 'player'}
                    playerId={playerId ?? undefined}
                    subtext={subParts.join(' · ')}
                    position={[0, headTopY + 0.18, 0]}
                    hovered={hovered}
                    isTurn={isTurn}
                    distanceFactor={8.5}
                    zIndexRange={[10, 0]}
                  />
                )}
                {emote && (
                  <SpeechBubble3D
                    key={emote.id}
                    text={emote.bubbleText}
                    kind={emote.kind}
                    position={[0, headTopY + 0.52, 0]}
                    distanceFactor={8.0}
                  />
                )}
              </>
            )}
          />
        </group>
      )}

      {occupied && hideAvatarMesh && emote && (
        <SpeechBubble3D
          key={emote.id}
          text={emote.bubbleText}
          kind={emote.kind}
          position={[0, 1.48, -0.5]}
          distanceFactor={7.6}
        />
      )}
    </group>
  );
};

interface ChipDragState {
  value: BlackjackChipDenomination;
  localX: number;
  localZ: number;
  overDropZone: boolean;
}

export const BlackjackTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onSit,
  onAction,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const bankruptPlayerStoodUp = usePlatformStore((s) => s.bankruptPlayerStoodUp);
  const state = isActiveTable ? (gameState as BlackjackClientState | null) : null;

  const [flyingArcs, setFlyingArcs] = useState<FlyingArcItem[]>([]);
  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Partial<Record<SeatIndex, { type: AvatarReactionType; nonce: number }>>
  >({});

  const prevCardCountRef = useRef(0);
  const prevSeatBetsRef = useRef<Record<number, number>>({});
  const prevTurnSeatRef = useRef<SeatIndex | null>(null);
  const prevSubPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActiveTable || !state) return;

    // 1. Card deal flip SFX
    const totalCards =
      state.dealer.cards.length +
      state.seats.reduce(
        (sum, s) => sum + s.hands.reduce((hs, h) => hs + h.cards.length, 0),
        0
      );
    if (totalCards > prevCardCountRef.current) {
      soundManager.playCardFlip();
    }
    prevCardCountRef.current = totalCards;

    // 2. Chip clink + parabolic arc when a seat increases bet
    for (const s of state.seats) {
      const curBet =
        state.subPhase === 'betting'
          ? s.pendingBet
          : s.hands.reduce((acc, h) => acc + h.bet, 0);
      const prevBet = prevSeatBetsRef.current[s.seatIndex] ?? 0;
      if (curBet > prevBet) {
        soundManager.playChipClink(2);
        const [rx, rz] = seatArcPoint(s.seatIndex, BJ_CHIP_RACK_RADIUS);
        const [bx, bz] = seatArcPoint(s.seatIndex, BJ_BET_CIRCLE_RADIUS);
        setFlyingArcs((prev) => [
          ...prev.slice(-6),
          {
            id: `bj-chip-${s.seatIndex}-${Date.now()}-${Math.random()}`,
            kind: 'chip',
            from: [rx, BJ_TABLE_Y + 0.08, rz],
            to: [bx, BJ_TABLE_Y + 0.06, bz],
            arcHeight: 0.28,
            durationSec: 0.32,
            color: '#F59E0B',
          },
        ]);
      }
      prevSeatBetsRef.current[s.seatIndex] = curBet;
    }

    // 3. Turn chime for local player
    if (
      state.subPhase === 'player_turn' &&
      state.activeTurnSeat !== prevTurnSeatRef.current &&
      viewerSeat !== null &&
      state.activeTurnSeat === viewerSeat
    ) {
      soundManager.playTurnChime();
    }
    prevTurnSeatRef.current =
      state.subPhase === 'player_turn' ? state.activeTurnSeat : null;

    // 4. Blackjack 21 / Win / Bust climax & reactions at round end
    if (state.subPhase === 'round_end' && prevSubPhaseRef.current !== 'round_end') {
      let anyBlackjack = false;
      let anyWin = false;
      let localBusted = false;
      const nextReactions: Partial<
        Record<SeatIndex, { type: AvatarReactionType; nonce: number }>
      > = {};
      const now = Date.now();

      for (const s of state.seats) {
        const hasBJ = s.hands.some((h) => h.outcome === 'blackjack' || h.isBlackjack);
        const hasWin = s.hands.some((h) => h.outcome === 'win' || h.outcome === 'blackjack');
        const hasBust = s.hands.some((h) => h.outcome === 'bust' || h.isBust);
        if (hasBJ) anyBlackjack = true;
        if (hasWin) anyWin = true;
        if (hasBust && s.seatIndex === viewerSeat) localBusted = true;
        if (hasWin) {
          nextReactions[s.seatIndex] = { type: 'celebrate', nonce: now };
        } else if (hasBust) {
          nextReactions[s.seatIndex] = { type: 'shake', nonce: now };
        }
      }
      setSeatReactions((prev) => ({ ...prev, ...nextReactions }));

      if (anyBlackjack) {
        soundManager.playClimaxBurst();
        triggerCameraShake(0.09, 0.5);
        setClimaxNonce((n) => n + 1);
      } else if (anyWin) {
        soundManager.playWinFanfare();
      } else if (localBusted) {
        soundManager.playLossSoft();
      }
    }
    prevSubPhaseRef.current = state.subPhase;
  }, [isActiveTable, state, viewerSeat]);

  const removeFlyingArc = useCallback((id: string) => {
    setFlyingArcs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const isRedFelt = table.tableId.endsWith('-2');
  const cardBackTheme = isRedFelt ? 'navy' : 'crimson';

  const [chipDrag, setChipDrag] = useState<ChipDragState | null>(null);
  const dragRuntimeRef = useRef<{
    active: boolean;
    pointerId: number;
    pointerType: string;
    startedDragging: boolean;
    value: BlackjackChipDenomination;
    startClientX: number;
    startClientY: number;
    overDropZone: boolean;
  } | null>(null);

  const localSeatData =
    viewerSeat !== null && state ? state.seats[viewerSeat] ?? null : null;
  const canLocalBet = Boolean(
    isActiveTable &&
      !bankruptCutscene &&
      state &&
      state.subPhase === 'betting' &&
      !state.isPaused &&
      localSeatData &&
      localSeatData.participating &&
      !localSeatData.betConfirmed
  );

  // Geometri meja Blackjack 3D melengkung (felt body + padded leather armrest rail)
  const { tableBodyGeo, armrestRailGeo } = useMemo(() => {
    const r = BJ_FELT_RADIUS;
    const cy = -BJ_ARC_CENTER_Z; // +0.55 dalam ruang XY sebelum rotasi X(-PI/2)
    const backY = 0.82; // worldZ = -0.82

    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(r, backY);
    bodyShape.lineTo(r, cy);
    bodyShape.absarc(0, cy, r, 0, -Math.PI, true);
    bodyShape.lineTo(-r, backY);
    bodyShape.closePath();

    const body = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 48,
    });

    // Armrest kulit empuk melengkung di pinggiran pemain
    const outerR = BJ_RAIL_OUTER_RADIUS;
    const innerR = BJ_FELT_RADIUS - 0.02;
    const railShape = new THREE.Shape();
    railShape.moveTo(outerR, backY + 0.04);
    railShape.lineTo(outerR, cy);
    railShape.absarc(0, cy, outerR, 0, -Math.PI, true);
    railShape.lineTo(-outerR, backY + 0.04);
    railShape.lineTo(-innerR, backY + 0.04);
    railShape.lineTo(-innerR, cy);
    railShape.absarc(0, cy, innerR, -Math.PI, 0, false);
    railShape.lineTo(innerR, backY + 0.04);
    railShape.closePath();

    const rail = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.115,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 48,
    });

    return { tableBodyGeo: body, armrestRailGeo: rail };
  }, []);

  const feltTexture = useMemo(() => createFeltMarkingsTexture(isRedFelt), [isRedFelt]);

  useEffect(() => {
    return () => {
      tableBodyGeo.dispose();
      armrestRailGeo.dispose();
      feltTexture.dispose();
    };
  }, [tableBodyGeo, armrestRailGeo, feltTexture]);

  // Raycast pointer ke bidang permukaan meja Blackjack
  const raycastTableLocal = useCallback(
    (clientX: number, clientY: number): { localX: number; localZ: number } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const plane = new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -(position[1] + BJ_TABLE_Y + 0.05)
      );
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plane, hit)) return null;
      return {
        localX: hit.x - position[0],
        localZ: hit.z - position[2],
      };
    },
    [camera, gl.domElement, position]
  );

  // Listener global Drag-and-Drop 3D Chip -> Betting Circle (isolated by pointerId)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || viewerSeat === null || e.pointerId !== rt.pointerId) return;

      const dx = e.clientX - rt.startClientX;
      const dy = e.clientY - rt.startClientY;
      const threshold = rt.pointerType === 'touch' ? 11 : DRAG_THRESHOLD_PX;
      if (!rt.startedDragging) {
        if (Math.hypot(dx, dy) < threshold) return;
        rt.startedDragging = true;
        onDragStateChange(true);
        document.body.style.cursor = 'grabbing';
      }

      const hit = raycastTableLocal(e.clientX, e.clientY);
      if (!hit) return;

      const [bx, bz] = seatArcPoint(viewerSeat, BJ_BET_CIRCLE_RADIUS);
      const dist = Math.hypot(hit.localX - bx, hit.localZ - bz);
      const overDropZone = dist <= BET_DROP_RADIUS;
      rt.overDropZone = overDropZone;

      setChipDrag({
        value: rt.value,
        localX: Math.max(-1.65, Math.min(1.65, hit.localX)),
        localZ: Math.max(-0.75, Math.min(1.25, hit.localZ)),
        overDropZone,
      });
    };

    const finishDrag = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || e.pointerId !== rt.pointerId) return;

      const wasDragging = rt.startedDragging;
      const chipVal = rt.value;
      const shouldPlace = !wasDragging || rt.overDropZone;

      dragRuntimeRef.current = null;
      setChipDrag(null);

      if (wasDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }

      // 1x klik/tap pada chip ATAU dilepas di atas Betting Circle -> langsung pasang taruhan!
      if (shouldPlace && canLocalBet) {
        onAction({ type: 'place_bet', amount: chipVal });
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [canLocalBet, onAction, onDragStateChange, raycastTableLocal, viewerSeat]);

  // Bersihkan status drag jika fase taruhan selesai
  useEffect(() => {
    if (!canLocalBet) {
      if (dragRuntimeRef.current?.startedDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      setChipDrag(null);
    }
  }, [canLocalBet, onDragStateChange]);

  const handleChipPointerDown = (
    e: ThreeEvent<PointerEvent>,
    value: BlackjackChipDenomination
  ) => {
    if (!canLocalBet || !localSeatData) return;
    if (e.button !== 0) return;
    if (localSeatData.chips < value) return;
    if (localSeatData.pendingBet + value > BLACKJACK_MAX_BET) return;

    dragRuntimeRef.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startedDragging: false,
      value,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
      overDropZone: false,
    };
  };

  // Hitung tinggi tumpukan kartu di dalam 3D Shoe berdasarkan sisa kartu
  const shoeFillRatio = state ? Math.max(0.08, state.shoeRemaining / state.shoeTotal) : 0.85;

  return (
    <group position={position}>
      {/* === MEJA BLACKJACK 3D MELENGKUNG (Strict Y Layers — ZERO Z-Fighting!) === */}
      <group>
        {/* Badan utama meja melengkung (top bevel berakhir di Y = BJ_TABLE_Y = 0.86) */}
        <mesh
          geometry={tableBodyGeo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y - 0.1, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={isRedFelt ? '#7D1E2D' : '#125E41'}
            roughness={0.82}
            metalness={0.04}
          />
        </mesh>

        {/* Permukaan felt bermotif & bertuliskan aturan 3:2 (Y = BJ_TABLE_Y + 0.03 = 0.89 — tegas di atas badan meja!) */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y + 0.03, 0.18]}
          receiveShadow
        >
          <planeGeometry args={[3.4, 2.0]} />
          <meshStandardMaterial
            map={feltTexture}
            transparent
            roughness={0.88}
            metalness={0.02}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        {/* Sandaran tangan kulit cognac hangat melengkung */}
        <mesh
          geometry={armrestRailGeo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y - 0.055, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#7C442C" roughness={0.44} metalness={0.08} />
        </mesh>

        {/* Lis kayu mahoni hangat di sisi belakang (sisi Dealer) */}
        <mesh position={[0, BJ_TABLE_Y + 0.015, -0.84]} castShadow receiveShadow>
          <boxGeometry args={[3.7, 0.12, 0.1]} />
          <meshStandardMaterial color="#96613C" roughness={0.46} metalness={0.1} />
        </mesh>

        {/* Dua pilar kaki meja kasino mewah beraksen emas */}
        {[-0.82, 0.82].map((lx, idx) => (
          <group key={idx} position={[lx, 0, -0.05]}>
            <mesh position={[0, BJ_TABLE_Y / 2 - 0.04, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.14, 0.2, BJ_TABLE_Y - 0.08, 20]} />
              <meshStandardMaterial color="#7A4A2B" roughness={0.5} metalness={0.12} />
            </mesh>
            <mesh position={[0, 0.06, 0]} receiveShadow>
              <cylinderGeometry args={[0.38, 0.42, 0.09, 24]} />
              <meshStandardMaterial color="#6A4025" roughness={0.48} metalness={0.18} />
            </mesh>
            <mesh position={[0, 0.12, 0]}>
              <cylinderGeometry args={[0.24, 0.26, 0.04, 20]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.28} />
            </mesh>
          </group>
        ))}

        {/* Palang penghubung bawah */}
        <mesh position={[0, 0.26, -0.05]} castShadow>
          <boxGeometry args={[1.64, 0.08, 0.1]} />
          <meshStandardMaterial color="#8A5A38" roughness={0.52} />
        </mesh>
      </group>

      {/* === PERALATAN DEALER (6-DECK SHOE, CHIP TRAY, DISCARD TRAY, DEALER AVATAR) === */}
      <group>
        {/* 6-Deck Casino Shoe (kanan Dealer) */}
        <group position={[BJ_SHOE_POS[0], BJ_TABLE_Y + 0.032, BJ_SHOE_POS[2]]} rotation={[0, -0.35, 0]}>
          <mesh position={[0, 0.075, 0]} castShadow>
            <boxGeometry args={[0.28, 0.15, 0.48]} />
            <meshStandardMaterial color="#3B3029" roughness={0.35} metalness={0.3} />
          </mesh>
          {/* Tumpukan kartu terlihat di dalam shoe */}
          <mesh position={[0, 0.075, 0.04]}>
            <boxGeometry args={[0.22, 0.125, 0.36 * shoeFillRatio]} />
            <meshStandardMaterial color="#f5f0e4" roughness={0.5} />
          </mesh>
          {/* Penutup akrilik atas shoe */}
          <mesh position={[0, 0.155, 0]}>
            <boxGeometry args={[0.29, 0.015, 0.5]} />
            <meshStandardMaterial color="#cbd5e1" transparent opacity={0.35} roughness={0.1} />
          </mesh>
        </group>

        {/* Discard Tray (kiri Dealer) */}
        <group position={[BJ_DISCARD_POS[0], BJ_TABLE_Y + 0.032, BJ_DISCARD_POS[2]]} rotation={[0, 0.35, 0]}>
          <mesh position={[0, 0.015, 0]} castShadow>
            <boxGeometry args={[0.27, 0.03, 0.36]} />
            <meshStandardMaterial color="#4A3B31" roughness={0.4} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.07, -0.16]}>
            <boxGeometry args={[0.27, 0.13, 0.025]} />
            <meshStandardMaterial color="#cbd5e1" transparent opacity={0.32} roughness={0.15} />
          </mesh>
          {state && state.shoeTotal - state.shoeRemaining > 4 && (
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry
                args={[
                  0.21,
                  Math.min(0.12, ((state.shoeTotal - state.shoeRemaining) / state.shoeTotal) * 0.16),
                  0.3,
                ]}
              />
              <meshStandardMaterial color="#eae2d0" roughness={0.55} />
            </mesh>
          )}
        </group>

        {/* Dealer Bank Chip Rack */}
        <group position={[0, BJ_TABLE_Y + 0.032, -0.7]}>
          <mesh position={[0, 0.025, 0]} castShadow>
            <boxGeometry args={[0.92, 0.05, 0.22]} />
            <meshStandardMaterial color="#3B2E26" roughness={0.42} metalness={0.28} />
          </mesh>
          {BLACKJACK_CHIP_DENOMINATIONS.map((denom, i) => (
            <group key={denom} position={[(i - 2) * 0.165, 0.05, 0]}>
              {[0, 1, 2, 3].map((l) => (
                <SingleCasinoChip3D
                  key={l}
                  value={denom}
                  position={[0, CHIP_HEIGHT * (l + 0.5), 0]}
                  scale={0.85}
                />
              ))}
            </group>
          ))}
        </group>

        {/* Dealer Quaternius Suit Avatar berdiri di belakang sisi lurus menghadap pemain (+Z) */}
        <group position={[0, 0, -1.28]}>
          <ToonAvatar3D
            config={DEALER_AVATAR_CONFIG}
            pose="standing"
            scale={0.96}
            renderHeadOverlay={(headTopY) => (
              <FloatingNameTag
                name="Dealer"
                role="npc"
                position={[0, headTopY + 0.18, 0]}
                distanceFactor={8.8}
                zIndexRange={[8, 0]}
              />
            )}
          />
        </group>

        {/* Kartu Dealer di atas meja + badge nilai Dealer */}
        {state && state.dealer.cards.length > 0 && (
          <group>
            {state.dealer.cards.map((card, idx) => {
              const count = state.dealer.cards.length;
              const spacing = 0.25;
              const startX = -((count - 1) * spacing) / 2;
              return (
                <PlayingCard3D
                  key={card.id}
                  card={card}
                  spawnPosition={BJ_SHOE_POS}
                  targetPosition={[startX + idx * spacing, BJ_TABLE_Y + 0.068 + idx * 0.004, -0.32]}
                  rotationY={0}
                  backTheme={cardBackTheme}
                />
              );
            })}

            {/* Label nilai tangan Dealer tepat di belakang kartu Dealer (tidak menutupi kartu pemain) */}
            <Html className="scene-3d-html" position={[0, BJ_TABLE_Y + 0.14, -0.54]} center zIndexRange={[10, 0]}>
              <div
                className={`pointer-events-none select-none rounded-md px-2 py-0.5 text-[clamp(9px,2.1vh,11px)] font-extrabold border shadow-md whitespace-nowrap leading-tight ${
                  state.dealer.isBust
                    ? 'bg-rose-600/95 border-rose-300 text-white'
                    : state.dealer.isBlackjack
                    ? 'bg-amber-400 text-[#1c1202] border-amber-100'
                    : 'bg-[#081711]/95 border-amber-400/50 text-amber-200'
                }`}
              >
                DEALER:{' '}
                {state.dealer.holeRevealed
                  ? state.dealer.isBlackjack
                    ? 'BLACKJACK 21'
                    : state.dealer.isBust
                    ? `BUST (${state.dealer.visibleTotal})`
                    : `${state.dealer.visibleIsSoft ? 'Soft ' : ''}${state.dealer.visibleTotal}`
                  : `${state.dealer.visibleTotal} + ?`}
              </div>
            </Html>
          </group>
        )}
      </group>

      {/* Highlight giliran aktif realistis (LED pinggiran meja + cincin lantai lembut) + efek emas Blackjack 21 */}
      {isActiveTable && state?.subPhase === 'player_turn' && state.activeTurnSeat !== null && (
        <TurnSpotlight3D
          targetPosition={[
            seatArcPoint(state.activeTurnSeat, BJ_CARD_ZONE_RADIUS)[0],
            BJ_TABLE_Y,
            seatArcPoint(state.activeTurnSeat, BJ_CARD_ZONE_RADIUS)[1],
          ]}
          edgePosition={[
            seatArcPoint(state.activeTurnSeat, BJ_RAIL_OUTER_RADIUS - 0.1)[0],
            BJ_TABLE_Y + 0.048,
            seatArcPoint(state.activeTurnSeat, BJ_RAIL_OUTER_RADIUS - 0.1)[1],
          ]}
          edgeYaw={BJ_SEAT_ANGLES[state.activeTurnSeat]}
          chairPosition={[
            seatArcPoint(state.activeTurnSeat, BJ_CHAIR_RADIUS)[0],
            0,
            seatArcPoint(state.activeTurnSeat, BJ_CHAIR_RADIUS)[1],
          ]}
          tableY={BJ_TABLE_Y + 0.04}
          ringRadius={0.36}
          stripLength={0.76}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, BJ_TABLE_Y + 0.16, 0.1]} />
      <TableFlyingArcs3D items={flyingArcs} onComplete={removeFlyingArc} />

      {/* === 4 KURSI PEMAIN, KARTU, BETTING CIRCLE & CHIP 3D === */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const summarySeat = table.seats[seatIdx];
        const liveSeat = state?.seats[seatIdx] ?? null;
        const nickname = liveSeat?.nickname ?? summarySeat?.nickname ?? null;
        const isBot = liveSeat?.isBot ?? summarySeat?.isBot ?? false;
        const botDifficulty = liveSeat?.botDifficulty ?? summarySeat?.botDifficulty;
        const botTakeover = liveSeat?.botTakeover ?? summarySeat?.botTakeover ?? false;
        const connected = liveSeat?.connected ?? summarySeat?.connected ?? false;
        const chips = liveSeat?.chips ?? summarySeat?.score ?? 1000;

        const isLocalPlayer = isActiveTable && viewerSeat === seatIdx;
        const hideAvatarMesh = isLocalPlayer && (cameraMode === 'fpv' || bankruptPlayerStoodUp);
        const isTurn = Boolean(
          state &&
            ((state.subPhase === 'player_turn' && state.activeTurnSeat === seatIdx) ||
              (state.subPhase === 'betting' && liveSeat?.participating && !liveSeat.betConfirmed))
        );
        const angle = BJ_SEAT_ANGLES[seatIdx];
        const [betX, betZ] = seatArcPoint(seatIdx, BJ_BET_CIRCLE_RADIUS);

        const myChairPos = seatArcPoint(seatIdx, BJ_CHAIR_RADIUS);
        const activeTargetPos: [number, number] | null =
          state?.subPhase === 'player_turn' && state.activeTurnSeat !== null
            ? seatArcPoint(state.activeTurnSeat, BJ_CHAIR_RADIUS)
            : null;
        const lookAtYaw = computeSeatLookAtYaw(
          myChairPos,
          angle + Math.PI,
          isTurn ? null : activeTargetPos
        );
        const seatReact = seatReactions[seatIdx];

        // Total chip yang sedang ditaruhkan di Betting Circle kursi ini
        const activeBetChips =
          state?.subPhase === 'betting'
            ? liveSeat?.pendingBet ?? 0
            : liveSeat?.hands.reduce((acc, h) => acc + h.bet, 0) ?? 0;

        return (
          <group key={seatIdx}>
            {/* Kursi & Avatar */}
            <BlackjackChairWithAvatar
              seatIndex={seatIdx}
              playerId={liveSeat?.playerId ?? summarySeat?.playerId ?? null}
              nickname={nickname}
              avatarConfig={summarySeat?.avatarConfig}
              isBot={isBot}
              botDifficulty={botDifficulty}
              botTakeover={botTakeover}
              connected={connected}
              chips={chips}
              isTurn={isTurn}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={hideAvatarMesh}
              showOpponentBadge={isActiveTable}
              lookAtYaw={lookAtYaw}
              gameReaction={seatReact?.type ?? null}
              gameReactionNonce={seatReact?.nonce ?? 0}
            />

            {/* Highlight Betting Circle khusus pemain lokal saat fase taruhan */}
            {isLocalPlayer && canLocalBet && (
              <BettingCircleHighlight
                position={[betX, BJ_TABLE_Y + 0.05, betZ]}
                isDropHover={Boolean(chipDrag?.overDropZone)}
                isDragging={Boolean(chipDrag)}
              />
            )}

            {/* Tumpukan chip taruhan di dalam Betting Circle */}
            {activeBetChips > 0 && (
              <CasinoChipStack3D
                amount={activeBetChips}
                position={[betX, BJ_TABLE_Y + 0.036, betZ]}
              />
            )}

            {/* Tumpukan chip bankroll pemain */}
            {nickname && isLocalPlayer && canLocalBet && localSeatData ? (
              <group position={[0, 0, 0]}>
                {BLACKJACK_CHIP_DENOMINATIONS.map((denom, i) => {
                  const tangentOffset = (i - 2) * 0.155;
                  const cosA = Math.cos(angle);
                  const sinA = Math.sin(angle);
                  const [rx, rz] = seatArcPoint(seatIdx, BJ_CHIP_RACK_RADIUS);
                  const cx = rx + cosA * tangentOffset;
                  const cz = rz - sinA * tangentOffset;
                  const affordable =
                    localSeatData.chips >= denom &&
                    localSeatData.pendingBet + denom <= BLACKJACK_MAX_BET;

                  return (
                    <DraggableChipPile3D
                      key={denom}
                      value={denom}
                      position={[cx, BJ_TABLE_Y + 0.036, cz]}
                      enabled={affordable}
                      onPointerDown={handleChipPointerDown}
                    />
                  );
                })}
              </group>
            ) : nickname && chips > 0 ? (
              (() => {
                const [rx, rz] = seatArcPoint(seatIdx, BJ_CHIP_RACK_RADIUS);
                const cosA = Math.cos(angle);
                const sinA = Math.sin(angle);
                return (
                  <CasinoChipStack3D
                    amount={chips}
                    position={[rx + cosA * 0.24, BJ_TABLE_Y + 0.036, rz - sinA * 0.24]}
                    maxChipsPerColumn={6}
                  />
                );
              })()
            ) : null}

            {/* Kartu tangan pemain (mendukung 1 tangan atau 2 tangan Split) */}
            {liveSeat && liveSeat.hands.length > 0 && (
              <group>
                {liveSeat.hands.map((hand, handIdx) => {
                  const isSplit = liveSeat.hands.length > 1;
                  const splitShift = isSplit ? (handIdx === 0 ? -0.17 : 0.17) : 0;
                  const [zoneX, zoneZ] = seatArcPoint(seatIdx, BJ_CARD_ZONE_RADIUS);
                  const cosA = Math.cos(angle);
                  const sinA = Math.sin(angle);

                  const handCenterX = zoneX + cosA * splitShift;
                  const handCenterZ = zoneZ - sinA * splitShift;

                  const isActiveHand =
                    state?.subPhase === 'player_turn' &&
                    state.activeTurnSeat === seatIdx &&
                    state.activeHandIndex === handIdx;

                  const outcomeBadge =
                    hand.outcome !== 'pending' ? OUTCOME_BADGE_MAP[hand.outcome] : null;

                  return (
                    <group key={`seat-${seatIdx}-hand-${handIdx}`}>
                      {/* Sorotan emas di bawah tangan yang sedang aktif */}
                      {isActiveHand && (
                        <mesh
                          position={[handCenterX, BJ_TABLE_Y + 0.052, handCenterZ]}
                          rotation={[-Math.PI / 2, 0, -angle]}
                        >
                          <ringGeometry args={[0.17, 0.21, 24]} />
                          <meshBasicMaterial
                            color="#fbbf24"
                            transparent
                            opacity={0.85}
                            depthWrite={false}
                            polygonOffset
                            polygonOffsetFactor={-2}
                          />
                        </mesh>
                      )}

                      {hand.cards.map((card, cardIdx) => {
                        const fanRight = (cardIdx - (hand.cards.length - 1) * 0.35) * 0.075;
                        const fanForward = -cardIdx * 0.045;
                        const cx = handCenterX + cosA * fanRight + sinA * fanForward;
                        const cz = handCenterZ - sinA * fanRight + cosA * fanForward;
                        const cy = BJ_TABLE_Y + 0.068 + cardIdx * 0.006;

                        return (
                          <PlayingCard3D
                            key={card.id}
                            card={card}
                            spawnPosition={BJ_SHOE_POS}
                            targetPosition={[cx, cy, cz]}
                            rotationY={angle}
                            backTheme={cardBackTheme}
                            highlight={isActiveHand}
                          />
                        );
                      })}

                      {/* Badge ringkas nilai tangan (diletakkan di depan-dalam kartu agar tidak menutupi kartu atau chip) */}
                      <Html
                        className="scene-3d-html"
                        position={[
                          handCenterX - sinA * 0.24,
                          BJ_TABLE_Y + 0.11,
                          handCenterZ - cosA * 0.24,
                        ]}
                        center
                        zIndexRange={[9, 0]}
                      >
                        <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
                          <div
                            className={`rounded-md px-1.5 py-0.5 text-[clamp(8.5px,2vh,10.5px)] font-extrabold border shadow whitespace-nowrap leading-tight ${
                              hand.isBust
                                ? 'bg-rose-600/95 border-rose-300 text-white'
                                : hand.isBlackjack
                                ? 'bg-amber-400 border-amber-100 text-[#1c1202]'
                                : isActiveHand
                                ? 'bg-amber-500/95 border-amber-200 text-[#1c1202]'
                                : 'bg-[#071812]/90 border-white/25 text-white'
                            }`}
                          >
                            {hand.isBlackjack
                              ? 'BJ 21'
                              : hand.isBust
                              ? `BUST ${hand.total}`
                              : `${hand.isSoft ? 'Soft ' : ''}${hand.total}`}
                            {hand.isDoubled ? ' · 2×' : ''}
                          </div>
                          {outcomeBadge && (
                            <div
                              className={`rounded px-1.5 py-0.5 text-[clamp(8px,1.8vh,9.5px)] font-black border shadow whitespace-nowrap leading-tight ${outcomeBadge.className}`}
                            >
                              {outcomeBadge.label}
                              {hand.netProfit !== 0
                                ? ` ${hand.netProfit > 0 ? `+${hand.netProfit}` : hand.netProfit}`
                                : ''}
                            </div>
                          )}
                        </div>
                      </Html>
                    </group>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}

      {/* Chip 3D yang sedang melayang mengikuti kursor saat Drag-and-Drop */}
      {chipDrag && (
        <SingleCasinoChip3D
          value={chipDrag.value}
          position={[chipDrag.localX, BJ_TABLE_Y + 0.095, chipDrag.localZ]}
          scale={1.18}
          glowing
        />
      )}

      {/* Label meja di mode Casino Lounge */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.92, -0.35]} center zIndexRange={[5, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/94 border border-[#D4AF37]/80 px-2.5 py-1 text-center backdrop-blur-md shadow-lg whitespace-nowrap">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#123561] leading-tight">
              🂡 {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};
