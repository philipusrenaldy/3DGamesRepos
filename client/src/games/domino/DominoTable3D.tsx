import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CPU_DIFFICULTY_META,
  generateRandomAvatarConfig,
  isDominoDouble,
} from '@3dgames/shared';
import type {
  CpuDifficulty,
  DominoClientState,
  DominoEnd,
  DominoPip,
  DominoPlacedTile,
  DominoTile,
  SeatIndex,
} from '@3dgames/shared';
import { BlenderLuxuryChair } from '../../core/assets/BlenderModels';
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
import {
  computeDominoChainLayout,
  computeGhostTransformForTile,
  DOMINO_CHAIR_RADIUS,
  DOMINO_FELT_SIZE,
  DOMINO_FELT_TOP_Y,
  DOMINO_HAND_RACK_Z,
  DOMINO_HIGHLIGHT_Y,
  DOMINO_MARBLE_TOP_Y,
  DOMINO_RIM_TOP_Y,
  DOMINO_SEAT_ROTATIONS,
  DOMINO_SUBDECK_TOP_Y,
  DOMINO_TABLE_FRAME_SIZE,
  DOMINO_TABLE_MARBLE_SIZE,
  DOMINO_TILE_CENTER_Y,
  DOMINO_TILE_LENGTH,
  DOMINO_TILE_THICKNESS,
  DOMINO_TILE_WIDTH,
  getDominoSeatWorldXZ,
} from './dominoLayout';
import { DominoTile3D } from './DominoTile3D';

const NOOP_RAYCAST: THREE.Object3D['raycast'] = () => {};
const DRAG_THRESHOLD_PX = 6;

/** Preview rantai 5 batu untuk meja idle di Classic Board Lounge */
const IDLE_PREVIEW_CHAIN: DominoPlacedTile[] = [
  {
    tile: { id: '2-4', a: 2, b: 4 },
    leftValue: 2,
    rightValue: 4,
    placedBy: 0,
    end: 'left',
    seq: 1,
    isDouble: false,
  },
  {
    tile: { id: '4-6', a: 4, b: 6 },
    leftValue: 4,
    rightValue: 6,
    placedBy: 1,
    end: 'left',
    seq: 2,
    isDouble: false,
  },
  {
    tile: { id: '6-6', a: 6, b: 6 },
    leftValue: 6,
    rightValue: 6,
    placedBy: 0,
    end: 'center',
    seq: 3,
    isDouble: true,
  },
  {
    tile: { id: '3-6', a: 3, b: 6 },
    leftValue: 6,
    rightValue: 3,
    placedBy: 2,
    end: 'right',
    seq: 4,
    isDouble: false,
  },
  {
    tile: { id: '3-5', a: 3, b: 5 },
    leftValue: 3,
    rightValue: 5,
    placedBy: 3,
    end: 'right',
    seq: 5,
    isDouble: false,
  },
];

let cachedFeltTextures: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedMarbleTexture: THREE.CanvasTexture | null = null;

/** Tekstur PBR felt prosedural (tenunan halus + lis emas tipis) — dicache 1x */
function getDominoFeltPBR(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedFeltTextures) return cachedFeltTextures;

  const size = 512;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const rad = dctx.createRadialGradient(size / 2, size / 2, 24, size / 2, size / 2, size * 0.72);
  rad.addColorStop(0, '#166B4F');
  rad.addColorStop(0.65, '#115840');
  rad.addColorStop(1, '#0B3E2D');
  dctx.fillStyle = rad;
  dctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Serat tenunan felt prosedural deterministik
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const bright = rand() > 0.5;
    dctx.fillStyle = bright ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.036)';
    dctx.fillRect(x, y, 2, 1);

    const bVal = bright ? 148 : 108;
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Garis hias emas tipis di pinggir felt & emblem pusat halus
  dctx.strokeStyle = 'rgba(218, 178, 86, 0.34)';
  dctx.lineWidth = 4;
  dctx.strokeRect(20, 20, size - 40, size - 40);
  dctx.strokeStyle = 'rgba(218, 178, 86, 0.14)';
  dctx.lineWidth = 2;
  dctx.strokeRect(32, 32, size - 64, size - 64);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  cachedFeltTextures = { map, bumpMap };
  return cachedFeltTextures;
}

