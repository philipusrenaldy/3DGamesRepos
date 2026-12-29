import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  generateRandomAvatarConfig,
  SEAT_WINDS,
  WIND_KANJI,
} from '@3dgames/shared';
import type { MahjongClientState, SeatIndex } from '@3dgames/shared';
import { soundManager } from '../../core/audio/SoundManager';
import { ToonAvatar3D } from '../../core/avatar/ToonAvatar3D';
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
import { MahjongTile3D, TILE_DEPTH, TILE_HEIGHT, TILE_WIDTH } from './MahjongTile3D';

const TABLE_Y = 0.85;
const FELT_SIZE = 2.65;
const FRAME_SIZE = 2.95;
const DROP_ZONE_HALF_SIZE = 0.84;
const DRAG_THRESHOLD_PX = 6;

// Urutan kursi counter-clockwise dari atas:
// 0 = Timur (+Z), 1 = Selatan (+X), 2 = Barat (-Z), 3 = Utara (-X)
const SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

function getMahjongSeatWorldXZ(seatIndex: SeatIndex, radius: number): [number, number] {
  const a = SEAT_ROTATIONS[seatIndex];
  return [Math.sin(a) * radius, Math.cos(a) * radius];
}

interface DragRuntimeState {
  tileId: string;
  position: [number, number, number];
  isOverDropZone: boolean;
}

const DiscardDropZone3D: React.FC<{ active: boolean; isOver: boolean }> = ({
  active,
  isOver,
}) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!active) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (isOver ? 7.5 : 3.5));
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.72 + pulse * 0.25 : 0.35 + pulse * 0.2;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.24 + pulse * 0.1 : 0.08 + pulse * 0.05;
    }
  });

  if (!active) return null;

  const size = DROP_ZONE_HALF_SIZE * 2;
  const color = isOver ? '#34d399' : '#fbbf24';

  return (
    <group position={[0, TABLE_Y + 0.056, 0]}>
      {/* Bidang glow Drop Zone */}
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.14}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Bingkai glow Drop Zone */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.004, 0]}>
        <ringGeometry args={[DROP_ZONE_HALF_SIZE * 1.28, DROP_ZONE_HALF_SIZE * 1.38, 4]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.6}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {/* Indikator teks mengambang tipis di tengah zona buang */}
      <Html className="scene-3d-html" position={[0, 0.08, 0]} center zIndexRange={[15, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[clamp(9px,2.2vh,11px)] font-extrabold uppercase tracking-wider border shadow-lg backdrop-blur-sm transition leading-tight ${
            isOver
              ? 'bg-emerald-500/90 border-emerald-200 text-[#042117] scale-105'
              : 'bg-amber-950/85 border-amber-400/70 text-amber-200'
          }`}
        >
          {isOver ? 'Lepas untuk Buang' : 'Seret ke Zona Buang'}
        </div>
      </Html>
    </group>
  );
};

const ChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  isDealer: boolean;
  score: number;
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
  isDealer,
  score,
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
    () => generateRandomAvatarConfig(`mahjong-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  // WAJIB: Jangan pernah merender label nama/skor 3D milik pemain lokal (pindah ke HUD pojok bawah).
  const shouldRender3DBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    WIND_KANJI[SEAT_WINDS[seatIndex]],
    isBot && botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : null,
    isDealer ? 'Bandar' : null,
    botTakeover || (!isBot && !connected) ? 'AI' : null,
    `${score}`,
  ].filter(Boolean);

  return (
    <group position={[0, 0, 1.98]}>
      {/* Kursi kayu ek hangat */}
      <group>
        {/* Dudukan */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.58]} />
          <meshStandardMaterial
            color={isTurn ? '#D97706' : '#1E6B52'}
            roughness={0.58}
          />
        </mesh>
        {/* Sandaran */}
        <mesh position={[0, 0.82, 0.25]} castShadow>
          <boxGeometry args={[0.62, 0.68, 0.08]} />
          <meshStandardMaterial color="#8F5C38" roughness={0.58} />
        </mesh>
        {/* Kaki kursi */}
        {[
          [-0.25, -0.23],
          [0.25, -0.23],
          [-0.25, 0.23],
          [0.25, 0.23],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} castShadow>
            <boxGeometry args={[0.06, 0.44, 0.06]} />
            <meshStandardMaterial color="#73482B" roughness={0.62} />
          </mesh>
        ))}
      </group>

      {/* Avatar 3D Modular Quaternius (disembunyikan untuk pemain lokal saat mode kamera FPV) */}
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
                    distanceFactor={8.2}
                  />
                )}
              </>
            )}
          />
        </group>
      )}

      {/* Tampilkan SpeechBubble pemain lokal di FPV juga agar terlihat saat menekan Emote */}
      {occupied && hideAvatarMesh && emote && (
        <SpeechBubble3D
          key={emote.id}
          text={emote.bubbleText}
          kind={emote.kind}
          position={[0, 1.48, -0.55]}
          distanceFactor={7.6}
        />
      )}
    </group>
  );
};

