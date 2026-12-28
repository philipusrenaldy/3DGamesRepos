import React, { useEffect, useMemo } from 'react';
import { ConnectionBanner } from './core/components/ConnectionBanner';
import { GameHub } from './core/components/GameHub';
import { HallHUD } from './core/components/HallHUD';
import { getClientGame } from './core/gameClientRegistry';
import { HallScene3D } from './core/scene/HallScene3D';
import { usePlatformStore } from './core/usePlatformStore';

export const App: React.FC = () => {
  const initSocket = usePlatformStore((s) => s.initSocket);
  const view = usePlatformStore((s) => s.view);
  const player = usePlatformStore((s) => s.player);
  const avatarConfig = usePlatformStore((s) => s.avatarConfig);
  const overview = usePlatformStore((s) => s.overview);
  const lobbyPlayersMap = usePlatformStore((s) => s.lobbyPlayers);
  const nearbyTableId = usePlatformStore((s) => s.nearbyTableId);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const teleportTarget = usePlatformStore((s) => s.teleportTarget);
  const activeTableId = usePlatformStore((s) => s.activeTableId);
  const activeTableFromStore = usePlatformStore((s) => s.activeTable);
  const activeGameId = usePlatformStore((s) => s.activeGameId);
  const viewerSeat = usePlatformStore((s) => s.viewerSeat);
  const isSpectator = usePlatformStore((s) => s.isSpectator);
  const cameraMode = usePlatformStore((s) => s.cameraMode);
  const isDraggingTile = usePlatformStore((s) => s.isDraggingTile);
  const preferredCpuDifficulty = usePlatformStore((s) => s.preferredCpuDifficulty);
  const gameState = usePlatformStore((s) => s.gameState);
  const chatMessages = usePlatformStore((s) => s.chatMessages);
  const selectedTileId = usePlatformStore((s) => s.selectedTileId);
  const toast = usePlatformStore((s) => s.toast);

  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const sendGameAction = usePlatformStore((s) => s.sendGameAction);
  const setSelectedTileId = usePlatformStore((s) => s.setSelectedTileId);
  const toggleCameraMode = usePlatformStore((s) => s.toggleCameraMode);
  const setIsDraggingTile = usePlatformStore((s) => s.setIsDraggingTile);
  const setPreferredCpuDifficulty = usePlatformStore((s) => s.setPreferredCpuDifficulty);
  const fillBots = usePlatformStore((s) => s.fillBots);
  const setTimerPaused = usePlatformStore((s) => s.setTimerPaused);
  const startNextRound = usePlatformStore((s) => s.startNextRound);
  const leaveTable = usePlatformStore((s) => s.leaveTable);
  const backToHub = usePlatformStore((s) => s.backToHub);
  const sendChat = usePlatformStore((s) => s.sendChat);
  const emitLobbyMove = usePlatformStore((s) => s.emitLobbyMove);
  const setNearbyTableId = usePlatformStore((s) => s.setNearbyTableId);
  const setSelectedLobbyTableId = usePlatformStore((s) => s.setSelectedLobbyTableId);

  useEffect(() => {
    initSocket();
  }, [initSocket]);

  // Shortcut keyboard 'V' untuk toggle kamera FPV <-> TPV saat duduk di meja
  useEffect(() => {
    if (view !== 'hall' || viewerSeat === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        toggleCameraMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view, viewerSeat, toggleCameraMode]);

  const tables = overview?.tables ?? [];
  const lobbyPlayers = useMemo(() => Object.values(lobbyPlayersMap), [lobbyPlayersMap]);

  const activeTable =
    activeTableFromStore ??
    (activeTableId ? tables.find((t) => t.tableId === activeTableId) ?? null : null);
  const activePlugin = activeGameId ? getClientGame(activeGameId) : undefined;
  const ActiveTableHUD = activePlugin?.TableHUD;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F1EAE0]">
      {/* Banner Cold Start Render / Status Koneksi */}
      <ConnectionBanner />

      {/* Toast notifikasi */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#2C241B]/95 border border-[#D4AF37]/70 px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFF8E7] shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {view === 'hub' ? (
        <GameHub />
      ) : (
        <div className="relative w-full h-full">
          {/* Scene 3D Bright Luxury Casino Lounge atau Meja Solo VS CPU */}
          <HallScene3D
            tables={tables}
            activeTable={activeTable}
            activeTableId={activeTableId}
            viewerSeat={viewerSeat}
            isSpectator={isSpectator}
            cameraMode={cameraMode}
            isDraggingTile={isDraggingTile}
            onDragStateChange={setIsDraggingTile}
            gameState={gameState}
            selectedTileId={selectedTileId}
            onSelectTile={setSelectedTileId}
            onSit={sitAtTable}
            onAction={sendGameAction}
            localPlayerId={player?.playerId ?? null}
            localNickname={player?.nickname || 'Pemain'}
            localAvatarConfig={avatarConfig}
            lobbyPlayers={lobbyPlayers}
            movementLocked={Boolean(selectedLobbyTableId || isEditingAvatar)}
            teleportTarget={teleportTarget}
            nearbyTableId={nearbyTableId}
            onLobbyMove={emitLobbyMove}
            onNearbyTableChange={setNearbyTableId}
            onInteractTable={setSelectedLobbyTableId}
          />

          {/* Overlay HUD: jika di meja panggil HUD plugin game, jika tidak tampilkan HallHUD */}
          {activeTable && ActiveTableHUD ? (
            <ActiveTableHUD
              table={activeTable}
              viewerSeat={viewerSeat}
              isSpectator={isSpectator}
              cameraMode={cameraMode}
              onToggleCameraMode={toggleCameraMode}
              preferredCpuDifficulty={preferredCpuDifficulty}
              onChangeCpuDifficulty={setPreferredCpuDifficulty}
              gameState={gameState}
              chatMessages={chatMessages}
              selectedTileId={selectedTileId}
              onSelectTile={setSelectedTileId}
              onAction={sendGameAction}
              onFillBots={fillBots}
              onSetTimerPaused={setTimerPaused}
              onStartNextRound={startNextRound}
              onLeaveTable={leaveTable}
              onBackToHub={backToHub}
              onSendChat={sendChat}
            />
          ) : (
            <HallHUD />
          )}
        </div>
      )}
    </div>
  );
};
