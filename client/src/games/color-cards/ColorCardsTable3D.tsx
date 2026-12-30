import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AvatarConfig,
  AvatarReactionType,
  COLOR_CARD_COLOR_LABELS_ID,
  COLOR_CARD_GLOW_HEX,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  generateRandomAvatarConfig,
  isWildCard,
} from '@3dgames/shared';
import type {
  CardColor,
  ColorCard,
  ColorCardsClientState,
  SeatIndex,
  TurnDirection,
} from '@3dgames/shared';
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
  CC_TABLE_CARD_H,
  CC_TABLE_CARD_W,
  ColorDiscardCard3D,
  ColorDrawPile3D,
  ColorHandCard3D,
  ColorOpponentFan3D,
  WildBurstParticles3D,
} from './ColorCard3D';
import {
  CC_ARROW_Y,
  CC_COLOR_RING_Y,
  CC_DISCARD_PILE_POS,
  CC_DRAW_PILE_POS,
  CC_DROP_ZONE_RADIUS,
  CC_DROP_ZONE_Y,
  CC_FELT_TOP_Y,
  CC_PILE_BASE_Y,
  CC_POINTER_Y,
  CC_SEAT_ROTATIONS,
  CC_TABLE_Y,
  CC_TRIM_Y,
} from './colorCardsLayout';
import { useColorCardsUIStore } from './useColorCardsUIStore';

const DRAG_THRESHOLD_PX = 6;

interface DragRuntimeState {
  cardId: string;
  handLocalPos: [number, number, number];
  isOverDropZone: boolean;
}

/**
 * Cincin cahaya warna aktif (Merah / Biru / Hijau / Kuning) + 4 Panah 3D arah putaran
 * (searah / berlawanan jarum jam) + penunjuk kursi aktif di permukaan meja.
 * Elevasi Y tegas bertingkat (0.852 / 0.860 / 0.866) untuk 0 Z-fighting.
 */
