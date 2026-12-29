import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
  getLudoPawnGridCoord,
  LUDO_COLOR_HEX,
  LUDO_COLOR_LABELS_ID,
  LUDO_MAIN_TRACK_COORDS,
  LUDO_SEAT_COLORS,
} from '@3dgames/shared';
import type {
  CpuDifficulty,
  LudoClientState,
  LudoLegalMove,
  SeatIndex,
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
import { createLudoBoardTexture } from './ludoBoardTexture';
import { LudoDice3D } from './LudoDice3D';
import {
  LUDO_BOARD_FRAME_SIZE,
  LUDO_BOARD_FRAME_THICKNESS,
  LUDO_BOARD_PLAY_SIZE,
  LUDO_BOARD_SURFACE_THICKNESS,
  LUDO_BOARD_TOP_Y,
  LUDO_CELL_SIZE,
  LUDO_CHAIR_RADIUS,
  LUDO_SEAT_ROTATIONS,
  LUDO_TABLE_Y,
  ludoGridToLocalXZ,
} from './ludoLayout';
import { LudoPawn3D } from './LudoPawn3D';

const TABLE_TOP_SIZE = 3.06;
const DRAG_THRESHOLD_PX = 6;
const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** Cluster offset rapi untuk beberapa pion yang berdiri di petak lintasan yang sama */
function computeStackOffset(
  indexInGroup: number,
  groupSize: number
): { offset: [number, number]; scale: number } {
  if (groupSize <= 1) {
    return { offset: [0, 0], scale: 1 };
  }
  const r = groupSize === 2 ? 0.032 : 0.038;
  const angle = (indexInGroup / groupSize) * Math.PI * 2 + Math.PI / 4;
  return {
    offset: [Math.cos(angle) * r, Math.sin(angle) * r],
    scale: groupSize === 2 ? 0.86 : 0.78,
  };
}

/** Cincin penanda petak tujuan legal (hijau normal, merah tendangan, emas Finish/Safe) */
const DestinationHighlight3D: React.FC<{
  position: [number, number, number];
  variant: 'normal' | 'capture' | 'finish' | 'safe';
  onClick?: () => void;
}> = ({ position, variant, onClick }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const color =
    variant === 'capture'
      ? '#EF4444'
      : variant === 'finish'
      ? '#F59E0B'
      : variant === 'safe'
      ? '#0EA5E9'
      : '#10B981';

  useFrame((state) => {
    if (!ringRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.5);
    const sc = 0.92 + pulse * 0.14;
    ringRef.current.scale.set(sc, sc, 1);
    const mat = ringRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.65 + pulse * 0.35;
  });

  return (
    <group
      position={position}
      onClick={(e) => {
        if (!onClick || e.button !== 0) return;
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[LUDO_CELL_SIZE * 0.9, LUDO_CELL_SIZE * 0.9]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.28}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[LUDO_CELL_SIZE * 0.32, LUDO_CELL_SIZE * 0.46, 24]} />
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
const LudoChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  finishedCount: number;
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
  finishedCount,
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
  const colorKey = LUDO_SEAT_COLORS[seatIndex];
  const palette = LUDO_COLOR_HEX[colorKey];
  const colorLabel = LUDO_COLOR_LABELS_ID[colorKey];

  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`ludo-${seatIndex}-${nickname ?? 'seat'}`),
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
    `${finishedCount}/4`,
  ].filter(Boolean);

  return (
    <group position={[0, 0, LUDO_CHAIR_RADIUS]}>
      {/* Kursi kayu terang gaya Family Board Game Cafe dengan bantalan warna tim */}
      <group>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.56]} />
          <meshStandardMaterial color="#B88454" roughness={0.55} />
        </mesh>
        {/* Bantalan duduk warna Ludo lembut */}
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

interface PawnDragState {
  pawnIndex: 0 | 1 | 2 | 3;
  startClientX: number;
  startClientY: number;
  isDragging: boolean;
  localXZ: [number, number];
}