export const MahjongTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  gameState,
  onSit,
  onAction,
  selectedTileId,
  onSelectTile,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const mState = isActiveTable ? (gameState as MahjongClientState | null) : null;

  const [flyingArcs, setFlyingArcs] = useState<FlyingArcItem[]>([]);
  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Partial<Record<SeatIndex, { type: AvatarReactionType; nonce: number }>>
  >({});

  const prevDiscardIdRef = useRef<string | null>(null);
  const prevTurnRef = useRef<SeatIndex | null>(null);
  const prevPhaseRef = useRef<string | null>(null);

  // Sound, parabolic tile arc flight, turn chime & Hu climax effects
  useEffect(() => {
    if (!isActiveTable || !mState) return;

    // 1. Discarded tile flying arc + crisp Mahjong klak! SFX
    const lastD = mState.lastDiscard;
    if (lastD && lastD.tile.id !== prevDiscardIdRef.current) {
      prevDiscardIdRef.current = lastD.tile.id;
      soundManager.playMahjongClick();

      const fromSeat = lastD.fromSeat;
      const [fx, fz] = getMahjongSeatWorldXZ(fromSeat, 1.18);
      const [tx, tz] = getMahjongSeatWorldXZ(fromSeat, 0.45);
      setFlyingArcs((prev) => [
        ...prev.slice(-6),
        {
          id: `mj-${lastD.tile.id}-${Date.now()}`,
          kind: 'tile',
          from: [fx, TABLE_Y + 0.14, fz],
          to: [tx, TABLE_Y + 0.08, tz],
          arcHeight: 0.32,
          durationSec: 0.34,
        },
      ]);
      setSeatReactions((prev) => ({
        ...prev,
        [fromSeat]: { type: 'interact', nonce: Date.now() },
      }));
    }

    // 2. Soft turn chime when it becomes local player's turn
    if (
      mState.phase === 'playing' &&
      mState.currentTurn !== prevTurnRef.current &&
      viewerSeat !== null &&
      mState.currentTurn === viewerSeat
    ) {
      soundManager.playTurnChime();
    }
    prevTurnRef.current = mState.phase === 'playing' ? mState.currentTurn : null;

    // 3. Climax Hu! golden burst + subtle camera shake + fanfare + winner celebration
    if (mState.phase === 'round_end' && prevPhaseRef.current !== 'round_end') {
      const winner = mState.roundResult?.winnerSeat ?? null;
      if (winner !== null) {
        soundManager.playClimaxBurst();
        triggerCameraShake(0.085, 0.5);
        setClimaxNonce((n) => n + 1);
        setSeatReactions((prev) => ({
          ...prev,
          [winner]: { type: 'celebrate', nonce: Date.now() },
        }));
      }
    }
    prevPhaseRef.current = mState.phase;
  }, [isActiveTable, mState, viewerSeat]);

  const removeFlyingArc = useCallback((id: string) => {
    setFlyingArcs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const tableGroupRef = useRef<THREE.Group>(null);
  const viewerHandGroupRef = useRef<THREE.Group>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitWorldRef = useRef(new THREE.Vector3());
  const tableLocalRef = useRef(new THREE.Vector3());
  const clampedWorldRef = useRef(new THREE.Vector3());
  const handLocalRef = useRef(new THREE.Vector3());

  const [dragState, setDragState] = useState<DragRuntimeState | null>(null);
  const pointerSessionRef = useRef<{
    pointerId: number;
    pointerType: string;
    tileId: string;
    startX: number;
    startY: number;
    didDrag: boolean;
    isOverDropZone: boolean;
  } | null>(null);

  const isMyDiscardTurn = Boolean(
    mState &&
      viewerSeat !== null &&
      mState.phase === 'playing' &&
      mState.subPhase === 'discard' &&
      mState.currentTurn === viewerSeat &&
      !mState.isPaused
  );

  // Hitung distribusi stack dinding ubin (wall) secara visual berdasarkan wallRemaining
  const wallStacksPerSide = useMemo(() => {
    const remaining = mState?.wallRemaining ?? 0;
    const perSideBase = Math.floor(remaining / 4);
    const extra = remaining % 4;
    return [0, 1, 2, 3].map((s) => perSideBase + (s < extra ? 1 : 0));
  }, [mState?.wallRemaining]);

  const cancelActiveDrag = useCallback(() => {
    pointerSessionRef.current = null;
    setDragState(null);
    onDragStateChange(false);
    document.body.style.cursor = 'auto';
  }, [onDragStateChange]);

  // Batalkan drag otomatis jika giliran berakhir atau game dijeda
  useEffect(() => {
    if (!isMyDiscardTurn && pointerSessionRef.current) {
      cancelActiveDrag();
    }
  }, [isMyDiscardTurn, cancelActiveDrag]);

  // Listener global pointermove / pointerup untuk Drag-and-Drop 3D berbasis raycasting bidang horizontal meja
  useEffect(() => {
    const dragPlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -(position[1] + TABLE_Y + 0.22)
    );

    const handlePointerMove = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      const threshold = session.pointerType === 'touch' ? 11 : DRAG_THRESHOLD_PX;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < threshold) return;
        session.didDrag = true;
        onDragStateChange(true);
        document.body.style.cursor = 'grabbing';
      }

      const tableGroup = tableGroupRef.current;
      const handGroup = viewerHandGroupRef.current;
      if (!tableGroup || !handGroup) return;

      const rect = gl.domElement.getBoundingClientRect();
      ndcRef.current.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      raycasterRef.current.setFromCamera(ndcRef.current, camera);
      const hit = raycasterRef.current.ray.intersectPlane(dragPlane, hitWorldRef.current);
      if (!hit) return;

      // Konversi ke ruang lokal meja untuk batas arena & deteksi Drop Zone
      tableLocalRef.current.copy(hit);
      tableGroup.worldToLocal(tableLocalRef.current);
      tableLocalRef.current.x = THREE.MathUtils.clamp(tableLocalRef.current.x, -1.5, 1.5);
      tableLocalRef.current.z = THREE.MathUtils.clamp(tableLocalRef.current.z, -1.4, 1.4);

      const isOverDropZone =
        Math.abs(tableLocalRef.current.x) <= DROP_ZONE_HALF_SIZE &&
        Math.abs(tableLocalRef.current.z) <= DROP_ZONE_HALF_SIZE;
      session.isOverDropZone = isOverDropZone;

      // Konversi kembali ke ruang lokal rak tangan agar posisi ubin presisi di semua kursi
      clampedWorldRef.current.copy(tableLocalRef.current);
      tableGroup.localToWorld(clampedWorldRef.current);

      handLocalRef.current.copy(clampedWorldRef.current);
      handGroup.worldToLocal(handLocalRef.current);

      setDragState({
        tileId: session.tileId,
        position: [
          handLocalRef.current.x,
          handLocalRef.current.y + (isOverDropZone ? 0.04 : 0),
          handLocalRef.current.z,
        ],
        isOverDropZone,
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const { tileId, didDrag, isOverDropZone } = session;
      pointerSessionRef.current = null;
      setDragState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      if (didDrag) {
        if (isOverDropZone && isMyDiscardTurn) {
          // Lepas di dalam Drop Zone -> langsung buang ubin
          onAction({ type: 'discard', tileId });
          onSelectTile(null);
        }
        // Lepas di luar -> tidak perlu aksi, MahjongTile3D otomatis lerp mulus kembali ke rak
      } else {
        // 1x klik/tap saja -> pilih/batal pilih (tanpa double-click auto-discard)
        onSelectTile(selectedTileId === tileId ? null : tileId);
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
    camera,
    gl,
    position,
    isMyDiscardTurn,
    selectedTileId,
    onAction,
    onSelectTile,
    onDragStateChange,
  ]);

  const handleTilePointerDown = (tileId: string, e: ThreeEvent<PointerEvent>) => {
    if (!mState || viewerSeat === null || mState.phase !== 'playing') return;
    if (e.button !== 0) return;

    if (!isMyDiscardTurn) {
      // Di luar giliran buang, 1x tap/klik cukup untuk menandai ubin (tanpa drag)
      onSelectTile(selectedTileId === tileId ? null : tileId);
      return;
    }

    pointerSessionRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      tileId,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      isOverDropZone: false,
    };
  };

  return (
    <group ref={tableGroupRef} position={position}>
      {/* Floating Header di atas meja saat di Casino Lounge */}
      {viewerSeat === null && !isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.62, 0]} center zIndexRange={[10, 0]}>
          <div className="whitespace-nowrap rounded-xl border border-[#D4AF37]/80 bg-[#FFFDF9]/94 backdrop-blur px-2.5 py-1 shadow-lg text-center select-none pointer-events-none">
            <div className="font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#124B37] leading-tight">
              🀄 {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </div>
        </Html>
      )}

      {/* Kaki meja (Kayu Ek Hangat) */}
      {[
        [-1.18, -1.18],
        [1.18, -1.18],
        [-1.18, 1.18],
        [1.18, 1.18],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, TABLE_Y / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.16, TABLE_Y, 0.16]} />
          <meshStandardMaterial color="#7C4D2D" roughness={0.6} />
        </mesh>
      ))}

      {/* Bingkai kayu utama (Top tegas di Y = TABLE_Y = 0.85) */}
      <mesh position={[0, TABLE_Y - 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_SIZE, 0.16, FRAME_SIZE]} />
        <meshStandardMaterial color="#96613C" roughness={0.5} metalness={0.05} />
      </mesh>

      {/* Lis kayu raised di keempat sisi */}
      {[
        { pos: [0, TABLE_Y + 0.045, FRAME_SIZE / 2 - 0.075], args: [FRAME_SIZE, 0.09, 0.15] },
        { pos: [0, TABLE_Y + 0.045, -FRAME_SIZE / 2 + 0.075], args: [FRAME_SIZE, 0.09, 0.15] },
        { pos: [FRAME_SIZE / 2 - 0.075, TABLE_Y + 0.045, 0], args: [0.15, 0.09, FRAME_SIZE - 0.3] },
        { pos: [-FRAME_SIZE / 2 + 0.075, TABLE_Y + 0.045, 0], args: [0.15, 0.09, FRAME_SIZE - 0.3] },
      ].map((rail, i) => (
        <mesh
          key={i}
          position={rail.pos as [number, number, number]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={rail.args as [number, number, number]} />
          <meshStandardMaterial color="#A87046" roughness={0.46} />
        </mesh>
      ))}

      {/* Alas kain hijau baize (Top tegas di Y = TABLE_Y + 0.03 = 0.88 — ZERO Z-Fighting!) */}
      <mesh position={[0, TABLE_Y + 0.015, 0]} receiveShadow>
        <boxGeometry args={[FELT_SIZE, 0.03, FELT_SIZE]} />
        <meshStandardMaterial color="#167353" roughness={0.88} metalness={0.02} />
      </mesh>

      {/* Zona Drop 3D yang menyala saat pemain menyeret ubin */}
      <DiscardDropZone3D
        active={dragState !== null}
        isOver={Boolean(dragState?.isOverDropZone)}
      />

      {/* Pusat meja kompas + indikator giliran (tegas di atas felt Y = 0.88) */}
      <group position={[0, TABLE_Y + 0.038, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[0.48, 0.016, 0.48]} />
          <meshStandardMaterial color="#124535" roughness={0.4} metalness={0.25} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <ringGeometry args={[0.14, 0.175, 24]} />
          <meshBasicMaterial color="#D4AF37" polygonOffset polygonOffsetFactor={-2} />
        </mesh>

        {/* Lampu sisi giliran aktif */}
        {mState && mState.phase === 'playing' && (
          <group rotation={[0, SEAT_ROTATIONS[mState.currentTurn], 0]}>
            <mesh position={[0, 0.016, 0.215]}>
              <boxGeometry args={[0.38, 0.016, 0.045]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={1.6}
              />
            </mesh>
          </group>
        )}

        {/* Angka sisa wall di tengah meja */}
        {mState && !dragState && (
          <Html className="scene-3d-html" position={[0, 0.06, 0]} center zIndexRange={[5, 0]}>
            <div className="pointer-events-none select-none font-mono text-[clamp(9px,2.1vh,11px)] font-bold text-amber-300 bg-black/65 px-1.5 py-0.5 rounded border border-amber-400/50 leading-none">
              {mState.wallRemaining}
            </div>
          </Html>
        )}
      </group>

      {/* Highlight giliran aktif realistis (LED pinggiran meja + cincin lantai lembut) + partikel emas Hu */}
      {isActiveTable && mState?.phase === 'playing' && (
        <TurnSpotlight3D
          targetPosition={[
            getMahjongSeatWorldXZ(mState.currentTurn, 1.05)[0],
            TABLE_Y,
            getMahjongSeatWorldXZ(mState.currentTurn, 1.05)[1],
          ]}
          edgePosition={[
            getMahjongSeatWorldXZ(mState.currentTurn, 1.42)[0],
            TABLE_Y + 0.045,
            getMahjongSeatWorldXZ(mState.currentTurn, 1.42)[1],
          ]}
          edgeYaw={SEAT_ROTATIONS[mState.currentTurn]}
          chairPosition={[
            getMahjongSeatWorldXZ(mState.currentTurn, 1.98)[0],
            0,
            getMahjongSeatWorldXZ(mState.currentTurn, 1.98)[1],
          ]}
          tableY={TABLE_Y + 0.036}
          ringRadius={0.38}
          stripLength={0.92}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, TABLE_Y + 0.14, 0]} />
      <TableFlyingArcs3D items={flyingArcs} onComplete={removeFlyingArc} />

      {/* 4 Kursi + Rak Ubin + Buangan + Melds + Wall */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
        const seatInfo = table.seats[seatIndex];
        const seatView = mState?.seats[seatIndex];
        const isTurn = mState?.phase === 'playing' && mState.currentTurn === seatIndex;
        const isDealer = mState?.phase === 'playing' && mState.dealerSeat === seatIndex;
        const isViewer = viewerSeat === seatIndex;

        const activeTurnPos =
          mState?.phase === 'playing'
            ? getMahjongSeatWorldXZ(mState.currentTurn, 1.98)
            : null;
        const myPos = getMahjongSeatWorldXZ(seatIndex, 1.98);
        const lookAtYaw = computeSeatLookAtYaw(
          myPos,
          SEAT_ROTATIONS[seatIndex] + Math.PI,
          isTurn ? null : activeTurnPos
        );

        const hand = seatView?.hand ?? [];
        const handCount = seatView?.handCount ?? 0;
        const melds = seatView?.melds ?? [];
        const discards = seatView?.discards ?? [];
        const revealTiles =
          Boolean(mState) && (isViewer || mState?.phase === 'round_end');

        const wallCount = wallStacksPerSide[seatIndex];
        const wallColumns = Math.ceil(wallCount / 2);
        const seatReact = seatReactions[seatIndex];

        return (
          <group key={seatIndex} rotation={[0, SEAT_ROTATIONS[seatIndex], 0]}>
            {/* Kursi & Avatar */}
            <ChairWithAvatar
              seatIndex={seatIndex}
              playerId={seatInfo?.playerId ?? null}
              nickname={seatInfo?.nickname ?? null}
              avatarConfig={seatInfo?.avatarConfig}
              isBot={seatInfo?.isBot ?? false}
              botDifficulty={seatInfo?.botDifficulty}
              botTakeover={seatInfo?.botTakeover ?? false}
              connected={seatInfo?.connected ?? false}
              isTurn={Boolean(isTurn)}
              isDealer={Boolean(isDealer)}
              score={seatInfo?.score ?? 0}
              isLocalPlayer={isViewer}
              hideAvatarMesh={isViewer && cameraMode === 'fpv'}
              showOpponentBadge={isActiveTable}
              lookAtYaw={lookAtYaw}
              gameReaction={seatReact?.type ?? null}
              gameReactionNonce={seatReact?.nonce ?? 0}
            />

            {/* Dinding ubin (Wall) jika sedang bermain (Y >= TABLE_Y + 0.04) */}
            {mState && mState.phase === 'playing' && wallColumns > 0 && (
              <group position={[0, TABLE_Y + 0.036, 0.92]}>
                {Array.from({ length: wallColumns }).map((_, col) => {
                  const x = (col - (wallColumns - 1) / 2) * (TILE_WIDTH * 0.95);
                  const hasTop = col * 2 + 1 < wallCount;
                  return (
                    <group key={col}>
                      <MahjongTile3D
                        position={[x, TILE_DEPTH * 0.36, 0]}
                        flat
                        faceDown
                        scale={0.72}
                      />
                      {hasTop && (
                        <MahjongTile3D
                          position={[x, TILE_DEPTH * 1.08, 0]}
                          flat
                          faceDown
                          scale={0.72}
                        />
                      )}
                    </group>
                  );
                })}
              </group>
            )}

            {/* Area Buangan (Discards) di tengah meja (Y = TABLE_Y + 0.068) */}
            {discards.length > 0 && (
              <group position={[0, TABLE_Y + 0.068, 0.4]}>
                {discards.map((tile, idx) => {
                  const row = Math.floor(idx / 6);
                  const col = idx % 6;
                  const x = (col - 2.5) * (TILE_WIDTH * 0.79);
                  const z = row * (TILE_HEIGHT * 0.79);
                  const isLast =
                    mState?.lastDiscard?.fromSeat === seatIndex &&
                    mState.lastDiscard.tile.id === tile.id;
                  return (
                    <MahjongTile3D
                      key={tile.id}
                      code={tile.code}
                      position={[x, isLast ? 0.015 : 0, z]}
                      flat
                      scale={0.76}
                      highlighted={isLast}
                    />
                  );
                })}
              </group>
            )}

            {/* Rak Ubin Tangan Pemain */}
            {(revealTiles ? hand.length > 0 : handCount > 0) && (
              <group
                ref={isViewer ? viewerHandGroupRef : undefined}
                position={[
                  melds.length > 0 ? -0.22 : 0,
                  TABLE_Y + TILE_HEIGHT * 0.48 + 0.035,
                  1.18,
                ]}
              >
                {revealTiles
                  ? hand.map((tile, idx) => {
                      const isDrawn =
                        seatView?.lastDrawnTileId === tile.id && idx === hand.length - 1;
                      const gap = isDrawn ? 0.08 : 0;
                      const spacing = TILE_WIDTH * 1.02;
                      const startX = -((hand.length - 1) * spacing) / 2;
                      const x = startX + idx * spacing + gap;
                      const isThisDragging = isViewer && dragState?.tileId === tile.id;

                      return (
                        <MahjongTile3D
                          key={tile.id}
                          code={tile.code}
                          position={[x, 0, 0]}
                          rotation={isViewer ? [-0.22, 0, 0] : [0, 0, 0]}
                          interactive={isViewer && mState?.phase === 'playing'}
                          selected={isViewer && selectedTileId === tile.id && !isThisDragging}
                          highlighted={isViewer && isDrawn}
                          isDragging={isThisDragging}
                          dragPosition={isThisDragging ? dragState!.position : null}
                          dragOverDropZone={Boolean(isThisDragging && dragState?.isOverDropZone)}
                          onPointerDown={
                            isViewer
                              ? (e) => handleTilePointerDown(tile.id, e)
                              : undefined
                          }
                        />
                      );
                    })
                  : Array.from({ length: handCount }).map((_, idx) => {
                      const spacing = TILE_WIDTH * 0.94;
                      const x = (idx - (handCount - 1) / 2) * spacing;
                      return (
                        <MahjongTile3D
                          key={`back-${seatIndex}-${idx}`}
                          position={[x, 0, 0]}
                          faceDown
                          scale={0.92}
                        />
                      );
                    })}
              </group>
            )}

            {/* Open Melds (Chow / Pong / Kong) di sisi kanan rak pemain */}
            {melds.length > 0 && (
              <group position={[0.92, TABLE_Y + 0.07, 1.16]}>
                {melds.map((meld, mIdx) => {
                  const isHiddenKong = meld.type === 'concealed_kong' && !revealTiles;
                  return (
                    <group key={mIdx} position={[0, 0, -mIdx * 0.19]}>
                      {meld.tiles.map((tile, tIdx) => (
                        <MahjongTile3D
                          key={tile.id}
                          code={tile.code}
                          position={[
                            (tIdx - (meld.tiles.length - 1) / 2) * (TILE_WIDTH * 0.72),
                            0,
                            0,
                          ]}
                          flat
                          faceDown={isHiddenKong}
                          scale={0.68}
                        />
                      ))}
                    </group>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
};