const ActiveColorAndDirectionRing3D: React.FC<{
  active: boolean;
  activeColor: CardColor;
  direction: TurnDirection;
  currentTurn: SeatIndex;
  reverseSeq: number;
}> = ({ active, activeColor, direction, currentTurn, reverseSeq }) => {
  const rotorRef = useRef<THREE.Group>(null);
  const pointerRef = useRef<THREE.Group>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const innerHaloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const arrowMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);

  const smoothColorRef = useRef(new THREE.Color(COLOR_CARD_GLOW_HEX[activeColor]));
  const targetColorRef = useRef(new THREE.Color(COLOR_CARD_GLOW_HEX[activeColor]));
  const reverseBoostRef = useRef(0);
  const lastReverseSeqRef = useRef(reverseSeq);

  useEffect(() => {
    targetColorRef.current.set(COLOR_CARD_GLOW_HEX[activeColor]);
  }, [activeColor]);

  if (lastReverseSeqRef.current !== reverseSeq) {
    lastReverseSeqRef.current = reverseSeq;
    reverseBoostRef.current = 1.0;
  }

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    const elapsed = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.6);

    // Transisi warna cincin mulus saat warna aktif berubah
    smoothColorRef.current.lerp(targetColorRef.current, 1 - Math.exp(-dt * 9));

    if (ringMatRef.current) {
      ringMatRef.current.color.copy(smoothColorRef.current);
      ringMatRef.current.opacity = active ? 0.68 + pulse * 0.24 : 0.24;
    }
    if (innerHaloMatRef.current) {
      innerHaloMatRef.current.color.copy(smoothColorRef.current);
      innerHaloMatRef.current.opacity = active ? 0.14 + pulse * 0.08 : 0.05;
    }
    arrowMatRefs.current.forEach((mat) => {
      if (!mat) return;
      mat.color.copy(smoothColorRef.current);
      mat.emissive.copy(smoothColorRef.current);
      mat.emissiveIntensity = active ? 0.55 + pulse * 0.35 + reverseBoostRef.current * 0.6 : 0.15;
    });

    if (reverseBoostRef.current > 0) {
      reverseBoostRef.current = Math.max(0, reverseBoostRef.current - dt * 1.4);
    }

    if (rotorRef.current && active) {
      // Rotasi negatif pada Y = searah jarum jam (0 -> 1 -> 2 -> 3) dilihat dari atas (+Y)
      const speed = 0.58 + reverseBoostRef.current * 3.4;
      rotorRef.current.rotation.y -= dt * speed * direction;
    }

    if (pointerRef.current && active) {
      const targetAngle = CC_SEAT_ROTATIONS[currentTurn];
      let diff = targetAngle - pointerRef.current.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pointerRef.current.rotation.y += diff * (1 - Math.exp(-dt * 10));
    }
  });

  // Orientasi ujung panah 3D mengikuti searah (+1) vs berlawanan (-1) jarum jam
  const arrowDirSign = direction === 1 ? 1 : -1;

  return (
    <group>
      {/* Layer 1: Cincin Cahaya Warna Aktif + Halo Lembut (Y = CC_COLOR_RING_Y = 0.852) */}
      <group position={[0, CC_COLOR_RING_Y, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.74, 0.825, 64]} />
          <meshBasicMaterial
            ref={ringMatRef}
            color={COLOR_CARD_GLOW_HEX[activeColor]}
            transparent
            opacity={0.78}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
          <circleGeometry args={[0.74, 48]} />
          <meshBasicMaterial
            ref={innerHaloMatRef}
            color={COLOR_CARD_GLOW_HEX[activeColor]}
            transparent
            opacity={0.16}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      </group>

      {/* Layer 2: 4 Panah 3D Arah Putaran Berputar (Y = CC_ARROW_Y = 0.860) */}
      <group ref={rotorRef} position={[0, CC_ARROW_Y, 0]}>
        {[0, 1, 2, 3].map((i) => {
          const theta = (i * Math.PI) / 2 + Math.PI / 4;
          const r = 0.90;
          const x = Math.sin(theta) * r;
          const z = Math.cos(theta) * r;
          // Tangensial searah jarum jam pada lingkaran (sin(theta), cos(theta))
          const tangentYaw = theta + (arrowDirSign === 1 ? -Math.PI / 2 : Math.PI / 2);

          return (
            <group key={i} position={[x, 0, z]} rotation={[0, tangentYaw, 0]}>
              {/* Batang panah 3D */}
              <mesh position={[0, 0, -0.045]} castShadow>
                <boxGeometry args={[0.036, 0.014, 0.095]} />
                <meshStandardMaterial
                  ref={(el) => {
                    arrowMatRefs.current[i * 2] = el;
                  }}
                  color={COLOR_CARD_GLOW_HEX[activeColor]}
                  emissive={COLOR_CARD_GLOW_HEX[activeColor]}
                  emissiveIntensity={0.6}
                  roughness={0.28}
                  metalness={0.25}
                />
              </mesh>
              {/* Kepala panah 3D tajam menghadap arah putaran (+Z lokal) */}
              <mesh position={[0, 0, 0.04]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <coneGeometry args={[0.056, 0.115, 3]} />
                <meshStandardMaterial
                  ref={(el) => {
                    arrowMatRefs.current[i * 2 + 1] = el;
                  }}
                  color={COLOR_CARD_GLOW_HEX[activeColor]}
                  emissive={COLOR_CARD_GLOW_HEX[activeColor]}
                  emissiveIntensity={0.7}
                  roughness={0.24}
                  metalness={0.28}
                />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Layer 3: Indikator Kursi Giliran Aktif (Y = CC_POINTER_Y = 0.866) */}
      {active && (
        <group ref={pointerRef} position={[0, CC_POINTER_Y, 0]}>
          <mesh position={[0, 0, 1.04]} rotation={[-Math.PI / 2, 0, Math.PI]}>
            <coneGeometry args={[0.072, 0.155, 3]} />
            <meshBasicMaterial
              color="#FBBF24"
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
 * Zona Drop 3D bercahaya di tengah meja saat pemain menyeret kartu dari tangan.
 */
const ColorCardsDropZone3D: React.FC<{
  active: boolean;
  isOver: boolean;
  isValid: boolean;
  isWild: boolean;
}> = ({ active, isOver, isValid, isWild }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!active) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (isOver ? 7.5 : 4.0));
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.82 + pulse * 0.18 : 0.44 + pulse * 0.2;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isOver ? 0.24 + pulse * 0.1 : 0.1 + pulse * 0.05;
    }
  });

  if (!active) return null;

  const color = !isValid ? '#FB7185' : isWild ? '#FACC15' : isOver ? '#34D399' : '#38BDF8';

  return (
    <group position={[CC_DISCARD_PILE_POS[0], CC_DROP_ZONE_Y, CC_DISCARD_PILE_POS[2]]}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[CC_DROP_ZONE_RADIUS * 0.64, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.16}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
        <ringGeometry args={[CC_DROP_ZONE_RADIUS * 0.56, CC_DROP_ZONE_RADIUS * 0.64, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.7}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      <Html className="scene-3d-html" position={[0, 0.14, 0]} center zIndexRange={[16, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-lg px-2.5 py-0.5 text-[clamp(9px,2.2vh,11px)] font-extrabold uppercase tracking-wider border shadow-xl backdrop-blur-md leading-tight ${
            !isValid
              ? 'bg-rose-950/95 border-rose-400 text-rose-200'
              : isWild && isOver
              ? 'bg-amber-400/95 border-white text-[#1E1408] scale-105'
              : isOver
              ? 'bg-emerald-500/95 border-emerald-200 text-[#042117] scale-105'
              : 'bg-sky-950/90 border-sky-400/75 text-sky-100'
          }`}
        >
          {!isValid
            ? 'Kartu Tidak Cocok'
            : isWild && isOver
            ? '🌈 Lepas & Pilih Warna!'
            : isOver
            ? '✓ Lepas untuk Mainkan'
            : 'Seret ke Discard Pile'}
        </div>
      </Html>
    </group>
  );
};

const ColorCardsChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  handCount: number;
  score: number;
  unoSafe: boolean;
  unoCatchable: boolean;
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
  handCount,
  score,
  unoSafe,
  unoCatchable,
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
    () => generateRandomAvatarConfig(`color-cards-${seatIndex}-${nickname ?? 'seat'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  const shouldRenderOpponentBadge = showOpponentBadge && !isLocalPlayer && occupied;
  const subParts = [
    isBot && botDifficulty ? CPU_DIFFICULTY_META[botDifficulty].shortLabel : null,
    botTakeover || (!isBot && !connected) ? 'AI' : null,
    isPlaying ? `🃏 ${handCount}` : null,
    score > 0 ? `${score} pts` : null,
  ].filter(Boolean);

  return (
    <group position={[0, 0, 2.02]}>
      {/* Kursi Luxury Blender (chair_luxury.glb) */}
      <Suspense fallback={null}>
        <BlenderLuxuryChair rotation={[0, Math.PI, 0]} />
      </Suspense>

      {/* Karakter Blender Modular dengan animasi Sit asli */}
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

      {/* Badge UNO! / LUPA UNO! melayang di atas lawan saat kartu tinggal 1 */}
      {!isLocalPlayer && occupied && isPlaying && handCount === 1 && (
        <Html className="scene-3d-html" position={[0, 1.38, -0.22]} center zIndexRange={[14, 0]}>
          <div
            className={`pointer-events-none select-none rounded-full px-2 py-0.5 text-[clamp(8.5px,2vh,10.5px)] font-extrabold tracking-wider border shadow-lg leading-none ${
              unoCatchable
                ? 'bg-rose-600/95 border-amber-300 text-white animate-bounce'
                : unoSafe
                ? 'bg-amber-400/95 border-white text-[#1E1408]'
                : 'bg-orange-600/90 border-amber-200 text-white animate-pulse'
            }`}
          >
            {unoCatchable ? '🚨 LUPA UNO! TANGKAP!' : unoSafe ? '🔥 UNO!' : '1 KARTU!'}
          </div>
        </Html>
      )}
    </group>
  );
};

export const ColorCardsTable3D: React.FC<ClientTable3DProps> = ({
  table,
  position,
  isActiveTable,
  viewerSeat,
  cameraMode,
  isTouchDevice,
  onDragStateChange,
  gameState,
  selectedTileId,
  onSelectTile,
  onAction,
}) => {
  const { camera, gl } = useThree();
  const cState = isActiveTable ? (gameState as ColorCardsClientState | null) : null;
  const isPlaying = cState?.phase === 'playing';
  const isMyTurn = Boolean(
    isActiveTable &&
      isPlaying &&
      viewerSeat !== null &&
      cState?.currentTurn === viewerSeat &&
      !cState?.isPaused
  );

  const setPendingWildCardId = useColorCardsUIStore((s) => s.setPendingWildCardId);

  const tableGroupRef = useRef<THREE.Group>(null);
  const viewerHandGroupRef = useRef<THREE.Group>(null);

  const [dragState, setDragState] = useState<DragRuntimeState | null>(null);
  const [burstState, setBurstState] = useState<{
    nonce: number;
    mode: 'wild4' | 'draw2' | 'uno' | 'none';
  }>({ nonce: 0, mode: 'none' });
  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Record<SeatIndex, { type: AvatarReactionType | null; nonce: number }>
  >({
    0: { type: null, nonce: 0 },
    1: { type: null, nonce: 0 },
    2: { type: null, nonce: 0 },
    3: { type: null, nonce: 0 },
  });

  const lastMoveSeqRef = useRef(0);
  const lastEffectSeqRef = useRef(0);
  const lastPhaseRef = useRef<string | undefined>(undefined);
  const lastDrawCountRef = useRef<number | null>(null);

  const viewerHand: ColorCard[] = useMemo(() => {
    if (!cState || viewerSeat === null) return [];
    return cState.seats[viewerSeat]?.hand ?? [];
  }, [cState, viewerSeat]);

  const playableSet = useMemo(
    () => new Set(cState?.playableCardIds ?? []),
    [cState?.playableCardIds]
  );

  // Ref terbaru agar window pointer listener tidak basi
  const latestStateRef = useRef(cState);
  latestStateRef.current = cState;
  const latestHandRef = useRef(viewerHand);
  latestHandRef.current = viewerHand;
  const latestPlayableRef = useRef(playableSet);
  latestPlayableRef.current = playableSet;
  const latestSelectedRef = useRef(selectedTileId);
  latestSelectedRef.current = selectedTileId;

  const pointerSessionRef = useRef<{
    pointerId: number;
    pointerType: string;
    cardId: string;
    startX: number;
    startY: number;
    didDrag: boolean;
    isOverDropZone: boolean;
  } | null>(null);

  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitWorldRef = useRef(new THREE.Vector3());
  const tableLocalRef = useRef(new THREE.Vector3());
  const clampedWorldRef = useRef(new THREE.Vector3());
  const handLocalRef = useRef(new THREE.Vector3());

  // Reset UI saat keluar meja atau ronde baru
  useEffect(() => {
    if (!isActiveTable || !isPlaying) {
      setPendingWildCardId(null);
      setDragState(null);
      onDragStateChange(false);
    }
  }, [isActiveTable, isPlaying, setPendingWildCardId, onDragStateChange]);

  // SFX + Camera Shake + Partikel + Reaksi Avatar
  useEffect(() => {
    if (!isActiveTable || !cState) return;

    const move = cState.lastMove;
    if (move && move.moveSeq !== lastMoveSeqRef.current) {
      lastMoveSeqRef.current = move.moveSeq;

      if (move.effect === 'wild4') {
        soundManager.playColorCardDrawPenalty(true);
        triggerCameraShake(0.28, 0.38);
        setBurstState((prev) => ({ nonce: prev.nonce + 1, mode: 'wild4' }));
      } else if (move.effect === 'draw2' || move.effect === 'draw2_stack') {
        soundManager.playColorCardDrawPenalty(false);
        triggerCameraShake(0.14, 0.22);
        setBurstState((prev) => ({ nonce: prev.nonce + 1, mode: 'draw2' }));
      } else if (move.effect === 'reverse') {
        soundManager.playColorCardReverse();
      } else if (move.effect === 'skip') {
        soundManager.playColorCardSkip();
      } else if (move.effect === 'wild') {
        soundManager.playColorCardWild();
      } else {
        soundManager.playColorCardFlick();
      }

      if (move.targetSeat !== undefined && (move.effect === 'wild4' || move.effect === 'draw2' || move.effect === 'draw2_stack' || move.effect === 'skip')) {
        const victim = move.targetSeat;
        setSeatReactions((prev) => ({
          ...prev,
          [victim]: { type: 'disappointed', nonce: prev[victim].nonce + 1 },
        }));
      }
    }

    if (cState.effectSeq !== lastEffectSeqRef.current) {
      lastEffectSeqRef.current = cState.effectSeq;
      if (cState.lastEffect === 'uno_called') {
        soundManager.playColorCardUno();
        setBurstState((prev) => ({ nonce: prev.nonce + 1, mode: 'uno' }));
      } else if (cState.lastEffect === 'uno_caught') {
        soundManager.playColorCardCatch();
        triggerCameraShake(0.16, 0.24);
      }
    }

    // Bunyi lembut ambil kartu ketika drawPile berkurang tanpa kartu baru di discard
    if (
      lastDrawCountRef.current !== null &&
      cState.drawPileCount < lastDrawCountRef.current &&
      cState.phase === 'playing' &&
      cState.lastEffect !== 'wild4' &&
      cState.lastEffect !== 'draw2' &&
      cState.lastEffect !== 'draw2_stack' &&
      cState.lastEffect !== 'uno_caught'
    ) {
      soundManager.playColorCardDraw();
    }
    lastDrawCountRef.current = cState.drawPileCount;

    if (cState.phase === 'round_end' && lastPhaseRef.current !== 'round_end') {
      soundManager.playWinFanfare();
      setClimaxNonce((n) => n + 1);
      const winnerSeat = cState.roundSummary?.winnerSeat;
      if (winnerSeat !== undefined) {
        setSeatReactions((prev) => ({
          ...prev,
          [winnerSeat]: { type: 'cheer', nonce: prev[winnerSeat].nonce + 1 },
        }));
      }
    }
    lastPhaseRef.current = cState.phase;
  }, [isActiveTable, cState]);

  const executeCardPlayOrPromptWild = useCallback(
    (card: ColorCard) => {
      if (isWildCard(card)) {
        setPendingWildCardId(card.id);
        onSelectTile(card.id);
      } else {
        onAction({ type: 'play', cardId: card.id });
        onSelectTile(null);
      }
    },
    [onAction, onSelectTile, setPendingWildCardId]
  );

  // Drag-and-Drop 3D dari tangan ke Discard Pile tengah meja
  useEffect(() => {
    const dragPlane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -(position[1] + CC_PILE_BASE_Y + 0.08)
    );

    const handlePointerMove = (e: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      const threshold = session.pointerType === 'touch' ? 12 : DRAG_THRESHOLD_PX;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < threshold) return;
        if (!isMyTurn) return;
        session.didDrag = true;
        onSelectTile(session.cardId);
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
      tableLocalRef.current.x = THREE.MathUtils.clamp(tableLocalRef.current.x, -1.45, 1.45);
      tableLocalRef.current.z = THREE.MathUtils.clamp(tableLocalRef.current.z, -1.38, 1.38);

      const distFromDiscard = Math.hypot(
        tableLocalRef.current.x - CC_DISCARD_PILE_POS[0],
        tableLocalRef.current.z - CC_DISCARD_PILE_POS[2]
      );
      const distFromCenter = Math.hypot(tableLocalRef.current.x, tableLocalRef.current.z);
      const isOverDropZone =
        distFromDiscard <= CC_DROP_ZONE_RADIUS || distFromCenter <= CC_DROP_ZONE_RADIUS * 0.85;
      session.isOverDropZone = isOverDropZone;

      clampedWorldRef.current.copy(tableLocalRef.current);
      tableGroup.localToWorld(clampedWorldRef.current);

      handLocalRef.current.copy(clampedWorldRef.current);
      handGroup.worldToLocal(handLocalRef.current);

      setDragState({
        cardId: session.cardId,
        handLocalPos: [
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

      const { cardId, didDrag, isOverDropZone } = session;
      pointerSessionRef.current = null;
      setDragState(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      const card = latestHandRef.current.find((c) => c.id === cardId);
      const canPlay = latestPlayableRef.current.has(cardId);

      if (didDrag) {
        if (isOverDropZone && isMyTurn && card && canPlay) {
          executeCardPlayOrPromptWild(card);
        }
      } else {
        // 1-Tap pintar:
        // Jika kartu sah & sudah terpilih (atau tap langsung), langsung mainkan / buka modal pilih 4 warna!
        if (isMyTurn && card && canPlay) {
          if (latestSelectedRef.current === cardId) {
            executeCardPlayOrPromptWild(card);
          } else {
            onSelectTile(cardId);
          }
        } else {
          onSelectTile(latestSelectedRef.current === cardId ? null : cardId);
        }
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
    onDragStateChange,
    onSelectTile,
    executeCardPlayOrPromptWild,
  ]);

  const handleCardPointerDown = (cardId: string, e: ThreeEvent<PointerEvent>) => {
    if (!cState || viewerSeat === null || cState.phase !== 'playing') return;
    if (e.button !== 0) return;

    pointerSessionRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      cardId,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      isOverDropZone: false,
    };
  };

  const getSeatSpawnPos = (seatIndex: SeatIndex): [number, number, number] => {
    const angle = CC_SEAT_ROTATIONS[seatIndex];
    const r = 1.48;
    return [Math.sin(angle) * r, CC_TABLE_Y + 0.52, Math.cos(angle) * r];
  };

  const draggedCard = useMemo(
    () => (dragState ? viewerHand.find((c) => c.id === dragState.cardId) ?? null : null),
    [dragState, viewerHand]
  );

  const viewAngle = viewerSeat !== null ? CC_SEAT_ROTATIONS[viewerSeat] : 0;
  const activeColor: CardColor = cState?.activeColor ?? 'red';
  const direction: TurnDirection = cState?.direction ?? 1;
  const discardCards = cState?.discardPreview ?? [];

  return (
    <group ref={tableGroupRef} position={position}>
      {/* Meja Card Club 3D Blender (Draco GLB) */}
      <Suspense fallback={null}>
        <BlenderGameTable url={BLENDER_MODELS.tableCapsa} />
      </Suspense>

      {/* Permukaan Felt Kartu Warna Midnight-Teal (Y top tegas di CC_FELT_TOP_Y = 0.842) */}
      <mesh position={[0, CC_TABLE_Y + 0.006, 0]} receiveShadow>
        <boxGeometry args={[2.5, 0.012, 2.5]} />
        <meshStandardMaterial color="#103945" roughness={0.86} />
      </mesh>

      {/* Bingkai Lis Kuningan Emas Persegi (Y = CC_TRIM_Y = 0.846) */}
      <group position={[0, CC_TRIM_Y, 0]}>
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

      {/* Cincin Cahaya Warna Aktif + Panah 3D Arah Putaran + Penunjuk Giliran */}
      <ActiveColorAndDirectionRing3D
        active={Boolean(isPlaying && cState)}
        activeColor={activeColor}
        direction={direction}
        currentTurn={cState?.currentTurn ?? 0}
        reverseSeq={cState?.reverseSeq ?? 0}
      />

      {/* Zona Drop Bercahaya saat menyeret kartu dari tangan ke Discard Pile */}
      <ColorCardsDropZone3D
        active={Boolean(dragState && isMyTurn)}
        isOver={Boolean(dragState?.isOverDropZone)}
        isValid={Boolean(dragState && playableSet.has(dragState.cardId))}
        isWild={Boolean(draggedCard && isWildCard(draggedCard))}
      />

      {/* Tumpukan Draw Pile 3D Interaktif */}
      {isActiveTable && cState && cState.phase !== 'waiting' && (
        <ColorDrawPile3D
          position={CC_DRAW_PILE_POS}
          count={cState.drawPileCount}
          canDraw={Boolean(isMyTurn && cState.canDraw)}
          pendingDrawStack={cState.pendingDrawStack}
          rotationY={viewAngle}
          onDraw={() => {
            if (!isMyTurn || !cState.canDraw) return;
            onAction({ type: 'draw' });
          }}
        />
      )}

      {/* Tumpukan Discard Pile 3D (sampai 8 kartu teratas bertumpuk rapi tanpa Z-fighting) */}
      {isActiveTable &&
        discardCards.map((card, idx) => {
          const isLatest = idx === discardCards.length - 1;
          const hash = card.id.charCodeAt(0) + card.id.charCodeAt(card.id.length - 1) * 7 + idx * 13;
          const scatterAngle = isLatest ? viewAngle : viewAngle + (((hash % 9) - 4) * 0.065);
          const jitterX = isLatest ? 0 : (((hash % 5) - 2) * 0.012);
          const jitterZ = isLatest ? 0 : ((((hash >> 2) % 5) - 2) * 0.012);
          const wy = CC_PILE_BASE_Y + idx * 0.0045;
          const spawnPos =
            isLatest && cState?.lastMove
              ? getSeatSpawnPos(cState.lastMove.seatIndex)
              : [CC_DISCARD_PILE_POS[0] + jitterX, wy + 0.14, CC_DISCARD_PILE_POS[2] + jitterZ] as [
                  number,
                  number,
                  number,
                ];
          const isHeavyImpact = Boolean(
            isLatest &&
              cState?.lastMove &&
              (cState.lastMove.effect === 'wild4' ||
                cState.lastMove.effect === 'draw2' ||
                cState.lastMove.effect === 'draw2_stack' ||
                cState.lastMove.effect === 'reverse')
          );

          return (
            <ColorDiscardCard3D
              key={`${card.id}-${idx}-${isLatest ? cState?.lastMove?.moveSeq ?? 0 : 0}`}
              card={card}
              spawnPosition={spawnPos}
              targetPosition={[
                CC_DISCARD_PILE_POS[0] + jitterX,
                wy,
                CC_DISCARD_PILE_POS[2] + jitterZ,
              ]}
              targetRotationY={scatterAngle}
              isLatest={isLatest}
              isHeavyImpact={isHeavyImpact}
            />
          );
        })}

      {/* Indikator Warna Aktif & Stack +2 di atas Discard Pile */}
      {isActiveTable && isPlaying && cState && !dragState && (
        <Html
          className="scene-3d-html"
          position={[CC_DISCARD_PILE_POS[0], CC_PILE_BASE_Y + 0.24, CC_DISCARD_PILE_POS[2]]}
          center
          zIndexRange={[12, 0]}
        >
          <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
            {cState.pendingDrawStack > 0 && (
              <div className="rounded-full bg-rose-600/95 border border-amber-300 px-2 py-0.5 text-[clamp(9px,2.1vh,11px)] font-black text-white shadow-lg animate-bounce whitespace-nowrap">
                ⚡ STACK +{cState.pendingDrawStack}!
              </div>
            )}
            <div
              className="rounded-full px-2.5 py-0.5 text-[clamp(8.5px,2vh,10.5px)] font-extrabold border shadow-md backdrop-blur-sm whitespace-nowrap leading-tight"
              style={{
                backgroundColor: 'rgba(11, 18, 28, 0.88)',
                borderColor: COLOR_CARD_GLOW_HEX[activeColor],
                color: '#FFFFFF',
              }}
            >
              <span
                className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                style={{ backgroundColor: COLOR_CARD_GLOW_HEX[activeColor] }}
              />
              {COLOR_CARD_COLOR_LABELS_ID[activeColor]} ·{' '}
              {direction === 1 ? '↻ CW' : '↺ CCW'}
            </div>
          </div>
        </Html>
      )}

      {/* Partikel Ledakan Wild +4 / Stack +2 / UNO! */}
      <WildBurstParticles3D
        burstNonce={burstState.nonce}
        mode={burstState.mode}
        activeColor={activeColor}
        position={[CC_DISCARD_PILE_POS[0], CC_PILE_BASE_Y + 0.14, CC_DISCARD_PILE_POS[2]]}
      />

      {/* Dekorasi Preview Tumpukan Kartu di Hall Overview saat meja belum aktif */}
      {!isActiveTable && (
        <group position={[0, CC_PILE_BASE_Y, 0]}>
          <mesh position={[-0.22, 0.04, 0]} castShadow>
            <boxGeometry args={[CC_TABLE_CARD_W, 0.08, CC_TABLE_CARD_H]} />
            <meshStandardMaterial color="#1E293B" roughness={0.4} />
          </mesh>
          <mesh position={[0.2, 0.015, 0]} rotation={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[CC_TABLE_CARD_W, 0.012, CC_TABLE_CARD_H]} />
            <meshStandardMaterial color="#E53935" roughness={0.3} />
          </mesh>
          <Html className="scene-3d-html" position={[0, 0.68, 0]} center zIndexRange={[8, 0]}>
            <div className="pointer-events-none select-none rounded-xl bg-[#FFFDF9]/95 border border-[#D4AF37]/80 px-2.5 py-1 font-display text-[clamp(9.5px,2.3vh,12.5px)] font-extrabold text-[#7A1E24] shadow-lg whitespace-nowrap leading-tight">
              🎨 {table.name} · {table.seatedCount}/{table.maxSeats}
            </div>
          </Html>
        </group>
      )}

      {/* Sorotan Giliran Aktif & Partikel Emas Kemenangan */}
      {isActiveTable && isPlaying && cState && (
        <TurnSpotlight3D
          targetPosition={[
            Math.sin(CC_SEAT_ROTATIONS[cState.currentTurn]) * 1.05,
            CC_TABLE_Y,
            Math.cos(CC_SEAT_ROTATIONS[cState.currentTurn]) * 1.05,
          ]}
          edgePosition={[
            Math.sin(CC_SEAT_ROTATIONS[cState.currentTurn]) * 1.36,
            CC_TABLE_Y + 0.048,
            Math.cos(CC_SEAT_ROTATIONS[cState.currentTurn]) * 1.36,
          ]}
          edgeYaw={CC_SEAT_ROTATIONS[cState.currentTurn]}
          chairPosition={[
            Math.sin(CC_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
            0,
            Math.cos(CC_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
          ]}
          tableY={CC_TABLE_Y + 0.014}
          ringRadius={0.38}
          stripLength={0.9}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, CC_PILE_BASE_Y + 0.16, 0]} />

      {/* 4 Kursi Luxury + Avatar Blender Sit + Kipas Kartu Tangan */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const seatSummary = table.seats[seatIdx];
        const seatState = cState?.seats[seatIdx];
        const isLocalPlayer = isActiveTable && viewerSeat === seatIdx;
        const hideAvatarMesh = isLocalPlayer && cameraMode === 'fpv';
        const isTurn = Boolean(isPlaying && cState?.currentTurn === seatIdx);
        const handCount = seatState?.handCount ?? 0;

        const seatAngle = CC_SEAT_ROTATIONS[seatIdx];
        const myPos: [number, number] = [Math.sin(seatAngle) * 2.02, Math.cos(seatAngle) * 2.02];
        const activeTurnPos: [number, number] | null =
          isPlaying && cState
            ? [
                Math.sin(CC_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
                Math.cos(CC_SEAT_ROTATIONS[cState.currentTurn]) * 2.02,
              ]
            : null;
        const lookAtYaw = computeSeatLookAtYaw(
          myPos,
          seatAngle + Math.PI,
          isTurn ? null : activeTurnPos
        );
        const seatReact = seatReactions[seatIdx];

        return (
          <group key={seatIdx} rotation={[0, CC_SEAT_ROTATIONS[seatIdx], 0]}>
            <ColorCardsChairWithAvatar
              seatIndex={seatIdx}
              playerId={seatSummary.playerId}
              nickname={seatSummary.nickname}
              avatarConfig={seatSummary.avatarConfig}
              isBot={seatSummary.isBot}
              botDifficulty={seatSummary.botDifficulty}
              botTakeover={seatSummary.botTakeover}
              connected={seatSummary.connected}
              isTurn={isTurn}
              handCount={handCount}
              score={seatState?.score ?? seatSummary.score}
              unoSafe={Boolean(seatState?.unoSafe)}
              unoCatchable={Boolean(seatState?.unoCatchable)}
              isPlaying={Boolean(isPlaying)}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={hideAvatarMesh}
              showOpponentBadge={isActiveTable}
              lookAtYaw={lookAtYaw}
              gameReaction={seatReact.type}
              gameReactionNonce={seatReact.nonce}
            />

            {/* Kipas kartu lawan (face-down) */}
            {!isLocalPlayer && isActiveTable && isPlaying && handCount > 0 && (
              <ColorOpponentFan3D count={handCount} isUno={handCount === 1} />
            )}

            {/* Tangan 3D Pemain Lokal (mendukung Drag-and-Drop 3D & 1-Tap) */}
            {isLocalPlayer && isActiveTable && viewerHand.length > 0 && (
              <group
                ref={viewerHandGroupRef}
                position={[0, CC_TABLE_Y + 0.34, cameraMode === 'fpv' ? 1.24 : 1.38]}
              >
                {viewerHand.map((card, idx) => {
                  const total = viewerHand.length;
                  const maxSpan = cameraMode === 'fpv' ? (isTouchDevice ? 1.72 : 1.88) : 1.68;
                  const step = total > 1 ? Math.min(0.205, maxSpan / (total - 1)) : 0;
                  const offset = idx - (total - 1) / 2;
                  const x = offset * step;
                  const arcY = -Math.pow(offset / Math.max(1, total / 2), 2) * 0.048;
                  // Selisih Z & Y tegas agar tiap kartu dalam kipas tidak saling tembus
                  const z = idx * 0.0085 + Math.abs(offset) * 0.009;
                  const rotX = cameraMode === 'fpv' ? 1.06 : 0.96;
                  const rotZ = -offset * (total > 10 ? 0.032 : 0.044);

                  const isPlayable = isMyTurn && playableSet.has(card.id);
                  const isSelected = selectedTileId === card.id;
                  const isDrawnHighlight = cState?.drawnPlayableCardId === card.id;
                  const isDragging = dragState?.cardId === card.id;

                  return (
                    <ColorHandCard3D
                      key={card.id}
                      card={card}
                      basePosition={[x, arcY, z]}
                      baseRotation={[rotX, 0, rotZ]}
                      isPlayable={isPlayable}
                      isSelected={isSelected}
                      isDrawnHighlight={isDrawnHighlight}
                      isDragging={isDragging}
                      dragPosition={isDragging ? dragState?.handLocalPos : undefined}
                      isOverDropZone={isDragging ? dragState?.isOverDropZone : false}
                      interactive={Boolean(isPlaying && isMyTurn)}
                      touchEnlarged={Boolean(isTouchDevice && cameraMode === 'fpv')}
                      onPointerDown={(e) => handleCardPointerDown(card.id, e)}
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
