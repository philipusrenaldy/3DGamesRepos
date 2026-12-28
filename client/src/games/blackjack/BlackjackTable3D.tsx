import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BLACKJACK_CHIP_DENOMINATIONS,
  BLACKJACK_MAX_BET,
  BLACKJACK_SEAT_LABELS_ID,
  BlackjackChipDenomination,
  BlackjackClientState,
  BlackjackHandOutcome,
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  SeatIndex,
} from '@3dgames/shared';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import {
  BJ_ARC_CENTER_Z,
  BJ_BET_CIRCLE_RADIUS,
  BJ_CARD_ZONE_RADIUS,
  BJ_CHAIR_RADIUS,
  BJ_CHIP_RACK_RADIUS,
  BJ_DISCARD_POS,
  BJ_FELT_RADIUS,
  BJ_RAIL_OUTER_RADIUS,
  BJ_SEAT_ANGLES,
  BJ_SHOE_POS,
  BJ_TABLE_Y,
  seatArcPoint,
} from './blackjackLayout';
import {
  CasinoChipStack3D,
  CHIP_HEIGHT,
  DraggableChipPile3D,
  SingleCasinoChip3D,
} from './BlackjackChip3D';
import { PlayingCard3D } from './PlayingCard3D';

const DRAG_THRESHOLD_PX = 6;
const BET_DROP_RADIUS = 0.52;

const SEAT_AVATAR_COLORS = ['#2563eb', '#059669', '#d97706', '#9333ea'];

const OUTCOME_BADGE_MAP: Record<
  Exclude<BlackjackHandOutcome, 'pending'>,
  { label: string; className: string }
