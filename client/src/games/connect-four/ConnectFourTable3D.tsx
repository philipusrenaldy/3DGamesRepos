import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CONNECT_FOUR_CELL_COUNT,
  CONNECT_FOUR_COLOR_LABELS_ID,
  CONNECT_FOUR_COLS,
  CONNECT_FOUR_ROWS,
  CONNECT_FOUR_SEAT_COLOR,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
} from '@3dgames/shared';
import type {
  ConnectFourCell,
  ConnectFourClientState,
  ConnectFourColor,
  CpuDifficulty,
} from '@3dgames/shared';
import { BlenderLuxuryChair } from '../../core/assets/BlenderModels';
import { soundManager } from '../../core/audio/SoundManager';
import { ToonAvatar3D } from '../../core/avatar/ToonAvatar3D';
import { FloatingNameTag } from '../../core/components/FloatingNameTag';
import { SpeechBubble3D } from '../../core/components/SpeechBubble3D';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { triggerCameraShake } from '../../core/scene/cameraShake';
import { ClimaxGoldenBurst3D, TurnSpotlight3D } from '../../core/scene/TableJuiceEffects';
import { usePlatformStore } from '../../core/usePlatformStore';
import { ConnectFourBoard3D } from './ConnectFourBoard3D';
import {
  ConnectFourCoin3D,
  ConnectFourCoinMesh,
  ConnectFourGhostCoin3D,
} from './ConnectFourCoin3D';
import {
  C4_CHAIR_Z,
  C4_COIN_THICKNESS,
  C4_FRAME_TOP_Y,
  C4_GHOST_COIN_Y,
  C4_GRID_CENTER_Y,
  C4_MAT_OFFSET_Y,
  C4_MAT_TOP_Y,
  C4_SEAT_ROTATIONS,
  C4_SPARE_TRAY_POS,
  C4_TABLE_DEPTH,
  C4_TABLE_WIDTH,
  C4_TABLE_Y,
  c4ColToLocalX,
  localXToC4Col,
} from './connectFourLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** Susunan koin pajangan untuk meja idle di Board Games Room agar langsung dikenali dari jauh */
const IDLE_PREVIEW_BOARD: ConnectFourCell[] = (() => {
  const arr: ConnectFourCell[] = new Array(CONNECT_FOUR_CELL_COUNT).fill(null);
  const put = (r: number, c: number, v: ConnectFourColor) => {
    arr[r * CONNECT_FOUR_COLS + c] = v;
  };
  put(0, 2, 'R');
  put(0, 3, 'Y');
  put(1, 3, 'R');
  put(0, 4, 'Y');
  put(1, 2, 'Y');
  put(2, 3, 'R');
  put(1, 4, 'R');
  return arr;
})();

