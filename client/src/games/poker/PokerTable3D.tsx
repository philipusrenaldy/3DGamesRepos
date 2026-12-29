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
  POKER_CHIP_DENOMINATIONS,
  POKER_SEAT_LABELS_ID,
  PokerChipDenomination,
  PokerClientState,
  PokerSeatActionTag,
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
  FlyingArcItem,
  TableFlyingArcs3D,
  TurnSpotlight3D,
} from '../../core/scene/TableJuiceEffects';
import { usePlatformStore } from '../../core/usePlatformStore';
import { PokerCard3D } from './PokerCard3D';
import {
  DealerButton3D,
  DraggablePokerChipPile3D,
  POKER_CHIP_HEIGHT,
  PokerChipStack3D,
  SinglePokerChip3D,
} from './PokerChip3D';
import {
  getPokerSeatChairXZ,
  POKER_CARD_Y,
  POKER_CHIP_Y,
  POKER_COMMUNITY_SLOT_XS,
  POKER_COMMUNITY_Z,
  POKER_DEALER_BTN_Y,
  POKER_DROP_ZONE_RADIUS,
  POKER_DROP_ZONE_Y,
  POKER_FELT_RX,
  POKER_FELT_RZ,
  POKER_FELT_Y,
  POKER_MARKINGS_Y,
  POKER_OUTER_RX,
  POKER_OUTER_RZ,
  POKER_POT_POS,
  POKER_SEAT_ANGLES,
  pokerEllipsePoint,
} from './pokerLayout';

const DRAG_THRESHOLD_PX = 6;

const ACTION_BADGE_MAP: Record<
  Exclude<PokerSeatActionTag, 'none'>,
  { label: string; className: string }
> = {
  sb: { label: 'SB', className: 'bg-sky-500/90 text-white border-sky-200' },
  bb: { label: 'BB', className: 'bg-indigo-500/90 text-white border-indigo-200' },
  fold: { label: 'FOLD', className: 'bg-zinc-700/90 text-zinc-200 border-zinc-400' },
  check: { label: 'CHECK', className: 'bg-teal-600/90 text-white border-teal-200' },
  call: { label: 'CALL', className: 'bg-emerald-600/90 text-white border-emerald-200' },
  raise: { label: 'RAISE', className: 'bg-amber-500/95 text-slate-950 border-amber-200' },
  all_in: { label: 'ALL-IN!', className: 'bg-rose-600/95 text-white border-rose-200' },
};

/**
 * Tekstur felt oval Poker prosedural (hijau zamrud gelap atau biru safir gelap)
 * lengkap dengan bingkai emas, teks Texas Hold'em, dan 5 slot kartu komunitas.
 */
function createPokerFeltTexture(isNavyFelt: boolean): THREE.CanvasTexture {
  const W = 1024;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const cx = W / 2;
  const cy = H / 2;
  const rx = W * 0.485;
  const ry = H * 0.475;

  ctx.clearRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Gradasi felt kasino VIP
  const grad = ctx.createRadialGradient(cx, cy - 20, 40, cx, cy, rx * 1.08);
  if (isNavyFelt) {
    grad.addColorStop(0, '#1c4d82');
    grad.addColorStop(0.55, '#12355c');
    grad.addColorStop(1, '#091d36');
  } else {
    grad.addColorStop(0, '#146b4c');
    grad.addColorStop(0.55, '#0c4b35');
    grad.addColorStop(1, '#062c1f');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Garis bingkai elips emas luar & dalam
  ctx.strokeStyle = 'rgba(232, 196, 108, 0.72)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.91, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 196, 108, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.87, ry * 0.83, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Teks judul elegan di atas 5 slot kartu komunitas
  ctx.fillStyle = 'rgba(244, 214, 134, 0.82)';
  ctx.font = '800 22px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("NO-LIMIT TEXAS HOLD'EM", cx, cy - 135);

  ctx.fillStyle = 'rgba(245, 240, 224, 0.68)';
  ctx.font = '700 15px "Trebuchet MS", system-ui, sans-serif';
  ctx.fillText('BLINDS $1 / $2 · VIP CASINO', cx, cy - 106);

  // 5 Slot bingkai kartu komunitas (Flop 3, Turn 1, River 1)
  const worldToCanvas = (wx: number, wz: number): [number, number] => {
    const u = (wx + POKER_FELT_RX) / (POKER_FELT_RX * 2);
    const v = (wz + POKER_FELT_RZ) / (POKER_FELT_RZ * 2);
    return [u * W, v * H];
  };

  const cardWpx = (0.24 / (POKER_FELT_RX * 2)) * W;
  const cardHpx = (0.33 / (POKER_FELT_RZ * 2)) * H;

  for (const sx of POKER_COMMUNITY_SLOT_XS) {
    const [px, py] = worldToCanvas(sx, POKER_COMMUNITY_Z);
    const x0 = px - cardWpx / 2;
    const y0 = py - cardHpx / 2;
    const r = 8;

    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.arcTo(x0 + cardWpx, y0, x0 + cardWpx, y0 + cardHpx, r);
    ctx.arcTo(x0 + cardWpx, y0 + cardHpx, x0, y0 + cardHpx, r);
    ctx.arcTo(x0, y0 + cardHpx, x0, y0, r);
    ctx.arcTo(x0, y0, x0 + cardWpx, y0, r);
    ctx.closePath();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(234, 197, 106, 0.62)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Lingkaran area Pot di bawah kartu komunitas
  const [potX, potY] = worldToCanvas(POKER_POT_POS[0], POKER_POT_POS[2]);
  const potR = (0.26 / (POKER_FELT_RX * 2)) * W;
  ctx.beginPath();
  ctx.arc(potX, potY, potR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(234, 197, 106, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(245, 224, 160, 0.52)';
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  ctx.fillText('POT', potX, potY);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cincin drop-zone bercahaya di tengah meja saat pemain menyeret chip untuk Call/Raise.
 */
const PotDropZoneHighlight: React.FC<{
  isTurn: boolean;
  isDragging: boolean;
  isDropHover: boolean;
}> = ({ isTurn, isDragging, isDropHover }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (!isTurn) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (isDropHover ? 8 : 4));
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.85 + pulse * 0.15 : isDragging ? 0.55 + pulse * 0.25 : 0.25 + pulse * 0.15;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.34 : isDragging ? 0.16 : 0.05;
    }
  });

  if (!isTurn) return null;

  return (
    <group position={[POKER_POT_POS[0], POKER_DROP_ZONE_Y, POKER_POT_POS[2]]}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[POKER_DROP_ZONE_RADIUS * 0.92, 36]} />
        <meshBasicMaterial
          color={isDropHover ? '#34d399' : '#fbbf24'}
          transparent
          opacity={0.12}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[POKER_DROP_ZONE_RADIUS * 0.86, POKER_DROP_ZONE_RADIUS, 40]} />
        <meshBasicMaterial
          color={isDropHover ? '#34d399' : '#fbbf24'}
          transparent
          opacity={0.5}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
    </group>
  );
};

