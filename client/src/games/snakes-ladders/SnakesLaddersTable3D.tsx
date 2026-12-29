import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
  SNAKES_COLOR_HEX,
  SNAKES_COLOR_LABELS_ID,
  SNAKES_SEAT_COLORS,
} from '@3dgames/shared';
import type {
  CpuDifficulty,
  SeatIndex,
  SnakesBoardPortal,
  SnakesClientState,
} from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import { ToonAvatar3D } from '../../core/avatar/ToonAvatar3D';
import { FloatingNameTag } from '../../core/components/FloatingNameTag';
import { SpeechBubble3D } from '../../core/components/SpeechBubble3D';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { triggerCameraShake } from '../../core/scene/cameraShake';
import {
  ClimaxGoldenBurst3D,
  computeSeatLookAtYaw,
  TurnSpotlight3D,
} from '../../core/scene/TableJuiceEffects';
import { usePlatformStore } from '../../core/usePlatformStore';
import { LudoDice3D } from '../ludo/LudoDice3D';
import { createSnakesBoardTexture } from './snakesLaddersBoardTexture';
import {
  SNAKES_BOARD_FRAME_SIZE,
  SNAKES_BOARD_FRAME_THICKNESS,
  SNAKES_BOARD_PLAY_SIZE,
  SNAKES_BOARD_SURFACE_THICKNESS,
  SNAKES_BOARD_TOP_Y,
  SNAKES_CELL_SIZE,
  SNAKES_CHAIR_RADIUS,
  SNAKES_DICE_TRAY_POS,
  SNAKES_SEAT_ROTATIONS,
  SNAKES_TABLE_TOP_SIZE,
  SNAKES_TABLE_Y,
  snakesSquareToLocalXZ,
} from './snakesLaddersLayout';
import { SnakesLaddersPawn3D } from './SnakesLaddersPawn3D';
import { SnakesLaddersProps3D } from './SnakesLaddersProps3D';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** Cluster offset rapi untuk beberapa pion yang berdiri di petak yang sama */
function computeStackOffset(
  indexInGroup: number,
  groupSize: number
): { offset: [number, number]; scale: number } {
  if (groupSize <= 1) {
    return { offset: [0, 0], scale: 1 };
  }
  const r = groupSize === 2 ? 0.044 : 0.052;
  const angle = (indexInGroup / groupSize) * Math.PI * 2 + Math.PI / 4;
  return {
    offset: [Math.cos(angle) * r, Math.sin(angle) * r],
    scale: groupSize === 2 ? 0.88 : 0.8,
  };
}

/** Penanda petak tujuan pratinjau saat fase keputusan Kartu Reroll */
const PendingTargetRing3D: React.FC<{
  square: number;
  variant: 'normal' | 'ladder' | 'snake';
}> = ({ square, variant }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const [x, z] = snakesSquareToLocalXZ(square);
  const color =
    variant === 'snake' ? '#EF4444' : variant === 'ladder' ? '#10B981' : '#0EA5E9';

  useFrame((state) => {
    if (!ringRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 7.2);
    const sc = 0.92 + pulse * 0.14;
    ringRef.current.scale.set(sc, sc, 1);
    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.65 + pulse * 0.35;
  });

  return (
    <group position={[x, SNAKES_BOARD_TOP_Y + 0.004, z]}>
      <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SNAKES_CELL_SIZE * 0.92, SNAKES_CELL_SIZE * 0.92]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.28}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      <mesh ref={ringRef} raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[SNAKES_CELL_SIZE * 0.32, SNAKES_CELL_SIZE * 0.46, 28]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.92}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
    </group>
  );
};

