import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import type { SeatIndex, TableSummary } from '@3dgames/shared';
import { getClientGame } from '../gameClientRegistry';
import type { CameraMode } from '../usePlatformStore';
import { CameraRig } from './CameraRig';

interface HallScene3DProps {
  tables: TableSummary[];
  hallGameId: string;
  activeTable: TableSummary | null;
  activeTableId: string | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  isDraggingTile: boolean;
  onDragStateChange: (dragging: boolean) => void;
  gameState: unknown | null;
  selectedTileId: string | null;
  onSelectTile: (tileId: string | null) => void;
  onSit: (tableId: string, seatIndex: SeatIndex) => void;
  onAction: (action: unknown) => void;
}

function computeTablePositions(count: number): [number, number, number][] {
  if (count <= 1) return [[0, 0, 0]];
  if (count === 2) {
    return [
      [-3.7, 0, 0],
      [3.7, 0, 0],
    ];
  }
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const spacingX = 7.4;
  const spacingZ = 7.4;
  const result: [number, number, number][] = [];

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = (col - (cols - 1) / 2) * spacingX;
    const z = (row - (rows - 1) / 2) * spacingZ;
    result.push([x, 0, z]);
  }
  return result;
}

export const HallScene3D: React.FC<HallScene3DProps> = ({
  tables,
  hallGameId,
  activeTable,
  activeTableId,
  viewerSeat,
  isSpectator,
  cameraMode,
  isDraggingTile,
  onDragStateChange,
  gameState,
  selectedTileId,
  onSelectTile,
  onSit,
  onAction,
}) => {
  // Jika pemain sedang berada di meja Solo VS CPU, render meja solo secara terpusat.
  // Jika di Hall, filter meja sesuai Hall game aktif (Mahjong Hall vs Chess Hall).
  const renderedTables = useMemo(() => {
    if (activeTable?.isSoloTable) {
      return [activeTable];
    }
    const targetGameId = activeTable?.gameId ?? hallGameId;
    const filtered = tables.filter((t) => t.gameId === targetGameId);
    return filtered.length > 0 ? filtered : tables;
  }, [activeTable, hallGameId, tables]);

  const positions = useMemo(
    () => computeTablePositions(renderedTables.length),
    [renderedTables.length]
  );

  const activeIndex = activeTableId
    ? renderedTables.findIndex((t) => t.tableId === activeTableId)
    : -1;
  const activePosition = activeIndex >= 0 ? positions[activeIndex] : null;

  return (
    <div className="w-full h-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 7.4, 10.2], fov: 45, near: 0.1, far: 80 }}
      >
        <color attach="background" args={['#091813']} />
        <fog attach="fog" args={['#091813', 18, 42]} />

        {/* Pencahayaan hangat lounge */}
        <ambientLight intensity={0.62} color="#f5f0e6" />
        <hemisphereLight args={['#a7f3d0', '#1c1917', 0.48]} />
        <directionalLight
          position={[8, 14, 10]}
          intensity={1.15}
          color="#fff4db"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-12}
          shadow-camera-right={12}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-bias={-0.0005}
        />

        {/* Lampu sorot hangat di atas tiap meja */}
        {positions.map((pos, idx) => (
          <group key={`lamp-${idx}`} position={[pos[0], 0, pos[2]]}>
            <pointLight
              position={[0, 4.2, 0]}
              intensity={14}
              distance={12}
              decay={2}
              color="#ffe8b6"
            />
            {/* Karpet dekoratif di bawah meja */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
              <planeGeometry args={[5.4, 5.4]} />
              <meshStandardMaterial color="#0f2920" roughness={0.95} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
              <ringGeometry args={[2.55, 2.68, 4]} />
              <meshStandardMaterial color="#b48b3c" roughness={0.6} />
            </mesh>
          </group>
        ))}

        {/* Lantai utama Hall */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#1e1712" roughness={0.85} metalness={0.05} />
        </mesh>

        {/* Dinding aksen belakang */}
        <mesh position={[0, 3.5, -10.5]} receiveShadow>
          <boxGeometry args={[42, 7, 0.4]} />
          <meshStandardMaterial color="#0e221b" roughness={0.92} />
        </mesh>
        <mesh position={[0, 4.2, -10.25]}>
          <boxGeometry args={[28, 0.12, 0.12]} />
          <meshStandardMaterial color="#c99a3f" metalness={0.6} roughness={0.35} />
        </mesh>

        <ContactShadows
          position={[0, 0.02, 0]}
          opacity={0.35}
          scale={22}
          blur={2.2}
          far={4}
        />

        {/* Render tiap meja menggunakan plugin game terdaftar */}
        {renderedTables.map((table, idx) => {
          const plugin = getClientGame(table.gameId);
          if (!plugin) return null;
          const TableComponent = plugin.Table3D;
          const isActive = table.tableId === activeTableId;
          return (
            <TableComponent
              key={table.tableId}
              table={table}
              position={positions[idx]}
              isActiveTable={isActive}
              viewerSeat={isActive ? viewerSeat : null}
              isSpectator={isActive ? isSpectator : false}
              cameraMode={cameraMode}
              gameState={isActive ? gameState : null}
              onSit={onSit}
              onAction={onAction}
              selectedTileId={isActive ? selectedTileId : null}
              onSelectTile={onSelectTile}
              onDragStateChange={onDragStateChange}
            />
          );
        })}

        <CameraRig
          activeTablePosition={activePosition}
          activeGameId={activeTable?.gameId ?? hallGameId}
          viewerSeat={viewerSeat}
          isSpectator={isSpectator}
          cameraMode={cameraMode}
          disableOrbit={isDraggingTile}
          seatCount={activeTable?.maxSeats ?? 4}
        />
      </Canvas>
    </div>
  );
};