/**
 * Kursi kasino VIP + Kenney Low-Poly Mini Avatar untuk 1 kursi di meja Poker.
 */
const PokerChairAndAvatar: React.FC<{
  seatIndex: SeatIndex;
  playerId: string | null;
  occupied: boolean;
  nickname: string | null;
  avatarConfig?: AvatarConfig;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  isViewer: boolean;
  isTurn: boolean;
  isActiveTable: boolean;
  hideAvatarMesh: boolean;
  chips: number;
  folded: boolean;
  isDealer: boolean;
  isWinner: boolean;
  lastAction: PokerSeatActionTag;
  lastActionAmount: number;
  handLabel?: string | null;
  lookAtYaw: number;
  gameReaction: AvatarReactionType | null;
  gameReactionNonce: number;
  onSitClick: () => void;
}> = ({
  seatIndex,
  playerId,
  occupied,
  nickname,
  avatarConfig,
  isBot,
  botDifficulty,
  isViewer,
  isTurn,
  isActiveTable,
  hideAvatarMesh,
  chips,
  folded,
  isDealer,
  isWinner,
  lastAction,
  lastActionAmount,
  handLabel,
  lookAtYaw,
  gameReaction,
  gameReactionNonce,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const emote = usePlatformStore((s) => (playerId ? s.activeEmotes[playerId] ?? null : null));
  const [cx, cz] = getPokerSeatChairXZ(seatIndex);
  const angle = POKER_SEAT_ANGLES[seatIndex];

  const fallbackAvatar = useMemo(
    () => generateRandomAvatarConfig(`poker-seat-${seatIndex}-${nickname ?? 'empty'}`),
    [seatIndex, nickname]
  );

  const effectiveReaction = emote?.reaction ?? gameReaction;
  const effectiveReactionNonce = emote ? emote.timestamp : gameReactionNonce;

  const actionBadge = lastAction !== 'none' ? ACTION_BADGE_MAP[lastAction] : null;
  const subtext = occupied
    ? `$${chips}${isBot && botDifficulty ? ` · ${CPU_DIFFICULTY_META[botDifficulty].shortLabel}` : ''}`
    : undefined;

  return (
    <group position={[cx, 0, cz]} rotation={[0, angle, 0]}>
      {/* Kursi Kasino Mewah (kayu mahoni + jok beludru merah tua/hitam + ring emas) */}
      <group
        onClick={(e) => {
          if (occupied) return;
          e.stopPropagation();
          onSitClick();
        }}
        onPointerOver={(e) => {
          if (occupied) return;
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        {/* Alas kaki logam emas */}
        <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.25, 0.28, 0.07, 16]} />
          <meshStandardMaterial color="#b48c2c" metalness={0.65} roughness={0.32} />
        </mesh>
        {/* Tiang kursi */}
        <mesh position={[0, 0.26, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 0.4, 12]} />
          <meshStandardMaterial color="#27272a" metalness={0.5} roughness={0.4} />
        </mesh>
        {/* Bantalan duduk */}
        <mesh position={[0, 0.47, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.29, 0.27, 0.1, 18]} />
          <meshStandardMaterial
            color={isTurn ? '#0f766e' : isWinner ? '#b45309' : hovered ? '#991b1b' : '#4a121b'}
            roughness={0.7}
          />
        </mesh>
        {/* Sandaran melengkung di belakang (+Z adalah luar meja) */}
        <mesh position={[0, 0.74, 0.24]} castShadow>
          <boxGeometry args={[0.46, 0.44, 0.08]} />
          <meshStandardMaterial color="#3c2212" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.74, 0.2]} castShadow>
          <boxGeometry args={[0.4, 0.36, 0.04]} />
          <meshStandardMaterial color="#5c1622" roughness={0.72} />
        </mesh>

        {/* Sorot cincin giliran di lantai sekitar kursi */}
        {(isTurn || isWinner) && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
            <ringGeometry args={[0.36, 0.46, 32]} />
            <meshBasicMaterial
              color={isWinner ? '#facc15' : '#34d399'}
              transparent
              opacity={0.85}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-3}
            />
          </mesh>
        )}
      </group>

      {/* Avatar 3D Modular Quaternius duduk menghadap meja (-Z) */}
      {occupied && !hideAvatarMesh && (
        <group
          position={[0, 0.52, 0.02]}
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
                {occupied && isActiveTable && (
                  <FloatingNameTag
                    name={`${nickname ?? POKER_SEAT_LABELS_ID[seatIndex]}${isDealer ? ' [D]' : ''}`}
                    role={isViewer ? 'self' : isBot ? 'bot' : 'player'}
                    playerId={playerId ?? undefined}
                    subtext={subtext}
                    position={[0, headTopY + 0.18, 0]}
                    hovered={hovered || isTurn || isWinner}
                    isTurn={isTurn}
                    distanceFactor={8.8}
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

      {occupied && hideAvatarMesh && emote && (
        <SpeechBubble3D
          key={emote.id}
          text={emote.bubbleText}
          kind={emote.kind}
          position={[0, 1.48, -0.5]}
          distanceFactor={7.6}
        />
      )}

      {/* Badge aksi ringkas di depan kursi saat bermain */}
      {occupied && isActiveTable && !isViewer && (actionBadge || isWinner || handLabel) && (
        <Html className="scene-3d-html" position={[0, 1.24, -0.35]} center zIndexRange={[8, 0]}>
          <div className="pointer-events-none flex flex-col items-center gap-0.5 select-none">
            {isWinner && (
              <span className="rounded-full bg-amber-400 border border-amber-200 px-1.5 py-0.5 text-[clamp(8.5px,2vh,10px)] font-black text-slate-950 shadow-lg whitespace-nowrap leading-none">
                MENANG!
              </span>
            )}
            {actionBadge && !isWinner && (
              <span
                className={`rounded-full border px-1.5 py-0.5 text-[clamp(8.5px,2vh,10px)] font-extrabold shadow whitespace-nowrap leading-none ${actionBadge.className} ${
                  folded ? 'opacity-70' : ''
                }`}
              >
                {actionBadge.label}
                {lastActionAmount > 0 && lastAction !== 'fold' && lastAction !== 'check'
                  ? ` $${lastActionAmount}`
                  : ''}
              </span>
            )}
            {handLabel && !folded && (
              <span className="rounded-md bg-black/80 border border-amber-400/50 px-1.5 py-0.5 text-[clamp(8px,1.8vh,9.5px)] font-bold text-amber-200 whitespace-nowrap leading-none">
                {handLabel}
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};

export const PokerTable3D: React.FC<ClientTable3DProps> = ({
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
  const [flyingArcs, setFlyingArcs] = useState<FlyingArcItem[]>([]);
  const [climaxNonce, setClimaxNonce] = useState(0);
  const [seatReactions, setSeatReactions] = useState<
    Partial<Record<SeatIndex, { type: AvatarReactionType; nonce: number }>>
  >({});

  const prevCommunityCountRef = useRef(0);
  const prevSeatBetsRef = useRef<Record<number, number>>({});
  const prevFoldedRef = useRef<Record<number, boolean>>({});
  const prevTurnSeatRef = useRef<SeatIndex | null>(null);
  const prevStreetRef = useRef<string | null>(null);

  const pState = isActiveTable ? (gameState as PokerClientState | null) : null;

  useEffect(() => {
    if (!isActiveTable || !pState) return;

    // 1. Community card flip SFX
    if (pState.communityCards.length > prevCommunityCountRef.current) {
      soundManager.playCardFlip();
    }
    prevCommunityCountRef.current = pState.communityCards.length;

    // 2. Chip clink + parabolic arc to pot + Fold head-shake reaction
    const now = Date.now();
    for (const s of pState.seats) {
      const prevBet = prevSeatBetsRef.current[s.seatIndex] ?? 0;
      if (s.totalRoundBet > prevBet) {
        soundManager.playChipClink(s.allIn ? 4 : 2);
        const [sx, sz] = pokerEllipsePoint(
          s.seatIndex,
          POKER_FELT_RX * 0.8,
          POKER_FELT_RZ * 0.8
        );
        const [bx, bz] = pokerEllipsePoint(
          s.seatIndex,
          POKER_FELT_RX * 0.45,
          POKER_FELT_RZ * 0.45
        );
        setFlyingArcs((prev) => [
          ...prev.slice(-6),
          {
            id: `pk-chip-${s.seatIndex}-${now}-${Math.random()}`,
            kind: 'chip',
            from: [sx, POKER_CHIP_Y + 0.06, sz],
            to: [bx, POKER_CHIP_Y + 0.05, bz],
            arcHeight: 0.3,
            durationSec: 0.34,
            color: s.allIn ? '#DC2626' : '#EAB308',
          },
        ]);
      }
      prevSeatBetsRef.current[s.seatIndex] = s.totalRoundBet;

      if (s.folded && !prevFoldedRef.current[s.seatIndex]) {
        if (s.seatIndex === viewerSeat) {
          soundManager.playLossSoft();
        }
        setSeatReactions((prev) => ({
          ...prev,
          [s.seatIndex]: { type: 'shake', nonce: now },
        }));
      }
      prevFoldedRef.current[s.seatIndex] = s.folded;
    }

    // 3. Turn chime for local player
    if (
      pState.phase === 'playing' &&
      pState.activeTurnSeat !== prevTurnSeatRef.current &&
      viewerSeat !== null &&
      pState.activeTurnSeat === viewerSeat
    ) {
      soundManager.playTurnChime();
    }
    prevTurnSeatRef.current = pState.phase === 'playing' ? pState.activeTurnSeat : null;

    // 4. All-In Win / Showdown Win climax burst + subtle camera shake + celebration
    if (pState.street === 'round_end' && prevStreetRef.current !== 'round_end') {
      const winners = pState.seats.filter((s) => s.isWinner);
      const hadAllIn = pState.seats.some((s) => s.allIn);
      if (winners.length > 0) {
        const nextReacts: Partial<
          Record<SeatIndex, { type: AvatarReactionType; nonce: number }>
        > = {};
        for (const w of winners) {
          nextReacts[w.seatIndex] = { type: 'celebrate', nonce: now };
        }
        setSeatReactions((prev) => ({ ...prev, ...nextReacts }));

        if (hadAllIn || pState.potTotal >= 20) {
          soundManager.playClimaxBurst();
          triggerCameraShake(0.095, 0.52);
          setClimaxNonce((n) => n + 1);
        } else {
          soundManager.playWinFanfare();
        }
      }
    }
    prevStreetRef.current = pState.street;
  }, [isActiveTable, pState, viewerSeat]);

  const removeFlyingArc = useCallback((id: string) => {
    setFlyingArcs((prev) => prev.filter((item) => item.id !== id));
  }, []);
  const { camera, gl } = useThree();
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const bankruptPlayerStoodUp = usePlatformStore((s) => s.bankruptPlayerStoodUp);

  const state = (isActiveTable ? gameState : null) as PokerClientState | null;
  const isNavyFelt = table.tableId.endsWith('-2');

  const feltTexture = useMemo(() => createPokerFeltTexture(isNavyFelt), [isNavyFelt]);
  useEffect(() => {
    return () => feltTexture.dispose();
  }, [feltTexture]);

  // Geometri Padded Rail Oval (cincin elips berlubang di tengah)
  const railGeometry = useMemo(() => {
    const outer = new THREE.Shape();
    outer.absellipse(0, 0, POKER_OUTER_RX, POKER_OUTER_RZ, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, POKER_FELT_RX - 0.02, POKER_FELT_RZ - 0.02, 0, Math.PI * 2, true, 0);
    outer.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.075,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.03,
      bevelThickness: 0.025,
      curveSegments: 48,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const goldTrimGeometry = useMemo(() => {
    const outer = new THREE.Shape();
    outer.absellipse(0, 0, POKER_FELT_RX + 0.055, POKER_FELT_RZ + 0.055, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, POKER_FELT_RX - 0.005, POKER_FELT_RZ - 0.005, 0, Math.PI * 2, true, 0);
    outer.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.025,
      bevelEnabled: false,
      curveSegments: 48,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      railGeometry.dispose();
      goldTrimGeometry.dispose();
    };
  }, [railGeometry, goldTrimGeometry]);

  const localSeat = viewerSeat !== null && state ? state.seats[viewerSeat] ?? null : null;
  const avail = state?.availableActions;
  const isLocalTurn = Boolean(
    isActiveTable &&
      viewerSeat !== null &&
      state &&
      state.phase === 'playing' &&
      !state.isPaused &&
      state.activeTurnSeat === viewerSeat &&
      !bankruptCutscene
  );

  // Drag-and-drop chip 3D ke tengah meja untuk Call / Raise
  const [draggingChip, setDraggingChip] = useState<{
    value: PokerChipDenomination;
    worldPos: [number, number, number];
    isOverDrop: boolean;
  } | null>(null);

  const dragStartPxRef = useRef<{ x: number; y: number } | null>(null);
  const draggingValRef = useRef<PokerChipDenomination | null>(null);
  const hasMovedRef = useRef(false);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const dragPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(position[1] + POKER_CHIP_Y + 0.06)),
    [position]
  );

  const executeChipDropAction = useCallback(
    (chipValue: PokerChipDenomination) => {
      if (!state || !avail || !localSeat || !isLocalTurn) return;

      // Jika menghadapi taruhan & chip <= callAmount -> langsung Call
      if (avail.canCall && chipValue <= avail.callAmount) {
        onAction({ type: 'call' });
        return;
      }

      // Jika bisa Raise/Bet -> hitung target bet = currentBet + chipValue (di-clamp ke minRaiseTo..maxRaiseTo)
      if (avail.canRaise) {
        const desired = state.currentBet + chipValue;
        const clamped = Math.max(avail.minRaiseTo, Math.min(avail.maxRaiseTo, desired));
        if (clamped >= avail.maxRaiseTo && avail.canAllIn) {
          onAction({ type: 'all_in' });
        } else {
          onAction({ type: 'raise', amount: clamped });
        }
        return;
      }

      if (avail.canCall) {
        onAction({ type: 'call' });
      } else if (avail.canAllIn) {
        onAction({ type: 'all_in' });
      }
    },
    [state, avail, localSeat, isLocalTurn, onAction]
  );

  const projectPointerToTableLocal = useCallback(
    (clientX: number, clientY: number): [number, number, number] | null => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(dragPlane, hit)) return null;
      return [hit.x - position[0], POKER_CHIP_Y + 0.08, hit.z - position[2]];
    },
    [gl.domElement, raycaster, camera, dragPlane, position]
  );

  const handleChipPointerDown = useCallback(
    (e: ThreeEvent<PointerEvent>, value: PokerChipDenomination) => {
      if (!isLocalTurn) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      dragStartPxRef.current = { x: e.clientX, y: e.clientY };
      draggingValRef.current = value;
      hasMovedRef.current = false;
      onDragStateChange(true);

      const localPos = projectPointerToTableLocal(e.clientX, e.clientY) ?? [
        POKER_POT_POS[0],
        POKER_CHIP_Y + 0.08,
        POKER_POT_POS[2],
      ];
      setDraggingChip({ value, worldPos: localPos, isOverDrop: false });
    },
    [isLocalTurn, onDragStateChange, projectPointerToTableLocal]
  );

  useEffect(() => {
    if (!draggingChip) return;

    const handleMove = (ev: PointerEvent) => {
      const val = draggingValRef.current;
      if (!val) return;
      if (dragStartPxRef.current) {
        const dist = Math.hypot(
          ev.clientX - dragStartPxRef.current.x,
          ev.clientY - dragStartPxRef.current.y
        );
        if (dist >= DRAG_THRESHOLD_PX) {
          hasMovedRef.current = true;
        }
      }
      const localPos = projectPointerToTableLocal(ev.clientX, ev.clientY);
      if (!localPos) return;
      const distToPot = Math.hypot(
        localPos[0] - POKER_POT_POS[0],
        localPos[2] - POKER_POT_POS[2]
      );
      setDraggingChip({
        value: val,
        worldPos: localPos,
        isOverDrop: distToPot <= POKER_DROP_ZONE_RADIUS + 0.24,
      });
    };

    const handleUp = (ev: PointerEvent) => {
      const val = draggingValRef.current;
      const moved = hasMovedRef.current;
      const localPos = projectPointerToTableLocal(ev.clientX, ev.clientY);
      const isOverDrop = localPos
        ? Math.hypot(localPos[0] - POKER_POT_POS[0], localPos[2] - POKER_POT_POS[2]) <=
          POKER_DROP_ZONE_RADIUS + 0.26
        : false;

      draggingValRef.current = null;
      dragStartPxRef.current = null;
      hasMovedRef.current = false;
      setDraggingChip(null);
      onDragStateChange(false);
      document.body.style.cursor = 'auto';

      if (val && (!moved || isOverDrop)) {
        executeChipDropAction(val);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [draggingChip, projectPointerToTableLocal, executeChipDropAction, onDragStateChange]);

  // ID kartu pemenang untuk efek highlight emas di Showdown
  const winningCardIds = useMemo(() => {
    const ids = new Set<string>();
    if (!state || state.street !== 'round_end') return ids;
    for (const s of state.seats) {
      if (s.isWinner && s.handEvaluation) {
        for (const id of s.handEvaluation.bestFiveIds) {
          ids.add(id);
        }
      }
    }
    return ids;
  }, [state]);

  // Posisi Tombol Dealer (D) 3D di depan kursi Dealer
  const dealerButtonTarget = useMemo<[number, number, number]>(() => {
    const dSeat = state?.dealerSeat ?? 0;
    const angle = POKER_SEAT_ANGLES[dSeat] + 0.34;
    const x = Math.sin(angle) * (POKER_FELT_RX * 0.72);
    const z = Math.cos(angle) * (POKER_FELT_RZ * 0.68);
    return [x, POKER_DEALER_BTN_Y, z];
  }, [state?.dealerSeat]);

  // Rak chip 3D yang bisa diseret di depan kursi pemain lokal saat giliran aktif
  const draggableChipRack = useMemo(() => {
    if (!isLocalTurn || viewerSeat === null || !localSeat) return [];
    const angle = POKER_SEAT_ANGLES[viewerSeat];
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const rightX = cosA;
    const rightZ = -sinA;

    const baseX = sinA * (POKER_FELT_RX * 0.76);
    const baseZ = cosA * (POKER_FELT_RZ * 0.76);

    return POKER_CHIP_DENOMINATIONS.map((denom, i) => {
      const offset = (i - 2) * 0.165;
      return {
        denom,
        enabled: localSeat.chips >= denom,
        pos: [
          baseX + rightX * offset + rightX * 0.32,
          POKER_CHIP_Y,
          baseZ + rightZ * offset + rightZ * 0.32,
        ] as [number, number, number],
      };
    });
  }, [isLocalTurn, viewerSeat, localSeat]);

  const cardBackTheme = isNavyFelt ? 'crimson' : 'navy';
  const deckSpawnPos: [number, number, number] = [0, POKER_CARD_Y + 0.05, -0.58];

  return (
    <group position={position}>
      {/* 1. Kaki & Pedestal Meja Poker VIP */}
      <group>
        {[-0.92, 0.92].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.36, 0.44, 0.12, 16]} />
              <meshStandardMaterial color="#2b170b" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.13, 0]}>
              <cylinderGeometry args={[0.37, 0.37, 0.02, 16]} />
              <meshStandardMaterial color="#d4af37" metalness={0.75} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.2, 0.28, 0.68, 16]} />
              <meshStandardMaterial color="#3c2010" roughness={0.5} />
            </mesh>
          </group>
        ))}
        {/* Balok penyangga tengah bawah meja */}
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[1.8, 0.14, 0.18]} />
          <meshStandardMaterial color="#2f180c" roughness={0.55} />
        </mesh>
      </group>

      {/* 2. Badan Kayu Mahoni Oval di Bawah Felt */}
      <mesh
        position={[0, 0.815, 0]}
        scale={[POKER_OUTER_RX, 1, POKER_OUTER_RZ]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[1, 0.96, 0.13, 48]} />
        <meshStandardMaterial color="#4e2b15" roughness={0.46} metalness={0.08} />
      </mesh>

      {/* 3. Permukaan Felt Oval Dasar */}
      <mesh
        position={[0, POKER_FELT_Y - 0.015, 0]}
        scale={[POKER_FELT_RX, 1, POKER_FELT_RZ]}
        receiveShadow
      >
        <cylinderGeometry args={[1, 1, 0.03, 48]} />
        <meshStandardMaterial
          color={isNavyFelt ? '#12355c' : '#0c4b35'}
          roughness={0.92}
        />
      </mesh>

      {/* 4. Overlay Markings Felt (Y tegas di atas felt + polygonOffset -> 0 Z-fighting) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, POKER_MARKINGS_Y, 0]} receiveShadow>
        <planeGeometry args={[POKER_FELT_RX * 2, POKER_FELT_RZ * 2]} />
        <meshStandardMaterial
          map={feltTexture}
          transparent
          roughness={0.88}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>

      {/* 5. Lis Emas Pemisah Felt & Sandaran Lengan */}
      <mesh geometry={goldTrimGeometry} position={[0, POKER_FELT_Y + 0.002, 0]} receiveShadow>
        <meshStandardMaterial color="#d4af37" metalness={0.78} roughness={0.26} />
      </mesh>

      {/* 6. Padded Leather Rail Oval */}
      <mesh geometry={railGeometry} position={[0, POKER_FELT_Y - 0.005, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#1f1714" roughness={0.52} metalness={0.08} />
      </mesh>

      {/* 7. Dek Kartu Dekoratif di Sisi Utara Meja */}
      <group position={[0, POKER_CARD_Y, -0.58]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.22, 0.06, 0.31]} />
          <meshStandardMaterial color={isNavyFelt ? '#7f1224' : '#132a57'} roughness={0.42} />
        </mesh>
      </group>

      {/* 8. Zona Drop Chip Bercahaya di Tengah Meja */}
      <PotDropZoneHighlight
        isTurn={isLocalTurn}
        isDragging={Boolean(draggingChip)}
        isDropHover={Boolean(draggingChip?.isOverDrop)}
      />

      {/* 9. Tumpukan Chip Pot Utama + Label Total Pot */}
      {state && state.potTotal > 0 && (
        <group>
          <PokerChipStack3D
            amount={state.potTotal}
            position={POKER_POT_POS}
            maxChipsPerColumn={7}
            maxVisualChips={21}
          />
          {isActiveTable && (
            <Html
              className="scene-3d-html"
              position={[POKER_POT_POS[0], POKER_POT_POS[1] + 0.24, POKER_POT_POS[2]]}
              center
              zIndexRange={[7, 0]}
            >
              <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
                <div className="rounded-full bg-[#111827]/92 border border-amber-400/80 px-2.5 py-0.5 text-[clamp(9.5px,2.3vh,12px)] font-black text-amber-300 shadow-lg whitespace-nowrap leading-tight">
                  POT ${state.potTotal}
                </div>
                {state.pots.length > 1 && (
                  <div className="rounded-full bg-indigo-950/90 border border-indigo-400/70 px-1.5 py-0.5 text-[clamp(8px,1.9vh,10px)] font-bold text-indigo-200 whitespace-nowrap leading-tight">
                    {state.pots.length - 1} Side Pot
                  </div>
                )}
              </div>
            </Html>
          )}
        </group>
      )}

      {/* 10. Tombol Dealer (D) 3D */}
      {state && state.dealerSeat !== null && (
        <DealerButton3D targetPosition={dealerButtonTarget} />
      )}

      {/* 11. 5 Kartu Komunitas (Flop 3 -> Turn 1 -> River 1) dengan animasi flip bertahap */}
      {state &&
        state.communityCards.map((card, idx) => {
          const sx = POKER_COMMUNITY_SLOT_XS[idx] ?? 0;
          const isWinCard = winningCardIds.has(card.id);
          const flipDelay = idx < 3 ? idx * 0.16 : 0.08;
          return (
            <PokerCard3D
              key={card.id}
              card={card}
              targetPosition={[sx, POKER_CARD_Y + (isWinCard ? 0.018 : 0), POKER_COMMUNITY_Z]}
              spawnPosition={deckSpawnPos}
              rotationY={0}
              backTheme={cardBackTheme}
              highlight={isWinCard}
              flipOnAppear
              flipDelaySec={flipDelay}
            />
          );
        })}

      {/* Highlight giliran aktif realistis (LED pinggiran meja + cincin lantai lembut) + Partikel Emas All-In Win */}
      {isActiveTable && state?.phase === 'playing' && state.activeTurnSeat !== null && (
        <TurnSpotlight3D
          targetPosition={[
            pokerEllipsePoint(
              state.activeTurnSeat,
              POKER_FELT_RX * 0.68,
              POKER_FELT_RZ * 0.68
            )[0],
            POKER_FELT_Y,
            pokerEllipsePoint(
              state.activeTurnSeat,
              POKER_FELT_RX * 0.68,
              POKER_FELT_RZ * 0.68
            )[1],
          ]}
          edgePosition={[
            pokerEllipsePoint(
              state.activeTurnSeat,
              POKER_FELT_RX * 1.02,
              POKER_FELT_RZ * 1.02
            )[0],
            POKER_FELT_Y + 0.045,
            pokerEllipsePoint(
              state.activeTurnSeat,
              POKER_FELT_RX * 1.02,
              POKER_FELT_RZ * 1.02
            )[1],
          ]}
          edgeYaw={POKER_SEAT_ANGLES[state.activeTurnSeat]}
          chairPosition={[
            getPokerSeatChairXZ(state.activeTurnSeat)[0],
            0,
            getPokerSeatChairXZ(state.activeTurnSeat)[1],
          ]}
          tableY={POKER_FELT_Y + 0.012}
          ringRadius={0.38}
          stripLength={0.82}
        />
      )}
      <ClimaxGoldenBurst3D burstNonce={climaxNonce} position={[0, POKER_FELT_Y + 0.2, 0]} />
      <TableFlyingArcs3D items={flyingArcs} onComplete={removeFlyingArc} />

      {/* 12. 4 Kursi, Avatar 3D Modular, Hole Cards & Tumpukan Chip Taruhan per Kursi */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const seatSummary = table.seats[seatIdx];
        const pokerSeat = state?.seats[seatIdx] ?? null;
        const occupied = Boolean(seatSummary?.playerId);
        const isViewer = isActiveTable && viewerSeat === seatIdx;
        const isTurn = Boolean(isActiveTable && state?.activeTurnSeat === seatIdx);
        const hideAvatarMesh = Boolean(
          (isViewer && cameraMode === 'fpv') ||
            (isViewer && bankruptCutscene && bankruptPlayerStoodUp)
        );

        const angle = POKER_SEAT_ANGLES[seatIdx];
        const sinA = Math.sin(angle);
        const cosA = Math.cos(angle);
        const rightX = cosA;
        const rightZ = -sinA;

        const myChairPos = getPokerSeatChairXZ(seatIdx);
        const activeTurnPos: [number, number] | null =
          state?.phase === 'playing' && state.activeTurnSeat !== null
            ? getPokerSeatChairXZ(state.activeTurnSeat)
            : null;
        const lookAtYaw = computeSeatLookAtYaw(
          myChairPos,
          angle + Math.PI,
          isTurn ? null : activeTurnPos
        );
        const seatReact = seatReactions[seatIdx];

        // Posisi taruhan street berjalan di depan pemain (ke arah tengah pot)
        const [betX, betZ] = pokerEllipsePoint(
          seatIdx,
          POKER_FELT_RX * 0.56,
          POKER_FELT_RZ * 0.56
        );
        // Posisi stack chip milik kursi di pinggir meja
        const [stackX, stackZ] = pokerEllipsePoint(
          seatIdx,
          POKER_FELT_RX * 0.82,
          POKER_FELT_RZ * 0.82
        );

        const holeCards = pokerSeat?.cards ?? [];
        const isViewerFpvLarge = isViewer && cameraMode === 'fpv' && !pokerSeat?.folded;

        return (
          <group key={seatIdx}>
            <PokerChairAndAvatar
              seatIndex={seatIdx}
              playerId={pokerSeat?.playerId ?? seatSummary?.playerId ?? null}
              occupied={occupied}
              nickname={seatSummary?.nickname ?? null}
              avatarConfig={seatSummary?.avatarConfig}
              isBot={Boolean(seatSummary?.isBot)}
              botDifficulty={seatSummary?.botDifficulty}
              isViewer={isViewer}
              isTurn={isTurn}
              isActiveTable={isActiveTable}
              hideAvatarMesh={hideAvatarMesh}
              chips={pokerSeat?.chips ?? seatSummary?.score ?? 40}
              folded={Boolean(pokerSeat?.folded)}
              isDealer={state?.dealerSeat === seatIdx}
              isWinner={Boolean(pokerSeat?.isWinner)}
              lastAction={pokerSeat?.lastAction ?? 'none'}
              lastActionAmount={pokerSeat?.lastActionAmount ?? 0}
              handLabel={
                state?.street === 'round_end' && pokerSeat?.handEvaluation
                  ? pokerSeat.handEvaluation.label
                  : null
              }
              lookAtYaw={lookAtYaw}
              gameReaction={seatReact?.type ?? null}
              gameReactionNonce={seatReact?.nonce ?? 0}
              onSitClick={() => onSit(table.tableId, seatIdx)}
            />

            {/* Tumpukan chip saldo pemain di tepi meja */}
            {occupied && (pokerSeat?.chips ?? 0) > 0 && !(isViewer && isLocalTurn) && (
              <PokerChipStack3D
                amount={pokerSeat!.chips}
                position={[stackX - rightX * 0.34, POKER_CHIP_Y, stackZ - rightZ * 0.34]}
                maxChipsPerColumn={6}
                maxVisualChips={10}
                scale={0.86}
              />
            )}

            {/* Tumpukan chip taruhan street saat ini di depan pemain */}
            {pokerSeat && pokerSeat.currentStreetBet > 0 && (
              <PokerChipStack3D
                amount={pokerSeat.currentStreetBet}
                position={[betX, POKER_CHIP_Y, betZ]}
                maxChipsPerColumn={6}
                maxVisualChips={12}
                scale={0.92}
              />
            )}

            {/* 2 Hole Cards Pemain */}
            {holeCards.map((card, cIdx) => {
              const cardOffset = (cIdx - 0.5) * (isViewerFpvLarge ? 0.31 : 0.21);
              const isWinCard = winningCardIds.has(card.id);

              if (isViewerFpvLarge) {
                // Kartu Hole Besar & Jelas di FPV tepat di depan sudut pandang pemain!
                const distRx = POKER_FELT_RX * 0.88;
                const distRz = POKER_FELT_RZ * 0.92;
                const cx = sinA * distRx + rightX * cardOffset;
                const cz = cosA * distRz + rightZ * cardOffset;
                return (
                  <PokerCard3D
                    key={card.id}
                    card={card}
                    targetPosition={[cx, POKER_CARD_Y + 0.16 + cIdx * 0.008, cz]}
                    spawnPosition={deckSpawnPos}
                    rotationY={angle}
                    tiltX={0.78}
                    rotationZ={(cIdx - 0.5) * -0.09}
                    scale={1.34}
                    backTheme={cardBackTheme}
                    highlight={isWinCard}
                  />
                );
              }

              // Kartu datar di meja felt (lawan atau mode TPV)
              const [hx, hz] = pokerEllipsePoint(
                seatIdx,
                POKER_FELT_RX * 0.78,
                POKER_FELT_RZ * 0.78
              );
              return (
                <PokerCard3D
                  key={card.id}
                  card={card}
                  targetPosition={[
                    hx + rightX * cardOffset,
                    POKER_CARD_Y + cIdx * 0.004 + (isWinCard ? 0.016 : 0),
                    hz + rightZ * cardOffset,
                  ]}
                  spawnPosition={deckSpawnPos}
                  rotationY={angle}
                  scale={isViewer ? 1.1 : 0.92}
                  backTheme={cardBackTheme}
                  highlight={isWinCard}
                  dimmed={Boolean(pokerSeat?.folded)}
                />
              );
            })}
          </group>
        );
      })}

      {/* 13. Rak Chip 3D yang Dapat Diseret (Drag-and-Drop) ke Tengah Meja saat Giliran Lokal */}
      {isLocalTurn &&
        draggableChipRack.map(({ denom, enabled, pos }) => (
          <DraggablePokerChipPile3D
            key={denom}
            value={denom}
            position={pos}
            enabled={enabled}
            onPointerDown={handleChipPointerDown}
          />
        ))}

      {/* Chip Melayang yang Mengikuti Kursor / Jari Saat Diseret */}
      {draggingChip && (
        <SinglePokerChip3D
          value={draggingChip.value}
          position={[
            draggingChip.worldPos[0],
            draggingChip.worldPos[1] + POKER_CHIP_HEIGHT,
            draggingChip.worldPos[2],
          ]}
          scale={1.18}
          glowing={draggingChip.isOverDrop}
        />
      )}

      {/* Papan Nama Meja saat berada di VIP Casino Lounge */}
      {!isActiveTable && (
        <Html className="scene-3d-html" position={[0, 1.82, 0]} center zIndexRange={[5, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#111827]/92 border border-[#D4AF37]/80 px-2.5 py-1 text-center shadow-lg backdrop-blur-sm">
            <div className="text-[clamp(9.5px,2.3vh,12px)] font-extrabold tracking-wide text-[#FACC15] whitespace-nowrap leading-tight">
              {table.name}
            </div>
            <div className="text-[clamp(8px,1.9vh,10px)] font-bold text-slate-200 whitespace-nowrap leading-tight">
              Texas Hold&apos;em · {table.seatedCount}/{table.maxSeats} · $1/$2
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};
