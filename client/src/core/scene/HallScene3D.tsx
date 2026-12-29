import React, { useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import type {
  AvatarConfig,
  LobbyPlayerState,
  SeatIndex,
  TableSummary,
} from '@3dgames/shared';
import { getClientGame } from '../gameClientRegistry';
import type { CameraMode, TeleportTarget } from '../usePlatformStore';
import { BrightLoungeEnvironment } from './BrightLoungeEnvironment';
import { CameraRig } from './CameraRig';
import { computeLoungeTablePlacements } from './loungeLayout';
import { LocalLobbyPlayer, RemoteLobbyPlayers } from './LoungePlayerController';

interface HallScene3DProps {
  tables: TableSummary[];
  activeTable: TableSummary | null;
  activeTableId: string | null;
  viewerSeat: SeatIndex | null;
  isSpectator: boolean;
  cameraMode: CameraMode;
  loungeCameraMode?: CameraMode;
  isTouchDevice?: boolean;
  isDraggingTile: boolean;
  onDragStateChange: (dragging: boolean) => void;
  gameState: unknown | null;
  selectedTileId: string | null;
  onSelectTile: (tileId: string | null) => void;
  onSit: (tableId: string, seatIndex: SeatIndex) => void;
  onAction: (action: unknown) => void;
  // Interactive Lounge props
  localPlayerId: string | null;
  localNickname: string;
  localAvatarConfig: AvatarConfig;
  lobbyPlayers: LobbyPlayerState[];
  movementLocked: boolean;
  teleportTarget: TeleportTarget | null;
  nearbyTableId: string | null;
  onLobbyMove: (x: number, z: number, rotationY: number, isMoving: boolean) => void;
  onNearbyTableChange: (tableId: string | null) => void;
  onInteractTable: (tableId: string) => void;
}

export const HallScene3D: React.FC<HallScene3DProps> = ({
  tables,
  activeTable,
  activeTableId,
  viewerSeat,
  isSpectator,
  cameraMode,
  loungeCameraMode = 'tpv',
  isTouchDevice = false,
  isDraggingTile,
  onDragStateChange,
  gameState,
  selectedTileId,
  onSelectTile,
  onSit,
  onAction,
  localPlayerId,
  localNickname,
  localAvatarConfig,
  lobbyPlayers,
  movementLocked,
  teleportTarget,
  nearbyTableId,
  onLobbyMove,
  onNearbyTableChange,
  onInteractTable,
}) => {
  const playerPositionRef = useRef(new THREE.Vector3(0, 0, 0));

  const isSoloRoom = Boolean(activeTable?.isSoloTable);
  const inLoungeWalk = !activeTableId;

  const placements = useMemo(
    () => computeLoungeTablePlacements(tables, isSoloRoom ? activeTable : null),
    [tables, isSoloRoom, activeTable]
  );

  const tablePositions = useMemo(() => placements.map((p) => p.position), [placements]);

  const activePlacement = activeTableId
    ? placements.find((p) => p.table.tableId === activeTableId) ?? null
    : null;
  const activePosition = activePlacement ? activePlacement.position : null;

  return (
    <div
      className="w-full h-full touch-canvas-surface"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows
        dpr={isTouchDevice ? [1, 1.5] : [1, 2]}
        camera={{ position: [0, 4.4, 7.2], fov: 46, near: 0.1, far: 120 }}
        gl={{ powerPreference: 'high-performance', antialias: !isTouchDevice }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Tema Bright Luxury Casino Lounge (Ruangan Terang + 4 Zona Karpet + Banner + Lampu Hangat) */}
        <BrightLoungeEnvironment
          isSoloRoom={isSoloRoom}
          tablePositions={tablePositions}
          isMobileGPU={isTouchDevice}
        />

        <ContactShadows
          position={[0, 0.048, 0]}
          opacity={0.24}
          scale={isSoloRoom ? 18 : 42}
          blur={isTouchDevice ? 1.8 : 2.4}
          far={4}
          resolution={isTouchDevice ? 256 : 512}
          frames={isTouchDevice ? 1 : Infinity}
        />

        {/* Karakter Pemain Lokal (WASD / Floating WASD) & Pemain Online Lain di Casino Lounge */}
        {!isSoloRoom && (
          <>
            <LocalLobbyPlayer
              active={inLoungeWalk}
              locked={movementLocked}
              hideAvatarMesh={loungeCameraMode === 'fpv'}
              nickname={localNickname}
              avatarConfig={localAvatarConfig}
              playerPositionRef={playerPositionRef}
              placements={placements}
              teleportTarget={teleportTarget}
              onMoveSync={onLobbyMove}
              onNearbyTableChange={onNearbyTableChange}
            />
            <RemoteLobbyPlayers
              players={lobbyPlayers}
              localPlayerId={localPlayerId}
            />
          </>
        )}

        {/* Render seluruh meja (4 zona × 2 meja di Lounge, atau 1 meja di Solo VIP Room) */}
        {placements.map(({ table, position }) => {
          const plugin = getClientGame(table.gameId);
          if (!plugin) return null;
          const TableComponent = plugin.Table3D;
          const isActive = table.tableId === activeTableId;
          const isNearby = inLoungeWalk && nearbyTableId === table.tableId;

          return (
            <group
              key={table.tableId}
              onClick={(e) => {
                if (!inLoungeWalk) return;
                if (e.button !== 0) return;
                e.stopPropagation();
                onInteractTable(table.tableId);
              }}
              onPointerOver={(e) => {
                if (!inLoungeWalk) return;
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                if (!inLoungeWalk) return;
                document.body.style.cursor = 'auto';
              }}
            >
              {/* Cincin sorot emas di lantai saat pemain mendekati meja di Lounge */}
              {isNearby && (
                <mesh
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[position[0], 0.052, position[2]]}
                >
                  <ringGeometry args={[2.55, 2.75, 48]} />
                  <meshBasicMaterial
                    color="#F59E0B"
                    transparent
                    opacity={0.85}
                    depthWrite={false}
                    polygonOffset
                    polygonOffsetFactor={-3}
                  />
                </mesh>
              )}

              <TableComponent
                table={table}
                position={position}
                isActiveTable={isActive}
                viewerSeat={isActive ? viewerSeat : null}
                isSpectator={isActive ? isSpectator : false}
                cameraMode={cameraMode}
                isTouchDevice={isTouchDevice}
                gameState={isActive ? gameState : null}
                onSit={onSit}
                onAction={onAction}
                selectedTileId={isActive ? selectedTileId : null}
                onSelectTile={onSelectTile}
                onDragStateChange={onDragStateChange}
              />
            </group>
          );
        })}

        <CameraRig
          activeTablePosition={activePosition}
          activeGameId={activeTable?.gameId ?? null}
          viewerSeat={viewerSeat}
          isSpectator={isSpectator}
          cameraMode={cameraMode}
          loungeCameraMode={loungeCameraMode}
          disableOrbit={isDraggingTile}
          seatCount={activeTable?.maxSeats ?? 4}
          isSoloRoom={isSoloRoom}
          playerPositionRef={playerPositionRef}
          teleportNonce={teleportTarget?.nonce ?? null}
        />
      </Canvas>
    </div>
  );
};
