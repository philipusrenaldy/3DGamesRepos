import React, { useMemo, useState } from 'react';
import { Html } from '@react-three/drei';
import { SEAT_WINDS, WIND_KANJI, WIND_LABELS_ID } from '@3dgames/shared';
import type { MahjongClientState, SeatIndex } from '@3dgames/shared';
import type { ClientTable3DProps } from '../../core/gameClientRegistry';
import { MahjongTile3D, TILE_DEPTH, TILE_HEIGHT, TILE_WIDTH } from './MahjongTile3D';

const TABLE_Y = 0.85;
const FELT_SIZE = 2.65;
const FRAME_SIZE = 2.95;

// Urutan kursi counter-clockwise dari atas:
// 0 = Timur (+Z), 1 = Selatan (+X), 2 = Barat (-Z), 3 = Utara (-X)
const SEAT_ROTATIONS: Record<SeatIndex, number> = {
  0: 0,
  1: Math.PI / 2,
  2: Math.PI,
  3: -Math.PI / 2,
};

const AVATAR_COLORS = ['#10b981', '#f59e0b', '#38bdf8', '#a78bfa'];

const ChairWithAvatar: React.FC<{
  seatIndex: SeatIndex;
  nickname: string | null;
  isBot: boolean;
  botTakeover: boolean;
  connected: boolean;
  isTurn: boolean;
  isDealer: boolean;
  score: number;
  showOverviewLabel: boolean;
  canClickToSit: boolean;
  onSitClick: () => void;
}> = ({
  seatIndex,
  nickname,
  isBot,
  botTakeover,
  connected,
  isTurn,
  isDealer,
  score,
  showOverviewLabel,
  canClickToSit,
  onSitClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const occupied = nickname !== null;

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

      {/* Avatar pemain jika terisi */}
      {occupied && (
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

      {/* Label kursi (di atas kepala / kursi kosong) */}
      {(occupied || showOverviewLabel) && (
        <Html
          position={[0, occupied ? 1.6 : 1.05, 0]}
          center
          distanceFactor={8}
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
                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                : 'bg-[#081712]/85 border-white/20 text-slate-100'
            }`}
          >
            {occupied ? (
              <div className="flex items-center gap-1">
                <span className="text-amber-300">{WIND_KANJI[SEAT_WINDS[seatIndex]]}</span>
                <span>{nickname}</span>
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
  gameState,
  onSit,
  onAction,
  selectedTileId,
  onSelectTile,
}) => {
  const mState = isActiveTable ? (gameState as MahjongClientState | null) : null;

  // Hitung distribusi stack dinding ubin (wall) secara visual berdasarkan wallRemaining
  const wallStacksPerSide = useMemo(() => {
    const remaining = mState?.wallRemaining ?? 0;
    const perSideBase = Math.floor(remaining / 4);
    const extra = remaining % 4;
    return [0, 1, 2, 3].map((s) => perSideBase + (s < extra ? 1 : 0));
  }, [mState?.wallRemaining]);

  const handleTileClick = (tileId: string) => {
    if (!mState || viewerSeat === null) return;
    if (mState.phase !== 'playing' || mState.subPhase !== 'discard' || mState.currentTurn !== viewerSeat) {
      onSelectTile(selectedTileId === tileId ? null : tileId);
      return;
    }

    // Klik pertama memilih (angkat), klik kedua pada ubin yang sama langsung membuang
    if (selectedTileId === tileId) {
      onAction({ type: 'discard', tileId });
    } else {
      onSelectTile(tileId);
    }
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
    <group position={position}>
      {/* Floating Header di atas meja saat overview Hall */}
      {viewerSeat === null && !isActiveTable && (
        <Html position={[0, 2.35, 0]} center distanceFactor={11} zIndexRange={[10, 0]}>
          <div className="whitespace-nowrap rounded-xl border border-emerald-400/40 bg-[#071812]/90 backdrop-blur px-3 py-1.5 shadow-xl text-center select-none">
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

        {/* Angka sisa wall di tengah meja */}
        {mState && (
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
              botTakeover={seatInfo?.botTakeover ?? false}
              connected={seatInfo?.connected ?? false}
              isTurn={Boolean(isTurn)}
              isDealer={Boolean(isDealer)}
              score={seatInfo?.score ?? 0}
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
              <group position={[melds.length > 0 ? -0.22 : 0, TABLE_Y + TILE_HEIGHT * 0.48 + 0.01, 1.18]}>
                {revealTiles
                  ? hand.map((tile, idx) => {
                      const isDrawn = seatView?.lastDrawnTileId === tile.id && idx === hand.length - 1;
                      const gap = isDrawn ? 0.08 : 0;
                      const spacing = TILE_WIDTH * 1.02;
                      const startX = -((hand.length - 1) * spacing) / 2;
                      const x = startX + idx * spacing + gap;
                      return (
                        <MahjongTile3D
                          key={tile.id}
                          code={tile.code}
                          position={[x, 0, 0]}
                          rotation={isViewer ? [-0.22, 0, 0] : [0, 0, 0]}
                          interactive={isViewer && mState?.phase === 'playing'}
                          selected={isViewer && selectedTileId === tile.id}
                          highlighted={isViewer && isDrawn}
                          onClick={() => handleTileClick(tile.id)}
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
                          position={[(tIdx - (meld.tiles.length - 1) / 2) * (TILE_WIDTH * 0.72), 0, 0]}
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
