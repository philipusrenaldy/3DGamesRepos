import React, { useEffect, useMemo, useState } from 'react';
import { AvatarStudio } from './core/avatar/AvatarStudio';
import { ConnectionBanner } from './core/components/ConnectionBanner';
import { GameHub } from './core/components/GameHub';
import { HallHUD } from './core/components/HallHUD';
import { LandscapeLockOverlay } from './core/components/LandscapeLockOverlay';
import { PauseMenuModal } from './core/components/PauseMenuModal';
import { getClientGame } from './core/gameClientRegistry';
import { HallScene3D } from './core/scene/HallScene3D';
import { resetVirtualWASD } from './core/scene/virtualInput';
import { useDeviceMode } from './core/useDeviceMode';
import { usePlatformStore } from './core/usePlatformStore';

export const App: React.FC = () => {
  const device = useDeviceMode();

  const initSocket = usePlatformStore((s) => s.initSocket);
  const view = usePlatformStore((s) => s.view);
  const player = usePlatformStore((s) => s.player);
  const avatarConfig = usePlatformStore((s) => s.avatarConfig);
  const overview = usePlatformStore((s) => s.overview);
  const lobbyPlayersMap = usePlatformStore((s) => s.lobbyPlayers);
  const nearbyTableId = usePlatformStore((s) => s.nearbyTableId);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const isHowToPlayOpen = usePlatformStore((s) => s.isHowToPlayOpen);
  const isLoungeGuideOpen = usePlatformStore((s) => s.isLoungeGuideOpen);
  const teleportTarget = usePlatformStore((s) => s.teleportTarget);
  const activeTableId = usePlatformStore((s) => s.activeTableId);
  const activeTableFromStore = usePlatformStore((s) => s.activeTable);
  const activeGameId = usePlatformStore((s) => s.activeGameId);
  const viewerSeat = usePlatformStore((s) => s.viewerSeat);
  const isSpectator = usePlatformStore((s) => s.isSpectator);
  const cameraMode = usePlatformStore((s) => s.cameraMode);
  const loungeCameraMode = usePlatformStore((s) => s.loungeCameraMode);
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
  const setPortraitBlocked = usePlatformStore((s) => s.setPortraitBlocked);
  const startNextRound = usePlatformStore((s) => s.startNextRound);
  const leaveTable = usePlatformStore((s) => s.leaveTable);
  const backToHub = usePlatformStore((s) => s.backToHub);
  const sendChat = usePlatformStore((s) => s.sendChat);
  const emitLobbyMove = usePlatformStore((s) => s.emitLobbyMove);
  const setNearbyTableId = usePlatformStore((s) => s.setNearbyTableId);
  const setSelectedLobbyTableId = usePlatformStore((s) => s.setSelectedLobbyTableId);
  const setIsEditingAvatar = usePlatformStore((s) => s.setIsEditingAvatar);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const setHowToPlayOpen = usePlatformStore((s) => s.setHowToPlayOpen);
  const setLoungeGuideOpen = usePlatformStore((s) => s.setLoungeGuideOpen);
  const updateAvatarProfile = usePlatformStore((s) => s.updateAvatarProfile);

  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    initSocket();
  }, [initSocket]);

  // Sinkronkan status blokir Portrait ke store & jeda timer Solo VS CPU / meja aktif otomatis
  useEffect(() => {
    setPortraitBlocked(device.needsLandscapeLock);
    if (device.needsLandscapeLock) {
      resetVirtualWASD();
    }
    if (activeTableId && viewerSeat !== null) {
      if (device.needsLandscapeLock) {
        setTimerPaused(true, 'Menunggu perangkat diputar ke Landscape');
      } else {
        setTimerPaused(false);
      }
    }
  }, [
    device.needsLandscapeLock,
    activeTableId,
    viewerSeat,
    setPortraitBlocked,
    setTimerPaused,
  ]);

  // Shortcut keyboard global:
  // - [ESC] di Lounge & di dalam meja game: tutup overlay aktif atau buka/tutup Menu Pause & Keluar
  // - [V] saat duduk di meja: toggle kamera FPV <-> TPV
  useEffect(() => {
    if (view !== 'hall') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (device.needsLandscapeLock) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isPauseMenuOpen) {
          setPauseMenuOpen(false);
        } else if (isEditingAvatar) {
          setIsEditingAvatar(false);
        } else if (isHowToPlayOpen) {
          setHowToPlayOpen(false);
        } else if (isLoungeGuideOpen) {
          setLoungeGuideOpen(false);
        } else if (selectedLobbyTableId) {
          setSelectedLobbyTableId(null);
        } else {
          setPauseMenuOpen(true);
        }
        return;
      }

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

      if (
        viewerSeat !== null &&
        !isPauseMenuOpen &&
        !isEditingAvatar &&
        (e.key === 'v' || e.key === 'V')
      ) {
        e.preventDefault();
        toggleCameraMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    view,
    device.needsLandscapeLock,
    viewerSeat,
    isPauseMenuOpen,
    isEditingAvatar,
    isHowToPlayOpen,
    isLoungeGuideOpen,
    selectedLobbyTableId,
    setPauseMenuOpen,
    setIsEditingAvatar,
    setHowToPlayOpen,
    setLoungeGuideOpen,
    setSelectedLobbyTableId,
    toggleCameraMode,
  ]);

  const handleSaveEditedAvatar = async (nick: string, cfg: typeof avatarConfig) => {
    setSavingAvatar(true);
    await updateAvatarProfile(nick, cfg);
    setSavingAvatar(false);
  };

  const tables = overview?.tables ?? [];
  const lobbyPlayers = useMemo(() => Object.values(lobbyPlayersMap), [lobbyPlayersMap]);

  const activeTable =
    activeTableFromStore ??
    (activeTableId ? tables.find((t) => t.tableId === activeTableId) ?? null : null);
  const activePlugin = activeGameId ? getClientGame(activeGameId) : undefined;
  const ActiveTableHUD = activePlugin?.TableHUD;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F1EAE0]">
      {/* Wajib Landscape di HP & Tablet (z-index tertinggi, blokir interaksi & jeda timer) */}
      <LandscapeLockOverlay
        visible={device.needsLandscapeLock}
        isPausedInGame={Boolean(activeTableId && viewerSeat !== null)}
      />

      {/* Banner Cold Start Render / Status Koneksi */}
      <ConnectionBanner />

      {/* Toast notifikasi */}
      {toast && (
        <div className="fixed bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-2xl bg-[#241D15]/95 border border-[#D4AF37]/75 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-[#FFF8E7] shadow-2xl backdrop-blur-md text-center">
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
            loungeCameraMode={loungeCameraMode}
            isTouchDevice={device.isTouchDevice}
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
            movementLocked={Boolean(
              selectedLobbyTableId ||
                isEditingAvatar ||
                isPauseMenuOpen ||
                isLoungeGuideOpen ||
                device.needsLandscapeLock
            )}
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

          {/* Global Menu Pause / Keluar (Shortcut ESC) */}
          <PauseMenuModal />

          {/* Modal Edit Avatar Studio (dapat dibuka dari Lounge maupun Menu ESC di meja) */}
          {isEditingAvatar && (
            <div className="pointer-events-auto">
              <AvatarStudio
                mode="edit"
                initialNickname={player?.nickname || ''}
                initialConfig={avatarConfig}
                submitting={savingAvatar}
                onConfirm={handleSaveEditedAvatar}
                onCancel={() => setIsEditingAvatar(false)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