> = {
  blackjack: {
    label: 'BLACKJACK 3:2!',
    className: 'bg-amber-400 text-[#1c1202] border-amber-200',
  },
  win: {
    label: 'MENANG',
    className: 'bg-emerald-500 text-[#041d14] border-emerald-200',
  },
  push: {
    label: 'SERI (PUSH)',
    className: 'bg-sky-400 text-slate-950 border-sky-200',
  },
  lose: {
    label: 'KALAH',
    className: 'bg-rose-600 text-white border-rose-300',
  },
  bust: {
    label: 'BUST',
    className: 'bg-rose-700 text-white border-rose-300',
  },
};

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  spreadRad: number,
  font: string,
  color: string
): void {
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = text.split('');
  const step = spreadRad / Math.max(1, chars.length - 1);
  const startAngle = Math.PI / 2 + spreadRad / 2;

  for (let i = 0; i < chars.length; i++) {
    const angle = startAngle - i * step;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle - Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Tekstur felt kasino prosedural (hijau zamrud atau merah ruby) lengkap dengan teks aturan lengkung.
 */
function createFeltMarkingsTexture(isRedFelt: boolean): THREE.CanvasTexture {
  const W = 1024;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Plane mencakup world X in [-1.7, 1.7] (width 3.4) dan world Z in [-0.82, 1.18] (height 2.0)
  const worldToCanvas = (wx: number, wz: number): [number, number] => {
    const u = (wx + 1.7) / 3.4;
    const v = (wz + 0.82) / 2.0;
    return [u * W, v * H];
  };

  ctx.clearRect(0, 0, W, H);

  // Clip ke bentuk meja melengkung agar sudut di luar meja transparan
  const [cx, cy] = worldToCanvas(0, BJ_ARC_CENTER_Z);
  const rPx = (BJ_FELT_RADIUS / 3.4) * W;
  const [, backY] = worldToCanvas(0, -0.82);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx + rPx, backY);
  ctx.lineTo(cx + rPx, cy);
  ctx.arc(cx, cy, rPx, 0, Math.PI, false);
  ctx.lineTo(cx - rPx, backY);
  ctx.closePath();
  ctx.clip();

  // Gradasi felt kasino mewah
  const grad = ctx.createRadialGradient(cx, cy + rPx * 0.25, 30, cx, cy + rPx * 0.2, rPx * 1.15);
  if (isRedFelt) {
    grad.addColorStop(0, '#9b1c2e');
    grad.addColorStop(0.6, '#741322');
    grad.addColorStop(1, '#4c0b16');
  } else {
    grad.addColorStop(0, '#147a52');
    grad.addColorStop(0.6, '#0d5a3c');
    grad.addColorStop(1, '#073b27');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Garis hias emas lengkung di dalam meja
  ctx.strokeStyle = 'rgba(232, 196, 108, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.94, 0.08, Math.PI - 0.08, false);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(232, 196, 108, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.44, 0.14, Math.PI - 0.14, false);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.58, 0.12, Math.PI - 0.12, false);
  ctx.stroke();

  // Teks lengkung kasino klasik
  drawArcText(
    ctx,
    'BLACKJACK PAYS 3 TO 2',
    cx,
    cy,
    rPx * 0.36,
    1.55,
    '800 22px "Trebuchet MS", system-ui, sans-serif',
    'rgba(244, 214, 134, 0.9)'
  );
  drawArcText(
    ctx,
    'DEALER MUST STAND ON ALL 17s',
    cx,
    cy,
    rPx * 0.51,
    1.42,
    '700 17px "Trebuchet MS", system-ui, sans-serif',
    'rgba(245, 240, 224, 0.78)'
  );

  // 4 Lingkaran Taruhan (Betting Circles) di felt
  ([0, 1, 2, 3] as SeatIndex[]).forEach((seatIdx) => {
    const [bx, bz] = seatArcPoint(seatIdx, BJ_BET_CIRCLE_RADIUS);
    const [px, py] = worldToCanvas(bx, bz);
    const circleR = (0.145 / 3.4) * W;

    ctx.beginPath();
    ctx.arc(px, py, circleR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(234, 197, 106, 0.85)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, circleR * 0.74, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(234, 197, 106, 0.45)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(245, 224, 160, 0.75)';
    ctx.font = '700 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BET', px, py);
  });

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cincin Betting Circle bercahaya yang berdenyut saat fase taruhan atau saat chip 3D diseret di atasnya.
 */
const BettingCircleHighlight: React.FC<{
  position: [number, number, number];
  isDropHover: boolean;
  isDragging: boolean;
}> = ({ position, isDropHover, isDragging }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const fillRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(t * (isDropHover ? 9 : 4.5));
    if (ringRef.current) {
      const s = isDropHover ? 1.14 + pulse * 0.06 : isDragging ? 1.06 + pulse * 0.04 : 1 + pulse * 0.03;
      ringRef.current.scale.set(s, s, 1);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.95 : isDragging ? 0.82 : 0.45 + pulse * 0.3;
    }
    if (fillRef.current) {
      const mat = fillRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = isDropHover ? 0.42 : isDragging ? 0.24 : 0.12 + pulse * 0.08;
    }
  });

  const color = isDropHover ? '#fbbf24' : '#34d399';

  return (
    <group position={position}>
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.155, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[0.15, 0.195, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} depthWrite={false} />
      </mesh>
    </group>
  );
};

const BlackjackChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  chips: number;
  isTurn: boolean;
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
  chips,
  isTurn,
  isLocalPlayer,
  hideAvatarMesh,
  showOverviewLabel,
  canClickToSit,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const occupied = nickname !== null;
  const angle = BJ_SEAT_ANGLES[seatIndex];
  const [cx, cz] = seatArcPoint(seatIndex, BJ_CHAIR_RADIUS);

  // Anti-overlap: JANGAN pernah merender label 3D melayang untuk pemain lokal!
  const shouldRender3DBadge = !isLocalPlayer && (occupied || showOverviewLabel);

  return (
    <group position={[cx, 0, cz]} rotation={[0, angle, 0]}>
      {/* Kursi kasino */}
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
          <cylinderGeometry args={[0.3, 0.28, 0.09, 20]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#f59e0b' : isTurn ? '#d97706' : '#3a161b'}
            emissive={canClickToSit && hovered ? '#f59e0b' : '#000000'}
            emissiveIntensity={canClickToSit && hovered ? 0.35 : 0}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, 0.84, 0.24]} castShadow>
          <boxGeometry args={[0.54, 0.66, 0.08]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#b45309' : '#2a0f13'}
            roughness={0.55}
          />
        </mesh>
        {/* Tiang penyangga kursi kasino beraksen kuningan */}
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.06, 0.42, 12]} />
          <meshStandardMaterial color="#b48b3c" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.03, 0]} receiveShadow>
          <cylinderGeometry args={[0.24, 0.26, 0.05, 18]} />
          <meshStandardMaterial color="#1d1816" metalness={0.4} roughness={0.5} />
        </mesh>
      </group>

      {/* Avatar pemain — disembunyikan pada FPV lokal agar kartu & chip bebas halangan */}
      {occupied && !hideAvatarMesh && (
        <group position={[0, 0.5, -0.02]}>
          <mesh position={[0, 0.32, 0]} castShadow>
            <capsuleGeometry args={[0.16, 0.28, 6, 12]} />
            <meshStandardMaterial color={SEAT_AVATAR_COLORS[seatIndex]} roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.72, 0]} castShadow>
            <sphereGeometry args={[0.135, 16, 16]} />
            <meshStandardMaterial color={isBot ? '#94a3b8' : '#f1c29b'} roughness={0.5} />
          </mesh>
          {isTurn && (
            <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.32, 0.4, 24]} />
              <meshBasicMaterial color="#fbbf24" side={THREE.DoubleSide} />
            </mesh>
          )}
        </group>
      )}

      {/* Label 3D hanya untuk kursi lain atau overview kursi kosong */}
      {shouldRender3DBadge && (
        <Html
          position={[0, occupied ? 1.66 : 1.08, occupied ? 0.14 : 0]}
          center
          distanceFactor={8.5}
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
              <div className="text-[10px] text-amber-300 font-mono">
                {chips.toLocaleString('id-ID')} Chip
              </div>
            </div>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSitClick();
              }}
              className="rounded-xl bg-rose-500/90 hover:bg-rose-400 text-white px-3 py-1 text-[11px] font-extrabold shadow-lg border border-rose-200/70 transition whitespace-nowrap"
            >
              + Duduk ({BLACKJACK_SEAT_LABELS_ID[seatIndex]})
            </button>
          )}
        </Html>
      )}
    </group>
  );
};

