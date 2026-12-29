import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  CAPSA_SEAT_LABELS_ID,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  generateRandomAvatarConfig,
  isThreeOfDiamonds,
  sortCapsaCards,
  validateCapsaPlay,
} from '@3dgames/shared';
import type { CapsaClientState, PlayingCard, SeatIndex } from '@3dgames/shared';
import { BLENDER_MODELS } from '../../core/assets/blenderAssets';
import { BlenderGameTable, BlenderLuxuryChair } from '../../core/assets/BlenderModels';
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
  CapsaHandCard3D,
  CapsaSlamCard3D,
  OpponentCardBack3D,
} from './CapsaCard3D';
import {
  CAPSA_DROP_ZONE_RADIUS,
  CAPSA_SEAT_ROTATIONS,
  CAPSA_TABLE_Y,
} from './capsaLayout';
import { useCapsaUIStore } from './useCapsaUIStore';

const DRAG_THRESHOLD_PX = 6;

interface DragRuntimeState {
  cardIds: string[];
  /** Pusat grup kartu yang diseret dalam ruang lokal handGroup */
  centerHandLocal: [number, number, number];
  isOverDropZone: boolean;
}

/**
 * Indikator arah putaran searah jarum jam (0 -> 1 -> 2 -> 3) di permukaan meja.
 */
const ClockwiseTurnRing3D: React.FC<{
  active: boolean;
  currentTurn: SeatIndex;
}> = ({ active, currentTurn }) => {
  const rotorRef = useRef<THREE.Group>(null);
  const pointerRef = useRef<THREE.Group>(null);

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.08);
    if (rotorRef.current && active) {
      // Rotasi negatif pada Y = searah jarum jam (clockwise) bila dilihat dari atas (+Y)
      rotorRef.current.rotation.y -= dt * 0.45;
    }
    if (pointerRef.current && active) {
      const targetAngle = CAPSA_SEAT_ROTATIONS[currentTurn];
      // Shortest angular lerp
      let diff = targetAngle - pointerRef.current.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pointerRef.current.rotation.y += diff * (1 - Math.exp(-dt * 10));
    }
  });

  return (
    <group position={[0, CAPSA_TABLE_Y + 0.018, 0]}>
      {/* Cincin halus penanda arah putaran */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 0.955, 64]} />
        <meshBasicMaterial
          color={active ? '#38bdf8' : '#7dd3fc'}
          transparent
          opacity={active ? 0.42 : 0.22}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* 4 Panah kecil berputar searah jarum jam */}
      <group ref={rotorRef}>
        {[0, 1, 2, 3].map((i) => {
          const theta = (i * Math.PI) / 2 + Math.PI / 4;
          const r = 0.94;
          const x = Math.sin(theta) * r;
          const z = Math.cos(theta) * r;
          return (
            <mesh
              key={i}
              position={[x, 0.005, z]}
              rotation={[-Math.PI / 2, 0, -theta - Math.PI / 2]}
            >
              <coneGeometry args={[0.045, 0.11, 3]} />
              <meshBasicMaterial
                color="#38bdf8"
                transparent
                opacity={active ? 0.72 : 0.28}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-3}
              />
            </mesh>
          );
        })}
      </group>

      {/* Indikator aktif mengarah ke kursi yang sedang giliran */}
      {active && (
        <group ref={pointerRef}>
          <mesh position={[0, 0.008, 1.05]} rotation={[-Math.PI / 2, 0, Math.PI]}>
            <coneGeometry args={[0.075, 0.16, 3]} />
            <meshBasicMaterial
              color="#fbbf24"
              transparent
              opacity={0.95}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-3}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};

/**
 * Efek gelombang kejut singkat saat kartu terbanting (ekstra dramatis saat BOM potong 2!).
 */
