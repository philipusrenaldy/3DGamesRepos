import React, { Suspense, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import type { ResortAnnouncement, RoomId } from '@3dgames/shared';
import { BLENDER_MODELS } from '../assets/blenderAssets';
import { BlenderStaticModel } from '../assets/BlenderModels';
import {
  BODYGUARD_NPC_AVATAR,
  CASHIER_NPC_AVATAR,
  ToonAvatar3D,
} from '../avatar/ToonAvatar3D';
import { FloatingNameTag } from '../components/FloatingNameTag';
import { LiveWinTickerBoard3D } from './LiveWinTickerBoard3D';
import {
  ATRIUM_GUARD_POSITIONS,
  ATRIUM_SOFA_LOUNGES,
  CASHIER_DESK_POS,
  LIVE_WIN_BOARD_POS,
  RoomPortalDef,
  SOLO_HALF_D,
  SOLO_HALF_W,
  SOLO_HEIGHT,
} from './loungeLayout';

function createZoneBannerTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const W = 768;
  const H = 180;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(46, H / 2, 10, 0, Math.PI * 2);
  ctx.arc(W - 46, H / 2, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFDF7';
  ctx.font = '800 44px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, W / 2, H * 0.39);

  ctx.fillStyle = '#F3DFAA';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, W / 2, H * 0.74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const ZoneHeaderSign3D: React.FC<{
  title: string;
  subtitle: string;
  bgHex: string;
  accentHex: string;
  position: [number, number, number];
  rotationY?: number;
  width?: number;
}> = ({ title, subtitle, bgHex, accentHex, position, rotationY = 0, width = 4.6 }) => {
  const tex = useMemo(
    () => createZoneBannerTexture(title, subtitle, bgHex, accentHex),
    [title, subtitle, bgHex, accentHex]
  );

  useEffect(() => () => tex.dispose(), [tex]);

  const height = width * (180 / 768);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh>
        <boxGeometry args={[width + 0.16, height + 0.16, 0.12]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.68} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, 0.068]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      <mesh position={[0, 0, -0.068]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
};

/** Blender Cashier Desk (0.90m height) + 1 Functional Cashier NPC */
const BlenderCashierStation: React.FC<{
  isNearby: boolean;
  onInteract: () => void;
}> = ({ isNearby, onInteract }) => {
  const [hovered, setHovered] = useState(false);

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
      <Suspense fallback={null}>
        <BlenderStaticModel url={BLENDER_MODELS.cashierDesk} castShadow receiveShadow />
      </Suspense>

      {/* Overhead Cashier Sign */}
      <ZoneHeaderSign3D
        title="CASHIER / TOP UP"
        subtitle="Isi Chip Simulasi Gratis (For Fun)"
        bgHex="#144736"
        accentHex="#FACC15"
        position={[0, 2.75, 0]}
        width={3.6}
      />

      {/* Interactive floor highlight ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 1.35]}>
        <ringGeometry args={[0.92, isNearby || hovered ? 1.18 : 1.08, 32]} />
        <meshBasicMaterial
          color="#FACC15"
          transparent
          opacity={isNearby || hovered ? 0.92 : 0.45}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-3}
        />
      </mesh>

      {/* 1 Functional Cashier NPC standing cleanly behind 0.90m marble counter */}
      <group position={[0, 0, -0.92]}>
        <ToonAvatar3D
          config={CASHIER_NPC_AVATAR}
          pose="standing"
          scale={0.98}
          renderHeadOverlay={(headTopY) => (
            <FloatingNameTag
              name="Kasir Top Up"
              role="npc"
              subtext="Isi Chip Gratis"
              position={[0, headTopY + 0.18, 0]}
              hovered={hovered || isNearby}
              distanceFactor={9.2}
              zIndexRange={[10, 0]}
            />
          )}
        />
      </group>
    </group>
  );
};

/** 2 Functional Security Bodyguards at the Open Velvet-Rope VIP Casino Archway */
const VipCasinoBodyguards: React.FC<{ alertActive: boolean }> = ({ alertActive }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <group>
      {ATRIUM_GUARD_POSITIONS.map((pos, idx) => (
        <group
          key={idx}
          position={pos}
          rotation={[0, -Math.PI / 2, 0]}
          onPointerOver={() => setHoveredIdx(idx)}
          onPointerOut={() => setHoveredIdx(null)}
        >
          <ToonAvatar3D
            config={BODYGUARD_NPC_AVATAR}
            pose="standing"
            scale={1.06}
            bodyWidthScale={1.18}
            renderHeadOverlay={(headTopY) => (
              <FloatingNameTag
                name="Security"
                role="security"
                subtext={alertActive ? 'Saldo $0 · Akses Ditolak' : 'VIP Casino Guard'}
                position={[0, headTopY + 0.18, 0]}
                hovered={alertActive || hoveredIdx === idx}
                distanceFactor={9.4}
                zIndexRange={[12, 0]}
              />
            )}
          />
        </group>
      ))}
    </group>
  );
};

