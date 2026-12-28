import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CAPSA_SEAT_LABELS_ID,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  isThreeOfDiamonds,
  sortCapsaCards,
  validateCapsaPlay,
} from '@3dgames/shared';
import type { CapsaClientState, PlayingCard, SeatIndex } from '@3dgames/shared';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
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
const AVATAR_COLORS = ['#06b6d4', '#f59e0b', '#ec4899', '#a78bfa'];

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
    <group position={[0, CAPSA_TABLE_Y + 0.012, 0]}>
      {/* Cincin halus penanda arah putaran */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 0.955, 64]} />
        <meshBasicMaterial
          color={active ? '#22d3ee' : '#1e4e4a'}
          transparent
          opacity={active ? 0.34 : 0.2}
          depthWrite={false}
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
              position={[x, 0.002, z]}
              rotation={[-Math.PI / 2, 0, -theta - Math.PI / 2]}
            >
              <coneGeometry args={[0.045, 0.11, 3]} />
              <meshBasicMaterial
                color="#38bdf8"
                transparent
                opacity={active ? 0.65 : 0.25}
                depthWrite={false}
              />
            </mesh>
          );
        })}
      </group>

      {/* Indikator aktif mengarah ke kursi yang sedang giliran */}
      {active && (
        <group ref={pointerRef}>
          <mesh position={[0, 0.004, 1.05]} rotation={[-Math.PI / 2, 0, Math.PI]}>
            <coneGeometry args={[0.075, 0.16, 3]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.92} depthWrite={false} />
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
    <group position={[0, CAPSA_TABLE_Y + 0.032, 0]}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[CAPSA_DROP_ZONE_RADIUS, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry
          args={[CAPSA_DROP_ZONE_RADIUS - 0.055, CAPSA_DROP_ZONE_RADIUS + 0.015, 48]}
        />
        <meshBasicMaterial color={color} transparent opacity={0.65} depthWrite={false} />
      </mesh>
      <Html position={[0, 0.11, 0]} center distanceFactor={6.2} zIndexRange={[16, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-xl px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider border shadow-2xl backdrop-blur-md transition ${
            !isValid
              ? 'bg-rose-950/92 border-rose-400 text-rose-200'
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
  nickname: string | null;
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
  hasControl,
  hasPassed,
  handCount,
  score,
  isPlaying,
  isLocalPlayer,
  hideAvatarMesh,
  showOverviewLabel,
  canClickToSit,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const occupied = nickname !== null;

  // ANTI-OVERLAP WAJIB: Jangan pernah merender nameplate 3D pemain lokal (sudah di HUD pojok kanan bawah).
  const shouldRenderOpponentBadge = !isLocalPlayer && (occupied || showOverviewLabel);
  const lowCardsAlert = isPlaying && handCount > 0 && handCount <= 2;

  return (
    <group position={[0, 0, 2.02]}>
      {/* Kursi */}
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
            color={
              canClickToSit && hovered
                ? '#06b6d4'
                : isTurn
                ? '#d97706'
                : '#2a1d18'
            }
            emissive={canClickToSit && hovered ? '#06b6d4' : '#000000'}
            emissiveIntensity={canClickToSit && hovered ? 0.35 : 0}
            roughness={0.58}
          />
        </mesh>
        <mesh position={[0, 0.84, 0.25]} castShadow>
          <boxGeometry args={[0.64, 0.7, 0.08]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#06b6d4' : '#1f1512'}
            roughness={0.62}
          />
        </mesh>
        {[
          [-0.26, -0.23],
          [0.26, -0.23],
          [-0.26, 0.23],
          [0.26, 0.23],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} castShadow>
            <boxGeometry args={[0.06, 0.44, 0.06]} />
            <meshStandardMaterial color="#160f0c" roughness={0.7} />
          </mesh>
        ))}

        {canClickToSit && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
            <ringGeometry args={[0.38, 0.46, 24]} />
            <meshBasicMaterial
              color={hovered ? '#22d3ee' : '#06b6d4'}
              transparent
              opacity={hovered ? 0.92 : 0.48}
            />
          </mesh>
        )}
      </group>

      {/* Avatar (disembunyikan untuk pemain lokal saat kamera FPV agar 13 kartu super jelas) */}
      {occupied && !hideAvatarMesh && (
        <group position={[0, 0.49, 0]}>
          <mesh position={[0, 0.36, 0]} castShadow>
            <capsuleGeometry args={[0.19, 0.28, 6, 12]} />
            <meshStandardMaterial
              color={isBot ? '#334155' : AVATAR_COLORS[seatIndex]}
              roughness={0.52}
            />
          </mesh>
          <mesh position={[0, 0.78, 0]} castShadow>
            <sphereGeometry args={[0.16, 16, 16]} />
            <meshStandardMaterial
              color={isBot ? '#94a3b8' : '#f3d2b3'}
              roughness={0.5}
            />
          </mesh>
          {isTurn && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -0.02]}>
              <ringGeometry args={[0.29, 0.38, 24]} />
              <meshBasicMaterial color="#fbbf24" />
            </mesh>
          )}
        </group>
      )}

      {/* Badge "PASS" melayang di atas kursi lawan yang lewat */}
      {!isLocalPlayer && occupied && isPlaying && hasPassed && (
        <Html position={[0, 1.38, -0.18]} center distanceFactor={7.2} zIndexRange={[14, 0]}>
          <div className="pointer-events-none select-none rounded-lg bg-slate-900/92 border-2 border-slate-400/80 px-2.5 py-0.5 text-[11px] font-black tracking-widest text-slate-200 shadow-xl">
            PASS
          </div>
        </Html>
      )}

      {/* Nameplate lawan + counter sisa kartu (di atas kepala agar tidak menutupi meja) */}
      {shouldRenderOpponentBadge && (
        <Html
          position={[0, occupied ? 1.72 : 1.08, occupied ? 0.24 : 0]}
          center
          distanceFactor={8.2}
          zIndexRange={[10, 0]}
        >
          <div
            onClick={() => {
              if (canClickToSit) onSitClick();
            }}
            className={`whitespace-nowrap rounded-xl px-2.5 py-1 text-[10px] font-semibold border shadow-lg backdrop-blur-sm select-none ${
              !occupied
                ? 'bg-cyan-950/88 border-cyan-400/60 text-cyan-200 cursor-pointer hover:bg-cyan-800/90'
                : isTurn
                ? 'pointer-events-none bg-amber-950/94 border-amber-400 text-amber-100'
                : 'pointer-events-none bg-[#07151b]/90 border-white/20 text-slate-100'
            }`}
          >
            {occupied ? (
              <div className="flex items-center gap-1.5">
                <span className="font-bold">{nickname}</span>
                {isBot && botDifficulty && (
                  <span className="rounded bg-white/10 px-1 text-[8px] uppercase tracking-wide text-cyan-200">
                    {CPU_DIFFICULTY_META[botDifficulty].shortLabel}
                  </span>
                )}
                {hasControl && isPlaying && (
                  <span className="rounded bg-amber-400/25 border border-amber-300/50 px-1 text-[8px] font-bold text-amber-200">
                    CTRL
                  </span>
                )}
                {(botTakeover || (!isBot && !connected)) && (
                  <span className="rounded bg-rose-500/30 px-1 text-[8px] text-rose-200">
                    AI
                  </span>
                )}
                {isPlaying && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                      lowCardsAlert
                        ? 'bg-rose-500 text-white animate-pulse'
                        : 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                    }`}
                  >
                    🃏 {handCount}
                  </span>
                )}
                <span className="font-mono text-emerald-300">{score >= 0 ? `+${score}` : score}</span>
              </div>
            ) : (
              <span>+ {CAPSA_SEAT_LABELS_ID[seatIndex]}</span>
            )}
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
  gameState,
  onSit,
  onAction,
  onDragStateChange,
}) => {
  const { camera, gl } = useThree();
  const cState = isActiveTable ? (gameState as CapsaClientState | null) : null;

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

  // Global pointermove / pointerup untuk Drag-and-Drop 3D (1–5 kartu sekaligus, tanpa double click)
  useEffect(() => {
    const dragPlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -(position[1] + CAPSA_TABLE_Y + 0.24)
    );

    const handlePointerMove = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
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

    const handlePointerUp = () => {
      const session = pointerSessionRef.current;
      if (!session) return;

      const { clickedCardId, dragCardIds, didDrag, isOverDropZone } = session;
      pointerSessionRef.current = null;
      setDragState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      if (didDrag) {
        if (isOverDropZone && isMyTurn) {
          onAction({ type: 'play', cardIds: dragCardIds });
          clearSelection();
        }
      } else {
        // 1x klik saja -> pilih / batal pilih kartu (tanpa double-click)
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
      {/* Kaki & Alas Meja */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.62, 0.82, 24]} />
        <meshStandardMaterial color="#241510" roughness={0.62} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.92, 0.98, 0.08, 32]} />
        <meshStandardMaterial color="#180e0a" roughness={0.7} />
      </mesh>

      {/* Bingkai Kayu Oktagonal / Bulat Elegan */}
      <mesh position={[0, CAPSA_TABLE_Y - 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.68, 1.74, 0.14, 8]} />
        <meshStandardMaterial color="#3c2216" roughness={0.52} metalness={0.1} />
      </mesh>

      {/* List Kuningan Emas Pinggiran Meja */}
      <mesh position={[0, CAPSA_TABLE_Y + 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.48, 1.54, 48]} />
        <meshStandardMaterial color="#d4a44a" metalness={0.68} roughness={0.32} />
      </mesh>

      {/* Permukaan Felt Capsa Banting (Teal-Emerald Kasino) */}
      <mesh position={[0, CAPSA_TABLE_Y - 0.01, 0]} receiveShadow>
        <cylinderGeometry args={[1.5, 1.5, 0.04, 48]} />
        <meshStandardMaterial color="#0b4648" roughness={0.9} />
      </mesh>

      {/* Ornamen tengah felt */}
      <mesh position={[0, CAPSA_TABLE_Y + 0.011, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
        <ringGeometry args={[0.42, 0.445, 4]} />
        <meshBasicMaterial color="#14797b" transparent opacity={0.35} depthWrite={false} />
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

      {/* Tumpukan Kartu Terbanting di Tengah Meja */}
      {isActiveTable &&
        historyToRender.map((play, histIdx) => {
          const isLatest = latestPlay?.playId === play.playId;
          const depthOffset = (historyToRender.length - 1 - histIdx) * 0.011;
          const baseY = CAPSA_TABLE_Y + 0.022 + histIdx * 0.011;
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
        <Html position={[0, CAPSA_TABLE_Y + 0.24, 0]} center distanceFactor={7.2} zIndexRange={[12, 0]}>
          <div
            className={`pointer-events-none select-none whitespace-nowrap rounded-full px-3 py-0.5 text-[11px] font-extrabold tracking-wide border shadow-xl backdrop-blur-sm ${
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
        <Html position={[0, CAPSA_TABLE_Y + 0.16, 0]} center distanceFactor={7.4} zIndexRange={[11, 0]}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-full bg-amber-950/90 border border-amber-400/70 px-3.5 py-1 text-[11px] font-bold text-amber-200 shadow-lg">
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
        <Html position={[0, CAPSA_TABLE_Y + 0.45, 0]} center distanceFactor={10} zIndexRange={[8, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#07181d]/90 border border-cyan-400/50 px-3 py-1 text-xs font-bold text-cyan-200 shadow-xl whitespace-nowrap">
            🃏 {table.name} · {table.seatedCount}/4
          </div>
        </Html>
      )}

      {/* 4 Kursi + Avatar + Kartu Tangan (13 kartu lokal & kipas face-down lawan) */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const seatSummary = table.seats[seatIdx];
        const seatState = cState?.seats[seatIdx];
        const isLocalPlayer = isActiveTable && viewerSeat === seatIdx;
        const hideAvatarMesh = isLocalPlayer && cameraMode === 'fpv';
        const isTurn = Boolean(isPlaying && cState?.currentTurn === seatIdx);
        const canClickToSit = !isActiveTable && !seatSummary?.playerId;
        const handCount = seatState?.handCount ?? 0;

        return (
          <group key={seatIdx} rotation={[0, CAPSA_SEAT_ROTATIONS[seatIdx], 0]}>
            <CapsaChairWithAvatar
              seatIndex={seatIdx}
              nickname={seatSummary?.nickname ?? null}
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
              showOverviewLabel={!isActiveTable}
              canClickToSit={canClickToSit}
              onSitClick={() => onSit(table.tableId, seatIdx)}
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
                  // Rentang responsif: 13 kartu tersebar rapi sehingga sudut kiri-atas tiap kartu terbuka jelas
                  const stepX = total > 10 ? 0.168 : total > 7 ? 0.195 : 0.225;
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
                      onPointerDown={(e) => handleCardPointerDown(card.id, e)}
                    />
                  );
                })}
              </group>
            )}

            {/* Kipas kartu tertutup (face-down) untuk 3 lawan (atau semua kursi bagi penonton) */}
            {!isLocalPlayer && isActiveTable && isPlaying && handCount > 0 && (
              <group position={[0, CAPSA_TABLE_Y + 0.13, 1.34]}>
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
