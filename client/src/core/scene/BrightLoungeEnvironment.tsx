import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RoomId } from '@3dgames/shared';
import {
  BODYGUARD_NPC_AVATAR,
  CASHIER_NPC_AVATAR,
  ToonAvatar3D,
} from '../avatar/ToonAvatar3D';
import { FloatingNameTag } from '../components/FloatingNameTag';
import {
  ATRIUM_GUARD_POSITIONS,
  CASHIER_DESK_POS,
  ROOM_DIMENSIONS,
  ROOM_PORTALS,
  RoomPortalDef,
  SOLO_HALF_D,
  SOLO_HALF_W,
  SOLO_HEIGHT,
  VIP_DOOR_GUARD_POSITIONS,
  VIP_POKER_PREVIEW_POSITIONS,
} from './loungeLayout';

interface RoomTheme {
  bg: string;
  wallColor: string;
  wainscotColor: string;
  trimColor: string;
  ceilingColor: string;
  floorBase: string;
  floorShades: string[];
  bannerTitle: string;
  bannerSubtitle: string;
  bannerBg: string;
  bannerAccent: string;
}

const ROOM_THEMES: Record<RoomId, RoomTheme> = {
  grand_atrium: {
    bg: '#F3EDE2',
    wallColor: '#F7F2E9',
    wainscotColor: '#CCA980',
    trimColor: '#D4AF37',
    ceilingColor: '#FAF6EE',
    floorBase: '#E9DFCE',
    floorShades: ['#EDE4D5', '#E5D8C4', '#F1E9DC', '#E2D4BE', '#EAE0CE'],
    bannerTitle: 'GRAND BRIGHT RESORT HUB',
    bannerSubtitle: 'Pilih Ruangan Permainan · Counter Top Up di Depan VIP Casino',
    bannerBg: '#272018',
    bannerAccent: '#F59E0B',
  },
  classic_board_lounge: {
    bg: '#EFE8DB',
    wallColor: '#F5EDE0',
    wainscotColor: '#B07D4F',
    trimColor: '#8B5E34',
    ceilingColor: '#F8F2E6',
    floorBase: '#DEC9AD',
    floorShades: ['#E1CEB4', '#D7C0A2', '#E5D5BE', '#D2BA9A', '#DCC7AA'],
    bannerTitle: 'CLASSIC BOARD LOUNGE',
    bannerSubtitle: '2 Meja Catur · 2 Meja Mahjong · Gratis (Non-Judi)',
    bannerBg: '#1B5942',
    bannerAccent: '#34D399',
  },
  card_club_room: {
    bg: '#F3EAE4',
    wallColor: '#F7EFEA',
    wainscotColor: '#9E5847',
    trimColor: '#D4AF37',
    ceilingColor: '#FAF3EE',
    floorBase: '#E4D4C2',
    floorShades: ['#E8D9C8', '#DFCBB7', '#EDE0D1', '#DAC4AE', '#E4D4C1'],
    bannerTitle: 'CARD CLUB ROOM',
    bannerSubtitle: '2 Meja Capsa Banting · Ruang Klub Gratis (Non-Judi)',
    bannerBg: '#7A2326',
    bannerAccent: '#FB7185',
  },
  vip_casino_room: {
    bg: '#F1E9DD',
    wallColor: '#F5ECE0',
    wainscotColor: '#263859',
    trimColor: '#E5BD4B',
    ceilingColor: '#F8F2E6',
    floorBase: '#E6D9C5',
    floorShades: ['#EADFCE', '#E0D0B8', '#EEE4D4', '#DAC8AD', '#E5D7C2'],
    bannerTitle: 'VIP CASINO ROOM',
    bannerSubtitle: '2 Meja Blackjack · Area 2 Meja Poker · Chip Simulasi Hiburan',
    bannerBg: '#172A4D',
    bannerAccent: '#FBBF24',
  },
};