const PLANT_POSITIONS: readonly [number, number, number][] = [
  [-5.6, 0, -10.6],
  [5.6, 0, -10.6],
  [-6.8, 0, 15.6],
  [6.8, 0, 15.6],
  [-25.6, 0, 17.4],
  [-25.6, 0, -17.4],
  [25.6, 0, 17.4],
  [25.6, 0, -17.4],
];

/** Bright cozy private room used only when playing Solo VS CPU */
const SoloVipRoomShell: React.FC = () => (
  <group>
    <mesh position={[0, -0.05, 0]} receiveShadow>
      <boxGeometry args={[SOLO_HALF_W * 2, 0.1, SOLO_HALF_D * 2]} />
      <meshStandardMaterial color="#EBE1D0" roughness={0.5} />
    </mesh>
    {/* Inward-facing FrontSide cream walls */}
    <mesh position={[0, SOLO_HEIGHT / 2, -SOLO_HALF_D]}>
      <planeGeometry args={[SOLO_HALF_W * 2, SOLO_HEIGHT]} />
      <meshStandardMaterial color="#F7F1E6" roughness={0.7} />
    </mesh>
    <mesh position={[0, SOLO_HEIGHT / 2, SOLO_HALF_D]} rotation={[0, Math.PI, 0]}>
      <planeGeometry args={[SOLO_HALF_W * 2, SOLO_HEIGHT]} />
      <meshStandardMaterial color="#F7F1E6" roughness={0.7} />
    </mesh>
    <mesh position={[-SOLO_HALF_W, SOLO_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[SOLO_HALF_D * 2, SOLO_HEIGHT]} />
      <meshStandardMaterial color="#F7F1E6" roughness={0.7} />
    </mesh>
    <mesh position={[SOLO_HALF_W, SOLO_HEIGHT / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
      <planeGeometry args={[SOLO_HALF_D * 2, SOLO_HEIGHT]} />
      <meshStandardMaterial color="#F7F1E6" roughness={0.7} />
    </mesh>
    <mesh position={[0, SOLO_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <planeGeometry args={[SOLO_HALF_W * 2, SOLO_HALF_D * 2]} />
      <meshStandardMaterial color="#FCF8F0" roughness={0.8} />
    </mesh>
    <Suspense fallback={null}>
      <BlenderStaticModel url={BLENDER_MODELS.pottedPlant} position={[-9.5, 0, -9.5]} />
      <BlenderStaticModel url={BLENDER_MODELS.pottedPlant} position={[9.5, 0, -9.5]} />
    </Suspense>
  </group>
);

export interface BrightLoungeEnvironmentProps {
  currentRoom: RoomId;
  isSoloRoom?: boolean;
  tablePositions?: readonly [number, number, number][];
  announcements?: ResortAnnouncement[];
  isMobileGPU?: boolean;
  graphicsQuality?: 'high' | 'medium';
  nearbyPortalId?: string | null;
  nearbyCashier?: boolean;
  securityAlertActive?: boolean;
  hideVipDoorGuards?: boolean;
  onEnterPortal?: (portal: RoomPortalDef) => void;
  onInteractCashier?: () => void;
}

export const BrightLoungeEnvironment: React.FC<BrightLoungeEnvironmentProps> = ({
  isSoloRoom = false,
  announcements = [],
  isMobileGPU = false,
  graphicsQuality = 'high',
  nearbyCashier = false,
  securityAlertActive = false,
  hideVipDoorGuards = false,
  onInteractCashier,
}) => {
  const highShadows = graphicsQuality === 'high' && !isMobileGPU;
  const shadowMapSize = highShadows ? 2048 : 1024;

  return (
    <group>
      <color attach="background" args={['#F2ECE0']} />
      <fog attach="fog" args={['#F2ECE0', 38, 86]} />

      {/* Warm Bright Daylight Skylight Illumination */}
      <ambientLight intensity={0.82} color="#FFFBF4" />
      <hemisphereLight args={['#FFFDF8', '#D8C7AF', 0.95]} />
      <directionalLight
        position={[14, 24, 14]}
        intensity={1.25}
        color="#FFF6E6"
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={24}
        shadow-camera-bottom={-24}
        shadow-camera-near={2}
        shadow-camera-far={65}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-16, 16, -12]} intensity={0.48} color="#EAF2FF" />
      {/* Warm central chandelier glow */}
      <pointLight position={[0, 8.2, 0]} intensity={16} distance={34} decay={1.6} color="#FFE9BD" />

      {isSoloRoom ? (
        <SoloVipRoomShell />
      ) : (
        <group>
          {/* 1. Unified Blender Grand Open-Plan Resort / Theater Hall */}
          <Suspense fallback={null}>
            <BlenderStaticModel
              url={BLENDER_MODELS.grandHall}
              castShadow={false}
              receiveShadow
            />
          </Suspense>

          {/* 2. Luxury Lounge Sofas & Potted Palm Plants (Blender GLBs) */}
          <Suspense fallback={null}>
            {ATRIUM_SOFA_LOUNGES.map((sofa) => (
              <BlenderStaticModel
                key={sofa.id}
                url={BLENDER_MODELS.loungeSofa}
                position={sofa.position}
                rotation={[0, sofa.rotationY, 0]}
                castShadow={highShadows}
                receiveShadow
              />
            ))}
            {PLANT_POSITIONS.map((pos, idx) => (
              <BlenderStaticModel
                key={idx}
                url={BLENDER_MODELS.pottedPlant}
                position={pos}
                rotation={[0, idx * 0.9, 0]}
                castShadow={highShadows}
                receiveShadow
              />
            ))}
          </Suspense>

          {/* 3. Central Atrium Cashier / Top-Up Station (0.90m desk + 1 Cashier NPC) */}
          <BlenderCashierStation
            isNearby={nearbyCashier}
            onInteract={() => onInteractCashier?.()}
          />

          {/* 4. Main North Wall Live Big Win Screen */}
          <LiveWinTickerBoard3D
            position={LIVE_WIN_BOARD_POS}
            announcements={announcements}
          />

          {/* 5. Open Wing Overhead Signage (Visible from Central Atrium) */}
          <ZoneHeaderSign3D
            title="VIP CASINO WING"
            subtitle="Blackjack · Texas Hold'em Poker · Memakai Chip"
            bgHex="#172A4D"
            accentHex="#FBBF24"
            position={[8.4, 4.95, -9.0]}
            rotationY={-Math.PI / 2}
            width={5.2}
          />
          <ZoneHeaderSign3D
            title="CLASSIC LOUNGE"
            subtitle="2 Meja Catur · 2 Meja Mahjong · Gratis"
            bgHex="#1B5942"
            accentHex="#34D399"
            position={[-16.5, 4.6, 10.0]}
            rotationY={Math.PI / 2}
            width={4.8}
          />
          <ZoneHeaderSign3D
            title="BOARD GAMES AREA"
            subtitle="Ludo · Ular Tangga · Othello · Gratis"
            bgHex="#0F5C56"
            accentHex="#2DD4BF"
            position={[-15.5, 4.6, -10.0]}
            rotationY={Math.PI / 2}
            width={4.8}
          />
          <ZoneHeaderSign3D
            title="CARD CLUB AREA"
            subtitle="2 Meja Capsa Banting · Gratis"
            bgHex="#7A2326"
            accentHex="#FB7185"
            position={[17.5, 4.6, 9.6]}
            rotationY={-Math.PI / 2}
            width={4.6}
          />

          {/* 6. 2 Functional Security Bodyguards at Open Velvet-Rope VIP Gate (NO Ambient NPCs!) */}
          {!hideVipDoorGuards && <VipCasinoBodyguards alertActive={securityAlertActive} />}
        </group>
      )}
    </group>
  );
};
