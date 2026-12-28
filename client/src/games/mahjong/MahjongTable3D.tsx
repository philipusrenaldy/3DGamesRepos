import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CPU_DIFFICULTY_META,
  CpuDifficulty,
  SEAT_WINDS,
  WIND_KANJI,
  WIND_LABELS_ID,
} from '@3dgames/shared';
import type { MahjongClientState, SeatIndex } from '@3dgames/shared';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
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

const AVATAR_COLORS = ['#10b981', '#f59e0b', '#38bdf8', '#a78bfa'];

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
    <group position={[0, TABLE_Y + 0.026, 0]}>
      {/* Bidang glow Drop Zone */}
      <mesh ref={fillRef} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false} />
      </mesh>

      {/* Bingkai glow Drop Zone */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.002, 0]}>
        <ringGeometry args={[DROP_ZONE_HALF_SIZE * 1.28, DROP_ZONE_HALF_SIZE * 1.38, 4]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} depthWrite={false} />
      </mesh>

      {/* Indikator teks mengambang tipis di tengah zona buang */}
      <Html position={[0, 0.08, 0]} center distanceFactor={6.5} zIndexRange={[15, 0]}>
        <div
          className={`pointer-events-none select-none whitespace-nowrap rounded-xl px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider border shadow-xl backdrop-blur-sm transition ${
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
  nickname: string | null;
  isBot: boolean;
  botDifficulty?: CpuDifficulty;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  isDealer: boolean;
  score: number;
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
  isDealer,
  score,
  isLocalPlayer,
  hideAvatarMesh,
  showOverviewLabel,
  canClickToSit,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const occupied = nickname !== null;

  // WAJIB: Jangan pernah merender label nama/skor 3D milik pemain lokal (pindah ke HUD pojok bawah).
  // Untuk 3 lawan lainnya, posisikan di atas kepala avatar / sisi luar kursi agar tidak menutupi meja/ubin.
  const shouldRender3DBadge = !isLocalPlayer && (occupied || showOverviewLabel);

  return (
    <group position={[0, 0, 1.98]}>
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
        {/* Dudukan */}
        <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.62, 0.08, 0.58]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#10b981' : isTurn ? '#d97706' : '#3b2416'}
            emissive={canClickToSit && hovered ? '#10b981' : '#000000'}
            emissiveIntensity={canClickToSit && hovered ? 0.35 : 0}
            roughness={0.6}
          />
        </mesh>
        {/* Sandaran */}
        <mesh position={[0, 0.82, 0.25]} castShadow>
          <boxGeometry args={[0.62, 0.68, 0.08]} />
          <meshStandardMaterial
            color={canClickToSit && hovered ? '#10b981' : '#2d1a0f'}
            roughness={0.65}
          />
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
            <meshStandardMaterial color="#1f120b" roughness={0.7} />
          </mesh>
        ))}

        {/* Highlight ring untuk kursi kosong */}
        {canClickToSit && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
            <ringGeometry args={[0.38, 0.46, 24]} />
            <meshBasicMaterial
              color={hovered ? '#34d399' : '#10b981'}
              transparent
              opacity={hovered ? 0.9 : 0.45}
            />
          </mesh>
        )}
      </group>

      {/* Avatar pemain (disembunyikan untuk pemain lokal saat mode kamera FPV) */}
      {occupied && !hideAvatarMesh && (
        <group position={[0, 0.49, 0]}>
          {/* Bahu/badan */}
          <mesh position={[0, 0.36, 0]} castShadow>
            <capsuleGeometry args={[0.19, 0.28, 6, 12]} />
            <meshStandardMaterial
              color={isBot ? '#475569' : AVATAR_COLORS[seatIndex]}
              roughness={0.55}
            />
          </mesh>
          {/* Kepala */}
          <mesh position={[0, 0.78, 0]} castShadow>
            <sphereGeometry args={[0.16, 16, 16]} />
            <meshStandardMaterial
              color={isBot ? '#94a3b8' : '#f3d2b3'}
              roughness={0.5}
            />
          </mesh>
          {/* Aksen halo giliran */}
          {isTurn && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -0.02]}>
              <ringGeometry args={[0.28, 0.36, 24]} />
              <meshBasicMaterial color="#fbbf24" />
            </mesh>
          )}
        </group>
      )}

      {/* Nameplate lawan di atas kepala / sisi luar kursi (tidak menutupi meja & ubin) */}
      {shouldRender3DBadge && (
        <Html
          position={[0, occupied ? 1.66 : 1.06, occupied ? 0.26 : 0]}
          center
          distanceFactor={8.5}
          zIndexRange={[10, 0]}
        >
          <div
            onClick={() => {
              if (canClickToSit) onSitClick();
            }}
            className={`whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-semibold border shadow-md backdrop-blur-sm select-none ${
              !occupied
                ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200 cursor-pointer hover:bg-emerald-800/90'
                : isTurn
                ? 'pointer-events-none bg-amber-950/92 border-amber-400 text-amber-200'
                : 'pointer-events-none bg-[#081712]/88 border-white/20 text-slate-100'
            }`}
          >
            {occupied ? (
              <div className="flex items-center gap-1">
                <span className="text-amber-300">{WIND_KANJI[SEAT_WINDS[seatIndex]]}</span>
                <span>{nickname}</span>
                {isBot && botDifficulty && (
                  <span className="rounded bg-white/10 px-1 text-[8px] uppercase tracking-wide text-slate-300">
                    {CPU_DIFFICULTY_META[botDifficulty].shortLabel}
                  </span>
                )}
                {isDealer && (
                  <span className="rounded bg-amber-400/25 px-1 text-[9px] text-amber-200">
                    Bandar
                  </span>
                )}
                {(botTakeover || (!isBot && !connected)) && (
                  <span className="rounded bg-rose-500/30 px-1 text-[9px] text-rose-200">
                    AI
                  </span>
                )}
                <span className="text-emerald-300 font-mono">{score}</span>
              </div>
            ) : (
              <span>+ {WIND_LABELS_ID[SEAT_WINDS[seatIndex]]}</span>
            )}
          </div>
        </Html>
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
      if (!session) return;

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;
      if (!session.didDrag) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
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

    const handlePointerUp = () => {
      const session = pointerSessionRef.current;
      if (!session) return;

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
        // 1x klik saja -> pilih/batal pilih (tanpa double-click auto-discard)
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
      // Di luar giliran buang, 1x klik cukup untuk menandai ubin (tanpa drag)
      onSelectTile(selectedTileId === tileId ? null : tileId);
      return;
    }

    pointerSessionRef.current = {
      tileId,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      isOverDropZone: false,
    };
  };

  const inHallOverview = !isActiveTable && viewerSeat === null;
  const statusText =
    table.status === 'playing'
      ? `${table.seatedCount}/${table.maxSeats} Bermain`
      : table.status === 'waiting'
      ? `${table.seatedCount}/${table.maxSeats} Menunggu`
      : table.status === 'round_end'
      ? `${table.seatedCount}/${table.maxSeats} Selesai Ronde`
      : `0/${table.maxSeats} Kosong`;

  return (
    <group ref={tableGroupRef} position={position}>
      {/* Floating Header di atas meja saat overview Hall */}
      {viewerSeat === null && !isActiveTable && (
        <Html position={[0, 2.35, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
          <div className="whitespace-nowrap rounded-xl border border-emerald-400/40 bg-[#071812]/90 backdrop-blur px-3 py-1.5 shadow-xl text-center select-none pointer-events-none">
            <div className="text-xs font-bold text-white">{table.name}</div>
            <div
              className={`text-[10px] font-semibold ${
                table.status === 'playing'
                  ? 'text-emerald-300'
                  : table.status === 'waiting'
                  ? 'text-amber-300'
                  : 'text-slate-400'
              }`}
            >
              {statusText}
            </div>
          </div>
        </Html>
      )}

      {/* Kaki meja */}
      {[
        [-1.18, -1.18],
        [1.18, -1.18],
        [-1.18, 1.18],
        [1.18, 1.18],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, TABLE_Y / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.16, TABLE_Y, 0.16]} />
          <meshStandardMaterial color="#3b2213" roughness={0.68} />
        </mesh>
      ))}

      {/* Bingkai kayu utama */}
      <mesh position={[0, TABLE_Y - 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[FRAME_SIZE, 0.16, FRAME_SIZE]} />
        <meshStandardMaterial color="#5c361e" roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Lis kayu raised di keempat sisi */}
      {[
        { pos: [0, TABLE_Y + 0.04, FRAME_SIZE / 2 - 0.075], args: [FRAME_SIZE, 0.08, 0.15] },
        { pos: [0, TABLE_Y + 0.04, -FRAME_SIZE / 2 + 0.075], args: [FRAME_SIZE, 0.08, 0.15] },
        { pos: [FRAME_SIZE / 2 - 0.075, TABLE_Y + 0.04, 0], args: [0.15, 0.08, FRAME_SIZE - 0.3] },
        { pos: [-FRAME_SIZE / 2 + 0.075, TABLE_Y + 0.04, 0], args: [0.15, 0.08, FRAME_SIZE - 0.3] },
      ].map((rail, i) => (
        <mesh
          key={i}
          position={rail.pos as [number, number, number]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={rail.args as [number, number, number]} />
          <meshStandardMaterial color="#6f4124" roughness={0.48} />
        </mesh>
      ))}

      {/* Alas kain hijau (baize) */}
      <mesh position={[0, TABLE_Y + 0.005, 0]} receiveShadow>
        <boxGeometry args={[FELT_SIZE, 0.015, FELT_SIZE]} />
        <meshStandardMaterial color="#0f5c41" roughness={0.92} metalness={0.02} />
      </mesh>

      {/* Zona Drop 3D yang menyala saat pemain menyeret ubin */}
      <DiscardDropZone3D
        active={dragState !== null}
        isOver={Boolean(dragState?.isOverDropZone)}
      />

      {/* Pusat meja kompas + indikator giliran */}
      <group position={[0, TABLE_Y + 0.018, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[0.48, 0.015, 0.48]} />
          <meshStandardMaterial color="#0b241b" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.009, 0]}>
          <ringGeometry args={[0.14, 0.17, 24]} />
          <meshBasicMaterial color="#c99a3f" />
        </mesh>

        {/* Lampu sisi giliran aktif */}
        {mState && mState.phase === 'playing' && (
          <group rotation={[0, SEAT_ROTATIONS[mState.currentTurn], 0]}>
            <mesh position={[0, 0.012, 0.215]}>
              <boxGeometry args={[0.38, 0.015, 0.045]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={1.6}
              />
            </mesh>
          </group>
        )}

        {/* Angka sisa wall di tengah meja (sembunyikan saat drag agar zona buang bersih) */}
        {mState && !dragState && (
          <Html position={[0, 0.05, 0]} center distanceFactor={6} zIndexRange={[5, 0]}>
            <div className="pointer-events-none select-none font-mono text-[11px] font-bold text-amber-300 bg-black/55 px-1.5 py-0.5 rounded border border-amber-400/40">
              {mState.wallRemaining}
            </div>
          </Html>
        )}
      </group>

      {/* 4 Kursi + Rak Ubin + Buangan + Melds + Wall */}
      {([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => {
        const seatInfo = table.seats[seatIndex];
        const seatView = mState?.seats[seatIndex];
        const isTurn = mState?.phase === 'playing' && mState.currentTurn === seatIndex;
        const isDealer = mState?.phase === 'playing' && mState.dealerSeat === seatIndex;
        const isViewer = viewerSeat === seatIndex;
        const occupied = seatInfo?.playerId !== null;
        const canClickToSit = !occupied && viewerSeat === null;

        const hand = seatView?.hand ?? [];
        const handCount = seatView?.handCount ?? 0;
        const melds = seatView?.melds ?? [];
        const discards = seatView?.discards ?? [];
        const revealTiles =
          Boolean(mState) && (isViewer || mState?.phase === 'round_end');

        const wallCount = wallStacksPerSide[seatIndex];
        const wallColumns = Math.ceil(wallCount / 2);

        return (
          <group key={seatIndex} rotation={[0, SEAT_ROTATIONS[seatIndex], 0]}>
            {/* Kursi & Avatar */}
            <ChairWithAvatar
              seatIndex={seatIndex}
              nickname={seatInfo?.nickname ?? null}
              isBot={seatInfo?.isBot ?? false}
              botDifficulty={seatInfo?.botDifficulty}
              botTakeover={seatInfo?.botTakeover ?? false}
              connected={seatInfo?.connected ?? false}
              isTurn={Boolean(isTurn)}
              isDealer={Boolean(isDealer)}
              score={seatInfo?.score ?? 0}
              isLocalPlayer={isViewer}
              hideAvatarMesh={isViewer && cameraMode === 'fpv'}
              showOverviewLabel={inHallOverview || viewerSeat === null}
              canClickToSit={canClickToSit}
              onSitClick={() => onSit(table.tableId, seatIndex)}
            />

            {/* Dinding ubin (Wall) jika sedang bermain */}
            {mState && mState.phase === 'playing' && wallColumns > 0 && (
              <group position={[0, TABLE_Y + 0.015, 0.92]}>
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

            {/* Area Buangan (Discards) di tengah meja */}
            {discards.length > 0 && (
              <group position={[0, TABLE_Y + 0.042, 0.4]}>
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
                  TABLE_Y + TILE_HEIGHT * 0.48 + 0.01,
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
              <group position={[0.92, TABLE_Y + 0.045, 1.16]}>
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