function createFloorTexture(base: string, shades: string[], repeatX: number, repeatY: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const plankW = size / cols;
  const plankH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (plankW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * plankW + offset;
      const y = r * plankH;
      ctx.fillStyle = shades[(r * 3 + Math.abs(c) * 2) % shades.length];
      ctx.fillRect(x, y, plankW - 1.5, plankH - 1.5);

      ctx.strokeStyle = 'rgba(138, 102, 66, 0.12)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gy = y + ((g + 1) * plankH) / 4;
        ctx.beginPath();
        ctx.moveTo(x + 4, gy);
        ctx.lineTo(x + plankW - 6, gy + ((g % 2 === 0 ? 1 : -1) * 1.4));
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 6;
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  badge?: string
): THREE.CanvasTexture {
  const W = 768;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = 'rgba(255, 245, 220, 0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(54, H / 2, 11, 0, Math.PI * 2);
  ctx.arc(W - 54, H / 2, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (badge) {
    ctx.fillStyle = accentHex;
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(badge, W / 2, H * 0.24);
  }

  ctx.fillStyle = '#FFFDF7';
  ctx.font = '800 42px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, W / 2, badge ? H * 0.52 : H * 0.42);

  ctx.fillStyle = '#F3DFAA';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, W / 2, badge ? H * 0.79 : H * 0.74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const LuxuryPendantLamp: React.FC<{
  position: [number, number, number];
  ceilingY: number;
  shadeColor?: string;
}> = ({ position, ceilingY, shadeColor = '#FFF8E7' }) => {
  const lampY = Math.min(ceilingY - 2.2, 4.9);
  const rodLen = Math.max(0.4, ceilingY - lampY - 0.15);

  return (
    <group position={[position[0], 0, position[2]]}>
      <mesh position={[0, lampY + rodLen / 2 + 0.15, 0]}>
        <cylinderGeometry args={[0.025, 0.025, rodLen, 8]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.28} />
      </mesh>
      <mesh position={[0, lampY, 0]}>
        <cylinderGeometry args={[0.36, 0.58, 0.28, 16, 1, true]} />
        <meshStandardMaterial
          color={shadeColor}
          emissive="#FFE4AD"
          emissiveIntensity={0.45}
          roughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, lampY - 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.58, 0.024, 6, 20]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.25} />
      </mesh>
      <mesh position={[0, lampY - 0.04, 0]}>
        <sphereGeometry args={[0.13, 10, 10]} />
        <meshBasicMaterial color="#FFF6DC" />
      </mesh>
      <pointLight
        position={[0, lampY - 0.35, 0]}
        intensity={7.2}
        distance={13}
        decay={2}
        color="#FFF0CF"
      />
    </group>
  );
};

/** Tanaman pot low-poly bergaya Kenney untuk dekorasi terang Grand Resort Hub */
const ResortPalmPot: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.34, 0.25, 0.64, 7]} />
      <meshStandardMaterial color="#E7DAC6" flatShading roughness={0.72} />
    </mesh>
    <mesh position={[0, 0.62, 0]}>
      <cylinderGeometry args={[0.37, 0.35, 0.08, 7]} />
      <meshStandardMaterial color="#D4AF37" flatShading metalness={0.55} roughness={0.35} />
    </mesh>
    <mesh position={[0, 0.85, 0]} castShadow>
      <cylinderGeometry args={[0.07, 0.1, 0.55, 6]} />
      <meshStandardMaterial color="#7C5332" flatShading roughness={0.85} />
    </mesh>
    {[0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2;
      return (
        <mesh
          key={i}
          position={[Math.sin(a) * 0.26, 1.24, Math.cos(a) * 0.26]}
          rotation={[0.45 * Math.cos(a), a, -0.45 * Math.sin(a)]}
          castShadow
        >
          <coneGeometry args={[0.22, 0.68, 5]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#2D8A5E' : '#3BA370'} flatShading roughness={0.75} />
        </mesh>
      );
    })}
  </group>
);

