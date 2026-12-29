import React, { useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import type {
  AvatarConfig,
  BankruptKickPayload,
  LobbyPlayerState,
  ResortAnnouncement,
  RoomId,
  SeatIndex,
  TableSummary,
} from '@3dgames/shared';
import { getClientGame } from '../gameClientRegistry';
import type { CameraMode, TeleportTarget } from '../usePlatformStore';
import { AmbientResortNPCs } from './AmbientResortNPCs';
import { BankruptEscortCutscene } from './BankruptEscortCutscene';
import { BrightLoungeEnvironment } from './BrightLoungeEnvironment';
import { CameraRig } from './CameraRig';
import {
  computeRoomTablePlacements,
  NearbyInteractable,
  RoomPortalDef,
} from './loungeLayout';
import { LocalLobbyPlayer, RemoteLobbyPlayers } from './LoungePlayerController';

interface HallScene3DProps {
  currentRoom: RoomId;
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
  // Interactive Grand Resort Hub props
  localPlayerId: string | null;
  localNickname: string;
  localAvatarConfig: AvatarConfig;
  lobbyPlayers: LobbyPlayerState[];
  resortAnnouncements?: ResortAnnouncement[];
  movementLocked: boolean;
  teleportTarget: TeleportTarget | null;
  nearbyInteractable: NearbyInteractable | null;
  securityAlertActive: boolean;
  bankruptCutscene: BankruptKickPayload | null;
  onLobbyMove: (
    x: number,
    z: number,
    rotationY: number,
    isMoving: boolean,
    roomId: RoomId
  ) => void;
  onNearbyInteractableChange: (target: NearbyInteractable | null) => void;
  onInteractTable: (tableId: string) => void;
  onEnterPortal: (portal: RoomPortalDef) => void;
  onInteractCashier: () => void;
  onBankruptPlayerStoodUp: () => void;
  onBankruptCutsceneComplete: () => void;
}

export const HallScene3D: React.FC<HallScene3DProps> = ({
  currentRoom,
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
  resortAnnouncements = [],
  movementLocked,
  teleportTarget,
  nearbyInteractable,
  securityAlertActive,
  bankruptCutscene,
  onLobbyMove,
  onNearbyInteractableChange,
  onInteractTable,
  onEnterPortal,
  onInteractCashier,
  onBankruptPlayerStoodUp,
  onBankruptCutsceneComplete,
}) => {
  const playerPositionRef = useRef(new THREE.Vector3(0, 0, 2.2));
  const cutsceneTargetRef = useRef(new THREE.Vector3(0, 0, 0));

  const isSoloRoom = Boolean(activeTable?.isSoloTable);
  const inLoungeWalk = !activeTableId;

  const placements = useMemo(
    () =>
      computeRoomTablePlacements(tables, currentRoom, isSoloRoom ? activeTable : null),
    [tables, currentRoom, isSoloRoom, activeTable]
  );

  const tablePositions = useMemo(() => placements.map((p) => p.position), [placements]);

  const activePlacement = activeTableId
    ? placements.find((p) => p.table.tableId === activeTableId) ?? null
    : null;
  const activePosition = activePlacement ? activePlacement.position : null;

  const nearbyTableId =
    nearbyInteractable?.kind === 'table' ? nearbyInteractable.tableId : null;
  const nearbyPortalId =
    nearbyInteractable?.kind === 'portal' ? nearbyInteractable.portalId : null;
  const nearbyCashier = nearbyInteractable?.kind === 'cashier';

  const isCutsceneActive = Boolean(bankruptCutscene && activePosition);

  return (
    <div
      className="w-full h-full touch-canvas-surface"
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows
        dpr={isTouchDevice ? [1, 1.5] : [1, 2]}
        camera={{ position: [0, 4.4, 7.6], fov: 46, near: 0.1, far: 120 }}
        gl={{ powerPreference: 'high-performance', antialias: !isTouchDevice }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Grand Bright Resort Hub: 4 Ruangan Terpisah dengan Portal Bercahaya, Kasir, Dekorasi & Live Ticker */}
        <BrightLoungeEnvironment
          currentRoom={currentRoom}
          isSoloRoom={isSoloRoom}
          tablePositions={tablePositions}
          announcements={resortAnnouncements}
          isMobileGPU={isTouchDevice}
          nearbyPortalId={inLoungeWalk ? nearbyPortalId : null}
          nearbyCashier={inLoungeWalk && nearbyCashier}
          securityAlertActive={securityAlertActive}
          hideVipDoorGuards={isCutsceneActive}
          onEnterPortal={inLoungeWalk ? onEnterPortal : undefined}
          onInteractCashier={inLoungeWalk ? onInteractCashier : undefined}
        />

        <ContactShadows
          position={[0, 0.048, 0]}
          opacity={0.24}
          scale={isSoloRoom ? 18 : 34}
          blur={isTouchDevice ? 1.8 : 2.3}
          far={4}
          resolution={isTouchDevice ? 256 : 512}
          frames={isTouchDevice ? 1 : Infinity}
        />

        {/* Karakter Pemain Lokal, Pemain Online & Ambient NPC Pengunjung di ruangan yang sama */}
        {!isSoloRoom && (
          <>
            <LocalLobbyPlayer
              active={inLoungeWalk && !isCutsceneActive}
              locked={movementLocked}
              currentRoom={currentRoom}
              hideAvatarMesh={loungeCameraMode === 'fpv'}
              nickname={localNickname}
              avatarConfig={localAvatarConfig}
              playerPositionRef={playerPositionRef}
              placements={placements}
              teleportTarget={teleportTarget}
              onMoveSync={onLobbyMove}
              onNearbyInteractableChange={onNearbyInteractableChange}
            />
            <RemoteLobbyPlayers
              players={lobbyPlayers}
              localPlayerId={localPlayerId}
              currentRoom={currentRoom}
            />
            <AmbientResortNPCs
              currentRoom={currentRoom}
              isSoloRoom={isSoloRoom}
              placements={placements}
              latestAnnouncement={resortAnnouncements[0] ?? null}
              isMobileGPU={isTouchDevice}
            />
          </>
        )}

        {/* Render meja-meja milik ruangan aktif saat ini (atau 1 meja di Solo VIP Room) */}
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
              {/* Cincin sorot emas di lantai saat pemain mendekati meja */}
              {isNearby && (
                <mesh
                  rotation={[-Math.PI / 2, 0, 0]}
                  position={[position[0], 0.052, position[2]]}
                >
                  <ringGeometry args={[2.55, 2.75, 36]} />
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

        {/* Cutscene 3D: 2 Bodyguard Kenney mendekati kursi & mengawal pemain saldo $0 keluar VIP Casino */}
        {isCutsceneActive && bankruptCutscene && activePosition && (
          <BankruptEscortCutscene
            active
            gameId={bankruptCutscene.gameId}
            seatIndex={bankruptCutscene.seatIndex}
            tablePosition={activePosition}
            isSoloRoom={isSoloRoom}
            playerNickname={localNickname}
            playerAvatarConfig={localAvatarConfig}
            cutsceneTargetRef={cutsceneTargetRef}
            onPlayerStoodUp={onBankruptPlayerStoodUp}
            onComplete={onBankruptCutsceneComplete}
          />
        )}

        <CameraRig
          currentRoom={currentRoom}
          activeTablePosition={activePosition}
          activeGameId={activeTable?.gameId ?? null}
          viewerSeat={viewerSeat}
          isSpectator={isSpectator}
          cameraMode={cameraMode}
          loungeCameraMode={loungeCameraMode}
          disableOrbit={isDraggingTile || isCutsceneActive}
          seatCount={activeTable?.maxSeats ?? 4}
          isSoloRoom={isSoloRoom}
          playerPositionRef={playerPositionRef}
          teleportNonce={teleportTarget?.nonce ?? null}
          cutsceneActive={isCutsceneActive}
          cutsceneTargetRef={cutsceneTargetRef}
        />
      </Canvas>
    </div>
  );
};
