import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  algebraicToSquareIndex,
  CHESS_COLOR_LABELS_ID,
  CHESS_FILES,
  CHESS_RANKS,
  CPU_DIFFICULTY_META,
  squareIndexToAlgebraic,
} from '@3dgames/shared';
import type {
  ChessClientState,
  ChessColor,
  ChessLegalMove,
  ChessPiece,
  ChessPieceType,
  CpuDifficulty,
  SeatIndex,
} from '@3dgames/shared';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { ChessPiece3D } from './ChessPiece3D';
import { useChessUIStore } from './useChessUIStore';

const TABLE_Y = 0.85;
const BOARD_THICKNESS = 0.055;
const BOARD_TOP_Y = TABLE_Y + BOARD_THICKNESS;
const SQUARE_SIZE = 0.255;
const BOARD_PLAY_SIZE = SQUARE_SIZE * 8; // 2.04
const BOARD_FRAME_SIZE = 2.34;
const TABLE_TOP_SIZE = 2.72;
const DRAG_THRESHOLD_PX = 6;

const SEAT_ROTATIONS_CHESS: Record<0 | 1, number> = {
  0: 0, // Putih (+Z)
  1: Math.PI, // Hitam (-Z)
};

function squareToLocalXZ(file: number, rank: number): [number, number] {
  const x = (file - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rank) * SQUARE_SIZE;
  return [x, z];
}

function localXZToSquare(localX: number, localZ: number): { file: number; rank: number } | null {
  const file = Math.floor(localX / SQUARE_SIZE + 4);
  const rank = Math.floor(4 - localZ / SQUARE_SIZE);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return { file, rank };
}

/** Decorative starting board shown in Hall overview before a table starts playing */
const INITIAL_PREVIEW_BOARD: (ChessPiece | null)[] = (() => {
  const arr: (ChessPiece | null)[] = new Array(64).fill(null);
  const back: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let f = 0; f < 8; f++) {
    arr[f] = { type: back[f], color: 'w' };
    arr[8 + f] = { type: 'p', color: 'w' };
    arr[48 + f] = { type: 'p', color: 'b' };
    arr[56 + f] = { type: back[f], color: 'b' };
  }
  return arr;
})();

/** Procedural canvas textures for crisp coordinate labels along the board rim */
function createCoordinateStripTexture(labels: readonly string[], vertical = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 64 : 1024;
  canvas.height = vertical ? 1024 : 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#e5c687';
  ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const step = 1024 / 8;
  for (let i = 0; i < 8; i++) {
    const pos = step * i + step / 2;
    if (vertical) {
      ctx.fillText(labels[i], 32, pos);
    } else {
      ctx.fillText(labels[i], pos, 32);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const PulsingCheckSquare: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!meshRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.5);
    const mat = meshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.36 + pulse * 0.32;
  });

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={[SQUARE_SIZE * 0.96, SQUARE_SIZE * 0.96]} />
      <meshBasicMaterial color="#ef4444" transparent opacity={0.5} depthWrite={false} />
    </mesh>
  );
};