/** Kursi kafe kayu hangat + Quaternius Modular 3D Avatar duduk */
const SnakesChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  squarePosition: number;
  rerollCards: number;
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
  isTurn,
  squarePosition,
  rerollCards,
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
  const colorKey = SNAKES_SEAT_COLORS[seatIndex];
  const palette = SNAKES_COLOR_HEX[colorKey];
  const colorLabel = SNAKES_COLOR_LABELS_ID[colorKey];

  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`snakes-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;
  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;

  const subParts = [
    colorLabel,
    isBot ? (botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU') : null,
    botTakeover ? 'AUTO' : null,
    !connected && !isBot ? 'OFF' : null,
    `#${squarePosition} · 🎲×${rerollCards}`,
  ].filter(Boolean);

  return (
    <group position={[0, 0, SNAKES_CHAIR_RADIUS]}>
      {/* Kursi kayu kafe hangat dengan bantalan warna pion */}
      <group>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.56]} />
          <meshStandardMaterial color="#B88454" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.49, 0]} castShadow>
          <boxGeometry args={[0.54, 0.045, 0.48]} />
          <meshStandardMaterial
            color={occupied ? palette.main : '#E5D5BE'}
            roughness={0.78}
          />
        </mesh>
        <mesh position={[0, 0.82, 0.24]} castShadow>
          <boxGeometry args={[0.62, 0.66, 0.08]} />
          <meshStandardMaterial color="#9E6E42" roughness={0.58} />
        </mesh>
        {[
          [-0.24, -0.21],
          [0.24, -0.21],
          [-0.24, 0.21],
          [0.24, 0.21],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} castShadow>
            <boxGeometry args={[0.055, 0.44, 0.055]} />
            <meshStandardMaterial color="#7C5230" roughness={0.62} />
          </mesh>
        ))}
      </group>

      {/* Avatar Quaternius duduk di kursi — disembunyikan untuk pemain lokal saat FPV */}
      {occupied && !hideAvatarMesh && (
        <group
          position={[0, 0.5, 0.02]}
          rotation={[0, Math.PI, 0]}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <ToonAvatar3D
            config={avatarConfig ?? fallbackAvatar}
            pose="seated"
            isTurn={isTurn}
            lookAtYaw={lookAtYaw}
            scale={0.94}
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
                    distanceFactor={8.4}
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

export const SnakesLaddersTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onAction,
}) => {
  const state = isActiveTable ? (gameState as SnakesClientState | null) : null;

  const [burstNonce, setBurstNonce] = useState(0);
  const [burstPos, setBurstPos] = useState<[number, number, number]>([
    0,
    SNAKES_BOARD_TOP_Y + 0.1,
    0,
  ]);
  const [activePortalHighlight, setActivePortalHighlight] = useState<string | null>(null);
  const [reactionMap, setReactionMap] = useState<
    Record<SeatIndex, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
    2: { type: null, nonce: 0 },
    3: { type: null, nonce: 0 },
  });

  const lastRollSeqRef = useRef<number>(0);
  const lastTurnKeyRef = useRef<string>('');
  const lastSummaryRoundRef = useRef<number>(0);
  const lastMoveSeqRef = useRef<number>(0);

  // Tekstur Canvas papan 10x10 warna-warni tajam (bebas Z-fighting)
  const boardTexture = useMemo(() => createSnakesBoardTexture(), []);
  useEffect(() => () => boardTexture.dispose(), [boardTexture]);

  const boardMaterials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({ color: '#B47A42', roughness: 0.5 });
    const topMat = new THREE.MeshStandardMaterial({
      map: boardTexture,
      roughness: 0.4,
      metalness: 0.02,
    });
    return [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
  }, [boardTexture]);

  useEffect(() => {
    return () => {
      boardMaterials.forEach((m) => m.dispose());
    };
  }, [boardMaterials]);

  const isPlaying = state?.phase === 'playing';
  const isPaused = Boolean(state?.isPaused);
  const currentTurn: SeatIndex = state?.currentTurn ?? 0;
  const isLocalTurn = Boolean(
    isActiveTable && isPlaying && !isPaused && viewerSeat !== null && currentTurn === viewerSeat
  );
  const canLocalRoll = Boolean(isLocalTurn && state?.subPhase === 'await_roll');

  // SFX dadu berputar saat diceRollSeq bertambah
  useEffect(() => {
    if (!isActiveTable || !state) return;
    if (state.diceRollSeq > 0 && state.diceRollSeq !== lastRollSeqRef.current) {
      lastRollSeqRef.current = state.diceRollSeq;
      soundManager.playDiceRoll();
    }
  }, [isActiveTable, state?.diceRollSeq, state]);

  // SFX reroll card saat gerakan terakhir adalah hasil reroll
  useEffect(() => {
    if (!isActiveTable || !state?.lastMove) return;
    if (state.lastMove.seq === lastMoveSeqRef.current) return;
    lastMoveSeqRef.current = state.lastMove.seq;
    if (state.lastMove.wasRerolled) {
      soundManager.playRerollCard();
    }
  }, [isActiveTable, state?.lastMove]);

  // Chime lembut saat giliran tiba di pemain lokal
  useEffect(() => {
    if (!isActiveTable || !state || state.phase !== 'playing' || viewerSeat === null) return;
    const key = `${state.roundNumber}:${state.currentTurn}:${state.subPhase}:${state.diceRollSeq}`;
    if (key === lastTurnKeyRef.current) return;
    lastTurnKeyRef.current = key;
    if (state.currentTurn === viewerSeat && state.subPhase === 'await_roll') {
      soundManager.playTurnChime();
    }
  }, [
    isActiveTable,
    state,
    state?.roundNumber,
    state?.currentTurn,
    state?.subPhase,
    state?.diceRollSeq,
    viewerSeat,
  ]);

  // Callback sinkron saat pion mulai memanjat tangga 3D atau meluncur turun ular 3D
  const handlePortalTraverse = useCallback(
    (portal: SnakesBoardPortal, seatIndex: SeatIndex) => {
      const [tx, tz] = snakesSquareToLocalXZ(portal.to);
      setActivePortalHighlight(portal.id);
      window.setTimeout(() => {
        setActivePortalHighlight((cur) => (cur === portal.id ? null : cur));
      }, 1100);

      if (portal.type === 'ladder') {
        soundManager.playLadderClimb();
        setBurstPos([tx, SNAKES_BOARD_TOP_Y + 0.12, tz]);
        setBurstNonce((n) => n + 1);
        setReactionMap((prev) => ({
          ...prev,
          [seatIndex]: { type: 'celebrate', nonce: Date.now() },
        }));
      } else {
        soundManager.playSnakeSlide();
        triggerCameraShake(0.058, 0.42);
        setReactionMap((prev) => ({
          ...prev,
          [seatIndex]: { type: 'shake', nonce: Date.now() },
        }));
      }
    },
    []
  );

  // Selebrasi kemenangan ronde
  useEffect(() => {
    if (!isActiveTable || !state?.roundSummary) return;
    if (state.roundSummary.roundNumber === lastSummaryRoundRef.current) return;
    lastSummaryRoundRef.current = state.roundSummary.roundNumber;
    const [wx, wz] = snakesSquareToLocalXZ(100);
    setBurstPos([wx, SNAKES_BOARD_TOP_Y + 0.16, wz]);
    setBurstNonce((n) => n + 1);
    triggerCameraShake(0.055, 0.45);
    soundManager.playWinFanfare();
    const wSeat = state.roundSummary.winnerSeat;
    setReactionMap((prev) => ({
      ...prev,
      [wSeat]: { type: 'celebrate', nonce: Date.now() },
    }));
  }, [isActiveTable, state?.roundSummary]);

  // Susun daftar pion aktif & hitung stackOffset bila beberapa pion berdiri di petak yang sama
  const renderedPawns = useMemo(() => {
    const items: Array<{ seatIndex: SeatIndex; square: number }> = [];
    if (state && state.phase !== 'waiting') {
      for (const sIdx of state.activeSeats) {
        const s = state.seats[sIdx];
        if (!s) continue;
        items.push({ seatIndex: sIdx, square: s.position });
      }
    } else {
      // Pratinjau dekoratif 4 pion warna di Start Pad saat berada di lobi Board Games Room
      ([0, 1, 2, 3] as SeatIndex[]).forEach((sIdx) => {
        items.push({ seatIndex: sIdx, square: 0 });
      });
    }

    const groups = new Map<number, number[]>();
    items.forEach((item, idx) => {
      if (item.square <= 0) return; // Start pad sudah punya 4 slot terpisah
      const arr = groups.get(item.square) ?? [];
      arr.push(idx);
      groups.set(item.square, arr);
    });

    return items.map((item, idx) => {
      if (item.square <= 0) {
        return { ...item, stackOffset: [0, 0] as [number, number], stackScale: 1 };
      }
      const arr = groups.get(item.square) ?? [idx];
      const idxInGroup = arr.indexOf(idx);
      const { offset, scale } = computeStackOffset(idxInGroup, arr.length);
      return { ...item, stackOffset: offset, stackScale: scale };
    });
  }, [state]);

  const highlightedPortalId =
    activePortalHighlight ?? state?.pendingRoll?.portal?.id ?? null;

  const activeSeatColorHex =
    SNAKES_COLOR_HEX[SNAKES_SEAT_COLORS[currentTurn]]?.main ?? '#F59E0B';

  const seatWorldXY = useMemo<Record<SeatIndex, [number, number]>>(() => {
    const out = {} as Record<SeatIndex, [number, number]>;
    ([0, 1, 2, 3] as SeatIndex[]).forEach((sIdx) => {
      const a = SNAKES_SEAT_ROTATIONS[sIdx];
      out[sIdx] = [Math.sin(a) * SNAKES_CHAIR_RADIUS, Math.cos(a) * SNAKES_CHAIR_RADIUS];
    });
    return out;
  }, []);

  const activeTurnSeatInfo = useMemo(() => {
    if (!isPlaying || isPaused) return null;
    const angle = SNAKES_SEAT_ROTATIONS[currentTurn];
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const edgeRadius = SNAKES_TABLE_TOP_SIZE / 2 - 0.04;
    return {
      edgePos: [sinA * edgeRadius, SNAKES_TABLE_Y + 0.014, cosA * edgeRadius] as [
        number,
        number,
        number
      ],
      chairPos: [sinA * SNAKES_CHAIR_RADIUS, 0, cosA * SNAKES_CHAIR_RADIUS] as [
        number,
        number,
        number
      ],
      yaw: angle,
      color: activeSeatColorHex,
    };
  }, [isPlaying, isPaused, currentTurn, activeSeatColorHex]);

  return (
    <group position={position}>
      {/* === MEJA KAYU HANGAT FAMILY BOARD GAME CAFE === */}
      <group>
        {/* Permukaan meja kayu oak terang */}
        <mesh position={[0, SNAKES_TABLE_Y - 0.045, 0]} castShadow receiveShadow>
          <boxGeometry args={[SNAKES_TABLE_TOP_SIZE, 0.09, SNAKES_TABLE_TOP_SIZE]} />
          <meshStandardMaterial color="#D9A66E" roughness={0.5} metalness={0.04} />
        </mesh>

        {/* Bingkai samping kayu walnut hangat */}
        <mesh position={[0, SNAKES_TABLE_Y - 0.055, 0]} castShadow receiveShadow>
          <boxGeometry args={[SNAKES_TABLE_TOP_SIZE + 0.06, 0.072, SNAKES_TABLE_TOP_SIZE + 0.06]} />
          <meshStandardMaterial color="#8E5B30" roughness={0.58} />
        </mesh>

        {/* 4 Kaki meja kokoh */}
        {[
          [-1.24, -1.24],
          [1.24, -1.24],
          [-1.24, 1.24],
          [1.24, 1.24],
        ].map(([lx, lz], idx) => (
          <mesh key={idx} position={[lx, (SNAKES_TABLE_Y - 0.09) / 2, lz]} castShadow receiveShadow>
            <boxGeometry args={[0.14, SNAKES_TABLE_Y - 0.09, 0.14]} />
            <meshStandardMaterial color="#7C4E28" roughness={0.62} />
          </mesh>
        ))}

        {/* Alas Start Pad kayu hijau muda di sebelah Petak 1 */}
        <mesh position={[-1.28, SNAKES_TABLE_Y + 0.008, 0.94]} receiveShadow>
          <boxGeometry args={[0.34, 0.016, 0.44]} />
          <meshStandardMaterial color="#A7F3D0" roughness={0.65} />
        </mesh>
      </group>

      {/* === PAPAN 10×10 ULAR TANGGA (ELEVATED, BEBAS Z-FIGHTING) === */}
      <group>
        {/* Bingkai papan kayu berlekuk */}
        <mesh
          position={[0, SNAKES_TABLE_Y + SNAKES_BOARD_FRAME_THICKNESS / 2, 0]}
          castShadow
          receiveShadow
        >
          <boxGeometry
            args={[
              SNAKES_BOARD_FRAME_SIZE,
              SNAKES_BOARD_FRAME_THICKNESS,
              SNAKES_BOARD_FRAME_SIZE,
            ]}
          />
          <meshStandardMaterial color="#8B572A" roughness={0.52} />
        </mesh>

        {/* Permukaan Papan 10x10 bertekstur Canvas 1024x1024 tajam */}
        <mesh
          position={[
            0,
            SNAKES_TABLE_Y +
              SNAKES_BOARD_FRAME_THICKNESS +
              SNAKES_BOARD_SURFACE_THICKNESS / 2,
            0,
          ]}
          material={boardMaterials}
          receiveShadow
        >
          <boxGeometry
            args={[
              SNAKES_BOARD_PLAY_SIZE,
              SNAKES_BOARD_SURFACE_THICKNESS,
              SNAKES_BOARD_PLAY_SIZE,
            ]}
          />
        </mesh>
      </group>

      {/* === 8 TANGGA KAYU 3D & 8 ULAR 3D MELENGKUNG (TUBEGEOMETRY) === */}
      <SnakesLaddersProps3D highlightedPortalId={highlightedPortalId} />

      {/* === PRATINJAU PETAK TUJUAN SAAT KEPUTUSAN REROLL === */}
      {isPlaying && state?.pendingRoll && (
        <PendingTargetRing3D
          square={state.pendingRoll.landingSquare}
          variant={
            state.pendingRoll.portal?.type === 'snake'
              ? 'snake'
              : state.pendingRoll.portal?.type === 'ladder'
              ? 'ladder'
              : 'normal'
          }
        />
      )}

      {/* === DADU 3D REUSABLE DI POJOK MEJA === */}
      <LudoDice3D
        position={SNAKES_DICE_TRAY_POS}
        value={state?.diceValue ?? 6}
        rollSeq={state?.diceRollSeq ?? 0}
        canRoll={canLocalRoll}
        accentColor={activeSeatColorHex}
        onRoll={() => {
          if (!canLocalRoll) return;
          onAction({ type: 'roll' });
        }}
      />

      {/* === PION 3D DENGAN ANIMASI HOP, MANJAT TANGGA & MELUNCUR ULAR === */}
      {renderedPawns.map((p) => (
        <SnakesLaddersPawn3D
          key={`snakes-pawn-${p.seatIndex}`}
          seatIndex={p.seatIndex}
          color={SNAKES_SEAT_COLORS[p.seatIndex]}
          square={p.square}
          activeMove={
            state?.lastMove && state.lastMove.seatIndex === p.seatIndex
              ? state.lastMove
              : null
          }
          stackOffset={p.stackOffset}
          stackScale={p.stackScale}
          isTurn={Boolean(isPlaying && currentTurn === p.seatIndex)}
          onPortalTraverse={handlePortalTraverse}
        />
      ))}

      {/* === EFEK PARTIKEL EMAS SAAT NAIK TANGGA / MENANG === */}
      <ClimaxGoldenBurst3D burstNonce={burstNonce} position={burstPos} durationSec={1.25} />

      {/* === SOROT GILIRAN REALISTIS (LED EDGE STRIP + GLOW LANTAI) === */}
      {isActiveTable && activeTurnSeatInfo && (
        <TurnSpotlight3D
          targetPosition={activeTurnSeatInfo.edgePos}
          edgePosition={activeTurnSeatInfo.edgePos}
          edgeYaw={activeTurnSeatInfo.yaw}
          chairPosition={activeTurnSeatInfo.chairPos}
          tableY={SNAKES_TABLE_Y}
          color={activeTurnSeatInfo.color}
          stripLength={0.92}
        />
      )}

      {/* === 4 KURSI KAYU & AVATAR QUATERNIUS DUDUK === */}
      {table.seats.map((seatInfo) => {
        const sIdx = seatInfo.seatIndex as SeatIndex;
        const angle = SNAKES_SEAT_ROTATIONS[sIdx];
        const seatView = state?.seats[sIdx];
        const isLocalPlayer = isActiveTable && viewerSeat === sIdx;
        const hideAvatarMesh = Boolean(isLocalPlayer && cameraMode === 'fpv');
        const lookAtYaw =
          isPlaying && currentTurn !== sIdx
            ? computeSeatLookAtYaw(seatWorldXY[sIdx], angle + Math.PI, seatWorldXY[currentTurn])
            : 0;

        return (
          <group key={sIdx} rotation={[0, angle, 0]}>
            <SnakesChairWithAvatar
              seatIndex={sIdx}
              playerId={seatInfo.playerId}
              nickname={seatInfo.nickname}
              avatarConfig={seatInfo.avatarConfig}
              isBot={seatInfo.isBot}
              botDifficulty={seatInfo.botDifficulty}
              botTakeover={seatInfo.botTakeover}
              connected={seatInfo.connected}
              isTurn={Boolean(isPlaying && currentTurn === sIdx)}
              squarePosition={seatView?.position ?? 0}
              rerollCards={seatView?.rerollCards ?? 2}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={hideAvatarMesh}
              showOpponentBadge={isActiveTable || Boolean(seatInfo.nickname)}
              lookAtYaw={lookAtYaw}
              gameReaction={reactionMap[sIdx]?.type ?? null}
              gameReactionNonce={reactionMap[sIdx]?.nonce ?? 0}
            />
          </group>
        );
      })}
    </group>
  );
};
