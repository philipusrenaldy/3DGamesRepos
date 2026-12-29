import React, { useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { CASINO_DOOR_GUARD_MESSAGE } from '@3dgames/shared';
import { soundManager } from './core/audio/SoundManager';
import { AvatarStudio } from './core/avatar/AvatarStudio';
import { AssetPreloadScreen } from './core/components/AssetPreloadScreen';
import { AudioControlWidget } from './core/components/AudioControlWidget';
import { ConnectionBanner } from './core/components/ConnectionBanner';
import { GameHub } from './core/components/GameHub';
import { HallHUD } from './core/components/HallHUD';
import { LandscapeLockOverlay } from './core/components/LandscapeLockOverlay';
import { PauseMenuModal } from './core/components/PauseMenuModal';
import { QuickEmoteBar } from './core/components/QuickEmoteBar';
import { ResortAnnouncementToast } from './core/components/ResortAnnouncementToast';
import { SecurityGuardModal } from './core/components/SecurityGuardModal';
import { TableVoiceHUD } from './core/components/TableVoiceHUD';
import { TopUpModal } from './core/components/TopUpModal';
import { getClientGame } from './core/gameClientRegistry';
import { HallScene3D } from './core/scene/HallScene3D';
import { resetVirtualWASD } from './core/scene/virtualInput';
import { useDeviceMode } from './core/useDeviceMode';
import { usePlatformStore } from './core/usePlatformStore';

export const App: React.FC = () => {
  const device = useDeviceMode();

  const initSocket = usePlatformStore((s) => s.initSocket);
  const view = usePlatformStore((s) => s.view);
  const currentRoom = usePlatformStore((s) => s.currentRoom);
  const player = usePlatformStore((s) => s.player);
  const savedNickname = usePlatformStore((s) => s.savedNickname);
  const casinoChips = usePlatformStore((s) => s.casinoChips);
  const graphicsQuality = usePlatformStore((s) => s.graphicsQuality);
  const avatarConfig = usePlatformStore((s) => s.avatarConfig);
  const overview = usePlatformStore((s) => s.overview);
  const lobbyPlayersMap = usePlatformStore((s) => s.lobbyPlayers);
  const resortAnnouncements = usePlatformStore((s) => s.resortAnnouncements);
  const nearbyInteractable = usePlatformStore((s) => s.nearbyInteractable);
  const selectedLobbyTableId = usePlatformStore((s) => s.selectedLobbyTableId);
  const isTopUpModalOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const securityBlockMessage = usePlatformStore((s) => s.securityBlockMessage);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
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
  const setNearbyInteractable = usePlatformStore((s) => s.setNearbyInteractable);
  const setSelectedLobbyTableId = usePlatformStore((s) => s.setSelectedLobbyTableId);
  const setTopUpModalOpen = usePlatformStore((s) => s.setTopUpModalOpen);
  const setSecurityBlockMessage = usePlatformStore((s) => s.setSecurityBlockMessage);
  const setBankruptPlayerStoodUp = usePlatformStore((s) => s.setBankruptPlayerStoodUp);
  const completeBankruptCutscene = usePlatformStore((s) => s.completeBankruptCutscene);
  const changeRoom = usePlatformStore((s) => s.changeRoom);
  const setCurrentZone = usePlatformStore((s) => s.setCurrentZone);
  const finishAssetPreload = usePlatformStore((s) => s.finishAssetPreload);
  const setIsEditingAvatar = usePlatformStore((s) => s.setIsEditingAvatar);
  const setPauseMenuOpen = usePlatformStore((s) => s.setPauseMenuOpen);
  const setHowToPlayOpen = usePlatformStore((s) => s.setHowToPlayOpen);
  const setLoungeGuideOpen = usePlatformStore((s) => s.setLoungeGuideOpen);
  const updateAvatarProfile = usePlatformStore((s) => s.updateAvatarProfile);

  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    initSocket();
  }, [initSocket]);

  // Sinkronkan musik ambient prosedural per ruangan (fade in/out halus saat pindah ruangan)
  useEffect(() => {
    soundManager.setRoom(currentRoom);
  }, [currentRoom]);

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

  // Shortcut keyboard global [ESC] & [V]
  useEffect(() => {
    if (view !== 'hall') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (device.needsLandscapeLock || bankruptCutscene) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (securityBlockMessage) {
          setSecurityBlockMessage(null);
        } else if (isTopUpModalOpen) {
          setTopUpModalOpen(false);
        } else if (isPauseMenuOpen) {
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
        !isTopUpModalOpen &&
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
    bankruptCutscene,
    viewerSeat,
    securityBlockMessage,
    isTopUpModalOpen,
    isPauseMenuOpen,
    isEditingAvatar,
    isHowToPlayOpen,
    isLoungeGuideOpen,
    selectedLobbyTableId,
    setSecurityBlockMessage,
    setTopUpModalOpen,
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

      {/* Banner Komedi Cutscene Pengusiran 2 Bodyguard saat Saldo $0 */}
      {bankruptCutscene && (
        <div className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-xl animate-bounce">
          <div className="flex items-center gap-3 rounded-2xl border-2 border-rose-400 bg-[#1B1410]/95 px-5 py-3.5 text-[#FFF8E7] shadow-2xl backdrop-blur-md">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/25 text-rose-300 border border-rose-400/50">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                VIP Casino Security · Saldo $0
              </div>
              <div className="text-sm sm:text-base font-extrabold leading-snug text-white">
                {bankruptCutscene.message}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast notifikasi */}
      {toast && !bankruptCutscene && (
        <div className="fixed bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-2xl bg-[#241D15]/95 border border-[#D4AF37]/75 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-bold text-[#FFF8E7] shadow-2xl backdrop-blur-md text-center">
          {toast}
        </div>
      )}

      {view === 'hub' ? (
        <GameHub />
      ) : view === 'preloading' ? (
        <AssetPreloadScreen
          nickname={player?.nickname || savedNickname || 'Tamu VIP'}
          onComplete={finishAssetPreload}
        />
      ) : (
        <div className="relative w-full h-full">
          {/* Scene 3D Grand Open-Plan Luxury Hall & 8 Meja Permainan Blender */}
          <HallScene3D
            currentRoom={currentRoom}
            casinoChips={casinoChips}
            graphicsQuality={graphicsQuality}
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
            resortAnnouncements={resortAnnouncements}
            movementLocked={Boolean(
              selectedLobbyTableId ||
                isTopUpModalOpen ||
                securityBlockMessage ||
                bankruptCutscene ||
                isEditingAvatar ||
                isPauseMenuOpen ||
                isLoungeGuideOpen ||
                device.needsLandscapeLock
            )}
            teleportTarget={teleportTarget}
            nearbyInteractable={nearbyInteractable}
            securityAlertActive={Boolean(securityBlockMessage)}
            bankruptCutscene={bankruptCutscene}
            onLobbyMove={emitLobbyMove}
            onZoneWalkChange={setCurrentZone}
            onVipSecurityBlock={() => setSecurityBlockMessage(CASINO_DOOR_GUARD_MESSAGE)}
            onNearbyInteractableChange={setNearbyInteractable}
            onInteractTable={setSelectedLobbyTableId}
            onEnterPortal={(portal) => {
              void changeRoom(portal.targetRoomId, portal.arrivalSpawn);
            }}
            onInteractCashier={() => setTopUpModalOpen(true)}
            onBankruptPlayerStoodUp={() => setBankruptPlayerStoodUp(true)}
            onBankruptCutsceneComplete={completeBankruptCutscene}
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

          {/* Notifikasi Toast Tipis Live Big Win saat berada di ruangan lain */}
          <ResortAnnouncementToast />

          {/* Quick Emote & Quick Chat Bar (1-Klik + Shortcut Angka 1-0 Desktop) */}
          <QuickEmoteBar />

          {/* Push-to-Talk & Open Mic Voice Chat Per Meja (WebRTC P2P) */}
          <TableVoiceHUD />

          {/* Kontrol Mute / Volume Ringkas di Pojok HUD */}
          <div
            className="pointer-events-none fixed z-[22]"
            style={
              device.isPhoneLandscape
                ? {
                    right: 'max(0.35rem, env(safe-area-inset-right))',
                    top: '2.35rem',
                  }
                : device.isCompactHUD
                ? {
                    right: 'max(0.55rem, env(safe-area-inset-right))',
                    top: activeTable ? '3.25rem' : '3.6rem',
                  }
                : activeTable
                ? {
                    right: '1.25rem',
                    top: '4.5rem',
                  }
                : {
                    right: '1.25rem',
                    bottom: '1.25rem',
                  }
            }
          >
            <AudioControlWidget compact={device.isCompactHUD} />
          </div>

          {/* Counter Top Up Simulasi + Pop-up Peringatan Wajib Bahaya Judi */}
          <TopUpModal />

          {/* Dialog Penjagaan Security Bodyguard saat Saldo $0 */}
          <SecurityGuardModal />

          {/* Global Menu Pause / Keluar (Shortcut ESC) */}
          <PauseMenuModal />

          {/* Modal Edit Avatar Studio */}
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
