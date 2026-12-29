import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
  OTHELLO_COLOR_LABELS_ID,
  OTHELLO_COLS,
  OTHELLO_ROWS,
  OTHELLO_SEAT_COLOR,
} from '@3dgames/shared';
import type {
  CpuDifficulty,
  OthelloCell,
  OthelloClientState,
  OthelloDisc,
  OthelloLegalMove,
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
import { OthelloDisc3D, OthelloDiscMesh } from './OthelloDisc3D';
import {
  localXZToOthelloCell,
  OTHELLO_BOARD_FRAME_SIZE,
  OTHELLO_BOARD_PLAY_SIZE,
  OTHELLO_BOARD_THICKNESS,
  OTHELLO_BOARD_TOP_Y,
  OTHELLO_CELL_SIZE,
  OTHELLO_DISC_HEIGHT,
  OTHELLO_DISC_RADIUS,
  OTHELLO_DISC_REST_Y,
  OTHELLO_FRAME_HEIGHT,
  OTHELLO_FRAME_TOP_Y,
  OTHELLO_GRID_Y,
  OTHELLO_HIGHLIGHT_Y,
  OTHELLO_SEAT_ROTATIONS,
  OTHELLO_SPARE_TRAY_POS,
  OTHELLO_TABLE_TOP_SIZE,
  OTHELLO_TABLE_Y,
  othelloCellToLocalXZ,
} from './othelloLayout';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};

/** 4 keping awal bersilang untuk preview meja di Board Games Room sebelum permainan dimulai */
const INITIAL_PREVIEW_BOARD: OthelloCell[] = (() => {
  const arr: OthelloCell[] = new Array(64).fill(null);
  arr[3 * 8 + 3] = 'W';
  arr[3 * 8 + 4] = 'B';
  arr[4 * 8 + 3] = 'B';
  arr[4 * 8 + 4] = 'W';
  return arr;
})();