const SlamImpactWave3D: React.FC<{ playId: number; isBomb: boolean }> = ({
  playId,
  isBomb,
}) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const progressRef = useRef(0);
  const lastPlayIdRef = useRef(playId);

  if (lastPlayIdRef.current !== playId) {
    lastPlayIdRef.current = playId;
    progressRef.current = 0;
  }

  useFrame((_state, delta) => {
    const mesh = ringRef.current;
    if (!mesh) return;
    if (progressRef.current >= 1) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    progressRef.current = Math.min(1, progressRef.current + Math.min(delta, 0.08) * (isBomb ? 1.5 : 2.4));
    const t = progressRef.current;
    const scale = 0.35 + t * (isBomb ? 1.55 : 0.95);
    mesh.scale.set(scale, scale, 1);
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.opacity = (1 - t) * (isBomb ? 0.85 : 0.5);
  });

  return (
    <mesh
      ref={ringRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, CAPSA_TABLE_Y + 0.022, 0]}
    >
      <ringGeometry args={[0.45, 0.56, 40]} />
      <meshBasicMaterial
        color={isBomb ? '#f43f5e' : '#fbbf24'}
        transparent
        opacity={0}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-3}
      />
    </mesh>
  );
};

/**
 * Zona Banting bercahaya di tengah meja saat pemain menyeret 1-5 kartu.
 */
const PlayDropZone3D: React.FC<{
  active: boolean;
  isOver: boolean;
  isValid: boolean;
  isBombCut: boolean;
  labelText: string;
}> = ({ active, isOver, isValid, isBombCut, labelText }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!active) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (isOver ? 7.5 : 3.8));
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.78 + pulse * 0.2 : 0.4 + pulse * 0.2;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.24 + pulse * 0.1 : 0.09 + pulse * 0.05;
    }
  });

  if (!active) return null;

  const color = !isValid
    ? '#fb7185'
    : isBombCut
    ? '#f43f5e'
    : isOver
    ? '#34d399'
    : '#38bdf8';

  return (
    <group position={[0, CAPSA_TABLE_Y + 0.025, 0]}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[CAPSA_DROP_ZONE_RADIUS, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.14}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
        <ringGeometry
          args={[CAPSA_DROP_ZONE_RADIUS - 0.055, CAPSA_DROP_ZONE_RADIUS + 0.015, 48]}
        />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.65}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      <Html className="scene-3d-html" position={[0, 0.11, 0]} center zIndexRange={[16, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[clamp(9px,2.2vh,11px)] font-extrabold uppercase tracking-wider border shadow-xl backdrop-blur-md transition leading-tight ${
            !isValid
              ? 'bg-rose-950/95 border-rose-400 text-rose-200'
              : isBombCut
              ? 'bg-rose-600/95 border-amber-300 text-white scale-105'
              : isOver
              ? 'bg-emerald-500/95 border-emerald-200 text-[#042117] scale-105'
              : 'bg-sky-950/90 border-sky-400/75 text-sky-100'
          }`}
        >
          {labelText}
        </div>
      </Html>
    </group>
  );
};

const CapsaChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  hasControl: boolean;
  hasPassed: boolean;
  handCount: number;
  score: number;
  isPlaying: boolean;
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
  hasControl,
  hasPassed,
  handCount,
  score,
  isPlaying,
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
    () => generateRandomAvatarConfig(`capsa-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  // ANTI-OVERLAP WAJIB: Jangan pernah merender nameplate 3D pemain lokal (sudah di HUD pojok kanan bawah).
  const shouldRenderOpponentBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    isBot && botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : null,
    hasControl && isPlaying ? 'CTRL' : null,
    botTakeover || (!isBot && !connected) ? 'AI' : null,
    isPlaying ? `🃏 ${handCount}` : null,
    score >= 0 ? `+${score}` : `${score}`,
  ].filter(Boolean);

  return (
    <group position={[0, 0, 2.02]}>
      {/* Kursi Blender Luxury (0.48 m seat height) */}
      <Suspense fallback={null}>
        <BlenderLuxuryChair rotation={[0, Math.PI, 0]} />
      </Suspense>

      {/* Avatar 3D Modular Quaternius (disembunyikan untuk pemain lokal saat kamera FPV) */}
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
                {shouldRenderOpponentBadge && nickname && (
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
          position={[0, 1.48, -0.55]}
          distanceFactor={7.6}
        />
      )}

      {/* Badge "PASS" melayang halus di atas kursi lawan yang lewat */}
      {!isLocalPlayer && occupied && isPlaying && hasPassed && (
        <Html className="scene-3d-html" position={[0, 1.32, -0.18]} center zIndexRange={[14, 0]}>
          <div
            className="pointer-events-none select-none px-1.5 py-0.5 text-[clamp(8.5px,2vh,10.5px)] tracking-widest text-slate-200 leading-none"
            style={{
              fontWeight: 500,
              background: 'rgba(15, 23, 42, 0.42)',
              borderRadius: '5px',
              textShadow: '0 1px 3px rgba(0, 0, 0, 0.82)',
            }}
          >
            PASS
          </div>
        </Html>
      )}
    </group>
  );
};