/** Tekstur marmer krem prosedural untuk bingkai meja Domino */
function getDominoMarbleTexture(): THREE.CanvasTexture {
  if (cachedMarbleTexture) return cachedMarbleTexture;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EFE8DA';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(155, 138, 114, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * 19) % size);
    ctx.bezierCurveTo(
      size * 0.35,
      ((i * 37) % size) + 12,
      size * 0.68,
      ((i * 53) % size) - 14,
      size,
      ((i * 29) % size)
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedMarbleTexture = tex;
  return tex;
}

/** Paku hias kuningan meja memakai InstancedMesh dengan frustumCulled={false} */
const TableBrassStudsInstanced: React.FC = () => {
  const instRef = useRef<THREE.InstancedMesh>(null);
  const positions = useMemo<[number, number, number][]>(() => {
    const r = DOMINO_TABLE_FRAME_SIZE / 2 - 0.055;
    const y = DOMINO_RIM_TOP_Y + 0.004;
    const pts: [number, number, number][] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pts.push([sx * r, y, sz * r]);
        pts.push([sx * (r - 0.14), y, sz * r]);
        pts.push([sx * r, y, sz * (r - 0.14)]);
      }
    }
    return pts;
  }, []);

  useEffect(() => {
    const mesh = instRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    positions.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [positions]);

  return (
    <instancedMesh
      ref={instRef}
      args={[undefined, undefined, positions.length]}
      frustumCulled={false}
      raycast={NOOP_RAYCAST}
    >
      <cylinderGeometry args={[0.014, 0.016, 0.008, 12]} />
      <meshStandardMaterial color="#D9B352" metalness={0.85} roughness={0.22} />
    </instancedMesh>
  );
};

/** Meja Kayu Walnut + Marmer Krem + Permukaan Felt PBR Prosedural (jarak layer >= 0.02 m) */
const DominoLuxuryTableMesh: React.FC = () => {
  const feltPBR = useMemo(() => getDominoFeltPBR(), []);
  const marbleTex = useMemo(() => getDominoMarbleTexture(), []);

  const legOffset = DOMINO_TABLE_FRAME_SIZE / 2 - 0.24;
  const railThick = (DOMINO_TABLE_FRAME_SIZE - DOMINO_FELT_SIZE) / 2;
  const railCenter = DOMINO_FELT_SIZE / 2 + railThick / 2;
  const railHeight = DOMINO_RIM_TOP_Y - DOMINO_SUBDECK_TOP_Y;

  return (
    <group>
      {/* 4 Kaki meja kayu walnut + sepatu kuningan */}
      {[
        [-legOffset, -legOffset],
        [legOffset, -legOffset],
        [-legOffset, legOffset],
        [legOffset, legOffset],
      ].map(([lx, lz], idx) => (
        <group key={`leg-${idx}`} position={[lx, 0, lz]}>
          <mesh position={[0, 0.37, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.052, 0.038, 0.74, 14]} />
            <meshStandardMaterial color="#4A2C19" roughness={0.44} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.04, 0]} castShadow>
            <cylinderGeometry args={[0.043, 0.04, 0.08, 14]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.28} />
          </mesh>
        </group>
      ))}

      {/* Apron bawah + sub-deck kayu walnut (top = DOMINO_SUBDECK_TOP_Y = 0.78) */}
      <mesh position={[0, DOMINO_SUBDECK_TOP_Y - 0.055, 0]} castShadow receiveShadow>
        <boxGeometry args={[DOMINO_TABLE_FRAME_SIZE - 0.14, 0.11, DOMINO_TABLE_FRAME_SIZE - 0.14]} />
        <meshStandardMaterial color="#58341E" roughness={0.46} metalness={0.06} />
      </mesh>

      {/* Lapisan Marmer Krem (top = DOMINO_MARBLE_TOP_Y = 0.805, +0.025 di atas sub-deck) */}
      <mesh position={[0, DOMINO_SUBDECK_TOP_Y + 0.0125, 0]} castShadow receiveShadow>
        <boxGeometry args={[DOMINO_TABLE_MARBLE_SIZE, 0.025, DOMINO_TABLE_MARBLE_SIZE]} />
        <meshStandardMaterial map={marbleTex} roughness={0.28} metalness={0.05} />
      </mesh>

      {/* Lapisan Permukaan Felt PBR Prosedural (top = DOMINO_FELT_TOP_Y = 0.83, +0.025 di atas marmer) */}
      <mesh position={[0, DOMINO_MARBLE_TOP_Y + 0.0125, 0]} receiveShadow>
        <boxGeometry args={[DOMINO_FELT_SIZE, 0.025, DOMINO_FELT_SIZE]} />
        <meshStandardMaterial
          map={feltPBR.map}
          bumpMap={feltPBR.bumpMap}
          bumpScale={0.004}
          roughness={0.86}
          metalness={0.02}
        />
      </mesh>

      {/* 4 Rel Pinggir Kayu Walnut + Lis Marmer (top = DOMINO_RIM_TOP_Y = 0.865) */}
      {[
        { pos: [0, DOMINO_SUBDECK_TOP_Y + railHeight / 2, railCenter] as [number, number, number], size: [DOMINO_TABLE_FRAME_SIZE, railHeight, railThick] as [number, number, number] },
        { pos: [0, DOMINO_SUBDECK_TOP_Y + railHeight / 2, -railCenter] as [number, number, number], size: [DOMINO_TABLE_FRAME_SIZE, railHeight, railThick] as [number, number, number] },
        { pos: [railCenter, DOMINO_SUBDECK_TOP_Y + railHeight / 2, 0] as [number, number, number], size: [railThick, railHeight, DOMINO_FELT_SIZE] as [number, number, number] },
        { pos: [-railCenter, DOMINO_SUBDECK_TOP_Y + railHeight / 2, 0] as [number, number, number], size: [railThick, railHeight, DOMINO_FELT_SIZE] as [number, number, number] },
      ].map((r, i) => (
        <mesh key={`rail-${i}`} position={r.pos} castShadow receiveShadow>
          <boxGeometry args={r.size} />
          <meshStandardMaterial color="#613920" roughness={0.38} metalness={0.1} />
        </mesh>
      ))}

      {/* Paku hias kuningan instanced (frustumCulled={false}) */}
      <TableBrassStudsInstanced />
    </group>
  );
};