export const LudoTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onAction,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const state = isActiveTable ? (gameState as LudoClientState | null) : null;

  const [hoveredPawnIndex, setHoveredPawnIndex] = useState<0 | 1 | 2 | 3 | null>(null);
  const [dragState, setDragState] = useState<PawnDragState | null>(null);
  const dragRef = useRef<PawnDragState | null>(null);
  const [burstNonce, setBurstNonce] = useState(0);
  const [burstPos, setBurstPos] = useState<[number, number, number]>([0, LUDO_BOARD_TOP_Y + 0.08, 0]);
  const [reactionMap, setReactionMap] = useState<
    Record<SeatIndex, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
    2: { type: null, nonce: 0 },
    3: { type: null, nonce: 0 },
  });

  const lastRollSeqRef = useRef<number>(0);
  const lastMoveSeqRef = useRef<number>(0);
  const lastTurnKeyRef = useRef<string>('');
  const autoMovedSeqRef = useRef<number>(-1);
  const kickInfoMapRef = useRef<Record<string, { seq: number; fromXZ: [number, number] }>>({});

  // Tekstur Canvas papan 15x15 Ludo cerah (bebas Z-fighting)
  const boardTexture = useMemo(() => createLudoBoardTexture(), []);
  useEffect(() => () => boardTexture.dispose(), [boardTexture]);

  const boardMaterials = useMemo(() => {
    const sideMat = new THREE.MeshStandardMaterial({ color: '#B88454', roughness: 0.52 });
    const topMat = new THREE.MeshStandardMaterial({
      map: boardTexture,
      roughness: 0.42,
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
  const canLocalMove = Boolean(isLocalTurn && state?.subPhase === 'await_move');

  const legalMoveByPawn = useMemo(() => {
    const map = new Map<0 | 1 | 2 | 3, LudoLegalMove>();
    if (!canLocalMove || !state) return map;
    for (const m of state.legalMoves) {
      map.set(m.pawnIndex, m);
    }
    return map;
  }, [canLocalMove, state]);

  // SFX dadu berputar saat diceRollSeq bertambah
  useEffect(() => {
    if (!isActiveTable || !state) return;
    if (state.diceRollSeq > 0 && state.diceRollSeq !== lastRollSeqRef.current) {
      lastRollSeqRef.current = state.diceRollSeq;
      soundManager.playDiceRoll();
    }
  }, [isActiveTable, state?.diceRollSeq, state]);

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

  // Efek partikel, camera shake & reaksi avatar saat tendang lawan / finish / menang
  useEffect(() => {
    if (!isActiveTable || !state) return;
    const move = state.lastMove;
    if (move && move.seq !== lastMoveSeqRef.current) {
      lastMoveSeqRef.current = move.seq;

      if (move.captures.length > 0) {
        const firstCap = move.captures[0];
        const [r, c] = LUDO_MAIN_TRACK_COORDS[firstCap.fromTrackIndex] ?? [7, 7];
        const [cx, cz] = ludoGridToLocalXZ(r, c);
        for (const cap of move.captures) {
          const [vr, vc] = LUDO_MAIN_TRACK_COORDS[cap.fromTrackIndex] ?? [7, 7];
          const [vx, vz] = ludoGridToLocalXZ(vr, vc);
          kickInfoMapRef.current[`${cap.victimSeat}-${cap.victimPawnIndex}`] = {
            seq: move.seq,
            fromXZ: [vx, vz],
          };
        }

        // Tunda sedikit agar selaras dengan waktu pion mendarat di petak lawan
        const hitDelay = Math.min(620, Math.max(180, move.pathProgress.length * 125));
        window.setTimeout(() => {
          setBurstPos([cx, LUDO_BOARD_TOP_Y + 0.1, cz]);
          setBurstNonce((n) => n + 1);
          triggerCameraShake(0.068, 0.36);
          soundManager.playPawnKick();
          setReactionMap((prev) => {
            const next = { ...prev };
            next[move.seatIndex] = { type: 'celebrate', nonce: Date.now() };
            for (const cap of move.captures) {
              next[cap.victimSeat] = { type: 'shake', nonce: Date.now() + cap.victimSeat };
            }
            return next;
          });
        }, hitDelay);
      } else if (move.enteredFinish) {
        const hitDelay = Math.min(620, Math.max(180, move.pathProgress.length * 125));
        window.setTimeout(() => {
          setBurstPos([0, LUDO_BOARD_TOP_Y + 0.12, 0]);
          setBurstNonce((n) => n + 1);
          soundManager.playSafeZoneChime();
          setReactionMap((prev) => ({
            ...prev,
            [move.seatIndex]: { type: 'celebrate', nonce: Date.now() },
          }));
        }, hitDelay);
      }
    }
  }, [isActiveTable, state, state?.lastMove]);

  // Selebrasi kemenangan ronde
  const lastSummaryRoundRef = useRef<number>(0);
  useEffect(() => {
    if (!isActiveTable || !state?.roundSummary) return;
    if (state.roundSummary.roundNumber === lastSummaryRoundRef.current) return;
    lastSummaryRoundRef.current = state.roundSummary.roundNumber;
    setBurstPos([0, LUDO_BOARD_TOP_Y + 0.15, 0]);
    setBurstNonce((n) => n + 1);
    triggerCameraShake(0.055, 0.45);
    soundManager.playWinFanfare();
    const wSeat = state.roundSummary.winnerSeat;
    setReactionMap((prev) => ({
      ...prev,
      [wSeat]: { type: 'celebrate', nonce: Date.now() },
    }));
  }, [isActiveTable, state?.roundSummary]);

  // Otomatis melangkah jika hanya ada 1 pion legal bagi pemain lokal (setelah dadu 3D selesai memantul)
  useEffect(() => {
    if (!canLocalMove || !state) return;
    if (state.legalMoves.length !== 1) return;
    if (autoMovedSeqRef.current === state.diceRollSeq) return;

    const seq = state.diceRollSeq;
    const onlyMove = state.legalMoves[0];
    const timer = window.setTimeout(() => {
      if (autoMovedSeqRef.current === seq) return;
      autoMovedSeqRef.current = seq;
      onAction({ type: 'move', pawnIndex: onlyMove.pawnIndex });
    }, 620);

    return () => window.clearTimeout(timer);
  }, [canLocalMove, state, state?.diceRollSeq, state?.legalMoves, onAction]);

  // Helper proyeksi ray pointer ke bidang papan Y = LUDO_BOARD_TOP_Y (lokal terhadap meja)
  const boardPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(position[1] + LUDO_BOARD_TOP_Y)), [position]);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndcVec = useMemo(() => new THREE.Vector2(), []);
  const hitVec = useMemo(() => new THREE.Vector3(), []);

  const projectClientToLocalXZ = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndcVec.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndcVec, camera);
      if (!raycaster.ray.intersectPlane(boardPlane, hitVec)) return null;
      return [hitVec.x - position[0], hitVec.z - position[2]];
    },
    [gl.domElement, camera, boardPlane, position, ndcVec, raycaster, hitVec]
  );

  const handleMovePawn = useCallback(
    (pawnIndex: 0 | 1 | 2 | 3) => {
      if (!canLocalMove || !state) return;
      if (!legalMoveByPawn.has(pawnIndex)) return;
      autoMovedSeqRef.current = state.diceRollSeq;
      setHoveredPawnIndex(null);
      onAction({ type: 'move', pawnIndex });
    },
    [canLocalMove, state, legalMoveByPawn, onAction]
  );

  const handlePointerDownPawn = useCallback(
    (e: ThreeEvent<PointerEvent>, pawnIndex: 0 | 1 | 2 | 3) => {
      if (!canLocalMove || !legalMoveByPawn.has(pawnIndex)) return;
      const localXZ = projectClientToLocalXZ(e.clientX, e.clientY) ?? [0, 0];
      const next: PawnDragState = {
        pawnIndex,
        startClientX: e.clientX,
        startClientY: e.clientY,
        isDragging: false,
        localXZ,
      };
      dragRef.current = next;
      setDragState(next);
      setHoveredPawnIndex(pawnIndex);
    },
    [canLocalMove, legalMoveByPawn, projectClientToLocalXZ]
  );

  // Global window pointermove & pointerup untuk Drag & Drop / 1-Klik pion Ludo
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const distPx = Math.hypot(ev.clientX - cur.startClientX, ev.clientY - cur.startClientY);
      const localXZ = projectClientToLocalXZ(ev.clientX, ev.clientY) ?? cur.localXZ;
      if (!cur.isDragging && distPx >= DRAG_THRESHOLD_PX) {
        cur.isDragging = true;
        onDragStateChange(true);
      }
      cur.localXZ = localXZ;
      setDragState({ ...cur });
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';
      if (!cur) return;

      const legal = legalMoveByPawn.get(cur.pawnIndex);
      if (!legal || viewerSeat === null) return;

      if (!cur.isDragging) {
        // 1-klik / 1-tap langsung melangkah!
        handleMovePawn(cur.pawnIndex);
        return;
      }

      // Cek apakah dilepas dekat petak tujuan legal
      const dropXZ = projectClientToLocalXZ(ev.clientX, ev.clientY) ?? cur.localXZ;
      const [tr, tc] = getLudoPawnGridCoord(viewerSeat, cur.pawnIndex, legal.toProgress);
      const [tx, tz] = ludoGridToLocalXZ(tr, tc);
      const dist = Math.hypot(dropXZ[0] - tx, dropXZ[1] - tz);
      if (dist <= LUDO_CELL_SIZE * 1.9) {
        handleMovePawn(cur.pawnIndex);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState !== null, projectClientToLocalXZ, onDragStateChange, legalMoveByPawn, viewerSeat, handleMovePawn]);

  // Daftar seluruh pion yang dirender (termasuk pratinjau 4 warna di markas saat meja belum main)
  const renderedPawns = useMemo(() => {
    const items: Array<{
      id: string;
      seatIndex: SeatIndex;
      pawnIndex: 0 | 1 | 2 | 3;
      progress: number;
      groupKey: string;
    }> = [];

    if (state && state.phase !== 'waiting') {
      for (const sIdx of state.activeSeats) {
        const seat = state.seats[sIdx];
        if (!seat) continue;
        for (const p of seat.pawns) {
          const groupKey =
            p.trackIndex !== null
              ? `track:${p.trackIndex}`
              : p.progress >= 51 && p.progress < 56
              ? `home:${sIdx}:${p.progress}`
              : `unique:${p.id}`;
          items.push({
            id: p.id,
            seatIndex: sIdx,
            pawnIndex: p.pawnIndex,
            progress: p.progress,
            groupKey,
          });
        }
      }
    } else {
      // Pratinjau dekoratif 16 pion di 4 markas saat berada di lobi Board Games Room
      ([0, 1, 2, 3] as SeatIndex[]).forEach((sIdx) => {
        ([0, 1, 2, 3] as const).forEach((pIdx) => {
          items.push({
            id: `preview-${sIdx}-${pIdx}`,
            seatIndex: sIdx,
            pawnIndex: pIdx,
            progress: -1,
            groupKey: `unique:preview-${sIdx}-${pIdx}`,
          });
        });
      });
    }

    // Kelompokkan pion yang berbagi petak untuk menghitung stackOffset rapi
    const groups = new Map<string, string[]>();
    for (const item of items) {
      const arr = groups.get(item.groupKey) ?? [];
      arr.push(item.id);
      groups.set(item.groupKey, arr);
    }

    return items.map((item) => {
      const grp = groups.get(item.groupKey) ?? [item.id];
      const idxInGrp = grp.indexOf(item.id);
      const { offset, scale } = computeStackOffset(idxInGrp, grp.length);
      return { ...item, stackOffset: offset, stackScale: scale };
    });
  }, [state]);

  // Posisi nampan Dadu 3D: berputar rapi ke sisi kanan-depan pemain yang sedang giliran!
  const diceSeat: SeatIndex = state?.lastRollSeat ?? currentTurn;
  const diceTrayPos = useMemo<[number, number, number]>(() => {
    const angle = LUDO_SEAT_ROTATIONS[currentTurn];
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    // Lokal di depan-kanan pemain: lx = +0.76, lz = +1.34 (aman di atas tepi kayu meja!)
    const lx = 0.76;
    const lz = 1.34;
    const rx = lx * cosA + lz * sinA;
    const rz = -lx * sinA + lz * cosA;
    return [rx, LUDO_TABLE_Y, rz];
  }, [currentTurn]);

  // Posisi kursi untuk head-tracking & TurnSpotlight3D
  const seatWorldXY = useMemo<Record<SeatIndex, [number, number]>>(() => {
    const map = {} as Record<SeatIndex, [number, number]>;
    ([0, 1, 2, 3] as SeatIndex[]).forEach((s) => {
      const a = LUDO_SEAT_ROTATIONS[s];
      map[s] = [Math.sin(a) * LUDO_CHAIR_RADIUS, Math.cos(a) * LUDO_CHAIR_RADIUS];
    });
    return map;
  }, []);

  const activeTurnSeatInfo = useMemo(() => {
    if (!isPlaying) return null;
    const a = LUDO_SEAT_ROTATIONS[currentTurn];
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    return {
      edgePos: [sinA * 1.48, LUDO_TABLE_Y + 0.014, cosA * 1.48] as [number, number, number],
      chairPos: [sinA * LUDO_CHAIR_RADIUS, 0.055, cosA * LUDO_CHAIR_RADIUS] as [
        number,
        number,
        number,
      ],
      yaw: a,
      color: LUDO_COLOR_HEX[LUDO_SEAT_COLORS[currentTurn]].main,
    };
  }, [isPlaying, currentTurn]);

  // Highlight tujuan untuk pion yang di-hover / di-drag (atau semua pion legal jika sedang pilih)
  const highlightedTargets = useMemo(() => {
    if (!canLocalMove || viewerSeat === null || !state) return [];
    const activePawn = dragState?.pawnIndex ?? hoveredPawnIndex;
    const list =
      activePawn !== null && legalMoveByPawn.has(activePawn)
        ? [legalMoveByPawn.get(activePawn)!]
        : state.legalMoves;

    return list.map((m) => {
      const [r, c] = getLudoPawnGridCoord(viewerSeat, m.pawnIndex, m.toProgress);
      const [tx, tz] = ludoGridToLocalXZ(r, c);
      const variant: 'normal' | 'capture' | 'finish' | 'safe' =
        m.captures.length > 0
          ? 'capture'
          : m.isFinish
          ? 'finish'
          : m.landsOnSafe
          ? 'safe'
          : 'normal';
      return {
        key: `target-${m.pawnIndex}`,
        pawnIndex: m.pawnIndex,
        pos: [tx, LUDO_BOARD_TOP_Y + 0.004, tz] as [number, number, number],
        variant,
      };
    });
  }, [canLocalMove, viewerSeat, state, dragState?.pawnIndex, hoveredPawnIndex, legalMoveByPawn]);

  return (
    <group position={position}>
      {/* === MEJA KAYU BRIGHT FAMILY BOARD GAME CAFE === */}
      {/* Kaki meja silinder kayu kokoh + alas bawah */}
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[1.42, 0.08, 1.42]} />
        <meshStandardMaterial color="#8A5C34" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.42, 0.72, 0.42]} />
        <meshStandardMaterial color="#9E6E42" roughness={0.58} />
      </mesh>
      {/* 4 kaki sudut ramping bergaya cafe modern */}
      {[
        [-1.22, -1.22],
        [1.22, -1.22],
        [-1.22, 1.22],
        [1.22, 1.22],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.39, lz]} castShadow receiveShadow>
          <cylinderGeometry args={[0.055, 0.042, 0.78, 10]} />
          <meshStandardMaterial color="#A87444" roughness={0.55} />
        </mesh>
      ))}

      {/* Daun meja kayu birch/oak terang: top tepat pada Y = LUDO_TABLE_Y (0.84) */}
      <mesh position={[0, LUDO_TABLE_Y - 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[TABLE_TOP_SIZE, 0.09, TABLE_TOP_SIZE]} />
        <meshStandardMaterial color="#D6B288" roughness={0.54} metalness={0.04} />
      </mesh>
      {/* Aksen trim teal-emas di bibir samping meja */}
      <mesh position={[0, LUDO_TABLE_Y - 0.045, 0]}>
        <boxGeometry args={[TABLE_TOP_SIZE + 0.02, 0.026, TABLE_TOP_SIZE + 0.02]} />
        <meshStandardMaterial color="#0F766E" roughness={0.45} metalness={0.2} />
      </mesh>

      {/* === PAPAN LUDO 3D BERBEDA ELEVASI Y (0 Z-FIGHTING!) === */}
      {/* Bingkai papan kayu kenari hangat (Y = 0.840 .. 0.876) */}
      <mesh
        position={[0, LUDO_TABLE_Y + LUDO_BOARD_FRAME_THICKNESS / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry
          args={[LUDO_BOARD_FRAME_SIZE, LUDO_BOARD_FRAME_THICKNESS, LUDO_BOARD_FRAME_SIZE]}
        />
        <meshStandardMaterial color="#8B5A2B" roughness={0.48} metalness={0.08} />
      </mesh>

      {/* Permukaan Papan Ludo 15x15 tajam (Y = 0.876 .. 0.898, top = LUDO_BOARD_TOP_Y) */}
      <mesh
        position={[
          0,
          LUDO_TABLE_Y + LUDO_BOARD_FRAME_THICKNESS + LUDO_BOARD_SURFACE_THICKNESS / 2,
          0,
        ]}
        material={boardMaterials}
        receiveShadow
      >
        <boxGeometry
          args={[LUDO_BOARD_PLAY_SIZE, LUDO_BOARD_SURFACE_THICKNESS, LUDO_BOARD_PLAY_SIZE]}
        />
      </mesh>

      {/* Sorotan petak tujuan legal saat pemain lokal memilih/drag pion */}
      {highlightedTargets.map((t) => (
        <DestinationHighlight3D
          key={t.key}
          position={t.pos}
          variant={t.variant}
          onClick={() => handleMovePawn(t.pawnIndex)}
        />
      ))}

      {/* === PION 3D PROSEDURAL DENGAN ANIMASI LOMPATAN (HOP) === */}
      {renderedPawns.map((item) => {
        const isLocalPawn = Boolean(
          canLocalMove && viewerSeat !== null && item.seatIndex === viewerSeat
        );
        const isLegal = isLocalPawn && legalMoveByPawn.has(item.pawnIndex);
        const isDraggingThis = Boolean(
          dragState &&
            dragState.isDragging &&
            item.seatIndex === viewerSeat &&
            dragState.pawnIndex === item.pawnIndex
        );
        const lastMove = state?.lastMove;
        const isMovedPawn = Boolean(
          lastMove &&
            lastMove.seatIndex === item.seatIndex &&
            lastMove.pawnIndex === item.pawnIndex
        );
        const kickInfo = kickInfoMapRef.current[`${item.seatIndex}-${item.pawnIndex}`];

        return (
          <LudoPawn3D
            key={item.id}
            seatIndex={item.seatIndex}
            pawnIndex={item.pawnIndex}
            color={LUDO_SEAT_COLORS[item.seatIndex]}
            progress={item.progress}
            hopPath={isMovedPawn && lastMove ? lastMove.pathProgress : null}
            hopSeq={isMovedPawn && lastMove ? lastMove.seq : 0}
            kickedSeq={kickInfo?.seq ?? 0}
            kickedFromXZ={kickInfo?.fromXZ ?? null}
            stackOffset={item.stackOffset}
            stackScale={item.stackScale}
            isLegal={isLegal}
            isSelected={isLegal && hoveredPawnIndex === item.pawnIndex}
            dragXZ={isDraggingThis && dragState ? dragState.localXZ : null}
            onPointerDownPawn={isLegal ? handlePointerDownPawn : undefined}
            onHoverChange={
              isLegal
                ? (pi, hov) => setHoveredPawnIndex(hov ? pi : null)
                : undefined
            }
          />
        );
      })}

      {/* === DADU 3D BERPUTAR & MEMANTUL === */}
      <LudoDice3D
        position={diceTrayPos}
        value={state?.diceValue ?? 6}
        rollSeq={state?.diceRollSeq ?? 0}
        canRoll={canLocalRoll}
        accentColor={LUDO_COLOR_HEX[LUDO_SEAT_COLORS[diceSeat]].main}
        onRoll={() => {
          if (canLocalRoll) {
            onAction({ type: 'roll' });
          }
        }}
      />

      {/* === EFEK PARTIKEL EMAS SAAT MENENDANG LAWAN / FINISH / MENANG === */}
      <ClimaxGoldenBurst3D burstNonce={burstNonce} position={burstPos} durationSec={1.25} />

      {/* === SOROT GILIRAN REALISTIS (LED EDGE STRIP + GLOW LANTAI) === */}
      {isActiveTable && activeTurnSeatInfo && (
        <TurnSpotlight3D
          targetPosition={activeTurnSeatInfo.edgePos}
          edgePosition={activeTurnSeatInfo.edgePos}
          edgeYaw={activeTurnSeatInfo.yaw}
          chairPosition={activeTurnSeatInfo.chairPos}
          tableY={LUDO_TABLE_Y}
          color={activeTurnSeatInfo.color}
          stripLength={0.92}
        />
      )}

      {/* === 4 KURSI + AVATAR QUATERNIUS DUDUK === */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
        const tableSeat = table.seats[seatIndex];
        const ludoSeat = state?.seats[seatIndex];
        const isLocal = isActiveTable && viewerSeat === seatIndex;
        const hideAvatarMesh = isLocal && cameraMode === 'fpv';
        const isSeatTurn = Boolean(isPlaying && currentTurn === seatIndex);

        const seatAngle = LUDO_SEAT_ROTATIONS[seatIndex];
        const lookAtYaw =
          isPlaying && currentTurn !== seatIndex
            ? computeSeatLookAtYaw(
                seatWorldXY[seatIndex],
                seatAngle + Math.PI,
                seatWorldXY[currentTurn]
              )
            : 0;

        return (
          <group key={seatIndex} rotation={[0, seatAngle, 0]}>
            <LudoChairWithAvatar
              seatIndex={seatIndex}
              playerId={tableSeat?.playerId ?? null}
              nickname={tableSeat?.nickname ?? null}
              avatarConfig={tableSeat?.avatarConfig}
              isBot={Boolean(tableSeat?.isBot)}
              botDifficulty={tableSeat?.botDifficulty}
              botTakeover={Boolean(tableSeat?.botTakeover)}
              connected={Boolean(tableSeat?.connected)}
              isTurn={isSeatTurn}
              finishedCount={ludoSeat?.finishedCount ?? 0}
              isLocalPlayer={isLocal}
              hideAvatarMesh={hideAvatarMesh}
              showOpponentBadge={isActiveTable || Boolean(tableSeat?.nickname)}
              lookAtYaw={lookAtYaw}
              gameReaction={reactionMap[seatIndex]?.type ?? null}
              gameReactionNonce={reactionMap[seatIndex]?.nonce ?? 0}
            />
          </group>
        );
      })}
    </group>
  );
};