export const CapsaTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  isTouchDevice = false,
  gameState,
  onSit,
  onAction,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const cState = isActiveTable ? (gameState as CapsaClientState | null) : null;

  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Partial<Record<SeatIndex, { type: AvatarReactionType; nonce: number }>>
  >({});
  const prevPlayIdRef = useRef<number | null>(null);
  const prevTurnRef = useRef<SeatIndex | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevPassedRef = useRef<Record<number, boolean>>({});

  useEffect(() => {
    if (!isActiveTable || !cState) return;

    // 1. Card slap SFX + Bomb climax burst & camera shake
    const latest = cState.currentPlay;
    if (latest && latest.playId !== prevPlayIdRef.current) {
      prevPlayIdRef.current = latest.playId;
      const isBombPlay = Boolean(latest.wasBombCut || latest.combo.isBomb);
      soundManager.playCardSlap(isBombPlay ? 1.35 : 1.0);
      if (isBombPlay) {
        soundManager.playClimaxBurst();
        triggerCameraShake(0.095, 0.52);
        setClimaxNonce((n) => n + 1);
        setSeatReactions((prev) => ({
          ...prev,
          [latest.seatIndex]: { type: 'celebrate', nonce: Date.now() },
        }));
      } else {
        setSeatReactions((prev) => ({
          ...prev,
          [latest.seatIndex]: { type: 'interact', nonce: Date.now() },
        }));
      }
    }

    // 2. Pass head-shake reaction
    for (const s of cState.seats) {
      if (s.hasPassed && !prevPassedRef.current[s.seatIndex]) {
        setSeatReactions((prev) => ({
          ...prev,
          [s.seatIndex]: { type: 'shake', nonce: Date.now() },
        }));
      }
      prevPassedRef.current[s.seatIndex] = s.hasPassed;
    }

    // 3. Turn chime for local player
    if (
      cState.phase === 'playing' &&
      cState.currentTurn !== prevTurnRef.current &&
      viewerSeat !== null &&
      cState.currentTurn === viewerSeat
    ) {
      soundManager.playTurnChime();
    }
    prevTurnRef.current = cState.phase === 'playing' ? cState.currentTurn : null;

    // 4. Round win climax burst + fanfare + winner celebration
    if (cState.phase === 'round_end' && prevPhaseRef.current !== 'round_end') {
      const winner = cState.roundSummary?.winnerSeat ?? null;
      soundManager.playWinFanfare();
      triggerCameraShake(0.075, 0.45);
      setClimaxNonce((n) => n + 1);
      if (winner !== null) {
        setSeatReactions((prev) => ({
          ...prev,
          [winner]: { type: 'celebrate', nonce: Date.now() },
        }));
      }
    }
    prevPhaseRef.current = cState.phase;
  }, [isActiveTable, cState, viewerSeat]);

  const selectedCardIds = useCapsaUIStore((s) => s.selectedCardIds);
  const sortMode = useCapsaUIStore((s) => s.sortMode);
  const toggleCard = useCapsaUIStore((s) => s.toggleCard);
  const setSelectedCardIds = useCapsaUIStore((s) => s.setSelectedCardIds);
  const clearSelection = useCapsaUIStore((s) => s.clearSelection);
  const pruneSelection = useCapsaUIStore((s) => s.pruneSelection);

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
    clickedCardId: string;
    dragCardIds: string[];
    startX: number;
    startY: number;
    didDrag: boolean;
    isOverDropZone: boolean;
  } | null>(null);

  const isPlaying = cState?.phase === 'playing';
  const isMyTurn = Boolean(
    cState &&
      viewerSeat !== null &&
      cState.phase === 'playing' &&
      cState.currentTurn === viewerSeat &&
      !cState.isPaused
  );

  // Tangan pemain lokal yang tersortir sesuai pilihan Angka / Bunga
  const localHand: PlayingCard[] = useMemo(() => {
    if (!cState || viewerSeat === null) return [];
    const raw = cState.seats[viewerSeat]?.hand ?? [];
    return sortCapsaCards(raw, sortMode);
  }, [cState, viewerSeat, sortMode]);

  // Bersihkan ID kartu yang sudah tidak ada di tangan setelah banting / ronde baru
  useEffect(() => {
    const valid = new Set(localHand.map((c) => c.id));
    pruneSelection(valid);
  }, [localHand, pruneSelection]);

  const cancelActiveDrag = useCallback(() => {
    pointerSessionRef.current = null;
    setDragState(null);
    onDragStateChange(false);
    document.body.style.cursor = 'auto';
  }, [onDragStateChange]);

  useEffect(() => {
    if (!isMyTurn && pointerSessionRef.current) {
      cancelActiveDrag();
    }
  }, [isMyTurn, cancelActiveDrag]);

  // Validasi live untuk grup kartu yang sedang diseret agar Drop Zone memberi umpan balik instan
  const dragValidation = useMemo(() => {
    if (!dragState || !cState) return null;
    const byId = new Map(localHand.map((c) => [c.id, c]));
    const cards = dragState.cardIds
      .map((id) => byId.get(id))
      .filter((c): c is PlayingCard => Boolean(c));
    return validateCapsaPlay(
      cards,
      cState.isFreeTurn ? null : cState.currentPlay?.combo ?? null,
      cState.isFirstMoveOfRound
    );
  }, [dragState, cState, localHand]);

  // Ref agar pointerup handler selalu membaca state & hand terbaru tanpa perlu re-bind listener
  const latestStateRef = useRef(cState);
  const latestHandRef = useRef(localHand);
  latestStateRef.current = cState;
  latestHandRef.current = localHand;

  // Global pointermove / pointerup untuk Drag-and-Drop 3D (isolated by pointerId, tanpa double click)
  useEffect(() => {
    const dragPlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -(position[1] + CAPSA_TABLE_Y + 0.24)
    );

    const handlePointerMove = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      const threshold = session.pointerType === 'touch' ? 12 : DRAG_THRESHOLD_PX;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < threshold) return;
        // Drag hanya aktif saat giliran pemain lokal
        if (!isMyTurn) return;
        session.didDrag = true;
        // Sinkronkan seleksi jika pemain langsung menyeret kartu yang belum dipilih
        setSelectedCardIds(session.dragCardIds);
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

      tableLocalRef.current.copy(hit);
      tableGroup.worldToLocal(tableLocalRef.current);
      tableLocalRef.current.x = THREE.MathUtils.clamp(tableLocalRef.current.x, -1.55, 1.55);
      tableLocalRef.current.z = THREE.MathUtils.clamp(tableLocalRef.current.z, -1.45, 1.45);

      const distFromCenter = Math.hypot(tableLocalRef.current.x, tableLocalRef.current.z);
      const isOverDropZone = distFromCenter <= CAPSA_DROP_ZONE_RADIUS;
      session.isOverDropZone = isOverDropZone;

      clampedWorldRef.current.copy(tableLocalRef.current);
      tableGroup.localToWorld(clampedWorldRef.current);

      handLocalRef.current.copy(clampedWorldRef.current);
      handGroup.worldToLocal(handLocalRef.current);

      setDragState({
        cardIds: session.dragCardIds,
        centerHandLocal: [
          handLocalRef.current.x,
          handLocalRef.current.y + (isOverDropZone ? 0.05 : 0.02),
          handLocalRef.current.z,
        ],
        isOverDropZone,
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const { clickedCardId, dragCardIds, didDrag, isOverDropZone } = session;
      pointerSessionRef.current = null;
      setDragState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      if (didDrag) {
        if (isOverDropZone && isMyTurn) {
          const curState = latestStateRef.current;
          const curHand = latestHandRef.current;
          if (curState) {
            const byId = new Map(curHand.map((c) => [c.id, c]));
            const cards = dragCardIds
              .map((id) => byId.get(id))
              .filter((c): c is PlayingCard => Boolean(c));
            const validation = validateCapsaPlay(
              cards,
              curState.isFreeTurn ? null : curState.currentPlay?.combo ?? null,
              curState.isFirstMoveOfRound
            );
            if (validation.ok) {
              onAction({ type: 'play', cardIds: dragCardIds });
              clearSelection();
            }
          }
        }
      } else {
        // 1x klik/tap saja -> pilih / batal pilih kartu (tanpa double-click)
        toggleCard(clickedCardId);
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
    isMyTurn,
    onAction,
    onDragStateChange,
    toggleCard,
    setSelectedCardIds,
    clearSelection,
  ]);

  const handleCardPointerDown = (cardId: string, e: ThreeEvent<PointerEvent>) => {
    if (!cState || viewerSeat === null || cState.phase !== 'playing') return;
    if (e.button !== 0) return;

    // Jika kartu yang diklik sudah terpilih, menyeretnya akan membawa seluruh grup (1-5 kartu) yang terpilih!
    const currentSel = useCapsaUIStore.getState().selectedCardIds;
    const dragCardIds = currentSel.includes(cardId) ? [...currentSel] : [cardId];

    pointerSessionRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      clickedCardId: cardId,
      dragCardIds,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      isOverDropZone: false,
    };
  };

  // Hitung posisi spawn kartu terbanting berdasarkan kursi asal
  const getSeatSpawnPos = (seatIndex: SeatIndex): [number, number, number] => {
    const angle = CAPSA_SEAT_ROTATIONS[seatIndex];
    const r = 1.48;
    return [Math.sin(angle) * r, CAPSA_TABLE_Y + 0.55, Math.cos(angle) * r];
  };

  const latestPlay = cState?.currentPlay ?? null;
  const historyToRender = cState?.tableHistory ?? [];

  const dropZoneLabel = useMemo(() => {
    if (!dragState || !dragValidation) return 'Seret ke Tengah Meja';
    if (!dragValidation.ok) {
      return dragValidation.error || 'Kombinasi Tidak Sah';
    }
    if (dragValidation.isBombCut) {
      return dragState.isOverDropZone
        ? `💥 LEPAS BOM: ${dragValidation.combo?.label}`
        : `💥 BOM SIAP: ${dragValidation.combo?.label}`;
    }
    return dragState.isOverDropZone
      ? `Lepas untuk Banting: ${dragValidation.combo?.label}`
      : `Seret ke Zona Banting (${dragValidation.combo?.label})`;
  }, [dragState, dragValidation]);

  return (
    <group ref={tableGroupRef} position={position}>
      {/* Meja Card Club Capsa Banting 3D Blender (Draco GLB) */}
      <Suspense fallback={null}>
        <BlenderGameTable url={BLENDER_MODELS.tableCapsa} />
      </Suspense>

      {/* Permukaan Felt Capsa Banting Persegi Rata di dalam Rel Kulit (±1.275m), Top tegas di Y = CAPSA_TABLE_Y + 0.012 = 0.842 */}
      <mesh position={[0, CAPSA_TABLE_Y + 0.006, 0]} receiveShadow>
        <boxGeometry args={[2.5, 0.012, 2.5]} />
        <meshStandardMaterial color="#126864" roughness={0.88} />
      </mesh>

      {/* Bingkai Lis Kuningan Emas Persegi Dalam (2.44m × 2.44m, rata di Y = CAPSA_TABLE_Y + 0.014, aman di dalam rel ±1.275m) */}
      <group position={[0, CAPSA_TABLE_Y + 0.014, 0]}>
        <mesh position={[0, 0, -1.21]}>
          <boxGeometry args={[2.44, 0.004, 0.022]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0, 1.21]}>
          <boxGeometry args={[2.44, 0.004, 0.022]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.32} />
        </mesh>
        <mesh position={[-1.21, 0, 0]}>
          <boxGeometry args={[0.022, 0.004, 2.44]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.32} />
        </mesh>
        <mesh position={[1.21, 0, 0]}>
          <boxGeometry args={[0.022, 0.004, 2.44]} />
          <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.32} />
        </mesh>
      </group>

      {/* Ornamen tengah felt (Y = CAPSA_TABLE_Y + 0.016) */}
      <mesh position={[0, CAPSA_TABLE_Y + 0.016, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
        <ringGeometry args={[0.42, 0.45, 4]} />
        <meshBasicMaterial
          color="#2DD4BF"
          transparent
          opacity={0.38}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* Indikator arah putaran searah jarum jam (0 -> 1 -> 2 -> 3) */}
      <ClockwiseTurnRing3D
        active={Boolean(isPlaying && cState)}
        currentTurn={cState?.currentTurn ?? 0}
      />

      {/* Efek impact gelombang saat kartu baru terbanting */}
      {latestPlay && (
        <SlamImpactWave3D
          playId={latestPlay.playId}
          isBomb={latestPlay.wasBombCut || latestPlay.combo.isBomb}
        />
      )}

      {/* Zona Banting bercahaya saat pemain lokal menyeret 1–5 kartu */}
      <PlayDropZone3D
        active={Boolean(dragState && isMyTurn)}
        isOver={Boolean(dragState?.isOverDropZone)}
        isValid={Boolean(dragValidation?.ok)}
        isBombCut={Boolean(dragValidation?.isBombCut)}
        labelText={dropZoneLabel}
      />

      {/* Tumpukan Kartu Terbanting di Tengah Meja (Y >= CAPSA_TABLE_Y + 0.075) */}
      {isActiveTable &&
        historyToRender.map((play, histIdx) => {
          const isLatest = latestPlay?.playId === play.playId;
          const depthOffset = (historyToRender.length - 1 - histIdx) * 0.012;
          const baseY = CAPSA_TABLE_Y + 0.028 + histIdx * 0.012;
          const count = play.cards.length;
          // Orientasikan kartu aktif menghadap penonton/pemain lokal agar mudah dibaca!
          const viewAngle =
            viewerSeat !== null ? CAPSA_SEAT_ROTATIONS[viewerSeat] : 0;
          const slightScatterAngle = isLatest
            ? viewAngle
            : viewAngle + (((play.playId % 5) - 2) * 0.08);
          const cosV = Math.cos(slightScatterAngle);
          const sinV = Math.sin(slightScatterAngle);
          const spacing = count === 5 ? 0.175 : count === 3 ? 0.19 : 0.21;
          const spawnPos = getSeatSpawnPos(play.seatIndex);

          return (
            <group key={`play-${play.playId}`}>
              {play.cards.map((card, cardIdx) => {
                const offsetX = (cardIdx - (count - 1) / 2) * spacing;
                const localZ = isLatest ? 0 : -depthOffset * 2.2;
                const wx = offsetX * cosV + localZ * sinV;
                const wz = -offsetX * sinV + localZ * cosV;
                const wy = baseY + cardIdx * 0.0022;

                return (
                  <CapsaSlamCard3D
                    key={`${play.playId}-${card.id}`}
                    card={card}
                    spawnPosition={spawnPos}
                    targetPosition={[wx, wy, wz]}
                    targetRotationY={slightScatterAngle}
                    isLatest={isLatest}
                    isBomb={play.wasBombCut || play.combo.isBomb}
                  />
                );
              })}
            </group>
          );
        })}

      {/* Label kombinasi aktif tepat di belakang tumpukan kartu tengah */}
      {isActiveTable && isPlaying && latestPlay && !dragState && (
        <Html className="scene-3d-html" position={[0, CAPSA_TABLE_Y + 0.24, 0]} center zIndexRange={[12, 0]}>
          <div
            className={`pointer-events-none select-none whitespace-nowrap rounded-full px-2.5 py-0.5 text-[clamp(9px,2.1vh,11px)] font-extrabold tracking-wide border shadow-lg backdrop-blur-sm leading-tight ${
              latestPlay.wasBombCut
                ? 'bg-rose-600/95 border-amber-300 text-white animate-bounce'
                : 'bg-[#07191d]/90 border-cyan-400/55 text-cyan-100'
            }`}
          >
            {latestPlay.wasBombCut ? '💥 BOM! ' : ''}
            {latestPlay.combo.label}
          </div>
        </Html>
      )}

      {/* Banner ringan saat Control / Putaran Bebas */}
      {isActiveTable && isPlaying && cState?.isFreeTurn && !latestPlay && !dragState && (
        <Html className="scene-3d-html" position={[0, CAPSA_TABLE_Y + 0.16, 0]} center zIndexRange={[11, 0]}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-full bg-amber-950/90 border border-amber-400/70 px-2.5 py-0.5 text-[clamp(9px,2.1vh,11px)] font-bold text-amber-200 shadow-lg leading-tight">
            {cState.isFirstMoveOfRound
              ? '♦ Pembukaan: Wajib Sertakan 3♦'
              : `👑 Control: ${
                  cState.seats[cState.currentTurn]?.nickname || `Kursi ${cState.currentTurn + 1}`
                } Bebas Banting`}
          </div>
        </Html>
      )}

      {/* Label Nama Meja di Hall Overview */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, CAPSA_TABLE_Y + 0.72, 0]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/95 border border-[#D4AF37]/80 px-2.5 py-1 font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#611C1C] shadow-lg whitespace-nowrap leading-tight">
            🃏 {table.name} · {table.seatedCount}/{table.maxSeats}
          </div>
        </Html>
      )}

      {/* Highlight giliran aktif realistis (LED pinggiran meja + cincin lantai lembut) + Partikel Kilau Emas */}
      {isActiveTable && isPlaying && cState && (
        <TurnSpotlight3D
          targetPosition={[
            Math.sin(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 1.05,
            CAPSA_TABLE_Y,
            Math.cos(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 1.05,
          ]}
          edgePosition={[
            Math.sin(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 1.36,
            CAPSA_TABLE_Y + 0.048,
            Math.cos(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 1.36,
          ]}
          edgeYaw={CAPSA_SEAT_ROTATIONS[cState.currentTurn]}
          chairPosition={[
            Math.sin(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
            0,
            Math.cos(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
          ]}
          tableY={CAPSA_TABLE_Y + 0.014}
          ringRadius={0.38}
          stripLength={0.9}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, CAPSA_TABLE_Y + 0.16, 0]} />

      {/* 4 Kursi + Avatar + Kartu Tangan (13 kartu lokal & kipas face-down lawan) */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const seatSummary = table.seats[seatIdx];
        const seatState = cState?.seats[seatIdx];
        const isLocalPlayer = isActiveTable && viewerSeat === seatIdx;
        const hideAvatarMesh = isLocalPlayer && cameraMode === 'fpv';
        const isTurn = Boolean(isPlaying && cState?.currentTurn === seatIdx);
        const handCount = seatState?.handCount ?? 0;

        const seatAngle = CAPSA_SEAT_ROTATIONS[seatIdx];
        const myPos: [number, number] = [Math.sin(seatAngle) * 2.02, Math.cos(seatAngle) * 2.02];
        const activeTurnPos: [number, number] | null =
          isPlaying && cState
            ? [
                Math.sin(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
                Math.cos(CAPSA_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
              ]
            : null;
        const lookAtYaw = computeSeatLookAtYaw(
          myPos,
          seatAngle + Math.PI,
          isTurn ? null : activeTurnPos
        );
        const seatReact = seatReactions[seatIdx];

        return (
          <group key={seatIdx} rotation={[0, CAPSA_SEAT_ROTATIONS[seatIdx], 0]}>
            <CapsaChairWithAvatar
              seatIndex={seatIdx}
              playerId={seatSummary?.playerId ?? null}
              nickname={seatSummary?.nickname ?? null}
              avatarConfig={seatSummary?.avatarConfig}
              isBot={Boolean(seatSummary?.isBot)}
              botDifficulty={seatSummary?.botDifficulty}
              botTakeover={Boolean(seatSummary?.botTakeover)}
              connected={Boolean(seatSummary?.connected)}
              isTurn={isTurn}
              hasControl={Boolean(seatState?.hasControl)}
              hasPassed={Boolean(seatState?.hasPassed)}
              handCount={handCount}
              score={seatState?.score ?? seatSummary?.score ?? 0}
              isPlaying={Boolean(isPlaying)}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={hideAvatarMesh}
              showOpponentBadge={isActiveTable}
              lookAtYaw={lookAtYaw}
              gameReaction={seatReact?.type ?? null}
              gameReactionNonce={seatReact?.nonce ?? 0}
            />

            {/* Tangan Pemain Lokal: 13 kartu besar, kipas halus, 100% terbaca di FPV & TPV */}
            {isLocalPlayer && cState && (cState.phase === 'playing' || cState.phase === 'round_end') && (
              <group
                ref={viewerHandGroupRef}
                position={[0, CAPSA_TABLE_Y + 0.25, 1.38]}
              >
                {localHand.map((card, idx) => {
                  const total = localHand.length;
                  const mid = (total - 1) / 2;
                  const offset = idx - mid;
                  const isTouchFpv = isTouchDevice && cameraMode === 'fpv';
                  // Rentang responsif: 13 kartu tersebar lebih lega di mobile FPV agar mudah dipilih jari
                  const stepX = isTouchFpv
                    ? total > 10
                      ? 0.186
                      : total > 7
                      ? 0.21
                      : 0.236
                    : total > 10
                    ? 0.168
                    : total > 7
                    ? 0.195
                    : 0.225;
                  const x = offset * stepX;
                  // Lengkungan kipas halus
                  const arcY = -Math.abs(offset) * Math.abs(offset) * 0.0024;
                  const z = idx * 0.0075 + Math.abs(offset) * 0.005;
                  const fanRotZ = -offset * 0.022;
                  // Kemiringan X ~64° agar wajah kartu menghadap langsung ke mata FPV/TPV
                  const tiltX = cameraMode === 'fpv' ? 1.06 : 0.92;

                  const isSelected = selectedCardIds.includes(card.id);
                  const isCardDragging = Boolean(
                    dragState && dragState.cardIds.includes(card.id)
                  );
                  const dragIndex = isCardDragging
                    ? dragState!.cardIds.indexOf(card.id)
                    : -1;
                  const dragCount = dragState?.cardIds.length ?? 1;

                  const dragPos: [number, number, number] | undefined =
                    isCardDragging && dragState
                      ? [
                          dragState.centerHandLocal[0] +
                            (dragIndex - (dragCount - 1) / 2) * 0.145,
                          dragState.centerHandLocal[1] + dragIndex * 0.004,
                          dragState.centerHandLocal[2] + dragIndex * 0.006,
                        ]
                      : undefined;

                  const highlightThreeDiamond = Boolean(
                    isMyTurn &&
                      cState.isFirstMoveOfRound &&
                      isThreeOfDiamonds(card)
                  );

                  return (
                    <CapsaHandCard3D
                      key={card.id}
                      card={card}
                      basePosition={[x, arcY, z]}
                      baseRotation={[tiltX, 0, fanRotZ]}
                      isSelected={isSelected}
                      isDragging={isCardDragging}
                      dragPosition={dragPos}
                      isOverDropZone={Boolean(dragState?.isOverDropZone)}
                      isHighlightHint={highlightThreeDiamond}
                      interactive={cState.phase === 'playing'}
                      touchEnlarged={isTouchFpv}
                      onPointerDown={(e) => handleCardPointerDown(card.id, e)}
                    />
                  );
                })}
              </group>
            )}

            {/* Kipas kartu tertutup (face-down) untuk 3 lawan (atau semua kursi bagi penonton) */}
            {!isLocalPlayer && isActiveTable && isPlaying && handCount > 0 && (
              <group position={[0, CAPSA_TABLE_Y + 0.11, 1.10]}>
                {Array.from({ length: handCount }, (_, idx) => {
                  const mid = (handCount - 1) / 2;
                  const offset = idx - mid;
                  const step = handCount > 9 ? 0.072 : 0.088;
                  return (
                    <OpponentCardBack3D
                      key={idx}
                      position={[
                        offset * step,
                        -Math.abs(offset) * 0.003,
                        idx * 0.004,
                      ]}
                      rotation={[1.22, 0, -offset * 0.032]}
                    />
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
