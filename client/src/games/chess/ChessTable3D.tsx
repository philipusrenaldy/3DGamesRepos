import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  algebraicToSquareIndex,
  AvatarConfig,
  AvatarReactionType,
  CHESS_COLOR_LABELS_ID,
  CHESS_FILES,
  CHESS_RANKS,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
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
import { soundManager } from '../../core/audio/SoundManager';
import { ToonAvatar3D } from '../../core/avatar/ToonAvatar3D';
import { FloatingNameTag } from '../../core/components/FloatingNameTag';
import { SpeechBubble3D } from '../../core/components/SpeechBubble3D';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { triggerCameraShake } from '../../core/scene/cameraShake';
import { ClimaxGoldenBurst3D, TurnSpotlight3D } from '../../core/scene/TableJuiceEffects';
import { usePlatformStore } from '../../core/usePlatformStore';
import { ChessPiece3D } from './ChessPiece3D';
import { useChessUIStore } from './useChessUIStore';

const TABLE_Y = 0.85;
const BOARD_FRAME_THICKNESS = 0.04;
const SQUARE_THICKNESS = 0.026;
const BOARD_TOP_Y = TABLE_Y + BOARD_FRAME_THICKNESS + SQUARE_THICKNESS; // 0.916 (tegas di atas bingkai!)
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

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

const PulsingCheckSquare: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!meshRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6.5);
    const mat = meshRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.36 + pulse * 0.32;
  });

  return (
    <mesh
      ref={meshRef}
      raycast={NOOP_RAYCAST}
      rotation={[-Math.PI / 2, 0, 0]}
      position={position}
    >
      <planeGeometry args={[SQUARE_SIZE * 0.96, SQUARE_SIZE * 0.96]} />
      <meshBasicMaterial
        color="#ef4444"
        transparent
        opacity={0.5}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
};

const PulsingCaptureRing: React.FC<{ position: [number, number, number] }> = ({ position }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 5.8);
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.78 + pulse * 0.22;
      const sc = 0.97 + pulse * 0.05;
      ringRef.current.scale.set(sc, sc, 1);
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.2 + pulse * 0.16;
    }
  });

  return (
    <group position={position}>
      {/* Soft red-orange capture tile tint */}
      <mesh ref={fillRef} raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <planeGeometry args={[SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94]} />
        <meshBasicMaterial
          color="#ea580c"
          transparent
          opacity={0.28}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      {/* Prominent pulsing red-orange capture ring around enemy piece base */}
      <mesh ref={ringRef} raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[SQUARE_SIZE * 0.34, SQUARE_SIZE * 0.48, 32]} />
        <meshBasicMaterial
          color="#ff3b30"
          transparent
          opacity={0.95}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
    </group>
  );
};

