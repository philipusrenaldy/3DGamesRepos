import React, { useEffect } from 'react';
import { ConnectionBanner } from './core/components/ConnectionBanner';
import { GameHub } from './core/components/GameHub';
import { HallHUD } from './core/components/HallHUD';
import { getClientGame } from './core/gameClientRegistry';
import { HallScene3D } from './core/scene/HallScene3D';
import { usePlatformStore } from './core/usePlatformStore';

export const App: React.FC = () => {
  const initSocket = usePlatformStore((s) => s.initSocket);
  const view = usePlatformStore((s) => s.view);
  const overview = usePlatformStore((s) => s.overview);
  const activeTableId = usePlatformStore((s) => s.activeTableId);
  const activeGameId = usePlatformStore((s) => s.activeGameId);
  const viewerSeat = usePlatformStore((s) => s.viewerSeat);
  const isSpectator = usePlatformStore((s) => s.isSpectator);
  const gameState = usePlatformStore((s) => s.gameState);
  const chatMessages = usePlatformStore((s) => s.chatMessages);
  const selectedTileId = usePlatformStore((s) => s.selectedTileId);
  const toast = usePlatformStore((s) => s.toast);

  const sitAtTable = usePlatformStore((s) => s.sitAtTable);
  const sendGameAction = usePlatformStore((s) => s.sendGameAction);
  const setSelectedTileId = usePlatformStore((s) => s.setSelectedTileId);
  const fillBots = usePlatformStore((s) => s.fillBots);
  const startNextRound = usePlatformStore((s) => s.startNextRound);
  const leaveTable = usePlatformStore((s) => s.leaveTable);
  const backToHub = usePlatformStore((s) => s.backToHub);
  const sendChat = usePlatformStore((s) => s.sendChat);

  useEffect(() => {
    initSocket();
  }, [initSocket]);

  const tables = overview?.tables ?? [];
  const activeTable = activeTableId
    ? tables.find((t) => t.tableId === activeTableId) ?? null
    : null;
  const activePlugin = activeGameId ? getClientGame(activeGameId) : undefined;
  const ActiveTableHUD = activePlugin?.TableHUD;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#07110e]">
      {/* Banner Cold Start Render / Status Koneksi */}
      <ConnectionBanner />

      {/* Toast notifikasi */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#0a231b]/95 border border-amber-400/50 px-4 py-2 text-xs font-medium text-amber-200 shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {view === 'hub' ? (
        <GameHub />
      ) : (
        <div className="relative w-full h-full">
          {/* Scene 3D Hall (2 Meja atau lebih sesuai TABLE_COUNT) */}
          <HallScene3D
            tables={tables}
            activeTableId={activeTableId}
            viewerSeat={viewerSeat}
            isSpectator={isSpectator}
            gameState={gameState}
            selectedTileId={selectedTileId}
            onSelectTile={setSelectedTileId}
            onSit={sitAtTable}
            onAction={sendGameAction}
          />

          {/* Overlay HUD: jika di meja panggil HUD plugin game, jika tidak tampilkan HallHUD */}
          {activeTable && ActiveTableHUD ? (
            <ActiveTableHUD
              table={activeTable}
              viewerSeat={viewerSeat}
              isSpectator={isSpectator}
              gameState={gameState}
              chatMessages={chatMessages}
              selectedTileId={selectedTileId}
              onSelectTile={setSelectedTileId}
              onAction={sendGameAction}
              onFillBots={fillBots}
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