/** Pintu / Portal Bercahaya Interaktif antar ruangan */
const GlowingPortalArchway: React.FC<{
  portal: RoomPortalDef;
  isNearby: boolean;
  onEnter: (portal: RoomPortalDef) => void;
}> = ({ portal, isNearby, onEnter }) => {
  const shimmerRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const signTexture = useMemo(
    () =>
      createSignTexture(
        portal.title,
        portal.subtitle,
        portal.isCasino ? '#1B2E52' : '#241D15',
        portal.glowColor,
        portal.badge
      ),
    [portal]
  );

  useEffect(() => {
    return () => {
      signTexture.dispose();
    };
  }, [signTexture]);

  useFrame((state) => {
    if (!shimmerRef.current) return;
    const mat = shimmerRef.current.material as THREE.MeshBasicMaterial;
    const base = isNearby || hovered ? 0.44 : 0.26;
    mat.opacity = base + Math.sin(state.clock.elapsedTime * 3.2) * 0.08;
  });

  return (
    <group
      position={portal.position}
      rotation={[0, portal.rotationY, 0]}
      onClick={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onEnter(portal);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Pilar kiri & kanan */}
      {([-1.65, 1.65] as const).map((px) => (
        <mesh key={px} position={[px, 1.9, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.36, 3.8, 0.48]} />
          <meshStandardMaterial color={portal.frameColor} flatShading roughness={0.45} metalness={0.22} />
        </mesh>
      ))}
      {/* Balok atas gerbang */}
      <mesh position={[0, 3.92, 0]} castShadow>
        <boxGeometry args={[3.86, 0.4, 0.56]} />
        <meshStandardMaterial color="#D4AF37" flatShading metalness={0.62} roughness={0.3} />
      </mesh>
      {/* Bidang portal bercahaya */}
      <mesh ref={shimmerRef} position={[0, 1.88, 0.06]}>
        <planeGeometry args={[2.95, 3.62]} />
        <meshBasicMaterial
          color={portal.glowColor}
          transparent
          opacity={0.28}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {/* Bingkai cahaya tipis di dalam gerbang */}
      <mesh position={[0, 0.05, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.25, isNearby || hovered ? 1.52 : 1.4, 24]} />
        <meshBasicMaterial
          color={portal.glowColor}
          transparent
          opacity={isNearby || hovered ? 0.9 : 0.48}
          depthWrite={false}
        />
      </mesh>
      {/* Papan Nama Ruangan di atas portal */}
      <group position={[0, 4.75, 0.14]}>
        <mesh castShadow>
          <boxGeometry args={[3.95, 1.05, 0.14]} />
          <meshStandardMaterial color="#C8A27A" flatShading roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.08]}>
          <planeGeometry args={[3.8, 0.94]} />
          <meshBasicMaterial map={signTexture} />
        </mesh>
      </group>
    </group>
  );
};