/** Meja kayu walnut mewah dengan alas felt biru tua terangkat +0.024m (bebas Z-fighting) */
const ConnectFourLuxuryTableMesh: React.FC = () => {
  const tableThickness = 0.08;
  const legHeight = C4_TABLE_Y - tableThickness;
  const legX = C4_TABLE_WIDTH / 2 - 0.16;
  const legZ = C4_TABLE_DEPTH / 2 - 0.16;

  return (
    <group>
      {/* Daun meja kayu walnut */}
      <mesh
        position={[0, C4_TABLE_Y - tableThickness / 2, 0]}
        castShadow
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[C4_TABLE_WIDTH, tableThickness, C4_TABLE_DEPTH]} />
        <meshStandardMaterial color="#5E361B" roughness={0.4} metalness={0.08} />
      </mesh>

      {/* Lis kuningan emas di sekeliling daun meja */}
      <mesh
        position={[0, C4_TABLE_Y - tableThickness / 2, 0]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[C4_TABLE_WIDTH + 0.02, 0.022, C4_TABLE_DEPTH + 0.02]} />
        <meshStandardMaterial color="#D4AF37" roughness={0.3} metalness={0.74} />
      </mesh>

      {/* Alas tatakan felt biru safir gelap (tepat C4_MAT_OFFSET_Y = +0.024m >= 0.02m di atas meja!) */}
      <mesh
        position={[0, C4_TABLE_Y + C4_MAT_OFFSET_Y / 2, 0]}
        receiveShadow
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[C4_TABLE_WIDTH - 0.24, C4_MAT_OFFSET_Y, C4_TABLE_DEPTH - 0.24]} />
        <meshStandardMaterial color="#13294B" roughness={0.82} metalness={0.05} />
      </mesh>

      {/* 4 kaki meja kokoh dengan sepatu kuningan */}
      {([-1, 1] as const).map((sx) =>
        ([-1, 1] as const).map((sz) => (
          <group key={`tleg-${sx}-${sz}`} position={[sx * legX, 0, sz * legZ]}>
            <mesh position={[0, legHeight / 2, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.048, 0.036, legHeight, 16]} />
              <meshStandardMaterial color="#4A2913" roughness={0.44} metalness={0.08} />
            </mesh>
            <mesh position={[0, 0.045, 0]} raycast={NOOP_RAYCAST}>
              <cylinderGeometry args={[0.042, 0.04, 0.09, 16]} />
              <meshStandardMaterial color="#D4AF37" roughness={0.28} metalness={0.78} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
};

/** Baki koin cadangan 3D di atas meja yang dapat di-drag langsung ke kolom papan */
const SpareCoinTray3D: React.FC<{
  seatIndex: 0 | 1;
  color: ConnectFourColor;
  canDrag: boolean;
  isDraggingFromHere: boolean;
  onPointerDownCoin: (e: ThreeEvent<PointerEvent>) => void;
}> = ({ seatIndex, color, canDrag, isDraggingFromHere, onPointerDownCoin }) => {
  const [tx, ty, tz] = C4_SPARE_TRAY_POS[seatIndex];
  const topCoinRef = useRef<THREE.Group>(null);
  const glowRingRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const stackCount = 5;
  const baseTopY = C4_MAT_OFFSET_Y + 0.022 + stackCount * (C4_COIN_THICKNESS * 0.94);

  useFrame((state) => {
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 4.5);
    if (topCoinRef.current) {
      const lift = canDrag ? (hovered ? 0.048 : 0.016 + pulse * 0.014) : 0;
      topCoinRef.current.position.y = baseTopY + lift;
    }
    if (glowRingRef.current) {
      const mat = glowRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = hovered ? 0.95 : 0.45 + pulse * 0.35;
      const sc = hovered ? 1.1 : 0.98 + pulse * 0.05;
      glowRingRef.current.scale.set(sc, sc, 1);
    }
  });

  useEffect(() => {
    if (!canDrag && hovered) setHovered(false);
  }, [canDrag, hovered]);

  const accent = color === 'R' ? '#F87171' : '#FDE047';

  return (
    <group position={[tx, ty, tz]}>
      {/* Mangkuk kayu bundar di atas alas meja */}
      <mesh position={[0, C4_MAT_OFFSET_Y + 0.012, 0]} castShadow receiveShadow raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.105, 0.115, 0.024, 24]} />
        <meshStandardMaterial color="#5A3318" roughness={0.44} metalness={0.1} />
      </mesh>
      <mesh
        position={[0, C4_MAT_OFFSET_Y + 0.025, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
      >
        <circleGeometry args={[0.088, 24]} />
        <meshStandardMaterial color="#182C4E" roughness={0.85} />
      </mesh>

      {/* Cincin penanda interaktif saat giliran pemain (undang Drag-and-Drop 3D) */}
      {canDrag && !isDraggingFromHere && (
        <mesh
          ref={glowRingRef}
          position={[0, C4_MAT_OFFSET_Y + 0.029, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <ringGeometry args={[0.092, 0.122, 28]} />
          <meshBasicMaterial color={accent} transparent opacity={0.72} depthWrite={false} />
        </mesh>
      )}

      {/* Tumpukan koin cadangan */}
      {Array.from({ length: stackCount }).map((_, i) => (
        <group
          key={i}
          position={[0, C4_MAT_OFFSET_Y + 0.028 + i * (C4_COIN_THICKNESS * 0.94), 0]}
        >
          <ConnectFourCoinMesh color={color} flat scale={0.95} disableRaycast />
        </group>
      ))}

      {/* Koin paling atas yang dapat di-drag langsung ke kolom papan */}
      {!isDraggingFromHere && (
        <group
          ref={topCoinRef}
          position={[0, baseTopY, 0]}
          onPointerDown={canDrag ? onPointerDownCoin : undefined}
          onPointerOver={(e) => {
            if (!canDrag) return;
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = 'grab';
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = 'auto';
          }}
        >
          <ConnectFourCoinMesh color={color} flat scale={0.98} />
          {canDrag && (
            <mesh visible={false}>
              <cylinderGeometry args={[0.13, 0.13, 0.14, 16]} />
              <meshBasicMaterial transparent opacity={0} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};

/** Kursi & Avatar Pixar-style (ToonAvatar3D pose seated) dengan hover nama transparan non-bold */
const ConnectFourChairWithAvatar: React.FC<{
  seatIndex: 0 | 1;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  wins: number;
  isLocalPlayer: boolean;
  hideAvatarMesh: boolean;
  showOpponentBadge: boolean;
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
  wins,
  isLocalPlayer,
  hideAvatarMesh,
  showOpponentBadge,
  gameReaction,
  gameReactionNonce,
}) => {
  const occupied = nickname !== null;
  const [hovered, setHovered] = useState(false);
  const emote = usePlatformStore((s) => (playerId ? s.activeEmotes[playerId] ?? null : null));
  const color = CONNECT_FOUR_SEAT_COLOR[seatIndex];
  const colorLabel = CONNECT_FOUR_COLOR_LABELS_ID[color];

  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`connect-four-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    `${color === 'R' ? '🔴' : '🟡'} ${colorLabel}`,
    isBot ? (botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU') : null,
    botTakeover ? 'AUTO' : null,
    !connected && !isBot ? 'OFF' : null,
    wins > 0 ? `${wins}W` : null,
  ].filter(Boolean);

  return (
    <group position={[0, 0, C4_CHAIR_Z]}>
      <Suspense fallback={null}>
        <BlenderLuxuryChair rotation={[0, Math.PI, 0]} />
      </Suspense>

      {occupied && !hideAvatarMesh && (
        <group
          position={[0, 0.49, -0.04]}
          rotation={[0, Math.PI, 0]}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <ToonAvatar3D
            config={avatarConfig ?? fallbackAvatar}
            pose="seated"
            scale={0.94}
            isTurn={isTurn}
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
                    distanceFactor={8.2}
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

export const ConnectFourTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onDragStateChange,
  onAction,
}) => {
  const { camera, gl } = useThree();
  const state = (isActiveTable ? gameState : null) as ConnectFourClientState | null;

  const isPlaying = state?.phase === 'playing';
  const isPaused = Boolean(state?.isPaused);

  const viewerColor: ConnectFourColor | null =
    viewerSeat === 0 ? 'R' : viewerSeat === 1 ? 'Y' : null;
  const isMyTurn = Boolean(
    isActiveTable &&
      isPlaying &&
      !isPaused &&
      viewerSeat !== null &&
      state &&
      state.currentTurnSeat === viewerSeat
  );

  const board = state ? state.board : IDLE_PREVIEW_BOARD;
  const columnHeights = useMemo(
    () => state?.columnHeights ?? [0, 0, 2, 3, 2, 0, 0],
    [state?.columnHeights]
  );
  const validColumns = useMemo(
    () => (isMyTurn && state ? state.validColumns : []),
    [isMyTurn, state]
  );
  const validColSet = useMemo(() => new Set(validColumns), [validColumns]);

  const winningIndexSet = useMemo(() => {
    const set = new Set<number>();
    if (!state?.winningCells) return set;
    for (const c of state.winningCells) set.add(c.index);
    return set;
  }, [state?.winningCells]);

  const [hoveredCol, setHoveredCol] = useState<number | null>(null);
  const [dragCoinState, setDragCoinState] = useState<{
    color: ConnectFourColor;
    localX: number;
    localY: number;
    hoverCol: number | null;
  } | null>(null);

  const dragRuntimeRef = useRef<{
    active: boolean;
    pointerId: number;
    color: ConnectFourColor;
    hoverCol: number | null;
    fromTray: boolean;
  } | null>(null);

  const colTapRef = useRef<{
    pointerId: number;
    col: number;
    startX: number;
    startY: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Reaksi avatar + SFX kemenangan emas
  const [seatReaction, setSeatReaction] = useState<
    Record<0 | 1, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
  });
  const [climaxNonce, setClimaxNonce] = useState(0);
  const lastPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActiveTable || !state) return;
    if (state.phase === 'round_end' && lastPhaseRef.current !== 'round_end') {
      const winner = state.roundSummary?.winnerSeat ?? null;
      if (winner !== null) {
        const loser: 0 | 1 = winner === 0 ? 1 : 0;
        setClimaxNonce((n) => n + 1);
        soundManager.playWinFanfare();
        triggerCameraShake(0.068, 0.3);
        const now = Date.now();
        setSeatReaction({
          [winner]: { type: 'celebrate', nonce: now },
          [loser]: { type: 'shake', nonce: now },
        } as Record<0 | 1, { type: AvatarReactionType | null; nonce: number }>);
      }
    }
    lastPhaseRef.current = state.phase;
  }, [isActiveTable, state?.phase, state?.roundSummary?.winnerSeat]);

  // Raycast pointer screen -> bidang vertikal papan Z = position[2]
  const raycasterRef = useRef(new THREE.Raycaster());
  const boardPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));
  const hitVecRef = useRef(new THREE.Vector3());

  const raycastBoardPlane = useCallback(
    (clientX: number, clientY: number): { localX: number; localY: number } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      boardPlaneRef.current.set(new THREE.Vector3(0, 0, 1), -position[2]);
      const hit = raycasterRef.current.ray.intersectPlane(
        boardPlaneRef.current,
        hitVecRef.current
      );
      if (!hit) return null;
      return {
        localX: hit.x - position[0],
        localY: hit.y - position[1],
      };
    },
    [camera, gl.domElement, position]
  );

  const submitDropCoin = useCallback(
    (col: number) => {
      if (!isMyTurn) return;
      if (!validColSet.has(col)) return;
      setHoveredCol(null);
      onAction({ type: 'drop_coin', col });
    },
    [isMyTurn, validColSet, onAction]
  );

  // Global window pointer handlers untuk Drag-and-Drop 3D (dari baki koin maupun seret kolom)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || e.pointerId !== rt.pointerId) return;

      const hit = raycastBoardPlane(e.clientX, e.clientY);
      if (!hit) return;

      const clampedX = Math.max(-1.05, Math.min(1.05, hit.localX));
      const clampedY = Math.max(C4_MAT_TOP_Y + 0.08, Math.min(C4_GHOST_COIN_Y + 0.16, hit.localY));
      const col = localXToC4Col(hit.localX);
      const hoverCol = col !== null && validColSet.has(col) ? col : null;
      rt.hoverCol = hoverCol;

      setDragCoinState({
        color: rt.color,
        localX: clampedX,
        localY: clampedY,
        hoverCol,
      });
    };

    const finishDrag = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || e.pointerId !== rt.pointerId) return;

      let dropCol = rt.hoverCol;
      const dropHit = raycastBoardPlane(e.clientX, e.clientY);
      if (dropHit) {
        const col = localXToC4Col(dropHit.localX);
        if (col !== null && validColSet.has(col)) {
          dropCol = col;
        }
      }

      dragRuntimeRef.current = null;
      setDragCoinState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);

      if (dropCol !== null) {
        submitDropCoin(dropCol);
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
  }, [validColSet, onDragStateChange, raycastBoardPlane, submitDropCoin]);

  useEffect(() => {
    if (!isMyTurn) {
      if (dragRuntimeRef.current?.active) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      colTapRef.current = null;
      setDragCoinState(null);
      setHoveredCol(null);
    }
  }, [isMyTurn, onDragStateChange]);

  const handleSpareCoinPointerDown = (
    e: ThreeEvent<PointerEvent>,
    color: ConnectFourColor
  ) => {
    if (!isMyTurn || viewerColor !== color || e.button !== 0) return;
    e.stopPropagation();

    const hit = raycastBoardPlane(e.nativeEvent.clientX, e.nativeEvent.clientY);
    const startX = hit
      ? Math.max(-1.05, Math.min(1.05, hit.localX))
      : C4_SPARE_TRAY_POS[viewerSeat as 0 | 1][0];
    const startY = hit
      ? Math.max(C4_MAT_TOP_Y + 0.1, Math.min(C4_GHOST_COIN_Y + 0.16, hit.localY))
      : C4_GHOST_COIN_Y;

    dragRuntimeRef.current = {
      active: true,
      pointerId: e.pointerId,
      color,
      hoverCol: null,
      fromTray: true,
    };
    onDragStateChange(true);
    document.body.style.cursor = 'grabbing';
    setDragCoinState({
      color,
      localX: startX,
      localY: startY,
      hoverCol: null,
    });
  };

  const handleColumnPointerDown = (e: ThreeEvent<PointerEvent>, col: number) => {
    if (!isMyTurn || !viewerColor || e.button !== 0) return;
    if (!validColSet.has(col)) return;
    e.stopPropagation();

    // Tampilkan preview ghost coin segera (mendukung sentuh di HP Landscape!)
    setHoveredCol(col);
    colTapRef.current = {
      pointerId: e.pointerId,
      col,
      startX: e.nativeEvent.clientX,
      startY: e.nativeEvent.clientY,
    };
  };

  const handleColumnPointerUp = (e: ThreeEvent<PointerEvent>, col: number) => {
    if (!isMyTurn) return;
    const tap = colTapRef.current;
    colTapRef.current = null;
    if (!tap || tap.pointerId !== e.pointerId) return;

    const moved = Math.hypot(
      e.nativeEvent.clientX - tap.startX,
      e.nativeEvent.clientY - tap.startY
    );
    // Baik tap langsung (moved <= 18) maupun geser ke kolom lain lalu lepas!
    const targetCol = moved <= 18 ? tap.col : col;
    if (!validColSet.has(targetCol)) return;

    e.stopPropagation();
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    submitDropCoin(targetCol);
  };

  const handleColumnClick = (e: ThreeEvent<MouseEvent>, col: number) => {
    if (!isMyTurn || suppressClickRef.current) return;
    if (!validColSet.has(col)) return;
    e.stopPropagation();
    submitDropCoin(col);
  };

  const activeTurnSeat: 0 | 1 | null = isPlaying && state ? state.currentTurnSeat : null;
  const activeGhostCol = dragCoinState?.hoverCol ?? hoveredCol;
  const lastMove = state?.lastMove ?? null;

  // Daftar koin terpasang di 7×6 grid
  const placedCoins = useMemo(() => {
    const list: Array<{ index: number; row: number; col: number; color: ConnectFourColor }> = [];
    for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
      for (let col = 0; col < CONNECT_FOUR_COLS; col++) {
        const index = row * CONNECT_FOUR_COLS + col;
        const c = board[index];
        if (c === 'R' || c === 'Y') {
          list.push({ index, row, col, color: c });
        }
      }
    }
    return list;
  }, [board]);

  return (
    <group position={position}>
      {/* === 1. MEJA WALNUT & EMAS CONNECT FOUR === */}
      <ConnectFourLuxuryTableMesh />

      {/* === 2. BINGKAI VERTIKAL 3D BIRU SAFIR & KAYU WALNUT (42 LUBANG PRESISI) === */}
      <ConnectFourBoard3D
        validColumns={validColumns}
        hoveredCol={activeGhostCol}
        canInteract={isMyTurn}
        activeColor={viewerColor ?? 'R'}
        onHoverCol={setHoveredCol}
        onColumnPointerDown={handleColumnPointerDown}
        onColumnPointerUp={handleColumnPointerUp}
        onColumnClick={handleColumnClick}
      />

      {/* === 3. KOIN 3D METALIK DENGAN GRAVITASI JATUH + PANTULAN + PULSA EMAS PEMENANG === */}
      <group>
        {placedCoins.map((coin) => {
          const isNewlyDropped = Boolean(
            isActiveTable && lastMove && lastMove.index === coin.index
          );
          const isWinning = winningIndexSet.has(coin.index);

          return (
            <ConnectFourCoin3D
              key={`c4-coin-${coin.index}`}
              color={coin.color}
              row={coin.row}
              col={coin.col}
              isNewlyDropped={isNewlyDropped}
              isWinningCoin={isWinning}
              isLastMove={isNewlyDropped}
              moveSeq={lastMove?.seq ?? 0}
              playAudio={isActiveTable}
            />
          );
        })}
      </group>

      {/* === 4. GHOST COIN PREVIEW MENGAMBANG DI ATAS KOLOM AKTIF === */}
      {isMyTurn && viewerColor && activeGhostCol !== null && validColSet.has(activeGhostCol) && (
        <ConnectFourGhostCoin3D
          col={activeGhostCol}
          landingRow={columnHeights[activeGhostCol] ?? 0}
          color={viewerColor}
        />
      )}

      {/* === 5. BAKI KOIN CADANGAN DI SAMPING MEJA (DRAG-AND-DROP 3D) === */}
      <SpareCoinTray3D
        seatIndex={0}
        color="R"
        canDrag={Boolean(isMyTurn && viewerSeat === 0)}
        isDraggingFromHere={Boolean(dragCoinState && dragCoinState.color === 'R')}
        onPointerDownCoin={(e) => handleSpareCoinPointerDown(e, 'R')}
      />
      <SpareCoinTray3D
        seatIndex={1}
        color="Y"
        canDrag={Boolean(isMyTurn && viewerSeat === 1)}
        isDraggingFromHere={Boolean(dragCoinState && dragCoinState.color === 'Y')}
        onPointerDownCoin={(e) => handleSpareCoinPointerDown(e, 'Y')}
      />

      {/* Koin 3D yang sedang diseret dari baki cadangan menuju kolom papan */}
      {dragCoinState && dragCoinState.hoverCol === null && (
        <group position={[dragCoinState.localX, dragCoinState.localY, 0.08]}>
          <ConnectFourCoinMesh color={dragCoinState.color} scale={1.08} disableRaycast />
        </group>
      )}
      {dragCoinState && dragCoinState.hoverCol !== null && (
        <group
          position={[c4ColToLocalX(dragCoinState.hoverCol), C4_GHOST_COIN_Y + 0.03, 0.06]}
        >
          <ConnectFourCoinMesh color={dragCoinState.color} scale={1.06} disableRaycast />
        </group>
      )}

      {/* === 6. DUA KURSI & AVATAR PIXAR-STYLE DUDUK BERHADAPAN === */}
      {([0, 1] as const).map((seatIdx) => {
        const tableSeat = table.seats[seatIdx];
        const engineSeat = state?.seats[seatIdx];
        const isLocal = isActiveTable && viewerSeat === seatIdx;
        const hideMesh = isLocal && cameraMode === 'fpv';
        const isTurn = activeTurnSeat === seatIdx;
        const wins = engineSeat?.wins ?? 0;

        return (
          <group key={`c4-seat-${seatIdx}`} rotation={[0, C4_SEAT_ROTATIONS[seatIdx], 0]}>
            <ConnectFourChairWithAvatar
              seatIndex={seatIdx}
              playerId={tableSeat?.playerId ?? null}
              nickname={tableSeat?.nickname ?? null}
              avatarConfig={tableSeat?.avatarConfig}
              isBot={Boolean(tableSeat?.isBot)}
              botDifficulty={tableSeat?.botDifficulty}
              botTakeover={Boolean(tableSeat?.botTakeover)}
              connected={Boolean(tableSeat?.connected)}
              isTurn={isTurn}
              wins={wins}
              isLocalPlayer={isLocal}
              hideAvatarMesh={hideMesh}
              showOpponentBadge={isActiveTable}
              gameReaction={seatReaction[seatIdx].type}
              gameReactionNonce={seatReaction[seatIdx].nonce}
            />
          </group>
        );
      })}

      {/* === 7. PAPAN NAMA MEJA DI GRAND OPEN-PLAN HALL === */}
      {!isActiveTable && (
        <Html
          className="scene-3d-html"
          position={[0, C4_FRAME_TOP_Y + 0.34, 0]}
          center
          zIndexRange={[8, 0]}
        >
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/95 border border-[#2563EB]/80 px-2.5 py-1 text-center shadow-lg backdrop-blur-md whitespace-nowrap">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#1E3A8A] leading-tight">
              🔴🟡 {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}

      {/* === 8. HIGHLIGHT GILIRAN (SOFT TABLE-EDGE LED + FLOOR RING + SUBTLE POINTLIGHT) === */}
      {isActiveTable && isPlaying && activeTurnSeat !== null && (
        <TurnSpotlight3D
          targetPosition={[0, C4_TABLE_Y, activeTurnSeat === 0 ? 0.68 : -0.68]}
          edgePosition={[0, C4_TABLE_Y + 0.012, activeTurnSeat === 0 ? C4_TABLE_DEPTH / 2 - 0.04 : -(C4_TABLE_DEPTH / 2 - 0.04)]}
          edgeYaw={activeTurnSeat === 0 ? 0 : Math.PI}
          chairPosition={[0, 0, activeTurnSeat === 0 ? C4_CHAIR_Z : -C4_CHAIR_Z]}
          tableY={C4_MAT_TOP_Y}
          ringRadius={0.38}
          stripLength={0.94}
          color={activeTurnSeat === 0 ? '#EF4444' : '#FACC15'}
        />
      )}

      {/* Ledakan partikel emas saat menang 4-berderet (InstancedMesh dengan frustumCulled={false}) */}
      <ClimaxGoldenBurst3D
        burstNonce={climaxNonce}
        position={[0, C4_GRID_CENTER_Y + 0.12, 0]}
      />
    </group>
  );
};