interface ChipDragState {
  value: BlackjackChipDenomination;
  localX: number;
  localZ: number;
  overDropZone: boolean;
}

export const BlackjackTable3D: React.FC<ClientTable3DProps> = ({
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
  const state = isActiveTable ? (gameState as BlackjackClientState | null) : null;

  const isRedFelt = table.tableId.endsWith('-2');
  const cardBackTheme = isRedFelt ? 'navy' : 'crimson';

  const [chipDrag, setChipDrag] = useState<ChipDragState | null>(null);
  const dragRuntimeRef = useRef<{
    active: boolean;
    startedDragging: boolean;
    value: BlackjackChipDenomination;
    startClientX: number;
    startClientY: number;
    overDropZone: boolean;
  } | null>(null);

  const localSeatData =
    viewerSeat !== null && state ? state.seats[viewerSeat] ?? null : null;
  const canLocalBet = Boolean(
    isActiveTable &&
      state &&
      state.subPhase === 'betting' &&
      !state.isPaused &&
      localSeatData &&
      localSeatData.participating &&
      !localSeatData.betConfirmed
  );

  // Geometri meja Blackjack 3D melengkung (felt body + padded leather armrest rail)
  const { tableBodyGeo, armrestRailGeo } = useMemo(() => {
    const r = BJ_FELT_RADIUS;
    const cy = -BJ_ARC_CENTER_Z; // +0.55 dalam ruang XY sebelum rotasi X(-PI/2)
    const backY = 0.82; // worldZ = -0.82

    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(r, backY);
    bodyShape.lineTo(r, cy);
    bodyShape.absarc(0, cy, r, 0, -Math.PI, true);
    bodyShape.lineTo(-r, backY);
    bodyShape.closePath();

    const body = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 48,
    });

    // Armrest kulit empuk melengkung di pinggiran pemain
    const outerR = BJ_RAIL_OUTER_RADIUS;
    const innerR = BJ_FELT_RADIUS - 0.02;
    const railShape = new THREE.Shape();
    railShape.moveTo(outerR, backY + 0.04);
    railShape.lineTo(outerR, cy);
    railShape.absarc(0, cy, outerR, 0, -Math.PI, true);
    railShape.lineTo(-outerR, backY + 0.04);
    railShape.lineTo(-innerR, backY + 0.04);
    railShape.lineTo(-innerR, cy);
    railShape.absarc(0, cy, innerR, -Math.PI, 0, false);
    railShape.lineTo(innerR, backY + 0.04);
    railShape.closePath();

    const rail = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.115,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 48,
    });

    return { tableBodyGeo: body, armrestRailGeo: rail };
  }, []);

  const feltTexture = useMemo(() => createFeltMarkingsTexture(isRedFelt), [isRedFelt]);

  useEffect(() => {
    return () => {
      tableBodyGeo.dispose();
      armrestRailGeo.dispose();
      feltTexture.dispose();
    };
  }, [tableBodyGeo, armrestRailGeo, feltTexture]);

  // Raycast pointer ke bidang permukaan meja Blackjack
  const raycastTableLocal = useCallback(
    (clientX: number, clientY: number): { localX: number; localZ: number } | null => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const plane = new THREE.Plane(
        new THREE.Vector3(0, 1, 0),
        -(position[1] + BJ_TABLE_Y + 0.05)
      );
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plane, hit)) return null;
      return {
        localX: hit.x - position[0],
        localZ: hit.z - position[2],
      };
    },
    [camera, gl.domElement, position]
  );

  // Listener global Drag-and-Drop 3D Chip -> Betting Circle
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active || viewerSeat === null) return;

      const dx = e.clientX - rt.startClientX;
      const dy = e.clientY - rt.startClientY;
      if (!rt.startedDragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
        rt.startedDragging = true;
        onDragStateChange(true);
        document.body.style.cursor = 'grabbing';
      }

      const hit = raycastTableLocal(e.clientX, e.clientY);
      if (!hit) return;

      const [bx, bz] = seatArcPoint(viewerSeat, BJ_BET_CIRCLE_RADIUS);
      const dist = Math.hypot(hit.localX - bx, hit.localZ - bz);
      const overDropZone = dist <= BET_DROP_RADIUS;
      rt.overDropZone = overDropZone;

      setChipDrag({
        value: rt.value,
        localX: Math.max(-1.65, Math.min(1.65, hit.localX)),
        localZ: Math.max(-0.75, Math.min(1.25, hit.localZ)),
        overDropZone,
      });
    };

    const finishDrag = () => {
      const rt = dragRuntimeRef.current;
      if (!rt || !rt.active) return;

      const wasDragging = rt.startedDragging;
      const chipVal = rt.value;
      const shouldPlace = !wasDragging || rt.overDropZone;

      dragRuntimeRef.current = null;
      setChipDrag(null);

      if (wasDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }

      // 1x klik pada chip ATAU dilepas di atas Betting Circle -> langsung pasang taruhan!
      if (shouldPlace && canLocalBet) {
        onAction({ type: 'place_bet', amount: chipVal });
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
  }, [canLocalBet, onAction, onDragStateChange, raycastTableLocal, viewerSeat]);

  // Bersihkan status drag jika fase taruhan selesai
  useEffect(() => {
    if (!canLocalBet) {
      if (dragRuntimeRef.current?.startedDragging) {
        onDragStateChange(false);
        document.body.style.cursor = 'auto';
      }
      dragRuntimeRef.current = null;
      setChipDrag(null);
    }
  }, [canLocalBet, onDragStateChange]);

  const handleChipPointerDown = (
    e: ThreeEvent<PointerEvent>,
    value: BlackjackChipDenomination
  ) => {
    if (!canLocalBet || !localSeatData) return;
    if (localSeatData.chips < value) return;
    if (localSeatData.pendingBet + value > BLACKJACK_MAX_BET) return;

    dragRuntimeRef.current = {
      active: true,
      startedDragging: false,
      value,
      startClientX: e.nativeEvent.clientX,
      startClientY: e.nativeEvent.clientY,
      overDropZone: false,
    };
  };

  // Hitung tinggi tumpukan kartu di dalam 3D Shoe berdasarkan sisa kartu
  const shoeFillRatio = state ? Math.max(0.08, state.shoeRemaining / state.shoeTotal) : 0.85;

  return (
    <group position={position}>
      {/* === MEJA BLACKJACK 3D MELENGKUNG === */}
      <group>
        {/* Badan utama meja melengkung */}
        <mesh
          geometry={tableBodyGeo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y - 0.085, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={isRedFelt ? '#5c0e1a' : '#09432d'}
            roughness={0.86}
            metalness={0.04}
          />
        </mesh>

        {/* Permukaan felt bermotif & bertuliskan aturan 3:2 */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y + 0.002, 0.18]}
          receiveShadow
        >
          <planeGeometry args={[3.4, 2.0]} />
          <meshStandardMaterial
            map={feltTexture}
            transparent
            roughness={0.92}
            metalness={0.02}
          />
        </mesh>

        {/* Sandaran tangan kulit (padded leather armrest) melengkung */}
        <mesh
          geometry={armrestRailGeo}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BJ_TABLE_Y - 0.065, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#25130d" roughness={0.44} metalness={0.1} />
        </mesh>

        {/* Lis kayu mahoni di sisi belakang (sisi Dealer) */}
        <mesh position={[0, BJ_TABLE_Y - 0.02, -0.84]} castShadow receiveShadow>
          <boxGeometry args={[3.7, 0.12, 0.1]} />
          <meshStandardMaterial color="#3c2013" roughness={0.45} metalness={0.12} />
        </mesh>

        {/* Dua pilar kaki meja kasino mewah beraksen emas */}
        {[-0.82, 0.82].map((lx, idx) => (
          <group key={idx} position={[lx, 0, -0.05]}>
            <mesh position={[0, BJ_TABLE_Y / 2 - 0.04, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.14, 0.2, BJ_TABLE_Y - 0.08, 20]} />
              <meshStandardMaterial color="#23120b" roughness={0.5} metalness={0.15} />
            </mesh>
            <mesh position={[0, 0.05, 0]} receiveShadow>
              <cylinderGeometry args={[0.38, 0.42, 0.09, 24]} />
              <meshStandardMaterial color="#180d08" roughness={0.45} metalness={0.25} />
            </mesh>
            <mesh position={[0, 0.11, 0]}>
              <cylinderGeometry args={[0.24, 0.26, 0.04, 20]} />
              <meshStandardMaterial color="#c99a3f" metalness={0.7} roughness={0.3} />
            </mesh>
          </group>
        ))}

        {/* Palang penghubung bawah */}
        <mesh position={[0, 0.26, -0.05]} castShadow>
          <boxGeometry args={[1.64, 0.08, 0.1]} />
          <meshStandardMaterial color="#2c170f" roughness={0.55} />
        </mesh>
      </group>

      {/* === PERALATAN DEALER (6-DECK SHOE, CHIP TRAY, DISCARD TRAY, DEALER AVATAR) === */}
      <group>
        {/* 6-Deck Casino Shoe (kanan Dealer) */}
        <group position={[BJ_SHOE_POS[0], BJ_TABLE_Y, BJ_SHOE_POS[2]]} rotation={[0, -0.35, 0]}>
          <mesh position={[0, 0.075, 0]} castShadow>
            <boxGeometry args={[0.28, 0.15, 0.48]} />
            <meshStandardMaterial color="#1c1917" roughness={0.35} metalness={0.35} />
          </mesh>
          {/* Tumpukan kartu terlihat di dalam shoe */}
          <mesh position={[0, 0.075, 0.04]}>
            <boxGeometry args={[0.22, 0.125, 0.36 * shoeFillRatio]} />
            <meshStandardMaterial color="#f5f0e4" roughness={0.5} />
          </mesh>
          {/* Penutup akrilik atas shoe */}
          <mesh position={[0, 0.155, 0]}>
            <boxGeometry args={[0.29, 0.015, 0.5]} />
            <meshStandardMaterial color="#94a3b8" transparent opacity={0.35} roughness={0.1} />
          </mesh>
        </group>

        {/* Discard Tray (kiri Dealer) */}
        <group position={[BJ_DISCARD_POS[0], BJ_TABLE_Y, BJ_DISCARD_POS[2]]} rotation={[0, 0.35, 0]}>
          <mesh position={[0, 0.015, 0]} castShadow>
            <boxGeometry args={[0.27, 0.03, 0.36]} />
            <meshStandardMaterial color="#27272a" roughness={0.4} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.07, -0.16]}>
            <boxGeometry args={[0.27, 0.13, 0.025]} />
            <meshStandardMaterial color="#a1a1aa" transparent opacity={0.32} roughness={0.15} />
          </mesh>
          {state && state.shoeTotal - state.shoeRemaining > 4 && (
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry
                args={[
                  0.21,
                  Math.min(0.12, ((state.shoeTotal - state.shoeRemaining) / state.shoeTotal) * 0.16),
                  0.3,
                ]}
              />
              <meshStandardMaterial color="#eae2d0" roughness={0.55} />
            </mesh>
          )}
        </group>

        {/* Dealer Bank Chip Rack */}
        <group position={[0, BJ_TABLE_Y, -0.7]}>
          <mesh position={[0, 0.025, 0]} castShadow>
            <boxGeometry args={[0.92, 0.05, 0.22]} />
            <meshStandardMaterial color="#18181b" roughness={0.4} metalness={0.35} />
          </mesh>
          {BLACKJACK_CHIP_DENOMINATIONS.map((denom, i) => (
            <group key={denom} position={[(i - 2) * 0.165, 0.05, 0]}>
              {[0, 1, 2, 3].map((l) => (
                <SingleCasinoChip3D
                  key={l}
                  value={denom}
                  position={[0, CHIP_HEIGHT * (l + 0.5), 0]}
                  scale={0.85}
                />
              ))}
            </group>
          ))}
        </group>

        {/* Dealer Avatar berdiri di belakang sisi lurus */}
        <group position={[0, 0, -1.25]}>
          {/* Tubuh kemeja & rompi kasino */}
          <mesh position={[0, 0.94, 0]} castShadow>
            <capsuleGeometry args={[0.19, 0.42, 8, 14]} />
            <meshStandardMaterial color="#111827" roughness={0.55} />
          </mesh>
          {/* Kerah putih & dasi kupu-kupu merah */}
          <mesh position={[0, 1.15, 0.16]}>
            <boxGeometry args={[0.12, 0.14, 0.04]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.19, 0.185]}>
            <boxGeometry args={[0.1, 0.035, 0.02]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
          {/* Kepala Dealer */}
          <mesh position={[0, 1.4, 0]} castShadow>
            <sphereGeometry args={[0.145, 18, 18]} />
            <meshStandardMaterial color="#e9be9b" roughness={0.48} />
          </mesh>
          {/* Visor kasino klasik */}
          <mesh position={[0, 1.47, 0.07]} rotation={[0.18, 0, 0]}>
            <cylinderGeometry args={[0.15, 0.16, 0.03, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9]} />
            <meshStandardMaterial color="#059669" transparent opacity={0.8} roughness={0.2} />
          </mesh>
        </group>

        {/* Kartu Dealer di atas meja + badge nilai Dealer */}
        {state && state.dealer.cards.length > 0 && (
          <group>
            {state.dealer.cards.map((card, idx) => {
              const count = state.dealer.cards.length;
              const spacing = 0.25;
              const startX = -((count - 1) * spacing) / 2;
              return (
                <PlayingCard3D
                  key={card.id}
                  card={card}
                  spawnPosition={BJ_SHOE_POS}
                  targetPosition={[startX + idx * spacing, BJ_TABLE_Y + 0.008 + idx * 0.002, -0.32]}
                  rotationY={0}
                  backTheme={cardBackTheme}
                />
              );
            })}

            {/* Label nilai tangan Dealer tepat di belakang kartu Dealer (tidak menutupi kartu pemain) */}
            <Html position={[0, BJ_TABLE_Y + 0.14, -0.54]} center distanceFactor={7.2} zIndexRange={[10, 0]}>
              <div
                className={`pointer-events-none select-none rounded-lg px-2.5 py-0.5 text-[11px] font-extrabold border shadow-md whitespace-nowrap ${
                  state.dealer.isBust
                    ? 'bg-rose-600/95 border-rose-300 text-white'
                    : state.dealer.isBlackjack
                    ? 'bg-amber-400 text-[#1c1202] border-amber-100'
                    : 'bg-[#081711]/92 border-amber-400/50 text-amber-200'
                }`}
              >
                DEALER:{' '}
                {state.dealer.holeRevealed
                  ? state.dealer.isBlackjack
                    ? 'BLACKJACK 21'
                    : state.dealer.isBust
                    ? `BUST (${state.dealer.visibleTotal})`
                    : `${state.dealer.visibleIsSoft ? 'Soft ' : ''}${state.dealer.visibleTotal}`
                  : `${state.dealer.visibleTotal} + ?`}
              </div>
            </Html>
          </group>
        )}
      </group>

      {/* === 4 KURSI PEMAIN, KARTU, BETTING CIRCLE & CHIP 3D === */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIdx) => {
        const summarySeat = table.seats[seatIdx];
        const liveSeat = state?.seats[seatIdx] ?? null;
        const nickname = liveSeat?.nickname ?? summarySeat?.nickname ?? null;
        const isBot = liveSeat?.isBot ?? summarySeat?.isBot ?? false;
        const botDifficulty = liveSeat?.botDifficulty ?? summarySeat?.botDifficulty;
        const botTakeover = liveSeat?.botTakeover ?? summarySeat?.botTakeover ?? false;
        const connected = liveSeat?.connected ?? summarySeat?.connected ?? false;
        const chips = liveSeat?.chips ?? summarySeat?.score ?? 1000;

        const isLocalPlayer = isActiveTable && viewerSeat === seatIdx;
        const hideAvatarMesh = isLocalPlayer && cameraMode === 'fpv';
        const isTurn = Boolean(
          state &&
            ((state.subPhase === 'player_turn' && state.activeTurnSeat === seatIdx) ||
              (state.subPhase === 'betting' && liveSeat?.participating && !liveSeat.betConfirmed))
        );
        const canClickToSit = !isActiveTable && !nickname;
        const angle = BJ_SEAT_ANGLES[seatIdx];
        const [betX, betZ] = seatArcPoint(seatIdx, BJ_BET_CIRCLE_RADIUS);

        // Total chip yang sedang ditaruhkan di Betting Circle kursi ini
        const activeBetChips =
          state?.subPhase === 'betting'
            ? liveSeat?.pendingBet ?? 0
            : liveSeat?.hands.reduce((acc, h) => acc + h.bet, 0) ?? 0;

        return (
          <group key={seatIdx}>
            {/* Kursi & Avatar */}
            <BlackjackChairWithAvatar
              seatIndex={seatIdx}
              nickname={nickname}
              isBot={isBot}
              botDifficulty={botDifficulty}
              botTakeover={botTakeover}
              connected={connected}
              chips={chips}
              isTurn={isTurn}
              isLocalPlayer={isLocalPlayer}
              hideAvatarMesh={hideAvatarMesh}
              showOverviewLabel={!isActiveTable}
              canClickToSit={canClickToSit}
              onSitClick={() => onSit(table.tableId, seatIdx)}
            />

            {/* Highlight Betting Circle khusus pemain lokal saat fase taruhan */}
            {isLocalPlayer && canLocalBet && (
              <BettingCircleHighlight
                position={[betX, BJ_TABLE_Y + 0.006, betZ]}
                isDropHover={Boolean(chipDrag?.overDropZone)}
                isDragging={Boolean(chipDrag)}
              />
            )}

            {/* Tumpukan chip taruhan di dalam Betting Circle */}
            {activeBetChips > 0 && (
              <CasinoChipStack3D
                amount={activeBetChips}
                position={[betX, BJ_TABLE_Y + 0.004, betZ]}
              />
            )}

            {/* Tumpukan chip bankroll pemain (untuk pemain lain: dekoratif; untuk pemain lokal saat fase taruhan: draggable 3D chip rack!) */}
            {nickname && isLocalPlayer && canLocalBet && localSeatData ? (
              <group position={[0, 0, 0]}>
                {BLACKJACK_CHIP_DENOMINATIONS.map((denom, i) => {
                  const tangentOffset = (i - 2) * 0.155;
                  const cosA = Math.cos(angle);
                  const sinA = Math.sin(angle);
                  const [rx, rz] = seatArcPoint(seatIdx, BJ_CHIP_RACK_RADIUS);
                  const cx = rx + cosA * tangentOffset;
                  const cz = rz - sinA * tangentOffset;
                  const affordable =
                    localSeatData.chips >= denom &&
                    localSeatData.pendingBet + denom <= BLACKJACK_MAX_BET;

                  return (
                    <DraggableChipPile3D
                      key={denom}
                      value={denom}
                      position={[cx, BJ_TABLE_Y + 0.004, cz]}
                      enabled={affordable}
                      onPointerDown={handleChipPointerDown}
                    />
                  );
                })}
              </group>
            ) : nickname && chips > 0 ? (
              (() => {
                const [rx, rz] = seatArcPoint(seatIdx, BJ_CHIP_RACK_RADIUS);
                const cosA = Math.cos(angle);
                const sinA = Math.sin(angle);
                return (
                  <CasinoChipStack3D
                    amount={chips}
                    position={[rx + cosA * 0.24, BJ_TABLE_Y + 0.004, rz - sinA * 0.24]}
                    maxChipsPerColumn={6}
                  />
                );
              })()
            ) : null}

            {/* Kartu tangan pemain (mendukung 1 tangan atau 2 tangan Split) */}
            {liveSeat && liveSeat.hands.length > 0 && (
              <group>
                {liveSeat.hands.map((hand, handIdx) => {
                  const isSplit = liveSeat.hands.length > 1;
                  const splitShift = isSplit ? (handIdx === 0 ? -0.17 : 0.17) : 0;
                  const [zoneX, zoneZ] = seatArcPoint(seatIdx, BJ_CARD_ZONE_RADIUS);
                  const cosA = Math.cos(angle);
                  const sinA = Math.sin(angle);

                  const handCenterX = zoneX + cosA * splitShift;
                  const handCenterZ = zoneZ - sinA * splitShift;

                  const isActiveHand =
                    state?.subPhase === 'player_turn' &&
                    state.activeTurnSeat === seatIdx &&
                    state.activeHandIndex === handIdx;

                  const outcomeBadge =
                    hand.outcome !== 'pending' ? OUTCOME_BADGE_MAP[hand.outcome] : null;

                  return (
                    <group key={`seat-${seatIdx}-hand-${handIdx}`}>
                      {/* Sorotan emas di bawah tangan yang sedang aktif */}
                      {isActiveHand && (
                        <mesh
                          position={[handCenterX, BJ_TABLE_Y + 0.005, handCenterZ]}
                          rotation={[-Math.PI / 2, 0, -angle]}
                        >
                          <ringGeometry args={[0.17, 0.21, 24]} />
                          <meshBasicMaterial color="#fbbf24" transparent opacity={0.85} depthWrite={false} />
                        </mesh>
                      )}

                      {hand.cards.map((card, cardIdx) => {
                        const fanRight = (cardIdx - (hand.cards.length - 1) * 0.35) * 0.075;
                        const fanForward = -cardIdx * 0.045;
                        const cx = handCenterX + cosA * fanRight + sinA * fanForward;
                        const cz = handCenterZ - sinA * fanRight + cosA * fanForward;
                        const cy = BJ_TABLE_Y + 0.008 + cardIdx * 0.005;

                        return (
                          <PlayingCard3D
                            key={card.id}
                            card={card}
                            spawnPosition={BJ_SHOE_POS}
                            targetPosition={[cx, cy, cz]}
                            rotationY={angle}
                            backTheme={cardBackTheme}
                            highlight={isActiveHand}
                          />
                        );
                      })}

                      {/* Badge ringkas nilai tangan (diletakkan di depan-dalam kartu agar tidak menutupi kartu atau chip) */}
                      <Html
                        position={[
                          handCenterX - sinA * 0.24,
                          BJ_TABLE_Y + 0.11,
                          handCenterZ - cosA * 0.24,
                        ]}
                        center
                        distanceFactor={7.4}
                        zIndexRange={[9, 0]}
                      >
                        <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
                          <div
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold border shadow whitespace-nowrap ${
                              hand.isBust
                                ? 'bg-rose-600/95 border-rose-300 text-white'
                                : hand.isBlackjack
                                ? 'bg-amber-400 border-amber-100 text-[#1c1202]'
                                : isActiveHand
                                ? 'bg-amber-500/95 border-amber-200 text-[#1c1202]'
                                : 'bg-[#071812]/90 border-white/25 text-white'
                            }`}
                          >
                            {hand.isBlackjack
                              ? 'BJ 21'
                              : hand.isBust
                              ? `BUST ${hand.total}`
                              : `${hand.isSoft ? 'Soft ' : ''}${hand.total}`}
                            {hand.isDoubled ? ' · 2×' : ''}
                          </div>
                          {outcomeBadge && (
                            <div
                              className={`rounded px-1.5 py-0.5 text-[9px] font-black border shadow whitespace-nowrap ${outcomeBadge.className}`}
                            >
                              {outcomeBadge.label}
                              {hand.netProfit !== 0
                                ? ` ${hand.netProfit > 0 ? `+${hand.netProfit}` : hand.netProfit}`
                                : ''}
                            </div>
                          )}
                        </div>
                      </Html>
                    </group>
                  );
                })}
              </group>
            )}
          </group>
        );
      })}

      {/* Chip 3D yang sedang melayang mengikuti kursor saat Drag-and-Drop */}
      {chipDrag && (
        <SingleCasinoChip3D
          value={chipDrag.value}
          position={[chipDrag.localX, BJ_TABLE_Y + 0.095, chipDrag.localZ]}
          scale={1.18}
          glowing
        />
      )}

      {/* Label meja di mode Hall Overview */}
      {!isActiveTable && (
        <Html position={[0, 2.02, -0.5]} center distanceFactor={11} zIndexRange={[5, 0]}>
          <div className="pointer-events-none select-none rounded-xl bg-[#091813]/90 border border-rose-400/50 px-3 py-1 text-center backdrop-blur-md shadow-xl whitespace-nowrap">
            <div className="text-xs font-extrabold text-rose-200">{table.name}</div>
            <div className="text-[10px] text-amber-200/85">
              {table.seatedCount}/{table.maxSeats} Pemain · 6 Deck · 3:2
            </div>
          </div>
        </Html>
      )}
    </group>
  );
};