/** Counter Top Up 3D (Cashier Desk) di Grand Atrium dengan NPC Kasir Kenney */
const CashierTopUpDesk3D: React.FC<{
  isNearby: boolean;
  onInteract: () => void;
}> = ({ isNearby, onInteract }) => {
  const [hovered, setHovered] = useState(false);

  const deskSignTex = useMemo(
    () =>
      createSignTexture(
        'CASHIER / TOP UP',
        'Simulasi Chip Gratis (For Fun)',
        '#144736',
        '#FACC15',
        'MOCK TOP UP'
      ),
    []
  );

  useEffect(() => {
    return () => deskSignTex.dispose();
  }, [deskSignTex]);

  return (
    <group
      position={CASHIER_DESK_POS}
      onClick={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onInteract();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Meja Kasir marmer-kayu emas */}
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.7, 1.12, 1.05]} />
        <meshStandardMaterial color="#275B47" flatShading roughness={0.52} />
      </mesh>
      {/* Permukaan countertop marmer terang */}
      <mesh position={[0, 1.16, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.9, 0.12, 1.24]} />
        <meshStandardMaterial color="#FBF6ED" flatShading roughness={0.35} />
      </mesh>
      {/* Trim emas depan */}
      <mesh position={[0, 0.88, 0.535]}>
        <boxGeometry args={[2.62, 0.08, 0.04]} />
        <meshStandardMaterial color="#D4AF37" flatShading metalness={0.72} roughness={0.28} />
      </mesh>
      {/* Tumpukan chip simulasi dekoratif di meja */}
      {[
        [-0.78, '#D97706'],
        [-0.6, '#1D4ED8'],
        [-0.42, '#B91C1C'],
      ].map(([cx, color], idx) => (
        <mesh key={idx} position={[cx as number, 1.32 + idx * 0.02, 0.22]} castShadow>
          <cylinderGeometry args={[0.075, 0.075, 0.16 + idx * 0.04, 10]} />
          <meshStandardMaterial color={color as string} flatShading roughness={0.4} />
        </mesh>
      ))}
      {/* Terminal layar mock kecil */}
      <mesh position={[0.72, 1.38, 0.1]} rotation={[-0.25, -0.35, 0]} castShadow>
        <boxGeometry args={[0.42, 0.3, 0.06]} />
        <meshStandardMaterial color="#1F2937" flatShading roughness={0.4} />
      </mesh>
      <mesh position={[0.71, 1.38, 0.132]} rotation={[-0.25, -0.35, 0]}>
        <planeGeometry args={[0.35, 0.22]} />
        <meshBasicMaterial color="#34D399" />
      </mesh>

      {/* Papan "Cashier / Top Up (Simulasi)" di atas counter */}
      {([-1.25, 1.25] as const).map((px) => (
        <mesh key={px} position={[px, 1.92, -0.45]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.5, 6]} />
          <meshStandardMaterial color="#D4AF37" flatShading metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      <group position={[0, 2.55, -0.45]}>
        <mesh castShadow>
          <boxGeometry args={[2.86, 0.82, 0.12]} />
          <meshStandardMaterial color="#D4AF37" flatShading metalness={0.65} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0, 0.07]}>
          <planeGeometry args={[2.74, 0.72]} />
          <meshBasicMaterial map={deskSignTex} />
        </mesh>
      </group>

      {/* NPC Kasir bergaya Kenney di belakang meja */}
      <group position={[0, 0, -0.82]}>
        <ToonAvatar3D config={CASHIER_NPC_AVATAR} pose="standing" scale={0.96} />
        <FloatingNameTag
          name="Kasir · Top Up"
          role="npc"
          subtext="Simulasi Gratis"
          position={[0, 1.56, 0]}
          hovered={hovered || isNearby}
          distanceFactor={9.2}
          zIndexRange={[10, 0]}
        />
      </group>

      {/* Cincin sorot lantai saat pemain mendekat / hover */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, 0.85]}>
        <ringGeometry args={[0.92, isNearby || hovered ? 1.15 : 1.04, 24]} />
        <meshBasicMaterial
          color="#F59E0B"
          transparent
          opacity={isNearby || hovered ? 0.88 : 0.4}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

/** NPC Security Bodyguard bergaya Kenney (jas hitam, aviator, tubuh lebih tegap, hover name "Security") */
const SecurityBodyguardNPC: React.FC<{
  position: [number, number, number];
  rotationY: number;
  alertShake?: boolean;
}> = ({ position, rotationY, alertShake = false }) => {
  const [hovered, setHovered] = useState(false);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!ref.current) return;
    if (alertShake) {
      ref.current.rotation.y = rotationY + Math.sin(state.clock.elapsedTime * 14) * 0.2;
    } else {
      ref.current.rotation.y = THREE.MathUtils.lerp(ref.current.rotation.y, rotationY, 0.12);
    }
  });

  return (
    <group
      ref={ref}
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <ToonAvatar3D
        config={BODYGUARD_NPC_AVATAR}
        pose="standing"
        scale={1.06}
        bodyWidthScale={1.24}
      />
      <FloatingNameTag
        name="Security"
        role="security"
        position={[0, 1.68, 0]}
        hovered={hovered || alertShake}
        distanceFactor={9.4}
        zIndexRange={[10, 0]}
      />
    </group>
  );
};

