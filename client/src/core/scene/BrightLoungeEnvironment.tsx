import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  LOUNGE_HALF_D,
  LOUNGE_HALF_W,
  LOUNGE_HEIGHT,
  LOUNGE_ZONES,
  SOLO_HALF_D,
  SOLO_HALF_W,
  SOLO_HEIGHT,
} from './loungeLayout';

/**
 * Tekstur lantai kayu parket terang (#E3D5C0) yang hangat dan halus secara prosedural.
 */
function createLightParquetTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E3D5C0';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const plankW = size / cols;
  const plankH = size / rows;

  const shades = ['#E6D8C3', '#DFCEB6', '#E9DEC9', '#D9C6AC', '#E4D5BF'];

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (plankW / 2);
    for (let c = -1; c <= cols; c++) {
      const x = c * plankW + offset;
      const y = r * plankH;
      ctx.fillStyle = shades[(r * 3 + Math.abs(c) * 2) % shades.length];
      ctx.fillRect(x, y, plankW - 1.5, plankH - 1.5);

      // Serat kayu halus
      ctx.strokeStyle = 'rgba(155, 118, 78, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gy = y + ((g + 1) * plankH) / 4;
        ctx.beginPath();
        ctx.moveTo(x + 4, gy);
        ctx.lineTo(x + plankW - 6, gy + ((g % 2 === 0 ? 1 : -1) * 1.5));
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 9);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tekstur papan nama zona elegan untuk digantung di atas tiap zona game.
 */
function createZoneBannerTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const W = 768;
  const H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);

  // Bingkai emas ganda
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = 'rgba(255, 245, 220, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  // Dot aksen kiri kanan
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(58, H / 2, 12, 0, Math.PI * 2);
  ctx.arc(W - 58, H / 2, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFDF7';
  ctx.font = '800 48px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, W / 2, H * 0.43);

  ctx.fillStyle = '#F3DFAA';
  ctx.font = '600 25px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, W / 2, H * 0.74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lampu gantung mewah (warm golden chandelier pendant) di atas meja.
 */
const LuxuryPendantLamp: React.FC<{ position: [number, number, number]; ceilingY: number }> = ({
  position,
  ceilingY,
}) => {
  const lampY = Math.min(ceilingY - 2.3, 4.9);
  const rodLen = Math.max(0.4, ceilingY - lampY - 0.15);

  return (
    <group position={[position[0], 0, position[2]]}>
      {/* Batang gantung emas */}
      <mesh position={[0, lampY + rodLen / 2 + 0.15, 0]}>
        <cylinderGeometry args={[0.025, 0.025, rodLen, 10]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.28} />
      </mesh>
      {/* Kap lampu krem-emas */}
      <mesh position={[0, lampY, 0]}>
        <cylinderGeometry args={[0.38, 0.62, 0.28, 24, 1, true]} />
        <meshStandardMaterial
          color="#FFF8E7"
          emissive="#FFE4AD"
          emissiveIntensity={0.45}
          roughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Ring bingkai emas */}
      <mesh position={[0, lampY - 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.025, 8, 28]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.78} roughness={0.25} />
      </mesh>
      {/* Bohlam hangat */}
      <mesh position={[0, lampY - 0.04, 0]}>
        <sphereGeometry args={[0.14, 14, 14]} />
        <meshBasicMaterial color="#FFF6DC" />
      </mesh>
      {/* Cahaya lokal lembut di atas meja */}
      <pointLight
        position={[0, lampY - 0.35, 0]}
        intensity={7.5}
        distance={13}
        decay={2}
        color="#FFF0CF"
      />
    </group>
  );
};

interface BrightLoungeEnvironmentProps {
  isSoloRoom: boolean;
  tablePositions: [number, number, number][];
  isMobileGPU?: boolean;
}