/** Tumpukan Boneyard 3D di pojok meja (aktif saat 2–3 pemain) */
const BoneyardStack3D: React.FC<{
  count: number;
  canDraw: boolean;
  onDraw: () => void;
}> = ({ count, canDraw, onDraw }) => {
  const glowRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state) => {
    if (!glowRef.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 5.0);
    const mat = glowRef.current.material as THREE.MeshBasicMaterial;
    mat.opacity = hovered ? 0.88 : 0.4 + pulse * 0.32;
  });

  if (count <= 0) return null;

  const visibleCount = Math.min(count, 10);

  return (
    <group
      position={[-0.86, 0, -0.84]}
      onClick={(e) => {
        if (!canDraw || e.button !== 0) return;
        e.stopPropagation();
        onDraw();
      }}
      onPointerOver={(e) => {
        if (!canDraw) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Nampan boneyard */}
      <mesh position={[0, DOMINO_FELT_TOP_Y + 0.008, 0]} receiveShadow>
        <boxGeometry args={[0.38, 0.016, 0.28]} />
        <meshStandardMaterial color="#3E2414" roughness={0.5} />
      </mesh>

      {canDraw && (
        <mesh
          ref={glowRef}
          position={[0, DOMINO_HIGHLIGHT_Y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={NOOP_RAYCAST}
        >
          <ringGeometry args={[0.17, 0.22, 24]} />
          <meshBasicMaterial color="#34D399" transparent opacity={0.65} depthWrite={false} />
        </mesh>
      )}

      {Array.from({ length: visibleCount }).map((_, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const lx = (col - 0.5) * 0.14;
        const ly = DOMINO_TILE_CENTER_Y + row * (DOMINO_TILE_THICKNESS * 0.94);
        const lz = ((i * 7) % 3 - 1) * 0.012;
        return (
          <DominoTile3D
            key={`by-${i}`}
            pipNegX={0}
            pipPosX={0}
            position={[lx, ly, lz]}
            rotation={[0, (col === 0 ? 0.08 : -0.06) + row * 0.04, 0]}
            scale={0.78}
            faceDown
            disableRaycast={!canDraw}
          />
        );
      })}

      <Html
        className="scene-3d-html"
        position={[0, DOMINO_TILE_CENTER_Y + 0.2, 0]}
        center
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          className={`whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-extrabold shadow border ${
            canDraw
              ? 'bg-emerald-600/95 border-emerald-200 text-white animate-pulse'
              : 'bg-[#1D1510]/85 border-amber-400/45 text-amber-100'
          }`}
        >
          {canDraw ? `Ambil (${count})` : `Boneyard: ${count}`}
        </div>
      </Html>
    </group>
  );
};

/** Kursi Blender Luxury + Avatar Pixar Duduk Presisi + Hover Name Transparan */
const DominoChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  tileCount: number;
  wins: number;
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
  tileCount,
  wins,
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
  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`domino-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    isBot && botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : null,
    botTakeover || (!isBot && !connected) ? 'AI' : null,
    `${tileCount} batu`,
    wins > 0 ? `${wins}W` : null,
  ].filter(Boolean);

  return (
    <group position={[0, 0, DOMINO_CHAIR_RADIUS]}>
      <Suspense fallback={null}>
        <BlenderLuxuryChair rotation={[0, Math.PI, 0]} />
      </Suspense>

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
                    zIndexRange={[10, 0]}
                  />
                )}
                {emote && (
                  <SpeechBubble3D
                    key={emote.id}
                    text={emote.bubbleText}
                    kind={emote.kind}
                    position={[0, headTopY + 0.52, 0]}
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
          position={[0, 1.48, -0.55]}
        />
      )}
    </group>
  );
};

interface DragRuntime {
  tile: DominoTile;
  startClientX: number;
  startClientY: number;
  startedDrag: boolean;
  localX: number;
  localZ: number;
  snappedEnd: DominoEnd | null;
}

export const DominoTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onAction,
  selectedTileId,
  onSelectTile,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const tableGroupRef = useRef<THREE.Group>(null);
  const state = isActiveTable ? (gameState as DominoClientState | null) : null;

  const [dragVisual, setDragVisual] = useState<{
    tile: DominoTile;
    localX: number;
    localZ: number;
    snappedEnd: DominoEnd | null;
  } | null>(null);
  const dragRef = useRef<DragRuntime | null>(null);

  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReaction, setSeatReaction] = useState<
    Record<SeatIndex, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
    2: { type: null, nonce: 0 },
    3: { type: null, nonce: 0 },
  });

  const lastSoundSeqRef = useRef(0);
  const lastSummaryKeyRef = useRef<string | null>(null);

  const isPlaying = state?.phase === 'playing';
  const isMyTurn = Boolean(
    isActiveTable &&
      viewerSeat !== null &&
      isPlaying &&
      !state?.isPaused &&
      state?.currentTurn === viewerSeat
  );

  const localHand: DominoTile[] = useMemo(() => {
    if (!state || viewerSeat === null) return [];
    return state.seats[viewerSeat]?.hand ?? [];
  }, [state, viewerSeat]);

  const legalMovesByTile = useMemo(() => {
    const map = new Map<string, DominoEnd[]>();
    if (!state?.legalMoves) return map;
    for (const m of state.legalMoves) {
      const list = map.get(m.tileId) ?? [];
      if (!list.includes(m.end)) list.push(m.end);
      map.set(m.tileId, list);
    }
    return map;
  }, [state?.legalMoves]);

  // SFX + reaksi avatar + burst kemenangan saat state berubah
  useEffect(() => {
    if (!isActiveTable || !state) return;

    if (state.lastMove && state.lastMove.seq !== lastSoundSeqRef.current) {
      lastSoundSeqRef.current = state.lastMove.seq;
      if (state.lastMove.type === 'play') {
        soundManager.playDominoClack(Boolean(state.lastMove.tile && isDominoDouble(state.lastMove.tile)));
        if (state.lastMove.tile && isDominoDouble(state.lastMove.tile)) {
          triggerCameraShake(0.03, 0.16);
        }
      } else if (state.lastMove.type === 'draw') {
        soundManager.playDominoDraw();
      } else if (state.lastMove.type === 'pass') {
        soundManager.playDominoPass();
        const passSeat = state.lastMove.seatIndex;
        setSeatReaction((prev) => ({
          ...prev,
          [passSeat]: { type: 'shake', nonce: Date.now() },
        }));
      }
    }

    if (state.phase === 'round_end' && state.roundSummary) {
      const key = `${state.roundNumber}-${state.roundSummary.winnerSeat}-${state.roundSummary.reason}`;
      if (key !== lastSummaryKeyRef.current) {
        lastSummaryKeyRef.current = key;
        setClimaxNonce((n) => n + 1);
        triggerCameraShake(0.055, 0.28);
        soundManager.playWinFanfare();
        const winSeat = state.roundSummary.winnerSeat;
        setSeatReaction((prev) => {
          const next = { ...prev };
          for (const s of state.activeSeats) {
            next[s] = {
              type: s === winSeat ? 'celebrate' : 'shake',
              nonce: Date.now() + s,
            };
          }
          return next;
        });
      }
    }
  }, [isActiveTable, state]);

  // Hitung layout ular/zigzag 3D untuk rantai di meja
  const displayChain = state ? state.chain : IDLE_PREVIEW_CHAIN;
  const displayAnchor = state ? state.anchorIndex : 2;
  const chainLayout = useMemo(
    () => computeDominoChainLayout(displayChain, displayAnchor),
    [displayChain, displayAnchor]
  );

  // Batu yang sedang aktif (sedang di-drag ATAU dipilih lewat 1-tap)
  const activeTile: DominoTile | null = useMemo(() => {
    if (dragVisual) return dragVisual.tile;
    if (!selectedTileId) return null;
    return localHand.find((t) => t.id === selectedTileId) ?? null;
  }, [dragVisual, selectedTileId, localHand]);

  // Hitung Ghost Preview 3D ujung kiri & kanan untuk batu aktif
  const activeGhosts = useMemo(() => {
    if (!isMyTurn || !state || !activeTile) return [];
    const allowedEnds = legalMovesByTile.get(activeTile.id) ?? [];
    if (allowedEnds.length === 0) return [];

    // Jika rantai masih kosong, tampilkan 1 ghost di tengah meja
    if (state.chain.length === 0) {
      const centerGhost = computeGhostTransformForTile(
        activeTile,
        'left',
        state.chain,
        state.anchorIndex,
        state.leftEnd,
        state.rightEnd
      );
      return centerGhost ? [centerGhost] : [];
    }

    const list = [];
    for (const end of allowedEnds) {
      const g = computeGhostTransformForTile(
        activeTile,
        end,
        state.chain,
        state.anchorIndex,
        state.leftEnd,
        state.rightEnd
      );
      if (g) list.push(g);
    }
    return list;
  }, [isMyTurn, state, activeTile, legalMovesByTile]);

  const raycasterRef = useRef(new THREE.Raycaster());
  const dragPlaneRef = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -DOMINO_TILE_CENTER_Y));
  const hitPointRef = useRef(new THREE.Vector3());

  const clientToLocalTableXZ = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      dragPlaneRef.current.set(new THREE.Vector3(0, 1, 0), -(position[1] + DOMINO_TILE_CENTER_Y));
      const hit = raycasterRef.current.ray.intersectPlane(dragPlaneRef.current, hitPointRef.current);
      if (!hit) return null;
      return [hit.x - position[0], hit.z - position[2]];
    },
    [camera, gl.domElement, position]
  );

  // Global window pointermove / pointerup untuk Drag-and-Drop 3D mulus
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const dr = dragRef.current;
      if (!dr || !state) return;

      const distPx = Math.hypot(e.clientX - dr.startClientX, e.clientY - dr.startClientY);
      if (!dr.startedDrag && distPx < DRAG_THRESHOLD_PX) return;

      if (!dr.startedDrag) {
        dr.startedDrag = true;
        onDragStateChange(true);
        onSelectTile(dr.tile.id);
      }

      const localXZ = clientToLocalTableXZ(e.clientX, e.clientY);
      if (!localXZ) return;

      const [lx, lz] = localXZ;
      dr.localX = THREE.MathUtils.clamp(lx, -DOMINO_FELT_SIZE * 0.52, DOMINO_FELT_SIZE * 0.52);
      dr.localZ = THREE.MathUtils.clamp(lz, -DOMINO_FELT_SIZE * 0.52, DOMINO_FELT_SIZE * 0.52);

      // Cari ghost target terdekat yang valid
      const allowedEnds = legalMovesByTile.get(dr.tile.id) ?? [];
      let snapped: DominoEnd | null = null;
      let bestDist = state.chain.length === 0 ? 0.92 : 0.65;

      for (const end of allowedEnds) {
        const g = computeGhostTransformForTile(
          dr.tile,
          end,
          state.chain,
          state.anchorIndex,
          state.leftEnd,
          state.rightEnd
        );
        if (!g) continue;
        const d = Math.hypot(dr.localX - g.x, dr.localZ - g.z);
        if (d < bestDist) {
          bestDist = d;
          snapped = end;
        }
      }

      dr.snappedEnd = snapped;
      setDragVisual({
        tile: dr.tile,
        localX: dr.localX,
        localZ: dr.localZ,
        snappedEnd: snapped,
      });
    };

    const handlePointerUp = () => {
      const dr = dragRef.current;
      if (!dr) return;
      dragRef.current = null;

      if (dr.startedDrag) {
        onDragStateChange(false);
        setDragVisual(null);
        if (dr.snappedEnd) {
          onAction({ type: 'play', tileId: dr.tile.id, end: dr.snappedEnd });
          onSelectTile(null);
        }
      } else {
        // 1-Tap pilih batu (batal jika mengetuk batu yang sama lagi)
        onSelectTile(selectedTileId === dr.tile.id ? null : dr.tile.id);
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
  }, [
    state,
    legalMovesByTile,
    clientToLocalTableXZ,
    onAction,
    onSelectTile,
    onDragStateChange,
    selectedTileId,
  ]);

  // Bersihkan drag bila giliran berpindah
  useEffect(() => {
    if (!isMyTurn && dragRef.current) {
      dragRef.current = null;
      setDragVisual(null);
      onDragStateChange(false);
    }
  }, [isMyTurn, onDragStateChange]);

  const handleHandTilePointerDown = (e: ThreeEvent<PointerEvent>, tile: DominoTile) => {
    if (!isMyTurn || e.button !== 0) return;
    const allowed = legalMovesByTile.get(tile.id);
    if (!allowed || allowed.length === 0) return;
    e.stopPropagation();

    dragRef.current = {
      tile,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
      startedDrag: false,
      localX: 0,
      localZ: 0,
      snappedEnd: null,
    };
  };

  const handleGhostClick = (e: ThreeEvent<MouseEvent>, end: DominoEnd) => {
    if (!isMyTurn || !activeTile || e.button !== 0) return;
    e.stopPropagation();
    onAction({ type: 'play', tileId: activeTile.id, end });
    onSelectTile(null);
  };

  const activeTurnSeat: SeatIndex | null =
    isPlaying && state ? state.currentTurn : null;
  const activeTurnSeatPos =
    activeTurnSeat !== null ? getDominoSeatWorldXZ(activeTurnSeat, DOMINO_CHAIR_RADIUS) : null;

  const turnSpotlightProps = useMemo(() => {
    if (activeTurnSeat === null) return null;
    const angle = DOMINO_SEAT_ROTATIONS[activeTurnSeat];
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const edgeR = DOMINO_TABLE_FRAME_SIZE / 2 - 0.04;
    return {
      targetPosition: [sinA * 1.15, DOMINO_RIM_TOP_Y, cosA * 1.15] as [number, number, number],
      edgePosition: [sinA * edgeR, DOMINO_RIM_TOP_Y + 0.008, cosA * edgeR] as [
        number,
        number,
        number,
      ],
      edgeYaw: angle,
      chairPosition: [sinA * DOMINO_CHAIR_RADIUS, 0, cosA * DOMINO_CHAIR_RADIUS] as [
        number,
        number,
        number,
      ],
    };
  }, [activeTurnSeat]);

  const lastPlacedSeq = state?.lastMove?.type === 'play' ? state.lastMove.seq : -1;

  return (
    <group ref={tableGroupRef} position={position}>
      {/* 1. Meja Kayu Walnut + Marmer Krem + Felt PBR Prosedural */}
      <DominoLuxuryTableMesh />

      {/* 2. Rantai Batu Domino 3D (Auto-Wrapping Ular / Zigzag di dalam Felt) */}
      <group>
        {chainLayout.tiles.map((item) => (
          <DominoTile3D
            key={`chain-${item.placed.tile.id}-${item.placed.seq}`}
            pipNegX={item.pipNegX}
            pipPosX={item.pipPosX}
            position={[item.x, DOMINO_TILE_CENTER_Y, item.z]}
            rotation={[0, item.rotY, 0]}
            isLastPlaced={item.placed.seq === lastPlacedSeq}
            disableRaycast
          />
        ))}
      </group>

      {/* 3. Ghost Preview Hijau Valid (saat Drag-and-Drop ATAU 1-Tap Pilih Batu) */}
      {isMyTurn &&
        activeGhosts.map((ghost) => {
          const isSnapped = dragVisual?.snappedEnd === ghost.end;
          const labelText =
            state && state.chain.length === 0
              ? 'Letakkan di Tengah'
              : ghost.end === 'left'
              ? `Pasang Kiri (${state?.leftEnd ?? ''})`
              : `Pasang Kanan (${state?.rightEnd ?? ''})`;
          return (
            <group key={`ghost-${ghost.end}`}>
              <DominoTile3D
                pipNegX={ghost.pipNegX}
                pipPosX={ghost.pipPosX}
                position={[ghost.x, DOMINO_TILE_CENTER_Y + 0.008, ghost.z]}
                rotation={[0, ghost.rotY, 0]}
                scale={isSnapped ? 1.07 : 1.0}
                isGhost
                ghostValid
                onClick={(e) => handleGhostClick(e, ghost.end)}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  document.body.style.cursor = 'auto';
                }}
              />
              {/* Hitbox tap lembut sedikit lebih besar agar 1-tap di HP sangat mudah */}
              <mesh
                position={[ghost.x, DOMINO_HIGHLIGHT_Y + 0.005, ghost.z]}
                rotation={[-Math.PI / 2, 0, 0]}
                onClick={(e) => handleGhostClick(e, ghost.end)}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  document.body.style.cursor = 'auto';
                }}
              >
                <ringGeometry args={[0.12, 0.165, 28]} />
                <meshBasicMaterial
                  color={isSnapped ? '#6EE7B7' : '#34D399'}
                  transparent
                  opacity={isSnapped ? 0.92 : 0.65}
                  depthWrite={false}
                  polygonOffset
                  polygonOffsetFactor={-3}
                />
              </mesh>
              <Html
                className="scene-3d-html"
                position={[ghost.x, DOMINO_TILE_CENTER_Y + 0.13, ghost.z]}
                center
                zIndexRange={[16, 0]}
                style={{ pointerEvents: 'none' }}
              >
                <div
                  className={`whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-extrabold shadow-lg border ${
                    isSnapped
                      ? 'bg-emerald-400 border-white text-[#042117] scale-105'
                      : 'bg-emerald-950/90 border-emerald-400/80 text-emerald-200'
                  }`}
                >
                  {isSnapped ? 'Lepas di Sini!' : labelText}
                </div>
              </Html>
            </group>
          );
        })}

      {/* Batu 3D melayang mengikuti kursor/jari saat sedang di-drag */}
      {dragVisual && (
        <DominoTile3D
          pipNegX={dragVisual.tile.a}
          pipPosX={dragVisual.tile.b}
          position={[dragVisual.localX, DOMINO_TILE_CENTER_Y + 0.12, dragVisual.localZ]}
          rotation={[0.16, 0, 0]}
          scale={1.06}
          isSelected
          disableRaycast
        />
      )}

      {/* 4. Tumpukan Boneyard 3D (muncul bila 2–3 pemain masih punya sisa batu) */}
      {state && state.boneyardCount > 0 && (
        <BoneyardStack3D
          count={state.boneyardCount}
          canDraw={Boolean(isMyTurn && state.canDrawFromBoneyard)}
          onDraw={() => onAction({ type: 'draw' })}
        />
      )}

      {/* 5. Rak Batu di Tangan 4 Pemain + 4 Kursi Luxury & Avatar Pixar Duduk */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const tableSeat = table.seats[seatIdx];
        const engineSeat = state?.seats[seatIdx];
        const isLocal = isActiveTable && viewerSeat === seatIdx;
        const hideMesh = isLocal && cameraMode === 'fpv';
        const isTurn = activeTurnSeat === seatIdx;
        const tileCount = engineSeat?.tileCount ?? 0;
        const wins = engineSeat?.wins ?? 0;

        const myWorldXZ = getDominoSeatWorldXZ(seatIdx, DOMINO_CHAIR_RADIUS);
        const myForwardAngle = DOMINO_SEAT_ROTATIONS[seatIdx] + Math.PI;
        const lookAtYaw =
          isPlaying && activeTurnSeat !== null && activeTurnSeat !== seatIdx
            ? computeSeatLookAtYaw(myWorldXZ, myForwardAngle, activeTurnSeatPos)
            : 0;

        // Tangan lokal atau lawan di atas rak kayu
        const seatHand = engineSeat?.hand ?? [];
        const showRevealedHand = isLocal || state?.phase === 'round_end';
        const renderCount = showRevealedHand ? seatHand.length : tileCount;
        const spacing = Math.min(0.135, 1.05 / Math.max(1, renderCount));

        return (
          <group key={`domino-seat-${seatIdx}`} rotation={[0, DOMINO_SEAT_ROTATIONS[seatIdx], 0]}>
            {/* Rak kayu tipis di tepi depan masing-masing pemain */}
            {tableSeat?.playerId && (
              <mesh
                position={[0, DOMINO_FELT_TOP_Y + 0.012, DOMINO_HAND_RACK_Z + 0.05]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[1.18, 0.024, 0.08]} />
                <meshStandardMaterial color="#59331C" roughness={0.42} metalness={0.08} />
              </mesh>
            )}

            {/* Batu domino di tangan pemain pada rak 3D */}
            {state &&
              renderCount > 0 &&
              Array.from({ length: renderCount }).map((_, idx) => {
                const offsetX = (idx - (renderCount - 1) / 2) * spacing;
                const tile = showRevealedHand ? seatHand[idx] : null;
                const isBeingDragged = Boolean(tile && dragVisual?.tile.id === tile.id);
                if (isBeingDragged) return null;

                const isTilePlayable = Boolean(
                  isLocal && isMyTurn && tile && (legalMovesByTile.get(tile.id)?.length ?? 0) > 0
                );
                const isTileSelected = Boolean(isLocal && tile && selectedTileId === tile.id);
                const isRecommended = Boolean(
                  isLocal && tile && state.recommendedOpeningTileId === tile.id
                );

                // Pemain lokal melihat batu miring ke arah mata (mudah dibaca & di-drag di 3D)
                // Lawan melihat batu berdiri menghadap ke arah mereka (punggung hijau terlihat ke tengah)
                const tileY = DOMINO_FELT_TOP_Y + 0.092;
                const tileZ = DOMINO_HAND_RACK_Z;
                const rot: [number, number, number] = isLocal
                  ? [0.68, 0, Math.PI / 2]
                  : showRevealedHand
                  ? [0, 0, 0]
                  : [Math.PI / 2 - 0.14, 0, Math.PI / 2];

                return (
                  <DominoTile3D
                    key={tile ? `hand-${seatIdx}-${tile.id}` : `opp-${seatIdx}-${idx}`}
                    pipNegX={(tile?.a ?? 0) as DominoPip}
                    pipPosX={(tile?.b ?? 0) as DominoPip}
                    position={[
                      offsetX,
                      showRevealedHand && !isLocal ? DOMINO_TILE_CENTER_Y : tileY,
                      tileZ,
                    ]}
                    rotation={rot}
                    scale={isLocal ? 0.92 : 0.82}
                    faceDown={!showRevealedHand}
                    isPlayable={isTilePlayable}
                    isSelected={isTileSelected}
                    isRecommended={isRecommended}
                    disableRaycast={!isLocal || !isTilePlayable}
                    onPointerDown={
                      tile && isLocal ? (e) => handleHandTilePointerDown(e, tile) : undefined
                    }
                    onPointerOver={
                      isLocal && isTilePlayable
                        ? (e) => {
                            e.stopPropagation();
                            document.body.style.cursor = 'grab';
                          }
                        : undefined
                    }
                    onPointerOut={
                      isLocal && isTilePlayable
                        ? () => {
                            if (!dragRef.current?.startedDrag) {
                              document.body.style.cursor = 'auto';
                            }
                          }
                        : undefined
                    }
                  />
                );
              })}

            {/* Kursi & Avatar Pixar Duduk Presisi */}
            <DominoChairWithAvatar
              seatIndex={seatIdx}
              playerId={tableSeat?.playerId ?? null}
              nickname={tableSeat?.nickname ?? null}
              avatarConfig={tableSeat?.avatarConfig}
              isBot={Boolean(tableSeat?.isBot)}
              botDifficulty={tableSeat?.botDifficulty}
              botTakeover={Boolean(tableSeat?.botTakeover)}
              connected={Boolean(tableSeat?.connected)}
              isTurn={isTurn}
              tileCount={tileCount}
              wins={wins}
              isLocalPlayer={isLocal}
              hideAvatarMesh={hideMesh}
              showOpponentBadge={isActiveTable}
              lookAtYaw={lookAtYaw}
              gameReaction={seatReaction[seatIdx].type}
              gameReactionNonce={seatReaction[seatIdx].nonce}
            />
          </group>
        );
      })}

      {/* 6. Papan Nama Meja di Classic Board Lounge saat belum duduk */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.72, 0]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/95 border border-amber-500/80 px-2.5 py-1 text-center shadow-lg backdrop-blur-md whitespace-nowrap">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#78350F] leading-tight">
              🁣 {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}

      {/* 7. Indikator Giliran Realistis (Soft Table-Edge LED Glow + Floor Ring + Subtle PointLight) */}
      {isActiveTable && isPlaying && turnSpotlightProps && (
        <TurnSpotlight3D
          targetPosition={turnSpotlightProps.targetPosition}
          edgePosition={turnSpotlightProps.edgePosition}
          edgeYaw={turnSpotlightProps.edgeYaw}
          chairPosition={turnSpotlightProps.chairPosition}
          tableY={DOMINO_RIM_TOP_Y}
          ringRadius={0.38}
          stripLength={0.96}
          color="#F59E0B"
        />
      )}

      {/* 8. Ledakan Partikel Emas Kemenangan */}
      <ClimaxGoldenBurst3D
        burstNonce={climaxNonce}
        position={[0, DOMINO_TILE_CENTER_Y + 0.16, 0]}
      />
    </group>
  );
};