/** Showcase 2 Meja Poker VIP (siap untuk tahap berikutnya di dalam VIP Casino Room) */
const VipPokerShowcaseTable: React.FC<{ position: [number, number, number]; index: number }> = ({
  position,
  index,
}) => {
  const signTex = useMemo(
    () =>
      createSignTexture(
        `VIP POKER ${index + 1}`,
        "Texas Hold'em · Tahap Berikutnya",
        '#1C2541',
        '#60A5FA',
        'COMING SOON'
      ),
    [index]
  );

  useEffect(() => {
    return () => signTex.dispose();
  }, [signTex]);

  return (
    <group position={position}>
      {/* Meja oval poker mewah */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.45, 0.62, 0.82, 10]} />
        <meshStandardMaterial color="#3A2518" flatShading roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.86, 0]} scale={[1.38, 1, 0.9]} castShadow receiveShadow>
        <cylinderGeometry args={[1.42, 1.48, 0.16, 16]} />
        <meshStandardMaterial color="#704224" flatShading roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.95, 0]} scale={[1.35, 1, 0.86]} receiveShadow>
        <cylinderGeometry args={[1.22, 1.22, 0.04, 16]} />
        <meshStandardMaterial color="#1D4E89" flatShading roughness={0.85} />
      </mesh>
      {/* Tiang pembatas emas velvet */}
      {[
        [-2.0, -1.2],
        [2.0, -1.2],
        [-2.0, 1.2],
        [2.0, 1.2],
      ].map(([sx, sz], i) => (
        <mesh key={i} position={[sx, 0.52, sz]} castShadow>
          <cylinderGeometry args={[0.04, 0.08, 1.04, 8]} />
          <meshStandardMaterial color="#D4AF37" flatShading metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      {/* Papan Coming Soon di atas meja poker */}
      <group position={[0, 1.62, 0]}>
        <mesh>
          <boxGeometry args={[2.1, 0.56, 0.08]} />
          <meshStandardMaterial color="#D4AF37" flatShading metalness={0.65} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <planeGeometry args={[2.0, 0.48]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
        <mesh position={[0, 0, -0.045]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.0, 0.48]} />
          <meshBasicMaterial map={signTex} />
        </mesh>
      </group>
    </group>
  );
};

interface BrightLoungeEnvironmentProps {
  currentRoom: RoomId;
  isSoloRoom: boolean;
  tablePositions: [number, number, number][];
  isMobileGPU?: boolean;
  nearbyPortalId?: string | null;
  nearbyCashier?: boolean;
  securityAlertActive?: boolean;
  hideVipDoorGuards?: boolean;
  onEnterPortal?: (portal: RoomPortalDef) => void;
  onInteractCashier?: () => void;
}

export const BrightLoungeEnvironment: React.FC<BrightLoungeEnvironmentProps> = ({
  currentRoom,
  isSoloRoom,
  tablePositions,
  isMobileGPU = false,
  nearbyPortalId = null,
  nearbyCashier = false,
  securityAlertActive = false,
  hideVipDoorGuards = false,
  onEnterPortal,
  onInteractCashier,
}) => {
  const dim = ROOM_DIMENSIONS[currentRoom];
  const halfW = isSoloRoom ? SOLO_HALF_W : dim.halfW;
  const halfD = isSoloRoom ? SOLO_HALF_D : dim.halfD;
  const height = isSoloRoom ? SOLO_HEIGHT : dim.height;
  const width = halfW * 2;
  const depth = halfD * 2;

  const theme = ROOM_THEMES[currentRoom];
  const portals = isSoloRoom ? [] : ROOM_PORTALS[currentRoom];

  const floorTexture = useMemo(
    () =>
      createFloorTexture(
        theme.floorBase,
        theme.floorShades,
        Math.round(width / 3.5),
        Math.round(depth / 3.5)
      ),
    [theme.floorBase, theme.floorShades, width, depth]
  );

  const roomBannerTex = useMemo(
    () =>
      createSignTexture(
        theme.bannerTitle,
        theme.bannerSubtitle,
        theme.bannerBg,
        theme.bannerAccent
      ),
    [theme]
  );

  useEffect(() => {
    return () => {
      floorTexture.dispose();
      roomBannerTex.dispose();
    };
  }, [floorTexture, roomBannerTex]);

  return (
    <group>
      {/* Background & Fog Terang Nyaman */}
      <color attach="background" args={[theme.bg]} />
      <fog attach="fog" args={[theme.bg, isSoloRoom ? 24 : 34, isSoloRoom ? 54 : 74]} />

      {/* Pencahayaan Cerah & Hangat */}
      <ambientLight intensity={0.82} color="#FFFDF8" />
      <hemisphereLight args={['#FFF9F0', '#D9CBB8', 0.94]} />
      <directionalLight
        position={[11, 17, 11]}
        intensity={1.12}
        color="#FFF5E1"
        castShadow
        shadow-mapSize={isMobileGPU ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-11, 10, -10]} intensity={0.38} color="#EEF5FF" />

      {/* Lantai Utama pada Y = 0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial map={floorTexture} roughness={0.78} metalness={0.04} />
      </mesh>

      {/* === 4 DINDING (FrontSide menghadap ke dalam agar anti-clipping) === */}
      {/* Dinding Utara (-Z) */}
      <group position={[0, height / 2, -halfD]}>
        <mesh receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial color={theme.wallColor} roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[width, 1.9]} />
          <meshStandardMaterial color={theme.wainscotColor} roughness={0.68} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[width, 0.14]} />
          <meshStandardMaterial color={theme.trimColor} metalness={0.6} roughness={0.34} side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* Dinding Selatan (+Z) */}
      <group position={[0, height / 2, halfD]} rotation={[0, Math.PI, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial color={theme.wallColor} roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[width, 1.9]} />
          <meshStandardMaterial color={theme.wainscotColor} roughness={0.68} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[width, 0.14]} />
          <meshStandardMaterial color={theme.trimColor} metalness={0.6} roughness={0.34} side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* Dinding Barat (-X) */}
      <group position={[-halfW, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[depth, height]} />
          <meshStandardMaterial color={theme.wallColor} roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[depth, 1.9]} />
          <meshStandardMaterial color={theme.wainscotColor} roughness={0.68} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[depth, 0.14]} />
          <meshStandardMaterial color={theme.trimColor} metalness={0.6} roughness={0.34} side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* Dinding Timur (+X) */}
      <group position={[halfW, height / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[depth, height]} />
          <meshStandardMaterial color={theme.wallColor} roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[depth, 1.9]} />
          <meshStandardMaterial color={theme.wainscotColor} roughness={0.68} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[depth, 0.14]} />
          <meshStandardMaterial color={theme.trimColor} metalness={0.6} roughness={0.34} side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* Plafon Terang + Skylight */}
      <group position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <planeGeometry args={[width, depth]} />
          <meshStandardMaterial color={theme.ceilingColor} roughness={0.9} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[isSoloRoom ? 7 : width * 0.48, isSoloRoom ? 7 : depth * 0.44]} />
          <meshBasicMaterial color="#FFFDF7" side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* Banner Identitas Ruangan Menggantung di Utara */}
      {!isSoloRoom && (
        <group position={[0, height - 1.55, -halfD + 0.5]}>
          <mesh castShadow>
            <boxGeometry args={[6.8, 1.45, 0.14]} />
            <meshStandardMaterial color="#D4AF37" flatShading metalness={0.6} roughness={0.34} />
          </mesh>
          <mesh position={[0, 0, 0.08]}>
            <planeGeometry args={[6.6, 1.32]} />
            <meshBasicMaterial map={roomBannerTex} />
          </mesh>
        </group>
      )}

      {/* === DEKORASI & FITUR KHUSUS PER RUANGAN === */}
      {!isSoloRoom && currentRoom === 'grand_atrium' && (
        <group>
          {/* Medallion Pusat Grand Atrium */}
          <group position={[0, 0.025, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <circleGeometry args={[3.8, 36]} />
              <meshStandardMaterial color="#F1E7D6" roughness={0.84} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
              <ringGeometry args={[3.5, 3.78, 36]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.65} roughness={0.3} />
            </mesh>
          </group>

          {/* Karpet penuntun ke 3 pintu ruangan */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -7.2]} receiveShadow>
            <planeGeometry args={[3.4, 7.6]} />
            <meshStandardMaterial color="#8E2424" roughness={0.9} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8.4, 0.02, 0]} receiveShadow>
            <planeGeometry args={[9.4, 2.8]} />
            <meshStandardMaterial color="#1E6B52" roughness={0.9} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8.4, 0.02, 0]} receiveShadow>
            <planeGeometry args={[9.4, 2.8]} />
            <meshStandardMaterial color="#9E2A2B" roughness={0.9} />
          </mesh>

          {/* Tiang Penunjuk Arah 3 Ruangan di tengah Atrium */}
          <group position={[0, 0, -2.2]}>
            <mesh position={[0, 1.15, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.14, 2.3, 8]} />
              <meshStandardMaterial color="#8B5E34" flatShading roughness={0.55} />
            </mesh>
            <mesh position={[0, 2.35, 0]} castShadow>
              <icosahedronGeometry args={[0.18, 0]} />
              <meshStandardMaterial color="#D4AF37" flatShading metalness={0.75} roughness={0.25} />
            </mesh>
            {/* Panah penunjuk 3 arah */}
            <mesh position={[-0.62, 1.95, 0]} castShadow>
              <boxGeometry args={[1.1, 0.24, 0.08]} />
              <meshStandardMaterial color="#1B6E52" flatShading roughness={0.5} />
            </mesh>
            <mesh position={[0.62, 1.65, 0]} castShadow>
              <boxGeometry args={[1.1, 0.24, 0.08]} />
              <meshStandardMaterial color="#9E2A2B" flatShading roughness={0.5} />
            </mesh>
            <mesh position={[0, 2.15, -0.45]} castShadow>
              <boxGeometry args={[0.08, 0.24, 0.95]} />
              <meshStandardMaterial color="#1D4E89" flatShading roughness={0.5} />
            </mesh>
          </group>

          {/* Counter Top Up 3D (Cashier Desk) tepat di samping pintu VIP Casino */}
          <CashierTopUpDesk3D
            isNearby={nearbyCashier}
            onInteract={() => onInteractCashier?.()}
          />

          {/* 2 Security Bodyguard menjaga pintu VIP Casino di Grand Atrium */}
          {ATRIUM_GUARD_POSITIONS.map((pos, idx) => (
            <SecurityBodyguardNPC
              key={`atrium-guard-${idx}`}
              position={pos}
              rotationY={0}
              alertShake={securityAlertActive}
            />
          ))}

          {/* Tanaman resort di sudut Atrium */}
          {[
            [-11.8, 0, -9.8],
            [11.8, 0, -9.8],
            [-11.8, 0, 9.8],
            [11.8, 0, 9.8],
          ].map((pos, i) => (
            <ResortPalmPot key={`palm-${i}`} position={pos as [number, number, number]} />
          ))}

          {/* Lampu gantung tengah Atrium */}
          <LuxuryPendantLamp position={[0, 0, 0]} ceilingY={height} />
          <LuxuryPendantLamp position={[-5.4, 0, -7.8]} ceilingY={height} />
          <LuxuryPendantLamp position={[5.4, 0, -7.8]} ceilingY={height} />
        </group>
      )}

      {!isSoloRoom && currentRoom === 'classic_board_lounge' && (
        <group>
          {/* Karpet Zona Catur (Barat) & Zona Mahjong (Timur) */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-7.6, 0.024, -0.2]} receiveShadow>
            <planeGeometry args={[10.5, 13.8]} />
            <meshStandardMaterial color="#C6A37D" roughness={0.92} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[7.6, 0.024, -0.2]} receiveShadow>
            <planeGeometry args={[10.5, 13.8]} />
            <meshStandardMaterial color="#1E6B52" roughness={0.92} />
          </mesh>
          {[
            [-13.2, 0, -9.5],
            [13.2, 0, -9.5],
            [-13.2, 0, 9.5],
            [13.2, 0, 9.5],
          ].map((pos, i) => (
            <ResortPalmPot key={`board-palm-${i}`} position={pos as [number, number, number]} />
          ))}
        </group>
      )}

      {!isSoloRoom && currentRoom === 'card_club_room' && (
        <group>
          {/* Karpet klub kartu elegan */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, -1.6]} receiveShadow>
            <planeGeometry args={[18.5, 10.5]} />
            <meshStandardMaterial color="#8A2E2E" roughness={0.92} />
          </mesh>
          {[
            [-11.2, 0, -8.5],
            [11.2, 0, -8.5],
            [-11.2, 0, 8.5],
            [11.2, 0, 8.5],
          ].map((pos, i) => (
            <ResortPalmPot key={`card-palm-${i}`} position={pos as [number, number, number]} />
          ))}
        </group>
      )}

      {!isSoloRoom && currentRoom === 'vip_casino_room' && (
        <group>
          {/* Karpet VIP Casino mewah: Royal Sapphire (area Blackjack) & Crimson Velvet (area Poker) */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, -4.4]} receiveShadow>
            <planeGeometry args={[24.5, 9.6]} />
            <meshStandardMaterial color="#1B3E73" roughness={0.9} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 4.4]} receiveShadow>
            <planeGeometry args={[24.5, 7.6]} />
            <meshStandardMaterial color="#7D1D2B" roughness={0.9} />
          </mesh>
          {/* Karpet jalur emas tengah */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 1.5]} receiveShadow>
            <planeGeometry args={[3.4, 20.5]} />
            <meshStandardMaterial color="#9E2231" roughness={0.88} />
          </mesh>

          {/* 2 Meja Poker VIP (area siap untuk tahap berikutnya) */}
          {VIP_POKER_PREVIEW_POSITIONS.map((pos, idx) => (
            <VipPokerShowcaseTable key={`vip-poker-${idx}`} position={pos} index={idx} />
          ))}

          {/* 2 Security Bodyguard di pintu VIP Casino (sembunyikan sementara saat cutscene pengawalan aktif) */}
          {!hideVipDoorGuards &&
            VIP_DOOR_GUARD_POSITIONS.map((pos, idx) => (
              <SecurityBodyguardNPC
                key={`vip-guard-${idx}`}
                position={pos}
                rotationY={Math.PI}
              />
            ))}

          {[
            [-14.2, 0, -10.5],
            [14.2, 0, -10.5],
            [-14.2, 0, 10.5],
            [14.2, 0, 10.5],
          ].map((pos, i) => (
            <ResortPalmPot key={`vip-palm-${i}`} position={pos as [number, number, number]} />
          ))}
        </group>
      )}

      {isSoloRoom && (
        <group position={[0, 0.025, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.4, 8.4]} />
            <meshStandardMaterial color="#1E654E" roughness={0.92} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.015, 0]}>
            <ringGeometry args={[5.5, 5.72, 4]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.6} roughness={0.35} />
          </mesh>
        </group>
      )}

      {/* Portal Bercahaya Interaktif per Ruangan */}
      {portals.map((portal) => (
        <GlowingPortalArchway
          key={portal.id}
          portal={portal}
          isNearby={nearbyPortalId === portal.id}
          onEnter={(p) => onEnterPortal?.(p)}
        />
      ))}

      {/* Lampu Gantung Hangat di Atas Setiap Meja */}
      {tablePositions.map((pos, idx) => (
        <LuxuryPendantLamp key={`lamp-${idx}`} position={pos} ceilingY={height} />
      ))}
    </group>
  );
};