export const BrightLoungeEnvironment: React.FC<BrightLoungeEnvironmentProps> = ({
  isSoloRoom,
  tablePositions,
  isMobileGPU = false,
}) => {
  const halfW = isSoloRoom ? SOLO_HALF_W : LOUNGE_HALF_W;
  const halfD = isSoloRoom ? SOLO_HALF_D : LOUNGE_HALF_D;
  const height = isSoloRoom ? SOLO_HEIGHT : LOUNGE_HEIGHT;
  const width = halfW * 2;
  const depth = halfD * 2;

  const parquetTexture = useMemo(() => createLightParquetTexture(), []);

  const zoneBanners = useMemo(() => {
    return LOUNGE_ZONES.map((z) => ({
      gameId: z.gameId,
      texture: createZoneBannerTexture(z.title, z.subtitle, z.bannerBg, z.accentHex),
    }));
  }, []);

  useEffect(() => {
    return () => {
      parquetTexture.dispose();
      zoneBanners.forEach((b) => b.texture.dispose());
    };
  }, [parquetTexture, zoneBanners]);

  return (
    <group>
      {/* Background & Fog Terang Hangat (Daylight Luxury Resort) */}
      <color attach="background" args={['#F1EAE0']} />
      <fog attach="fog" args={['#F1EAE0', isSoloRoom ? 24 : 38, isSoloRoom ? 54 : 82]} />

      {/* Pencahayaan Cerah, Hangat & Nyaman di Mata */}
      <ambientLight intensity={0.78} color="#FFFDF8" />
      <hemisphereLight args={['#FFF9F0', '#D9CBB8', 0.92]} />
      <directionalLight
        position={[12, 18, 12]}
        intensity={1.12}
        color="#FFF5E1"
        castShadow
        shadow-mapSize={isMobileGPU ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-12, 11, -10]} intensity={0.38} color="#EEF5FF" />

      {/* Lantai Utama Kayu Parket Terang (#E3D5C0) pada Y = 0 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial map={parquetTexture} roughness={0.78} metalness={0.04} />
      </mesh>

      {/* === DINDING RUANGAN: HANYA FrontSide MENGHADAP KE DALAM (ANTI BLACK-SCREEN WALL CLIPPING!) === */}
      {/* Dinding Utara (-Z, menghadap +Z) */}
      <group position={[0, height / 2, -halfD]} rotation={[0, 0, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial color="#F5EFE6" roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        {/* Wainscoting / Panel kayu ek hangat bawah */}
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[width, 1.9]} />
          <meshStandardMaterial
            color="#C8A27A"
            roughness={0.68}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
        {/* Lis emas horizontal */}
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[width, 0.14]} />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.62}
            roughness={0.34}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        {/* Jendela besar bercahaya matahari lembut */}
        {(isSoloRoom ? [-4.5, 0, 4.5] : [-14, -7, 0, 7, 14]).map((wx, idx) => (
          <group key={idx} position={[wx, 0.65, 0.04]}>
            <mesh>
              <planeGeometry args={[3.4, 3.8]} />
              <meshBasicMaterial color="#FFFDF4" side={THREE.FrontSide} />
            </mesh>
            {/* Bingkai kayu jendela */}
            <mesh position={[0, 1.94, 0.02]}>
              <planeGeometry args={[3.65, 0.16]} />
              <meshStandardMaterial color="#C8A27A" roughness={0.65} side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, -1.94, 0.02]}>
              <planeGeometry args={[3.65, 0.16]} />
              <meshStandardMaterial color="#C8A27A" roughness={0.65} side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.1, 3.8]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.55} roughness={0.35} side={THREE.FrontSide} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dinding Selatan (+Z, menghadap -Z) */}
      <group position={[0, height / 2, halfD]} rotation={[0, Math.PI, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial color="#F5EFE6" roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[width, 1.9]} />
          <meshStandardMaterial
            color="#C8A27A"
            roughness={0.68}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[width, 0.14]} />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.62}
            roughness={0.34}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        {(isSoloRoom ? [-4.5, 0, 4.5] : [-14, -7, 0, 7, 14]).map((wx, idx) => (
          <group key={idx} position={[wx, 0.65, 0.04]}>
            <mesh>
              <planeGeometry args={[3.4, 3.8]} />
              <meshBasicMaterial color="#FFFDF4" side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.1, 3.8]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.55} roughness={0.35} side={THREE.FrontSide} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dinding Barat (-X, menghadap +X) */}
      <group position={[-halfW, height / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[depth, height]} />
          <meshStandardMaterial color="#F3ECE1" roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[depth, 1.9]} />
          <meshStandardMaterial
            color="#C8A27A"
            roughness={0.68}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[depth, 0.14]} />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.62}
            roughness={0.34}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        {(isSoloRoom ? [-4, 4] : [-9, 0, 9]).map((wz, idx) => (
          <group key={idx} position={[wz, 0.65, 0.04]}>
            <mesh>
              <planeGeometry args={[3.4, 3.8]} />
              <meshBasicMaterial color="#FFFDF4" side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.1, 3.8]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.55} roughness={0.35} side={THREE.FrontSide} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Dinding Timur (+X, menghadap -X) */}
      <group position={[halfW, height / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[depth, height]} />
          <meshStandardMaterial color="#F3ECE1" roughness={0.86} side={THREE.FrontSide} />
        </mesh>
        <mesh position={[0, -height / 2 + 0.95, 0.03]}>
          <planeGeometry args={[depth, 1.9]} />
          <meshStandardMaterial
            color="#C8A27A"
            roughness={0.68}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
        <mesh position={[0, -height / 2 + 1.92, 0.05]}>
          <planeGeometry args={[depth, 0.14]} />
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.62}
            roughness={0.34}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-2}
          />
        </mesh>
        {(isSoloRoom ? [-4, 4] : [-9, 0, 9]).map((wz, idx) => (
          <group key={idx} position={[wz, 0.65, 0.04]}>
            <mesh>
              <planeGeometry args={[3.4, 3.8]} />
              <meshBasicMaterial color="#FFFDF4" side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[0.1, 3.8]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.55} roughness={0.35} side={THREE.FrontSide} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Plafon Terang + Skylight Matahari (FrontSide menghadap bawah) */}
      <group position={[0, height, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh>
          <planeGeometry args={[width, depth]} />
          <meshStandardMaterial color="#F8F3EA" roughness={0.9} side={THREE.FrontSide} />
        </mesh>
        {/* Panel Skylight bercahaya lembut di tengah plafon */}
        <mesh position={[0, 0, 0.04]}>
          <planeGeometry args={[isSoloRoom ? 7 : 18, isSoloRoom ? 7 : 10]} />
          <meshBasicMaterial color="#FFFDF7" side={THREE.FrontSide} />
        </mesh>
      </group>

      {/* === KARPET ZONA & PAPAN NAMA ZONA (Hanya di Grand Lounge) === */}
      {!isSoloRoom ? (
        <group>
          {/* Medallion Atrium Tengah (Spawn Area) */}
          <group position={[0, 0.025, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <circleGeometry args={[3.2, 48]} />
              <meshStandardMaterial
                color="#EFE5D4"
                roughness={0.85}
                polygonOffset
                polygonOffsetFactor={-1}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
              <ringGeometry args={[2.95, 3.18, 48]} />
              <meshStandardMaterial
                color="#D4AF37"
                metalness={0.62}
                roughness={0.32}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.014, 0]}>
              <ringGeometry args={[1.3, 1.46, 4]} />
              <meshStandardMaterial
                color="#C8A27A"
                roughness={0.6}
                polygonOffset
                polygonOffsetFactor={-2}
              />
            </mesh>
          </group>

          {/* 4 Zona Permainan dengan Karpet Warna Elegan + Banner Nama di Atas */}
          {LOUNGE_ZONES.map((zone, zIdx) => {
            const bannerTex = zoneBanners[zIdx].texture;
            const [cx, cz] = zone.center;
            const [cw, cd] = zone.carpetSize;
            const faceCenterRotY = cz < 0 ? 0 : Math.PI;

            return (
              <group key={zone.gameId} position={[cx, 0, cz]}>
                {/* Karpet zona (Y = 0.025, tegas di atas lantai Y = 0) */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} receiveShadow>
                  <planeGeometry args={[cw, cd]} />
                  <meshStandardMaterial
                    color={zone.carpetColor}
                    roughness={0.92}
                    polygonOffset
                    polygonOffsetFactor={-1}
                  />
                </mesh>

                {/* Lis bingkai emas di tepi karpet (Y = 0.042, tegas di atas karpet) */}
                {[
                  { pos: [0, 0.042, -cd / 2 + 0.12], size: [cw - 0.12, 0.14] },
                  { pos: [0, 0.042, cd / 2 - 0.12], size: [cw - 0.12, 0.14] },
                  { pos: [-cw / 2 + 0.12, 0.042, 0], size: [0.14, cd - 0.36] },
                  { pos: [cw / 2 - 0.12, 0.042, 0], size: [0.14, cd - 0.36] },
                ].map((strip, idx) => (
                  <mesh
                    key={idx}
                    rotation={[-Math.PI / 2, 0, 0]}
                    position={strip.pos as [number, number, number]}
                  >
                    <planeGeometry args={strip.size as [number, number]} />
                    <meshStandardMaterial
                      color={zone.borderColor}
                      metalness={0.55}
                      roughness={0.38}
                      polygonOffset
                      polygonOffsetFactor={-2}
                    />
                  </mesh>
                ))}

                {/* Papan Nama / Banner Elegan Menggantung di Atas Zona */}
                <group position={[0, 5.15, cz < 0 ? 3.2 : -3.2]} rotation={[0, faceCenterRotY, 0]}>
                  {/* Kabel gantung ke plafon */}
                  {[-2.2, 2.2].map((rx, i) => (
                    <mesh key={i} position={[rx, 1.9, 0]}>
                      <cylinderGeometry args={[0.022, 0.022, 3.2, 8]} />
                      <meshStandardMaterial color="#D4AF37" metalness={0.75} roughness={0.3} />
                    </mesh>
                  ))}
                  {/* Badan papan kayu-emas */}
                  <mesh castShadow>
                    <boxGeometry args={[5.4, 1.35, 0.14]} />
                    <meshStandardMaterial color="#C8A27A" roughness={0.5} metalness={0.12} />
                  </mesh>
                  {/* Sisi depan & belakang banner berteks */}
                  <mesh position={[0, 0, 0.075]}>
                    <planeGeometry args={[5.2, 1.2]} />
                    <meshBasicMaterial map={bannerTex} />
                  </mesh>
                  <mesh position={[0, 0, -0.075]} rotation={[0, Math.PI, 0]}>
                    <planeGeometry args={[5.2, 1.2]} />
                    <meshBasicMaterial map={bannerTex} />
                  </mesh>
                </group>
              </group>
            );
          })}
        </group>
      ) : (
        /* Karpet elegan ruang VIP Solo */
        <group position={[0, 0.025, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.4, 8.4]} />
            <meshStandardMaterial
              color="#1E654E"
              roughness={0.92}
              polygonOffset
              polygonOffsetFactor={-1}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.015, 0]}>
            <ringGeometry args={[5.5, 5.72, 4]} />
            <meshStandardMaterial
              color="#D4AF37"
              metalness={0.6}
              roughness={0.35}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        </group>
      )}

      {/* Lampu Gantung Hangat di Atas Setiap Meja */}
      {tablePositions.map((pos, idx) => (
        <LuxuryPendantLamp key={`lamp-${idx}`} position={pos} ceilingY={height} />
      ))}
    </group>
  );
};