/** Tekstur strip koordinat A-H / 1-8 pada bingkai kayu */
function createCoordStripTexture(labels: readonly string[], vertical = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = vertical ? 64 : 1024;
  canvas.height = vertical ? 1024 : 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#F3DFA9';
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

/** Cincin & titik lembut bercahaya pada kotak langkah legal */
const LegalSquareMarker: React.FC<{
  x: number;
  z: number;
  isHighlighted: boolean;
  flipCount: number;
  discColor: OthelloDisc;
}> = ({ x, z, isHighlighted, flipCount, discColor }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const dotRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 4.2);
    if (ringRef.current) {
      const sc = isHighlighted ? 1.06 + pulse * 0.05 : 0.94 + pulse * 0.06;
      ringRef.current.scale.set(sc, sc, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isHighlighted ? 0.95 : 0.55 + pulse * 0.25;
    }
    if (dotRef.current) {
      const mat = dotRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isHighlighted ? 0.92 : 0.42 + pulse * 0.22;
    }
  });

  const ringColor = isHighlighted ? '#FDE047' : discColor === 'B' ? '#A7F3D0' : '#FEF3C7';
  const dotColor = isHighlighted ? '#FEF08A' : '#ECFDF5';

  return (
    <group position={[x, OTHELLO_HIGHLIGHT_Y, z]}>
      {/* Lapisan kilau kotak saat di-hover / target drag */}
      {isHighlighted && (
        <mesh raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
          <planeGeometry args={[OTHELLO_CELL_SIZE * 0.9, OTHELLO_CELL_SIZE * 0.9]} />
          <meshBasicMaterial
            color="#FACC15"
            transparent
            opacity={0.28}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
      )}

      {/* Cincin lembut langkah legal */}
      <mesh ref={ringRef} raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[OTHELLO_CELL_SIZE * 0.24, OTHELLO_CELL_SIZE * 0.34, 28]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={0.72}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {/* Titik tengah lembut */}
      <mesh ref={dotRef} raycast={NOOP_RAYCAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <circleGeometry args={[OTHELLO_CELL_SIZE * 0.11, 20]} />
        <meshBasicMaterial
          color={dotColor}
          transparent
          opacity={0.6}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>

      {/* Angka jumlah keping yang akan dibalik saat di-hover / dipilih / target drag */}
      {isHighlighted && (
        <Html
          position={[0, 0.15, 0]}
          center
          zIndexRange={[18, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="px-2 py-0.5 rounded-full bg-[#181B22]/92 border border-amber-300/90 text-amber-200 font-black text-xs shadow-lg whitespace-nowrap tracking-tight">
            +{flipCount}
          </div>
        </Html>
      )}
    </group>
  );
};

/** Baki keping cadangan di pinggir meja yang dapat di-drag ke kotak legal */
const SpareDiscTray3D: React.FC<{
  seatIndex: 0 | 1;
  disc: OthelloDisc;
  canDrag: boolean;
  isDraggingFromHere: boolean;
  onPointerDownDisc: (e: ThreeEvent<PointerEvent>) => void;
}> = ({ seatIndex, disc, canDrag, isDraggingFromHere, onPointerDownDisc }) => {
  const [tx, ty, tz] = OTHELLO_SPARE_TRAY_POS[seatIndex];
  const topDiscRef = useRef<THREE.Group>(null);
  const glowRingRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const rotX = disc === 'B' ? 0 : Math.PI;
  const stackCount = 4;

  useFrame((state) => {
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 4.5);
    if (topDiscRef.current) {
      const baseTopY = 0.02 + stackCount * (OTHELLO_DISC_HEIGHT * 0.92);
      const lift = canDrag ? (hovered ? 0.055 : 0.02 + pulse * 0.018) : 0;
      topDiscRef.current.position.y = baseTopY + lift;
    }
    if (glowRingRef.current) {
      const mat = glowRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = hovered ? 0.92 : 0.42 + pulse * 0.35;
      const sc = hovered ? 1.08 : 0.98 + pulse * 0.05;
      glowRingRef.current.scale.set(sc, sc, 1);
    }
  });

  useEffect(() => {
    if (!canDrag && hovered) setHovered(false);
  }, [canDrag, hovered]);

  return (
    <group position={[tx, ty, tz]}>
      {/* Cawan kayu bundar di pinggir meja */}
      <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.165, 0.175, 0.028, 28]} />
        <meshStandardMaterial color="#683E22" roughness={0.48} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.029, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.14, 24]} />
        <meshStandardMaterial color="#0F5A3B" roughness={0.85} />
      </mesh>

      {/* Cincin penanda interaktif saat giliran pemain (undang drag keping) */}
      {canDrag && !isDraggingFromHere && (
        <mesh
          ref={glowRingRef}
          position={[0, 0.033, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <ringGeometry args={[0.145, 0.185, 28]} />
          <meshBasicMaterial color="#34D399" transparent opacity={0.68} depthWrite={false} />
        </mesh>
      )}

      {/* Tumpukan keping cadangan di bawah */}
      {Array.from({ length: stackCount }).map((_, i) => (
        <group
          key={i}
          position={[0, 0.035 + i * (OTHELLO_DISC_HEIGHT * 0.92), 0]}
          rotation={[rotX, 0, 0]}
        >
          <OthelloDiscMesh radius={OTHELLO_DISC_RADIUS * 0.94} disableRaycast />
        </group>
      ))}

      {/* Keping paling atas yang bisa di-drag ke papan */}
      {!isDraggingFromHere && (
        <group
          ref={topDiscRef}
          position={[0, 0.02 + stackCount * (OTHELLO_DISC_HEIGHT * 0.92), 0]}
          rotation={[rotX, 0, 0]}
          onPointerDown={canDrag ? onPointerDownDisc : undefined}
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
          <OthelloDiscMesh radius={OTHELLO_DISC_RADIUS * 0.98} />
          {/* Hitbox sentuh/drag yang lega untuk HP & desktop */}
          {canDrag && (
            <mesh visible={false}>
              <cylinderGeometry args={[0.18, 0.18, 0.16, 16]} />
              <meshBasicMaterial transparent opacity={0} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
};

/** Kursi & Avatar Quaternius (ToonAvatar3D pose sitting) untuk 2 pemain Othello */
const OthelloChairWithAvatar: React.FC<{
  seatIndex: 0 | 1;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  discCount: number;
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
  discCount,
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
  const disc = OTHELLO_SEAT_COLOR[seatIndex];
  const colorLabel = OTHELLO_COLOR_LABELS_ID[disc];

  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`othello-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    `${disc === 'B' ? '●' : '○'} ${colorLabel}`,
    isBot ? (botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : 'CPU') : null,
    botTakeover ? 'AUTO' : null,
    !connected && !isBot ? 'OFF' : null,
    `${discCount} Keping`,
    wins > 0 ? `${wins}W` : null,
  ].filter(Boolean);

  return (
    <group position={[0, 0, 1.92]}>
      {/* Kursi kayu kafe hangat */}
      <group>
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.64, 0.08, 0.58]} />
          <meshStandardMaterial color={isTurn ? '#10B981' : '#A67C52'} roughness={0.54} />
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
          <mesh key={i} position={[lx, 0.225, lz]} castShadow>
            <boxGeometry args={[0.07, 0.45, 0.07]} />
            <meshStandardMaterial color="#7B4E30" roughness={0.62} />
          </mesh>
        ))}
      </group>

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

export const OthelloTable3D: React.FC<ClientTable3DProps> = ({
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
  const state = (isActiveTable ? gameState : null) as OthelloClientState | null;

  const isPlaying = state?.phase === 'playing';
  const isRoundEnd = state?.phase === 'round_end';
  const isPaused = Boolean(state?.isPaused);

  const viewerDisc: OthelloDisc | null =
    viewerSeat === 0 ? 'B' : viewerSeat === 1 ? 'W' : null;
  const isMyTurn = Boolean(
    isActiveTable &&
      isPlaying &&
      !isPaused &&
      viewerSeat !== null &&
      state &&
      state.currentTurnSeat === viewerSeat
  );

  const board = state ? state.board : INITIAL_PREVIEW_BOARD;
  const legalMoves = useMemo(
    () => (isMyTurn && state ? state.legalMoves : []),
    [isMyTurn, state]
  );

  const legalMoveMap = useMemo(() => {
    const map = new Map<number, OthelloLegalMove>();
    for (const m of legalMoves) {
      map.set(m.index, m);
    }
    return map;
  }, [legalMoves]);

  // Peta indeks yang baru dibalik -> langkah gelombang (wave step 1..7)
  const lastMove = state?.lastMove ?? null;
  const flippedStepMap = useMemo(() => {
    const map = new Map<number, number>();
    if (!lastMove) return map;
    for (let i = 0; i < lastMove.flippedIndices.length; i++) {
      map.set(lastMove.flippedIndices[i], lastMove.flippedSteps[i] ?? 1);
    }
    return map;
  }, [lastMove]);

  const [hoveredLegalIdx, setHoveredLegalIdx] = useState<number | null>(null);
  const [dragDiscState, setDragDiscState] = useState<{
    disc: OthelloDisc;
    localX: number;
    localZ: number;
    hoverIdx: number | null;
  } | null>(null);

  const dragRuntimeRef = useRef<{
    active: boolean;
    pointerId: number;
    disc: OthelloDisc;
    hoverIdx: number | null;
  } | null>(null);

  const squareTapRef = useRef<{
    pointerId: number;
    index: number;
    startX: number;
    startY: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Reaksi avatar + SFX ketukan keping, pass, & menang
  const [seatReaction, setSeatReaction] = useState<
    Record<0 | 1, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
  });
  const [climaxNonce, setClimaxNonce] = useState(0);
  const lastMoveSeqSfxRef = useRef(0);
  const lastPassSeqSfxRef = useRef(0);
  const lastPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isActiveTable || !state) return;
    const seq = state.lastMove?.seq ?? 0;
    if (seq > 0 && seq !== lastMoveSeqSfxRef.current) {
      lastMoveSeqSfxRef.current = seq;
      soundManager.playOthelloPlace();
      if ((state.lastMove?.flippedIndices.length ?? 0) >= 6) {
        triggerCameraShake(0.055, 0.24);
      }
    }
  }, [isActiveTable, state?.lastMove?.seq, state?.lastMove?.flippedIndices.length]);

  useEffect(() => {
    if (!isActiveTable || !state) return;
    const pSeq = state.lastPassEvent?.seq ?? 0;
    if (pSeq > 0 && pSeq !== lastPassSeqSfxRef.current) {
      lastPassSeqSfxRef.current = pSeq;
      soundManager.playOthelloPass();
    }
  }, [isActiveTable, state?.lastPassEvent?.seq]);

  useEffect(() => {
    if (!isActiveTable || !state) return;
    if (state.phase === 'round_end' && lastPhaseRef.current !== 'round_end') {
      const winner = state.roundSummary?.winnerSeat ?? null;
      if (winner !== null) {
        const loser: 0 | 1 = winner === 0 ? 1 : 0;
        setClimaxNonce((n) => n + 1);
        soundManager.playWinFanfare();
        triggerCameraShake(0.075, 0.32);
        const now = Date.now();
        setSeatReaction({
          [winner]: { type: 'celebrate', nonce: now },
          [loser]: { type: 'frustrated', nonce: now },
        } as Record<0 | 1, { type: AvatarReactionType | null; nonce: number }>);
      }
    }
    lastPhaseRef.current = state.phase;
  }, [isActiveTable, state?.phase, state?.roundSummary?.winnerSeat]);

  // Kotak legal yang sedang disorot (via hover atau drag dari pinggir meja)
  const activePreviewIdx = dragDiscState?.hoverIdx ?? hoveredLegalIdx;
  const previewFlipSet = useMemo(() => {
    const set = new Set<number>();
    if (activePreviewIdx === null) return set;
    const move = legalMoveMap.get(activePreviewIdx);
    if (!move) return set;
    for (const idx of move.flips) set.add(idx);
    return set;
  }, [activePreviewIdx, legalMoveMap]);

  // Raycast pointer screen -> koordinat lokal meja di bidang Y = OTHELLO_BOARD_TOP_Y
  const raycasterRef = useRef(new THREE.Raycaster());
  const boardPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hitVecRef = useRef(new THREE.Vector3());

  const raycastTableBoard = useCallback(
    (clientX: number, clientY: number): { localX: number; localZ: number } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      boardPlaneRef.current.constant = -(position[1] + OTHELLO_BOARD_TOP_Y);
      const hit = raycasterRef.current.ray.intersectPlane(boardPlaneRef.current, hitVecRef.current);
      if (!hit) return null;
      return {
        localX: hit.x - position[0],
        localZ: hit.z - position[2],
      };
    },
    [camera, gl.domElement, position]
  );

  const submitPlaceDisc = useCallback(
    (index: number) => {
      if (!isMyTurn) return;
      if (!legalMoveMap.has(index)) return;
      setHoveredLegalIdx(null);
      onAction({ type: 'place_disc', index });
    },
    [isMyTurn, legalMoveMap, onAction]
  );

  // Global window pointer handlers untuk drag keping dari pinggir meja ke kotak legal
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || e.pointerId !== rt.pointerId) return;

      const hit = raycastTableBoard(e.clientX, e.clientY);
      if (!hit) return;

      const clampedX = Math.max(-1.42, Math.min(1.42, hit.localX));
      const clampedZ = Math.max(-1.42, Math.min(1.42, hit.localZ));
      const cell = localXZToOthelloCell(hit.localX, hit.localZ);
      const hoverIdx = cell && legalMoveMap.has(cell.index) ? cell.index : null;
      rt.hoverIdx = hoverIdx;

      setDragDiscState({
        disc: rt.disc,
        localX: clampedX,
        localZ: clampedZ,
        hoverIdx,
      });
    };

    const finishDrag = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || e.pointerId !== rt.pointerId) return;

      let dropIdx = rt.hoverIdx;
      const dropHit = raycastTableBoard(e.clientX, e.clientY);
      if (dropHit) {
        const cell = localXZToOthelloCell(dropHit.localX, dropHit.localZ);
        if (cell && legalMoveMap.has(cell.index)) {
          dropIdx = cell.index;
        }
      }

      dragRuntimeRef.current = null;
      setDragDiscState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);

      if (dropIdx !== null) {
        submitPlaceDisc(dropIdx);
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
  }, [legalMoveMap, onDragStateChange, raycastTableBoard, submitPlaceDisc]);

  // Bersihkan state drag/hover saat giliran berakhir
  useEffect(() => {
    if (!isMyTurn) {
      if (dragRuntimeRef.current?.active) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      squareTapRef.current = null;
      setDragDiscState(null);
      setHoveredLegalIdx(null);
    }
  }, [isMyTurn, onDragStateChange]);

  const handleSpareDiscPointerDown = (e: ThreeEvent<PointerEvent>, disc: OthelloDisc) => {
    if (!isMyTurn || viewerDisc !== disc || e.button !== 0) return;
    e.stopPropagation();

    const hit = raycastTableBoard(e.nativeEvent.clientX, e.nativeEvent.clientY);
    const startX = hit ? Math.max(-1.42, Math.min(1.42, hit.localX)) : OTHELLO_SPARE_TRAY_POS[viewerSeat as 0 | 1][0];
    const startZ = hit ? Math.max(-1.42, Math.min(1.42, hit.localZ)) : OTHELLO_SPARE_TRAY_POS[viewerSeat as 0 | 1][2];

    dragRuntimeRef.current = {
      active: true,
      pointerId: e.pointerId,
      disc,
      hoverIdx: null,
    };
    onDragStateChange(true);
    document.body.style.cursor = 'grabbing';
    setDragDiscState({
      disc,
      localX: startX,
      localZ: startZ,
      hoverIdx: null,
    });
  };

  const handleSquarePointerDown = (e: ThreeEvent<PointerEvent>, idx: number) => {
    if (!isMyTurn || e.button !== 0) return;
    if (!legalMoveMap.has(idx)) return;
    e.stopPropagation();
    squareTapRef.current = {
      pointerId: e.pointerId,
      index: idx,
      startX: e.nativeEvent.clientX,
      startY: e.nativeEvent.clientY,
    };
  };

  const handleSquarePointerUp = (e: ThreeEvent<PointerEvent>, idx: number) => {
    if (!isMyTurn) return;
    const tap = squareTapRef.current;
    squareTapRef.current = null;
    if (!tap || tap.pointerId !== e.pointerId || tap.index !== idx) return;

    const moved = Math.hypot(e.nativeEvent.clientX - tap.startX, e.nativeEvent.clientY - tap.startY);
    if (moved > 14) return;

    e.stopPropagation();
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    submitPlaceDisc(idx);
  };

  const handleSquareClick = (e: ThreeEvent<MouseEvent>, idx: number) => {
    if (!isMyTurn || suppressClickRef.current) return;
    if (!legalMoveMap.has(idx)) return;
    e.stopPropagation();
    submitPlaceDisc(idx);
  };

  // Tekstur label koordinat bingkai kayu A-H & 1-8
  const colTex = useMemo(() => createCoordStripTexture(OTHELLO_COLS, false), []);
  const rowTex = useMemo(() => createCoordStripTexture(OTHELLO_ROWS, true), []);
  useEffect(() => {
    return () => {
      colTex.dispose();
      rowTex.dispose();
    };
  }, [colTex, rowTex]);

  // Daftar 64 sel papan
  const cells = useMemo(() => {
    const arr: Array<{ index: number; row: number; col: number; x: number; z: number; isAlt: boolean }> = [];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const [x, z] = othelloCellToLocalXZ(row, col);
        arr.push({
          index: row * 8 + col,
          row,
          col,
          x,
          z,
          isAlt: (row + col) % 2 === 1,
        });
      }
    }
    return arr;
  }, []);

  // Garis grid 9 vertikal + 9 horizontal
  const gridLineOffsets = useMemo(() => {
    const offsets: number[] = [];
    for (let i = 0; i <= 8; i++) {
      offsets.push((i - 4) * OTHELLO_CELL_SIZE);
    }
    return offsets;
  }, []);

  // 4 titik referensi klasik papan Othello (perpotongan B2/F2/B6/F6)
  const starPoints = useMemo(() => {
    const coords = [-2 * OTHELLO_CELL_SIZE, 2 * OTHELLO_CELL_SIZE];
    const pts: Array<[number, number]> = [];
    for (const x of coords) {
      for (const z of coords) {
        pts.push([x, z]);
      }
    }
    return pts;
  }, []);

  const activeTurnSeat: 0 | 1 | null = isPlaying && state ? state.currentTurnSeat : null;

  return (
    <group position={position}>
      {/* === 1. MEJA PEDESTAL KAYU HANGAT === */}
      <group>
        {/* Daun meja kayu walnut hangat (permukaan atas tepat di Y = OTHELLO_TABLE_Y = 0.85) */}
        <mesh position={[0, OTHELLO_TABLE_Y - 0.045, 0]} castShadow receiveShadow>
          <boxGeometry args={[OTHELLO_TABLE_TOP_SIZE, 0.09, OTHELLO_TABLE_TOP_SIZE]} />
          <meshStandardMaterial color="#915E38" roughness={0.46} metalness={0.05} />
        </mesh>
        {/* Lis kuningan elegan mengelilingi tepi meja */}
        <mesh position={[0, OTHELLO_TABLE_Y - 0.045, 0]}>
          <boxGeometry args={[OTHELLO_TABLE_TOP_SIZE + 0.028, 0.026, OTHELLO_TABLE_TOP_SIZE + 0.028]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.72} roughness={0.28} />
        </mesh>
        {/* Tiang pedestal kokoh */}
        <mesh position={[0, 0.41, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.32, 0.48, 0.78, 18]} />
          <meshStandardMaterial color="#7B4D2D" roughness={0.56} />
        </mesh>
        {/* Alas kaki meja lebar */}
        <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.74, 0.84, 0.08, 24]} />
          <meshStandardMaterial color="#673E23" roughness={0.55} />
        </mesh>
      </group>

      {/* === 2. BINGKAI KAYU HANGAT & PAPAN OTHELLO HIJAU ZAMRUD (0 Z-FIGHTING) === */}
      <group>
        {/* Bingkai kayu luar (permukaan atas tepat di OTHELLO_FRAME_TOP_Y = 0.894) */}
        <mesh position={[0, OTHELLO_TABLE_Y + OTHELLO_FRAME_HEIGHT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[OTHELLO_BOARD_FRAME_SIZE, OTHELLO_FRAME_HEIGHT, OTHELLO_BOARD_FRAME_SIZE]} />
          <meshStandardMaterial color="#6D4123" roughness={0.42} metalness={0.08} />
        </mesh>

        {/* Lis emas tipis di sekeliling papan (Y = OTHELLO_FRAME_TOP_Y + 0.006 = 0.900) */}
        <mesh position={[0, OTHELLO_FRAME_TOP_Y + 0.006, 0]} receiveShadow>
          <boxGeometry args={[OTHELLO_BOARD_PLAY_SIZE + 0.045, 0.012, OTHELLO_BOARD_PLAY_SIZE + 0.045]} />
          <meshStandardMaterial color="#D4AF37" roughness={0.32} metalness={0.68} />
        </mesh>

        {/* Lempeng dasar papan hijau zamrud (atas di OTHELLO_BOARD_TOP_Y = 0.914) */}
        <mesh
          position={[0, OTHELLO_FRAME_TOP_Y + OTHELLO_BOARD_THICKNESS / 2, 0]}
          receiveShadow
        >
          <boxGeometry args={[OTHELLO_BOARD_PLAY_SIZE, OTHELLO_BOARD_THICKNESS, OTHELLO_BOARD_PLAY_SIZE]} />
          <meshStandardMaterial color="#0D6340" roughness={0.78} metalness={0.04} />
        </mesh>

        {/* 64 kotak permukaan hijau zamrud interaktif (tepat di OTHELLO_BOARD_TOP_Y + 0.0015 = 0.9155) */}
        {cells.map((cell) => {
          const isLegal = legalMoveMap.has(cell.index);
          const isLastPlaced = lastMove?.index === cell.index;
          const baseColor = cell.isAlt ? '#11744B' : '#0E6843';

          return (
            <mesh
              key={cell.index}
              position={[cell.x, OTHELLO_BOARD_TOP_Y + 0.0015, cell.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              receiveShadow
              onPointerOver={(e) => {
                if (!isMyTurn || !isLegal) return;
                e.stopPropagation();
                setHoveredLegalIdx(cell.index);
                if (!dragRuntimeRef.current?.active) {
                  document.body.style.cursor = 'pointer';
                }
              }}
              onPointerOut={() => {
                if (hoveredLegalIdx === cell.index) {
                  setHoveredLegalIdx(null);
                }
                if (!dragRuntimeRef.current?.active) {
                  document.body.style.cursor = 'auto';
                }
              }}
              onPointerDown={(e) => handleSquarePointerDown(e, cell.index)}
              onPointerUp={(e) => handleSquarePointerUp(e, cell.index)}
              onClick={(e) => handleSquareClick(e, cell.index)}
            >
              <planeGeometry args={[OTHELLO_CELL_SIZE - 0.005, OTHELLO_CELL_SIZE - 0.005]} />
              <meshStandardMaterial
                color={isLastPlaced ? '#188859' : baseColor}
                roughness={0.74}
                metalness={0.04}
              />
            </mesh>
          );
        })}

        {/* Garis Grid Rapi (tepat di OTHELLO_GRID_Y = 0.918, tegas di atas kotak!) */}
        {gridLineOffsets.map((offset, idx) => (
          <React.Fragment key={`grid-${idx}`}>
            {/* Garis vertikal (sepanjang Z) */}
            <mesh position={[offset, OTHELLO_GRID_Y, 0]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[0.0065, 0.0024, OTHELLO_BOARD_PLAY_SIZE + 0.006]} />
              <meshBasicMaterial color="#073B25" />
            </mesh>
            {/* Garis horizontal (sepanjang X) */}
            <mesh position={[0, OTHELLO_GRID_Y, offset]} raycast={NOOP_RAYCAST}>
              <boxGeometry args={[OTHELLO_BOARD_PLAY_SIZE + 0.006, 0.0024, 0.0065]} />
              <meshBasicMaterial color="#073B25" />
            </mesh>
          </React.Fragment>
        ))}

        {/* 4 Titik Referensi Klasik Papan Othello */}
        {starPoints.map(([sx, sz], i) => (
          <mesh
            key={`star-${i}`}
            position={[sx, OTHELLO_GRID_Y + 0.0018, sz]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NOOP_RAYCAST}
          >
            <circleGeometry args={[0.014, 16]} />
            <meshBasicMaterial color="#062F1D" />
          </mesh>
        ))}

        {/* Strip koordinat A-H & 1-8 pada bingkai kayu (Y = OTHELLO_FRAME_TOP_Y + 0.003 = 0.897) */}
        <mesh
          position={[0, OTHELLO_FRAME_TOP_Y + 0.003, OTHELLO_BOARD_PLAY_SIZE / 2 + 0.085]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[OTHELLO_BOARD_PLAY_SIZE, 0.11]} />
          <meshBasicMaterial map={colTex} transparent />
        </mesh>
        <mesh
          position={[0, OTHELLO_FRAME_TOP_Y + 0.003, -(OTHELLO_BOARD_PLAY_SIZE / 2 + 0.085)]}
          rotation={[-Math.PI / 2, 0, Math.PI]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[OTHELLO_BOARD_PLAY_SIZE, 0.11]} />
          <meshBasicMaterial map={colTex} transparent />
        </mesh>
        <mesh
          position={[-(OTHELLO_BOARD_PLAY_SIZE / 2 + 0.085), OTHELLO_FRAME_TOP_Y + 0.003, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[0.11, OTHELLO_BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={rowTex} transparent />
        </mesh>
        <mesh
          position={[OTHELLO_BOARD_PLAY_SIZE / 2 + 0.085, OTHELLO_FRAME_TOP_Y + 0.003, 0]}
          rotation={[-Math.PI / 2, 0, Math.PI]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[0.11, OTHELLO_BOARD_PLAY_SIZE]} />
          <meshBasicMaterial map={rowTex} transparent />
        </mesh>

        {/* Penanda lembut kotak langkah terakhir */}
        {lastMove && (
          <mesh
            position={[
              othelloCellToLocalXZ(lastMove.row, lastMove.col)[0],
              OTHELLO_HIGHLIGHT_Y - 0.001,
              othelloCellToLocalXZ(lastMove.row, lastMove.col)[1],
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={NOOP_RAYCAST}
          >
            <ringGeometry args={[OTHELLO_DISC_RADIUS * 1.04, OTHELLO_DISC_RADIUS * 1.18, 28]} />
            <meshBasicMaterial color="#F59E0B" transparent opacity={0.85} depthWrite={false} />
          </mesh>
        )}

        {/* Highlight Kotak Langkah Legal + Preview Jumlah Keping yang Dibalik (+N) */}
        {isMyTurn &&
          viewerDisc &&
          legalMoves.map((move) => {
            const [mx, mz] = othelloCellToLocalXZ(move.row, move.col);
            const isHighlighted = activePreviewIdx === move.index;
            return (
              <LegalSquareMarker
                key={`legal-${move.index}`}
                x={mx}
                z={mz}
                isHighlighted={isHighlighted}
                flipCount={move.flipCount}
                discColor={viewerDisc}
              />
            );
          })}
      </group>

      {/* === 3. KEPING OTHELLO 3D DUA SISI DENGAN ANIMASI WAVE FLIP 180° === */}
      <group>
        {cells.map((cell) => {
          const disc = board[cell.index];
          if (!disc) return null;
          const waveStep = flippedStepMap.get(cell.index) ?? null;
          const isNewlyPlaced = lastMove?.index === cell.index;
          const isPreviewTarget = previewFlipSet.has(cell.index);

          return (
            <OthelloDisc3D
              key={`disc-${cell.index}`}
              disc={disc}
              x={cell.x}
              z={cell.z}
              flipWaveStep={waveStep}
              moveSeq={lastMove?.seq ?? 0}
              isNewlyPlaced={isNewlyPlaced}
              isPreviewFlipTarget={isPreviewTarget}
            />
          );
        })}
      </group>

      {/* === 4. BAKI KEPING CADANGAN DI PINGGIR MEJA (DRAG-TO-BOARD) === */}
      <SpareDiscTray3D
        seatIndex={0}
        disc="B"
        canDrag={Boolean(isMyTurn && viewerSeat === 0)}
        isDraggingFromHere={Boolean(dragDiscState && dragDiscState.disc === 'B')}
        onPointerDownDisc={(e) => handleSpareDiscPointerDown(e, 'B')}
      />
      <SpareDiscTray3D
        seatIndex={1}
        disc="W"
        canDrag={Boolean(isMyTurn && viewerSeat === 1)}
        isDraggingFromHere={Boolean(dragDiscState && dragDiscState.disc === 'W')}
        onPointerDownDisc={(e) => handleSpareDiscPointerDown(e, 'W')}
      />

      {/* Keping 3D melayang yang sedang di-drag dari pinggir meja ke kotak legal */}
      {dragDiscState && (
        <group
          position={[dragDiscState.localX, OTHELLO_DISC_REST_Y + 0.14, dragDiscState.localZ]}
          rotation={[dragDiscState.disc === 'B' ? 0 : Math.PI, 0, 0]}
        >
          <OthelloDiscMesh radius={OTHELLO_DISC_RADIUS * 1.06} disableRaycast />
        </group>
      )}

      {/* === 5. DUA KURSI & AVATAR QUATERNIUS (HITAM +Z vs PUTIH -Z) === */}
      {([0, 1] as const).map((seatIdx) => {
        const tableSeat = table.seats[seatIdx];
        const engineSeat = state?.seats[seatIdx];
        const isLocal = isActiveTable && viewerSeat === seatIdx;
        const hideMesh = isLocal && cameraMode === 'fpv';
        const isTurn = activeTurnSeat === seatIdx;
        const discCount = engineSeat?.discCount ?? 2;
        const wins = engineSeat?.wins ?? 0;

        return (
          <group key={`othello-seat-${seatIdx}`} rotation={[0, OTHELLO_SEAT_ROTATIONS[seatIdx], 0]}>
            <OthelloChairWithAvatar
              seatIndex={seatIdx}
              playerId={tableSeat?.playerId ?? null}
              nickname={tableSeat?.nickname ?? null}
              avatarConfig={tableSeat?.avatarConfig}
              isBot={Boolean(tableSeat?.isBot)}
              botDifficulty={tableSeat?.botDifficulty}
              botTakeover={Boolean(tableSeat?.botTakeover)}
              connected={Boolean(tableSeat?.connected)}
              isTurn={isTurn}
              discCount={discCount}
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

      {/* === 6. PAPAN NAMA MEJA DI BOARD GAMES ROOM === */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.72, 0]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/94 border border-[#10B981]/80 px-2.5 py-1 text-center shadow-lg backdrop-blur-md whitespace-nowrap">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#0E5A38] leading-tight">
              ⚫⚪ {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}

      {/* === 7. SOROTAN GILIRAN & LEDAKAN KEMENANGAN EMAS === */}
      {isActiveTable && isPlaying && activeTurnSeat !== null && (
        <TurnSpotlight3D
          targetPosition={[0, OTHELLO_TABLE_Y, activeTurnSeat === 0 ? 1.08 : -1.08]}
          edgePosition={[0, OTHELLO_TABLE_Y + 0.012, activeTurnSeat === 0 ? 1.24 : -1.24]}
          edgeYaw={activeTurnSeat === 0 ? 0 : Math.PI}
          chairPosition={[0, 0, activeTurnSeat === 0 ? 1.92 : -1.92]}
          tableY={OTHELLO_BOARD_TOP_Y}
          ringRadius={0.38}
          stripLength={0.92}
          color={activeTurnSeat === 0 ? '#10B981' : '#FDE68A'}
        />
      )}

      <ClimaxGoldenBurst3D
        burstNonce={climaxNonce}
        position={[0, OTHELLO_BOARD_TOP_Y + 0.16, 0]}
      />
    </group>
  );
};