const ChessChairWithAvatar: React.FC<{
  seatIndex: 0 | 1;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  score: number;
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
  score,
  isLocalPlayer,
  hideAvatarMesh,
  showOpponentBadge,
  gameReaction,
  gameReactionNonce,
}) => {
  const occupied = nickname !== null;
  const [hovered, setHovered] = useState(false);
  const emote = usePlatformStore((s) => (playerId ? s.activeEmotes[playerId] ?? null : null));
  const colorLabel = CHESS_COLOR_LABELS_ID[seatIndex === 0 ? 'w' : 'b'];
  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`chess-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  // Anti-overlap: NEVER render 3D floating nameplate for the local player
  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    colorLabel,
    isBot ? (botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU') : null,
    botTakeover ? 'AUTO' : null,
    !connected && !isBot ? 'OFF' : null,
    `Skor ${score}`,
  ].filter(Boolean);

  return (
    <group position={[0, 0, 1.88]}>
      {/* Warm luxury oak/walnut Chair */}
      <group>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.64, 0.08, 0.58]} />
          <meshStandardMaterial
            color={isTurn ? '#D97706' : '#A67C52'}
            roughness={0.55}
          />
        </mesh>
        <mesh position={[0, 0.82, 0.25]} castShadow>
          <boxGeometry args={[0.64, 0.68, 0.08]} />
          <meshStandardMaterial color="#8A5A38" roughness={0.58} />
        </mesh>
        {[
          [-0.25, -0.22],
          [0.25, -0.22],
          [-0.25, 0.22],
          [0.25, 0.22],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} castShadow>
            <boxGeometry args={[0.06, 0.44, 0.06]} />
            <meshStandardMaterial color="#70462A" roughness={0.62} />
          </mesh>
        ))}
      </group>

      {/* Seated Quaternius Modular 3D Avatar — hidden in FPV for local player */}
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

  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Partial<Record<SeatIndex, { type: AvatarReactionType; nonce: number }>>
  >({});
  const prevMoveCountRef = useRef(0);
  const prevTurnSeatRef = useRef<SeatIndex | null>(null);
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActiveTable || !state) return;

    // 1. Wooden "tuk!" SFX on every move
    const moveCount = state.moveHistory.length;
    if (moveCount > prevMoveCountRef.current) {
      const latest = state.moveHistory[moveCount - 1];
      soundManager.playChessWood(Boolean(latest?.captured));
      const moverSeat: SeatIndex = latest?.color === 'w' ? 0 : 1;
      setSeatReactions((prev) => ({
        ...prev,
        [moverSeat]: { type: 'interact', nonce: Date.now() },
      }));
    }
    prevMoveCountRef.current = moveCount;

    // 2. Turn chime for local player
    if (
      state.phase === 'playing' &&
      state.currentTurnSeat !== prevTurnSeatRef.current &&
      viewerSeat !== null &&
      state.currentTurnSeat === viewerSeat
    ) {
      soundManager.playTurnChime();
    }
    prevTurnSeatRef.current = state.phase === 'playing' ? state.currentTurnSeat : null;

    // 3. Checkmate / Win climax golden burst + subtle camera shake + avatar reaction
    if (state.phase === 'round_end' && prevPhaseRef.current !== 'round_end') {
      const winner = state.result?.winnerSeat ?? null;
      if (state.result?.reason === 'checkmate') {
        soundManager.playClimaxBurst();
        triggerCameraShake(0.095, 0.55);
        setClimaxNonce((n) => n + 1);
      } else if (winner !== null) {
        soundManager.playWinFanfare();
      }
      if (winner !== null) {
        const loser: SeatIndex = winner === 0 ? 1 : 0;
        setSeatReactions({
          [winner]: { type: 'celebrate', nonce: Date.now() },
          [loser]: { type: 'shake', nonce: Date.now() },
        });
      }
    }
    prevPhaseRef.current = state.phase;
  }, [isActiveTable, state, viewerSeat]);

  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const dragRuntimeRef = useRef<{
    active: boolean;
    pointerId: number;
    pointerType: string;
    startedDragging: boolean;
    wasAlreadySelected: boolean;
    fromSquare: string;
    piece: ChessPiece;
    startClientX: number;
    startClientY: number;
    hoverSquare: string | null;
  } | null>(null);
  const squarePointerDownRef = useRef<{
    pointerId: number;
    squareAlg: string;
    startClientX: number;
    startClientY: number;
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

  const piecesGroupRef = useRef<THREE.Group>(null);

  // Project client pointer coordinates onto the 3D chessboard top plane AND check 3D enemy piece meshes
  // first so dropping a dragged King onto a tall enemy Queen's body/crown always resolves to the Queen's square!
  const raycastBoardAndPieces = useCallback(
    (
      clientX: number,
      clientY: number,
      fromSquareForLegalCheck?: string
    ): { localX: number; localZ: number; hitPieceSquare: string | null } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);

      // 1. Check direct ray hit against 3D piece meshes (excluding the piece currently being dragged)
      let hitPieceSquare: string | null = null;
      if (piecesGroupRef.current && fromSquareForLegalCheck) {
        const legalTargets = new Set(
          (legalByFrom.get(fromSquareForLegalCheck) ?? []).map((m) => m.to)
        );
        const hits = raycaster.intersectObjects(piecesGroupRef.current.children, true);
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          let sqFound: string | null = null;
          while (cur && cur !== piecesGroupRef.current) {
            if (cur.userData?.chessSquare) {
              sqFound = cur.userData.chessSquare as string;
              break;
            }
            cur = cur.parent;
          }
          if (sqFound && sqFound !== fromSquareForLegalCheck && legalTargets.has(sqFound)) {
            hitPieceSquare = sqFound;
            break;
          }
        }
      }

      // 2. Intersect chessboard top plane for smooth drag world coordinates
      const boardPlane = new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -(position[1] + BOARD_TOP_Y)
      );
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(boardPlane, hit)) {
        if (hitPieceSquare) {
          const sqIdx = algebraicToSquareIndex(hitPieceSquare);
          const [px, pz] = squareToLocalXZ(sqIdx & 7, sqIdx >> 3);
          return { localX: px, localZ: pz, hitPieceSquare };
        }
        return null;
      }
      return {
        localX: hit.x - position[0],
        localZ: hit.z - position[2],
        hitPieceSquare,
      };
    },
    [camera, gl.domElement, legalByFrom, position]
  );

  // Global pointermove & pointerup listeners during drag (isolated by pointerId)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const runtime = dragRuntimeRef.current;
      if (!runtime || !runtime.active || e.pointerId !== runtime.pointerId) return;

      const dx = e.clientX - runtime.startClientX;
      const dy = e.clientY - runtime.startClientY;
      const threshold = runtime.pointerType === 'touch' ? 11 : DRAG_THRESHOLD_PX;
      if (!runtime.startedDragging) {
        if (Math.hypot(dx, dy) < threshold) return;
        runtime.startedDragging = true;
        onDragStateChange(true);
        document.body.style.cursor = 'grabbing';
      }

      const hit = raycastBoardAndPieces(e.clientX, e.clientY, runtime.fromSquare);
      if (!hit) return;

      const clampedX = Math.max(-BOARD_FRAME_SIZE * 0.54, Math.min(BOARD_FRAME_SIZE * 0.54, hit.localX));
      const clampedZ = Math.max(-BOARD_FRAME_SIZE * 0.54, Math.min(BOARD_FRAME_SIZE * 0.54, hit.localZ));
      const sqCoords = localXZToSquare(hit.localX, hit.localZ);
      const boardHoverAlg = sqCoords
        ? squareIndexToAlgebraic((sqCoords.rank << 3) | sqCoords.file)
        : null;
      const hoverAlg = hit.hitPieceSquare ?? boardHoverAlg;

      runtime.hoverSquare = hoverAlg;
      setDragState({
        fromSquare: runtime.fromSquare,
        piece: runtime.piece,
        worldX: clampedX,
        worldZ: clampedZ,
        hoverSquare: hoverAlg,
      });
    };

    const finishDrag = (e: PointerEvent) => {
      const runtime = dragRuntimeRef.current;
      if (!runtime || !runtime.active || e.pointerId !== runtime.pointerId) return;

      const wasDragging = runtime.startedDragging;
      const wasAlreadySelected = runtime.wasAlreadySelected;
      const fromSq = runtime.fromSquare;
      let targetSq = runtime.hoverSquare;

      if (wasDragging) {
        const dropHit = raycastBoardAndPieces(e.clientX, e.clientY, fromSq);
        if (dropHit?.hitPieceSquare) {
          targetSq = dropHit.hitPieceSquare;
        } else if (dropHit) {
          const sqCoords = localXZToSquare(dropHit.localX, dropHit.localZ);
          if (sqCoords) {
            targetSq = squareIndexToAlgebraic((sqCoords.rank << 3) | sqCoords.file);
          }
        }
      }

      dragRuntimeRef.current = null;
      setDragState(null);

      suppressNextClickRef.current = true;
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 80);

      if (wasDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';

        if (targetSq && targetSq !== fromSq) {
          executeOrPromptMove(fromSq, targetSq);
        }
      } else if (wasAlreadySelected) {
        // Tap ulang pada bidak yang sama -> batal pilih
        onSelectSquare(null);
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
  }, [executeOrPromptMove, onDragStateChange, onSelectSquare, raycastBoardAndPieces]);

  // Clear drag state if turn ends or table becomes inactive
  useEffect(() => {
    if (!isMyTurn) {
      if (dragRuntimeRef.current?.startedDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      squarePointerDownRef.current = null;
      setDragState(null);
    }
  }, [isMyTurn, onDragStateChange]);

  const handlePiecePointerDown = (
    e: ThreeEvent<PointerEvent>,
    squareAlg: string,
    piece: ChessPiece
  ) => {
    if (!isMyTurn || !viewerColor) return;
    if (e.button !== 0) return;

    // Jika mengetuk langsung mesh 3D bidak lawan yang termasuk kotak capture legal -> langsung makan!
    if (piece.color !== viewerColor) {
      if (selectedSquare && legalTargetsForSelected.has(squareAlg)) {
        e.stopPropagation();
        squarePointerDownRef.current = null;
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 80);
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

    const wasAlreadySelected = selectedSquare === squareAlg;
    onSelectSquare(squareAlg);
    dragRuntimeRef.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startedDragging: false,
      wasAlreadySelected,
      fromSquare: squareAlg,
      piece,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
      hoverSquare: squareAlg,
    };
  };

  const handlePiecePointerUp = (
    e: ThreeEvent<PointerEvent>,
    squareAlg: string,
    piece: ChessPiece
  ) => {
    if (!isMyTurn || !viewerColor) return;
    if (piece.color !== viewerColor && selectedSquare && legalTargetsForSelected.has(squareAlg)) {
      const tap = squarePointerDownRef.current;
      if (tap && tap.pointerId === e.pointerId && tap.squareAlg === squareAlg) {
        squarePointerDownRef.current = null;
        e.stopPropagation();
        suppressNextClickRef.current = true;
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 80);
        executeOrPromptMove(selectedSquare, squareAlg);
      }
    }
  };

  const handleSquarePointerDown = (e: ThreeEvent<PointerEvent>, squareAlg: string) => {
    if (!isMyTurn || e.button !== 0) return;
    e.stopPropagation();
    squarePointerDownRef.current = {
      pointerId: e.pointerId,
      squareAlg,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
    };
  };

  const handleSquarePointerUp = (e: ThreeEvent<PointerEvent>, squareAlg: string) => {
    if (!isMyTurn) return;
    const tap = squarePointerDownRef.current;
    squarePointerDownRef.current = null;
    if (!tap || tap.pointerId !== e.pointerId || tap.squareAlg !== squareAlg) return;

    const moved = Math.hypot(
      e.nativeEvent.clientX - tap.startClientX,
      e.nativeEvent.clientY - tap.startClientY
    );
    if (moved > 14) return;

    e.stopPropagation();
    suppressNextClickRef.current = true;
    setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 80);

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
      {/* Luxury Pedestal Chess Table (Kayu Walnut Hangat) */}
      <group>
        {/* Table top slab (top strictly at Y = TABLE_Y = 0.85) */}
        <mesh position={[0, TABLE_Y - 0.045, 0]} castShadow receiveShadow>
          <boxGeometry args={[TABLE_TOP_SIZE, 0.09, TABLE_TOP_SIZE]} />
          <meshStandardMaterial color="#8F5D38" roughness={0.46} metalness={0.06} />
        </mesh>
        {/* Brass trim rim around table */}
        <mesh position={[0, TABLE_Y - 0.045, 0]}>
          <boxGeometry args={[TABLE_TOP_SIZE + 0.03, 0.026, TABLE_TOP_SIZE + 0.03]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.7} roughness={0.28} />
        </mesh>
        {/* Sculpted central pedestal column */}
        <mesh position={[0, 0.41, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.32, 0.48, 0.78, 16]} />
          <meshStandardMaterial color="#7C4E2E" roughness={0.56} />
        </mesh>
        {/* Wide weighted base */}
        <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.72, 0.82, 0.08, 24]} />
          <meshStandardMaterial color="#6A4025" roughness={0.55} />
        </mesh>
      </group>

      {/* Raised Inlaid Chessboard Frame (Strict Y Layers — ZERO Z-Fighting!) */}
      <group>
        {/* Outer walnut board frame (top strictly at TABLE_Y + 0.04 = 0.89) */}
        <mesh position={[0, TABLE_Y + BOARD_FRAME_THICKNESS / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[BOARD_FRAME_SIZE, BOARD_FRAME_THICKNESS, BOARD_FRAME_SIZE]} />
          <meshStandardMaterial color="#6E4326" roughness={0.42} metalness={0.1} />
        </mesh>
        {/* Thin golden inlay border around the 8x8 playing grid (Y = TABLE_Y + 0.048) */}
        <mesh position={[0, TABLE_Y + BOARD_FRAME_THICKNESS + 0.008, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
          <ringGeometry
            args={[
              (BOARD_PLAY_SIZE / 2) * Math.SQRT2 + 0.006,
              (BOARD_PLAY_SIZE / 2) * Math.SQRT2 + 0.032,
              4,
            ]}
          />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.68}
            roughness={0.3}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        {/* Coordinate labels on board rim (Y = TABLE_Y + 0.050) */}
        <mesh position={[0, TABLE_Y + BOARD_FRAME_THICKNESS + 0.01, BOARD_PLAY_SIZE / 2 + 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[BOARD_PLAY_SIZE, 0.12]} />
          <meshBasicMaterial map={coordTextures.filesAsc} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh position={[0, TABLE_Y + BOARD_FRAME_THICKNESS + 0.01, -(BOARD_PLAY_SIZE / 2 + 0.08)]} rotation={[-Math.PI / 2, 0, Math.PI]}>
          <planeGeometry args={[BOARD_PLAY_SIZE, 0.12]} />
          <meshBasicMaterial map={coordTextures.filesDesc} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh position={[-(BOARD_PLAY_SIZE / 2 + 0.08), TABLE_Y + BOARD_FRAME_THICKNESS + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.12, BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={coordTextures.ranksDesc} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <mesh position={[BOARD_PLAY_SIZE / 2 + 0.08, TABLE_Y + BOARD_FRAME_THICKNESS + 0.01, 0]} rotation={[-Math.PI / 2, 0, Math.PI]}>
          <planeGeometry args={[0.12, BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={coordTextures.ranksAsc} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      </group>

      {/* 64 Interactive Chessboard Squares & Move Highlights (Squares top strictly at BOARD_TOP_Y = 0.916) */}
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

        const baseColor = sq.isLight ? '#F2E3C9' : '#85583B';

        return (
          <group key={sq.alg} position={[sq.x, BOARD_TOP_Y, sq.z]}>
            {/* Square tile surface (height 0.026 sitting cleanly on top of board frame) */}
            <mesh
              position={[0, -SQUARE_THICKNESS / 2, 0]}
              receiveShadow
              onPointerDown={(e) => handleSquarePointerDown(e, sq.alg)}
              onPointerUp={(e) => handleSquarePointerUp(e, sq.alg)}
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
              <boxGeometry args={[SQUARE_SIZE - 0.002, SQUARE_THICKNESS, SQUARE_SIZE - 0.002]} />
              <meshStandardMaterial
                color={baseColor}
                roughness={sq.isLight ? 0.42 : 0.48}
                metalness={0.04}
              />
            </mesh>

            {/* Last move highlight */}
            {isLastMoveSq && (
              <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.94, SQUARE_SIZE * 0.94]} />
                <meshBasicMaterial color="#fbbf24" transparent opacity={0.3} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
              </mesh>
            )}

            {/* Selected origin square highlight */}
            {isSelectedSq && (
              <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.95, SQUARE_SIZE * 0.95]} />
                <meshBasicMaterial color="#f59e0b" transparent opacity={0.44} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
              </mesh>
            )}

            {/* Pulsing check warning under king */}
            {isCheckedKingSq && <PulsingCheckSquare position={[0, 0.016, 0]} />}

            {/* Drag hover feedback (green if legal, rose if illegal) */}
            {isDragHover && dragState && sq.alg !== dragState.fromSquare && (
              <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
                <planeGeometry args={[SQUARE_SIZE * 0.95, SQUARE_SIZE * 0.95]} />
                <meshBasicMaterial
                  color={isLegalTarget ? '#10b981' : '#f43f5e'}
                  transparent
                  opacity={0.48}
                  depthWrite={false}
                  polygonOffset
                  polygonOffsetFactor={-3}
                />
              </mesh>
            )}

            {/* Legal Move Target Markers */}
            {isLegalTarget && !isCaptureTarget && !isCastleTarget && (
              <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]}>
                <circleGeometry args={[SQUARE_SIZE * 0.18, 24]} />
                <meshBasicMaterial color="#10b981" transparent opacity={0.85} depthWrite={false} polygonOffset polygonOffsetFactor={-4} />
              </mesh>
            )}

            {isLegalTarget && isCaptureTarget && (
              <PulsingCaptureRing position={[0, 0.024, 0]} />
            )}

            {isLegalTarget && isCastleTarget && (
              <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 0]}>
                <ringGeometry args={[SQUARE_SIZE * 0.28, SQUARE_SIZE * 0.42, 28]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.92} depthWrite={false} polygonOffset polygonOffsetFactor={-4} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* 3D Procedural Chess Pieces */}
      <group ref={piecesGroupRef}>
        {squares.map((sq) => {
          const piece = board[sq.index];
          if (!piece) return null;

          const isBeingDragged = dragState?.fromSquare === sq.alg;
          const isOwnMovable =
            isMyTurn && piece.color === viewerColor && (legalByFrom.get(sq.alg)?.length ?? 0) > 0;
          const isCaptureable =
            isMyTurn &&
            piece.color !== viewerColor &&
            Boolean(activeOriginSquare && legalTargetsForSelected.has(sq.alg));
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
              squareAlg={sq.alg}
              targetPosition={targetPos}
              isSelected={isSelectedPiece}
              isDragging={isBeingDragged}
              isHovered={hoveredSquare === sq.alg}
              isInCheck={Boolean(isCheckedKing)}
              isCaptureTarget={isCaptureable}
              interactive={isOwnMovable || isCaptureable}
              onPointerDown={(e) => handlePiecePointerDown(e, sq.alg, piece)}
              onPointerUp={(e) => handlePiecePointerUp(e, sq.alg, piece)}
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
      </group>

      {/* Table Name Plaque in Casino Lounge */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.72, 0]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/94 border border-[#D4AF37]/80 px-2.5 py-1 text-center shadow-lg backdrop-blur-md whitespace-nowrap">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#633E1D] leading-tight">
              ♟️ {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}

      {/* Active Turn Realistic Highlight (Table-Edge LED Strip + Floor Glow) & Checkmate Golden Sparkle Burst */}
      {isActiveTable && isPlaying && state && (
        <TurnSpotlight3D
          targetPosition={[0, TABLE_Y, state.currentTurnSeat === 0 ? 1.05 : -1.05]}
          edgePosition={[0, TABLE_Y + 0.012, state.currentTurnSeat === 0 ? 1.15 : -1.15]}
          edgeYaw={state.currentTurnSeat === 0 ? 0 : Math.PI}
          chairPosition={[0, 0, state.currentTurnSeat === 0 ? 1.88 : -1.88]}
          tableY={BOARD_TOP_Y}
          ringRadius={0.38}
          stripLength={0.86}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, BOARD_TOP_Y + 0.16, 0]} />

      {/* Two Chairs + Avatars (Seat 0 = White at +Z, Seat 1 = Black at -Z) */}
      {([0, 1] as const).map((seatIndex) => {
        const seat = table.seats[seatIndex];
        if (!seat) return null;
        const isLocalPlayer = isActiveTable && viewerSeat === seatIndex;
        const isTurn = Boolean(isPlaying && state?.currentTurnSeat === seatIndex);
        const seatReact = seatReactions[seatIndex];

        return (
          <group key={seatIndex} rotation={[0, SEAT_ROTATIONS_CHESS[seatIndex], 0]}>
            <ChessChairWithAvatar
              seatIndex={seatIndex}
              playerId={seat.playerId ?? null}
              nickname={seat.nickname}
              avatarConfig={seat.avatarConfig}
              isBot={seat.isBot}
              botDifficulty={seat.botDifficulty}
              botTakeover={seat.botTakeover}
              connected={seat.connected}
              isTurn={isTurn}
              score={seat.score}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={isLocalPlayer && cameraMode === 'fpv'}
              showOpponentBadge={isActiveTable}
              gameReaction={seatReact?.type ?? null}
              gameReactionNonce={seatReact?.nonce ?? 0}
            />
          </group>
        );
      })}
    </group>
  );
};