const ChessChairWithAvatar: React.FC<{
  seatIndex: 0 | 1;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  score: number;
  isLocalPlayer: boolean;
  hideAvatarMesh: boolean;
  showOverviewLabel: boolean;
  canClickToSit: boolean;
  onSitClick: () => void;
}> = ({
  seatIndex,
  nickname,
  isBot,
  botDifficulty,
  botTakeover,
  connected,
  isTurn,
  score,
  isLocalPlayer,
  hideAvatarMesh,
  showOverviewLabel,
  canClickToSit,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const occupied = nickname !== null;
  const colorLabel = CHESS_COLOR_LABELS_ID[seatIndex === 0 ? 'w' : 'b'];
  const avatarShirt = seatIndex === 0 ? '#e7dec8' : '#334155';

  // Anti-overlap: NEVER render 3D floating nameplate for the local player
  const shouldRender3DBadge = !isLocalPlayer && (occupied || showOverviewLabel);

  return (
    <group position={[0, 0, 1.88]}>
      {/* Chair */}
      <group
        onClick={(e) => {
          if (!canClickToSit) return;
          e.stopPropagation();
          onSitClick();
        }}
        onPointerOver={(e) => {
          if (!canClickToSit) return;
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          if (!canClickToSit) return;
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.64, 0.08, 0.58]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#f59e0b' : isTurn ? '#d97706' : '#3b2416'}
            emissive={canClickToSit && hovered ? '#f59e0b' : '#000000'}
            emissiveIntensity={canClickToSit && hovered ? 0.32 : 0}
            roughness={0.55}
          />
        </mesh>
        <mesh position={[0, 0.85, 0.25]} castShadow>
          <boxGeometry args={[0.64, 0.72, 0.08]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#d97706' : '#2a180e'}
            roughness={0.6}
          />
        </mesh>
        {[
          [-0.25, -0.22],
          [0.25, -0.22],
          [-0.25, 0.22],
          [0.25, 0.22],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} castShadow>
            <boxGeometry args={[0.06, 0.44, 0.06]} />
            <meshStandardMaterial color="#1f120b" roughness={0.7} />
          </mesh>
        ))}
      </group>

      {/* Seated Avatar — hidden in FPV for local player so board is 100% unobstructed */}
      {occupied && !hideAvatarMesh && (
        <group position={[0, 0.49, -0.02]}>
          {/* Torso */}
          <mesh position={[0, 0.32, 0]} castShadow>
            <capsuleGeometry args={[0.17, 0.3, 6, 12]} />
            <meshStandardMaterial color={avatarShirt} roughness={0.62} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 0.74, 0]} castShadow>
            <sphereGeometry args={[0.145, 16, 16]} />
            <meshStandardMaterial color={isBot ? '#94a3b8' : '#f1c29b'} roughness={0.5} />
          </mesh>
          {/* Chess color crown accent on avatar */}
          <mesh position={[0, 0.9, 0]}>
            <cylinderGeometry args={[0.08, 0.1, 0.05, 16]} />
            <meshStandardMaterial
              color={seatIndex === 0 ? '#f8fafc' : '#1e293b'}
              metalness={0.25}
              roughness={0.35}
            />
          </mesh>
          {isTurn && (
            <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.32, 0.4, 24]} />
              <meshBasicMaterial color="#fbbf24" side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      )}

      {/* 3D Floating Label (strictly opponent or empty chair in Hall overview) */}
      {shouldRender3DBadge && (
        <Html
          position={[0, occupied ? 1.72 : 1.12, occupied ? 0.16 : 0]}
          center
          distanceFactor={8.2}
          zIndexRange={[10, 0]}
        >
          {occupied ? (
            <div
              className={`pointer-events-none select-none rounded-xl px-2.5 py-1 text-center backdrop-blur-md border shadow-lg whitespace-nowrap ${
                isTurn
                  ? 'bg-amber-950/92 border-amber-400 text-amber-100'
                  : 'bg-[#091813]/88 border-white/15 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
                <span
                  className={`inline-block w-2.5 h-2.5 rounded-full border ${
                    seatIndex === 0
                      ? 'bg-[#f4ebd9] border-amber-300'
                      : 'bg-[#1e1b24] border-slate-400'
                  }`}
                />
                <span>{nickname}</span>
                {isBot && (
                  <span className="rounded bg-amber-500/25 px-1 text-[9px] text-amber-300">
                    {botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU'}
                  </span>
                )}
                {botTakeover && (
                  <span className="rounded bg-rose-500/30 px-1 text-[9px] text-rose-200">
                    AUTO
                  </span>
                )}
                {!connected && !isBot && (
                  <span className="rounded bg-slate-500/40 px-1 text-[9px]">OFF</span>
                )}
              </div>
              <div className="text-[10px] text-amber-200/80 font-mono">
                {colorLabel} · Skor {score}
              </div>
            </div>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSitClick();
              }}
              className="rounded-xl bg-amber-500/90 hover:bg-amber-400 text-[#1d1302] px-3 py-1 text-[11px] font-extrabold shadow-lg border border-amber-200/70 transition whitespace-nowrap"
            >
              + Duduk ({colorLabel})
            </button>
          )}
        </Html>
      )}
    </group>
  );
};

interface DragState {
  fromSquare: string;
  piece: ChessPiece;
  worldX: number;
  worldZ: number;
  hoverSquare: string | null;
}

export const ChessTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onSit,
  onAction,
  selectedTileId: selectedSquare,
  onSelectTile: onSelectSquare,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const state = isActiveTable ? (gameState as ChessClientState | null) : null;
  const setPendingPromotion = useChessUIStore((s) => s.setPendingPromotion);

  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const dragRuntimeRef = useRef<{
    active: boolean;
    startedDragging: boolean;
    fromSquare: string;
    piece: ChessPiece;
    startClientX: number;
    startClientY: number;
    hoverSquare: string | null;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const board = state?.board ?? INITIAL_PREVIEW_BOARD;
  const isPlaying = state?.phase === 'playing';
  const isPaused = Boolean(state?.isPaused);
  const viewerColor: ChessColor | null =
    viewerSeat === 0 ? 'w' : viewerSeat === 1 ? 'b' : null;
  const isMyTurn =
    Boolean(isActiveTable) &&
    isPlaying &&
    !isPaused &&
    viewerSeat !== null &&
    state?.currentTurnSeat === viewerSeat;

  // Map legal moves by origin square for instant O(1) highlight lookups
  const legalByFrom = useMemo(() => {
    const map = new Map<string, ChessLegalMove[]>();
    if (!state || !isMyTurn) return map;
    for (const m of state.legalMoves) {
      const list = map.get(m.from);
      if (list) list.push(m);
      else map.set(m.from, [m]);
    }
    return map;
  }, [state, isMyTurn]);

  const activeOriginSquare = dragState?.fromSquare ?? selectedSquare;

  const legalTargetsForSelected = useMemo(() => {
    const map = new Map<string, ChessLegalMove[]>();
    if (!activeOriginSquare) return map;
    const moves = legalByFrom.get(activeOriginSquare) ?? [];
    for (const m of moves) {
      const list = map.get(m.to);
      if (list) list.push(m);
      else map.set(m.to, [m]);
    }
    return map;
  }, [activeOriginSquare, legalByFrom]);

  // Procedural coordinate textures (cached per component instance)
  const coordTextures = useMemo(() => {
    const filesAsc = createCoordinateStripTexture(CHESS_FILES, false);
    const filesDesc = createCoordinateStripTexture([...CHESS_FILES].reverse(), false);
    const ranksDesc = createCoordinateStripTexture([...CHESS_RANKS].reverse(), true);
    const ranksAsc = createCoordinateStripTexture(CHESS_RANKS, true);
    return { filesAsc, filesDesc, ranksDesc, ranksAsc };
  }, []);

  useEffect(() => {
    return () => {
      coordTextures.filesAsc.dispose();
      coordTextures.filesDesc.dispose();
      coordTextures.ranksDesc.dispose();
      coordTextures.ranksAsc.dispose();
    };
  }, [coordTextures]);

  const executeOrPromptMove = useCallback(
    (fromSq: string, toSq: string) => {
      const moves = (legalByFrom.get(fromSq) ?? []).filter((m) => m.to === toSq);
      if (moves.length === 0) return false;

      const isPromotion = moves.some((m) => Boolean(m.promotion));
      if (isPromotion && viewerColor) {
        setPendingPromotion({ from: fromSq, to: toSq, color: viewerColor });
        onSelectSquare(null);
        return true;
      }

      onAction({ type: 'move', from: fromSq, to: toSq });
      onSelectSquare(null);
      return true;
    },
    [legalByFrom, onAction, onSelectSquare, setPendingPromotion, viewerColor]
  );

  // Project client pointer coordinates onto the 3D chessboard top plane
  const raycastBoardLocal = useCallback(
    (clientX: number, clientY: number): { localX: number; localZ: number } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const boardPlane = new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -(position[1] + BOARD_TOP_Y)
      );
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(boardPlane, hit)) return null;
      return {
        localX: hit.x - position[0],
        localZ: hit.z - position[2],
      };
    },
    [camera, gl.domElement, position]
  );

  // Global pointermove & pointerup listeners during drag
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const runtime = dragRuntimeRef.current;
      if (!runtime || !runtime.active) return;

      const dx = e.clientX - runtime.startClientX;
      const dy = e.clientY - runtime.startClientY;
      if (!runtime.startedDragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        runtime.startedDragging = true;
        onDragStateChange(true);
        document.body.style.cursor = 'grabbing';
      }

      const hit = raycastBoardLocal(e.clientX, e.clientY);
      if (!hit) return;

      const clampedX = Math.max(-BOARD_FRAME_SIZE * 0.54, Math.min(BOARD_FRAME_SIZE * 0.54, hit.localX));
      const clampedZ = Math.max(-BOARD_FRAME_SIZE * 0.54, Math.min(BOARD_FRAME_SIZE * 0.54, hit.localZ));
      const sqCoords = localXZToSquare(hit.localX, hit.localZ);
      const hoverAlg = sqCoords
        ? squareIndexToAlgebraic((sqCoords.rank << 3) | sqCoords.file)
        : null;

      runtime.hoverSquare = hoverAlg;
      setDragState({
        fromSquare: runtime.fromSquare,
        piece: runtime.piece,
        worldX: clampedX,
        worldZ: clampedZ,
        hoverSquare: hoverAlg,
      });
    };

    const finishDrag = () => {
      const runtime = dragRuntimeRef.current;
      if (!runtime || !runtime.active) return;

      const wasDragging = runtime.startedDragging;
      const fromSq = runtime.fromSquare;
      const targetSq = runtime.hoverSquare;

      dragRuntimeRef.current = null;
      setDragState(null);

      if (wasDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 60);

        if (targetSq && targetSq !== fromSq) {
          executeOrPromptMove(fromSq, targetSq);
        }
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
  }, [executeOrPromptMove, onDragStateChange, raycastBoardLocal]);

  // Clear drag state if turn ends or table becomes inactive
  useEffect(() => {
    if (!isMyTurn) {
      if (dragRuntimeRef.current?.startedDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      setDragState(null);
    }
  }, [isMyTurn, onDragStateChange]);

  const handlePiecePointerDown = (
    e: ThreeEvent<PointerEvent>,
    squareAlg: string,
    piece: ChessPiece
  ) => {
    if (!isMyTurn || !viewerColor) return;

    // If clicking an opponent piece that sits on a legal capture square, let click handler capture it
    if (piece.color !== viewerColor) {
      if (selectedSquare && legalTargetsForSelected.has(squareAlg)) {
        e.stopPropagation();
        executeOrPromptMove(selectedSquare, squareAlg);
      }
      return;
    }

    e.stopPropagation();
    const movesFromHere = legalByFrom.get(squareAlg);
    if (!movesFromHere || movesFromHere.length === 0) {
      onSelectSquare(null);
      return;
    }

    onSelectSquare(squareAlg);
    dragRuntimeRef.current = {
      active: true,
      startedDragging: false,
      fromSquare: squareAlg,
      piece,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
      hoverSquare: squareAlg,
    };
  };

  const handleSquareClick = (e: ThreeEvent<MouseEvent>, squareAlg: string) => {
    if (!isMyTurn) return;
    if (suppressNextClickRef.current) return;
    e.stopPropagation();

    if (selectedSquare && legalTargetsForSelected.has(squareAlg)) {
      executeOrPromptMove(selectedSquare, squareAlg);
      return;
    }

    const sqIdx = algebraicToSquareIndex(squareAlg);
    const piece = sqIdx >= 0 ? board[sqIdx] : null;
    if (piece && piece.color === viewerColor && (legalByFrom.get(squareAlg)?.length ?? 0) > 0) {
      onSelectSquare(selectedSquare === squareAlg ? null : squareAlg);
    } else {
      onSelectSquare(null);
    }
  };

  const squares = useMemo(() => {
    const items: Array<{
      index: number;
      file: number;
      rank: number;
      alg: string;
      isLight: boolean;
      x: number;
      z: number;
    }> = [];
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const index = (rank << 3) | file;
        const [x, z] = squareToLocalXZ(file, rank);
        items.push({
          index,
          file,
          rank,
          alg: squareIndexToAlgebraic(index),
          isLight: (file + rank) % 2 === 1,
          x,
          z,
        });
      }
    }
    return items;
  }, []);

  return (
    <group position={position}>
      {/* Luxury Pedestal Chess Table */}
      <group>
        {/* Table top slab */}
        <mesh position={[0, TABLE_Y - 0.045, 0]} castShadow receiveShadow>
          <boxGeometry args={[TABLE_TOP_SIZE, 0.09, TABLE_TOP_SIZE]} />
          <meshStandardMaterial color="#351f14" roughness={0.48} metalness={0.08} />
        </mesh>
        {/* Brass trim rim around table */}
        <mesh position={[0, TABLE_Y - 0.045, 0]}>
          <boxGeometry args={[TABLE_TOP_SIZE + 0.03, 0.024, TABLE_TOP_SIZE + 0.03]} />
          <meshStandardMaterial color="#c99b3b" metalness={0.68} roughness={0.3} />
        </mesh>
        {/* Sculpted central pedestal column */}
        <mesh position={[0, 0.41, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.32, 0.48, 0.78, 16]} />
          <meshStandardMaterial color="#27150d" roughness={0.65} />
        </mesh>
        {/* Wide weighted base */}
        <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.72, 0.82, 0.08, 24]} />
          <meshStandardMaterial color="#1f110a" roughness={0.6} />
        </mesh>
      </group>

      {/* Raised Inlaid Chessboard Frame */}
      <group>
        {/* Outer mahogany board frame */}
        <mesh position={[0, TABLE_Y + BOARD_THICKNESS / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[BOARD_FRAME_SIZE, BOARD_THICKNESS, BOARD_FRAME_SIZE]} />
          <meshStandardMaterial color="#2a160c" roughness={0.42} metalness={0.12} />
        </mesh>
        {/* Thin golden inlay border right around the 8x8 playing grid */}
        <mesh position={[0, BOARD_TOP_Y + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[
              (BOARD_PLAY_SIZE / 2) * Math.SQRT2 + 0.004,
              (BOARD_PLAY_SIZE / 2) * Math.SQRT2 + 0.028,
              4,
            ]}
          />
          <meshStandardMaterial color="#d4a74a" metalness={0.65} roughness={0.32} />
        </mesh>

        {/* Coordinate labels on board rim (south/north files, west/east ranks) */}
        <mesh position={[0, BOARD_TOP_Y + 0.002, BOARD_PLAY_SIZE / 2 + 0.075]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[BOARD_PLAY_SIZE, 0.12]} />
          <meshBasicMaterial map={coordTextures.filesAsc} transparent depthWrite={false} />
        </mesh>
        <mesh position={[0, BOARD_TOP_Y + 0.002, -(BOARD_PLAY_SIZE / 2 + 0.075)]} rotation={[-Math.PI / 2, 0, Math.PI]}>
          <planeGeometry args={[BOARD_PLAY_SIZE, 0.12]} />
          <meshBasicMaterial map={coordTextures.filesDesc} transparent depthWrite={false} />
        </mesh>
        <mesh position={[-(BOARD_PLAY_SIZE / 2 + 0.075), BOARD_TOP_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.12, BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={coordTextures.ranksDesc} transparent depthWrite={false} />
        </mesh>
        <mesh position={[BOARD_PLAY_SIZE / 2 + 0.075, BOARD_TOP_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, Math.PI]}>
          <planeGeometry args={[0.12, BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={coordTextures.ranksAsc} transparent depthWrite={false} />
        </mesh>
      </group>

      {/* 64 Interactive Chessboard Squares & Move Highlights */}
      {squares.map((sq) => {
        const isLastMoveSq =
          state?.lastMove?.from === sq.alg || state?.lastMove?.to === sq.alg;
        const isSelectedSq = activeOriginSquare === sq.alg;
        const legalMovesHere = legalTargetsForSelected.get(sq.alg);
        const isLegalTarget = Boolean(legalMovesHere && legalMovesHere.length > 0);
        const isCaptureTarget = Boolean(
          legalMovesHere?.some((m) => Boolean(m.captured) || Boolean(m.isEnPassant))
        );
        const isCastleTarget = Boolean(legalMovesHere?.some((m) => Boolean(m.isCastling)));
        const isCheckedKingSq = state?.inCheck && state?.checkedKingSquare === sq.alg;
        const isDragHover = dragState?.hoverSquare === sq.alg;

        const baseColor = sq.isLight ? '#ebd8b7' : '#6f4830';

        return (
          <group key={sq.alg} position={[sq.x, BOARD_TOP_Y, sq.z]}>
            {/* Square tile surface */}
            <mesh
              position={[0, -0.004, 0]}
              receiveShadow
              onClick={(e) => handleSquareClick(e, sq.alg)}
              onPointerOver={(e) => {
                if (!isMyTurn) return;
                e.stopPropagation();
                setHoveredSquare(sq.alg);
              }}
              onPointerOut={() => {
                if (hoveredSquare === sq.alg) setHoveredSquare(null);
              }}
            >
              <boxGeometry args={[SQUARE_SIZE - 0.002, 0.01, SQUARE_SIZE - 0.002]} />
              <meshStandardMaterial
                color={baseColor}
                roughness={sq.isLight ? 0.42 : 0.48}
                metalness={0.05}
              />
            </mesh>

            {/* Last move highlight */}
            {isLastMoveSq && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0025, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={0.28} depthWrite={false} />
              </mesh>
            )}

            {/* Selected origin square highlight */}
            {isSelectedSq && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.95, SQUARE_SIZE * 0.95]} />
                <meshBasicMaterial color="#f59e0b" transparent opacity={0.44} depthWrite={false} />
              </mesh>
            )}

            {/* Pulsing check warning under king */}
            {isCheckedKingSq && <PulsingCheckSquare position={[0, 0.0035, 0]} />}

            {/* Drag hover feedback (green if legal, rose if illegal) */}
            {isDragHover && dragState && sq.alg !== dragState.fromSquare && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.95, SQUARE_SIZE * 0.95]} />
                <meshBasicMaterial
                  color={isLegalTarget ? '#10b981' : '#f43f5e'}
                  transparent
                  opacity={0.48}
                  depthWrite={false}
                />
              </mesh>
            )}

            {/* Legal Move Target Markers */}
            {isLegalTarget && !isCaptureTarget && !isCastleTarget && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                <circleGeometry args={[SQUARE_SIZE * 0.18, 24]} />
                <meshBasicMaterial color="#10b981" transparent opacity={0.82} depthWrite={false} />
              </mesh>
            )}

            {isLegalTarget && isCaptureTarget && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                <ringGeometry args={[SQUARE_SIZE * 0.34, SQUARE_SIZE * 0.46, 28]} />
                <meshBasicMaterial color="#f43f5e" transparent opacity={0.88} depthWrite={false} />
              </mesh>
            )}

            {isLegalTarget && isCastleTarget && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                <ringGeometry args={[SQUARE_SIZE * 0.28, SQUARE_SIZE * 0.42, 28]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.9} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 3D Procedural Chess Pieces */}
      {squares.map((sq) => {
        const piece = board[sq.index];
        if (!piece) return null;

        const isBeingDragged = dragState?.fromSquare === sq.alg;
        const isOwnMovable =
          isMyTurn && piece.color === viewerColor && (legalByFrom.get(sq.alg)?.length ?? 0) > 0;
        const isCaptureable =
          isMyTurn &&
          piece.color !== viewerColor &&
          Boolean(selectedSquare && legalTargetsForSelected.has(sq.alg));
        const isSelectedPiece = activeOriginSquare === sq.alg;
        const isCheckedKing =
          piece.type === 'k' && state?.inCheck && state?.checkedKingSquare === sq.alg;

        const targetPos: [number, number, number] = isBeingDragged
          ? [dragState.worldX, BOARD_TOP_Y + 0.15, dragState.worldZ]
          : [sq.x, BOARD_TOP_Y + 0.001, sq.z];

        return (
          <ChessPiece3D
            key={`${sq.alg}-${piece.color}-${piece.type}`}
            type={piece.type}
            color={piece.color}
            targetPosition={targetPos}
            isSelected={isSelectedPiece}
            isDragging={isBeingDragged}
            isHovered={hoveredSquare === sq.alg}
            isInCheck={Boolean(isCheckedKing)}
            interactive={isOwnMovable || isCaptureable}
            onPointerDown={(e) => handlePiecePointerDown(e, sq.alg, piece)}
            onClick={(e) => handleSquareClick(e, sq.alg)}
            onPointerOver={(e) => {
              if (!isOwnMovable && !isCaptureable) return;
              e.stopPropagation();
              setHoveredSquare(sq.alg);
              document.body.style.cursor = isOwnMovable ? 'grab' : 'pointer';
            }}
            onPointerOut={() => {
              if (hoveredSquare === sq.alg) setHoveredSquare(null);
              if (!dragRuntimeRef.current?.startedDragging) {
                document.body.style.cursor = 'auto';
              }
            }}
          />
        );
      })}

      {/* Table Name Plaque in Hall Overview */}
      {!isActiveTable && (
        <Html position={[0, 1.95, 0]} center distanceFactor={10} zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#091813]/92 border border-amber-400/45 px-3 py-1 text-center shadow-xl backdrop-blur-md whitespace-nowrap">
            <div className="text-xs font-extrabold text-amber-200">{table.name}</div>
            <div className="text-[10px] text-slate-300">
              {table.seatedCount}/{table.maxSeats} Pemain ·{' '}
              {table.status === 'playing' ? 'Sedang Bermain' : 'Terbuka'}
            </div>
          </div>
        </Html>
      )}

      {/* Two Chairs + Avatars (Seat 0 = White at +Z, Seat 1 = Black at -Z) */}
      {([0, 1] as const).map((seatIndex) => {
        const seat = table.seats[seatIndex];
        if (!seat) return null;
        const isLocalPlayer = isActiveTable && viewerSeat === seatIndex;
        const isTurn = Boolean(isPlaying && state?.currentTurnSeat === seatIndex);
        const canClickToSit = !isActiveTable && seat.playerId === null;

        return (
          <group key={seatIndex} rotation={[0, SEAT_ROTATIONS_CHESS[seatIndex], 0]}>
            <ChessChairWithAvatar
              seatIndex={seatIndex}
              nickname={seat.nickname}
              isBot={seat.isBot}
              botDifficulty={seat.botDifficulty}
              botTakeover={seat.botTakeover}
              connected={seat.connected}
              isTurn={isTurn}
              score={seat.score}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={isLocalPlayer && cameraMode === 'fpv'}
              showOverviewLabel={!isActiveTable}
              canClickToSit={canClickToSit}
              onSitClick={() => onSit(table.tableId, seatIndex as SeatIndex)}
            />
          </group>
        );
      })}
    </group>
  );
};
