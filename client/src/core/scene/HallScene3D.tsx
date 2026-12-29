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
import type { CameraMode, GraphicsQuality, TeleportTarget } from '../usePlatformStore';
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
  casinoChips: number;
  graphicsQuality?: GraphicsQuality;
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
  onZoneWalkChange?: (zoneId: RoomId) => void;
  onVipSecurityBlock?: () => void;
  onNearbyInteractableChange: (target: NearbyInteractable | null) => void;
  onInteractTable: (tableId: string) => void;
  onEnterPortal: (portal: RoomPortalDef) => void;
  onInteractCashier: () => void;
  onBankruptPlayerStoodUp: () => void;
  onBankruptCutsceneComplete: () => void;
}

export const HallScene3D: React.FC<HallScene3DProps> = ({
  currentRoom,
  casinoChips,
  graphicsQuality = 'high',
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
  onZoneWalkChange,
  onVipSecurityBlock,
  onNearbyInteractableChange,
  onInteractTable,
  onEnterPortal,
  onInteractCashier,
  onBankruptPlayerStoodUp,
  onBankruptCutsceneComplete,
}) => {
  const playerPositionRef = useRef(new THREE.Vector3(0, 0, 5.5));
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
        shadows={graphicsQuality === 'high'}
        dpr={
          graphicsQuality === 'medium'
            ? [1, 1.25]
            : isTouchDevice
            ? [1, 1.5]
            : [1, 2]
        }
        camera={{ position: [0, 4.4, 11.2], fov: 46, near: 0.1, far: 140 }}
        gl={{
          powerPreference: 'high-performance',
          antialias: graphicsQuality === 'high' && !isTouchDevice,
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Grand Open-Plan Luxury Hall (Blender Draco GLB) + Cashier + Velvet-Rope VIP Security */}
        <BrightLoungeEnvironment
          currentRoom={currentRoom}
          isSoloRoom={isSoloRoom}
          tablePositions={tablePositions}
          announcements={resortAnnouncements}
          isMobileGPU={isTouchDevice}
          graphicsQuality={graphicsQuality}
          nearbyPortalId={inLoungeWalk ? nearbyPortalId : null}
          nearbyCashier={inLoungeWalk && nearbyCashier}
          securityAlertActive={securityAlertActive}
          hideVipDoorGuards={isCutsceneActive}
          onEnterPortal={inLoungeWalk ? onEnterPortal : undefined}
          onInteractCashier={inLoungeWalk ? onInteractCashier : undefined}
        />

        {graphicsQuality === 'high' && (
          <ContactShadows
            position={[0, 0.048, 0]}
            opacity={0.22}
            scale={isSoloRoom ? 18 : 56}
            blur={isTouchDevice ? 1.8 : 2.2}
            far={4}
            resolution={isTouchDevice ? 256 : 512}
            frames={1}
          />
        )}

        {/* Karakter Pemain Lokal & Semua Pemain Online di Grand Open-Plan Hall */}
        {!isSoloRoom && (
          <>
            <LocalLobbyPlayer
              active={inLoungeWalk && !isCutsceneActive}
              locked={movementLocked}
              currentRoom={currentRoom}
              casinoChips={casinoChips}
              hideAvatarMesh={loungeCameraMode === 'fpv'}
              nickname={localNickname}
              avatarConfig={localAvatarConfig}
              playerPositionRef={playerPositionRef}
              placements={placements}
              teleportTarget={teleportTarget}
              onMoveSync={onLobbyMove}
              onZoneWalkChange={onZoneWalkChange}
              onVipSecurityBlock={onVipSecurityBlock}
              onNearbyInteractableChange={onNearbyInteractableChange}
            />
            <RemoteLobbyPlayers
              players={lobbyPlayers}
              localPlayerId={localPlayerId}
              currentRoom={currentRoom}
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
