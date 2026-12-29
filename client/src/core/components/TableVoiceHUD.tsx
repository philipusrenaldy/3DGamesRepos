import React, { useEffect, useMemo, useState } from 'react';
import {
  Headphones,
  Info,
  Mic,
  MicOff,
  Radio,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useDeviceMode } from '../useDeviceMode';
import { usePlatformStore } from '../usePlatformStore';
import { tableVoiceManager } from '../voice/TableVoiceManager';
import { useVoiceStore } from '../voice/useVoiceStore';

/**
 * Per-Table Push-to-Talk & Open Mic WebRTC Voice Chat HUD:
 * - Active ONLY when seated at a table (2-4 players at the same table).
 * - Default Push-to-Talk: Hold [T] on Desktop or Hold floating Mic button on HP/Tablet.
 * - Optional Open Mic toggle, Mute All Players button, and Per-Player Mute controls.
 * - Graceful fallback with informative tooltip when mic permission is denied or unavailable.
 */
export const TableVoiceHUD: React.FC = () => {
  const { isCompactHUD, isPhoneLandscape, isTouchDevice } = useDeviceMode();

  const player = usePlatformStore((s) => s.player);
  const activeTableId = usePlatformStore((s) => s.activeTableId);
  const activeTable = usePlatformStore((s) => s.activeTable);
  const viewerSeat = usePlatformStore((s) => s.viewerSeat);
  const isSpectator = usePlatformStore((s) => s.isSpectator);

  const isEditingAvatar = usePlatformStore((s) => s.isEditingAvatar);
  const isPauseMenuOpen = usePlatformStore((s) => s.isPauseMenuOpen);
  const isTopUpModalOpen = usePlatformStore((s) => s.isTopUpModalOpen);
  const isHowToPlayOpen = usePlatformStore((s) => s.isHowToPlayOpen);
  const isLoungeGuideOpen = usePlatformStore((s) => s.isLoungeGuideOpen);
  const securityBlockMessage = usePlatformStore((s) => s.securityBlockMessage);
  const bankruptCutscene = usePlatformStore((s) => s.bankruptCutscene);
  const isPortraitBlocked = usePlatformStore((s) => s.isPortraitBlocked);

  const micStatus = useVoiceStore((s) => s.micStatus);
  const micTooltip = useVoiceStore((s) => s.micTooltip);
  const voiceMode = useVoiceStore((s) => s.voiceMode);
  const isPttPressed = useVoiceStore((s) => s.isPttPressed);
  const isLocalSpeaking = useVoiceStore((s) => s.isLocalSpeaking);
  const muteAllRemote = useVoiceStore((s) => s.muteAllRemote);
  const mutedPlayers = useVoiceStore((s) => s.mutedPlayers);
  const speakingPlayers = useVoiceStore((s) => s.speakingPlayers);
  const connectedPeers = useVoiceStore((s) => s.connectedPeers);
  const toggleMuteAllRemote = useVoiceStore((s) => s.toggleMuteAllRemote);
  const toggleMutePlayer = useVoiceStore((s) => s.toggleMutePlayer);

  const [panelOpen, setPanelOpen] = useState(false);
  const [showDisabledTooltip, setShowDisabledTooltip] = useState(false);

  const isSeatedAtTable = Boolean(
    activeTableId && activeTable && viewerSeat !== null && !isSpectator && player?.playerId
  );

  const modalBlocking = Boolean(
    isEditingAvatar ||
      isPauseMenuOpen ||
      isTopUpModalOpen ||
      isHowToPlayOpen ||
      isLoungeGuideOpen ||
      securityBlockMessage ||
      bankruptCutscene ||
      isPortraitBlocked
  );

  const seatedHumans = useMemo(() => {
    if (!activeTable || !player?.playerId) return [];
    return activeTable.seats.filter(
      (s) => s.playerId && !s.isBot && s.connected && s.playerId !== player.playerId
    );
  }, [activeTable, player?.playerId]);

  // Synchronize WebRTC mesh peers whenever active table or seated humans change
  useEffect(() => {
    if (!isSeatedAtTable || !activeTableId || !player?.playerId || !activeTable) {
      tableVoiceManager.syncTableSession(null, null, []);
      setPanelOpen(false);
      return;
    }
    tableVoiceManager.syncTableSession(activeTableId, player.playerId, activeTable.seats);
  }, [isSeatedAtTable, activeTableId, player?.playerId, activeTable]);

  // Cleanup cleanly on unmount
  useEffect(() => {
    return () => {
      tableVoiceManager.leaveTableSession();
    };
  }, []);

  // Apply mute state updates directly to remote audio elements
  useEffect(() => {
    tableVoiceManager.applyRemoteMuteStates();
  }, [muteAllRemote, mutedPlayers]);

  // Mute local mic (including Open Mic) while blocking modals are open so audio never leaks
  useEffect(() => {
    tableVoiceManager.setModalMuted(modalBlocking);
  }, [modalBlocking]);

  // Desktop Push-to-Talk keyboard shortcut: Hold [T] to speak, release to auto-mute
  useEffect(() => {
    if (!isSeatedAtTable || modalBlocking || voiceMode !== 'ptt') {
      tableVoiceManager.stopPushToTalk();
      return;
    }

    const isEditable = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el) return false;
      return (
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.isContentEditable
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditable(e.target)) return;
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        void tableVoiceManager.startPushToTalk();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 't' || e.key === 'T') {
        tableVoiceManager.stopPushToTalk();
      }
    };

    const handleBlur = () => {
      tableVoiceManager.stopPushToTalk();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      tableVoiceManager.stopPushToTalk();
    };
  }, [isSeatedAtTable, modalBlocking, voiceMode]);

  if (!isSeatedAtTable || modalBlocking) return null;

  const micDisabled = micStatus === 'denied' || micStatus === 'unavailable';
  const isTransmitting = !micDisabled && (isLocalSpeaking || isPttPressed);
  const remoteSpeakingCount = seatedHumans.filter(
    (s) => s.playerId && speakingPlayers[s.playerId]
  ).length;

  const effectiveTooltip = micDisabled
    ? micTooltip || 'Mikrofon tidak tersedia atau izin ditolak. Game tetap berjalan normal.'
    : voiceMode === 'ptt'
    ? isTouchDevice
      ? 'Tahan tombol Mic untuk berbicara (Push-to-Talk), lepas untuk mute otomatis.'
      : 'Tahan tombol [T] atau tahan tombol Mic untuk berbicara (Push-to-Talk).'
    : 'Mode Open Mic aktif — klik untuk kembali ke Push-to-Talk.';

  const positionStyle: React.CSSProperties = isPhoneLandscape
    ? {
        right: 'max(0.35rem, env(safe-area-inset-right))',
        top: '4.35rem',
      }
    : isCompactHUD
    ? {
        right: 'max(0.55rem, env(safe-area-inset-right))',
        top: '6.1rem',
      }
    : {
        right: '1.25rem',
        top: '7.5rem',
      };

  return (
    <div
      className="pointer-events-auto fixed z-30 flex flex-col-reverse items-end gap-1 select-none"
      style={positionStyle}
    >
      {/* Informative tooltip bubble when mic is denied/unavailable and user hovers or taps */}
      {micDisabled && showDisabledTooltip && (
        <div className="max-w-[220px] rounded-xl border border-amber-400/70 bg-[#241D15]/95 px-2.5 py-1.5 text-[10px] font-medium leading-snug text-[#FFF8E7] shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
            <span>{effectiveTooltip}</span>
          </div>
        </div>
      )}

      {/* Expandable Table Voice Controls Panel */}
      {panelOpen && (
        <div
          className={`rounded-2xl border border-[#D4AF37]/75 bg-[#FFFDF9]/95 text-[#241D15] shadow-2xl backdrop-blur-md overflow-y-auto ${
            isPhoneLandscape
              ? 'w-56 max-h-[calc(100dvh-7.2rem)] p-2'
              : isCompactHUD
              ? 'w-60 max-h-[calc(100dvh-9.6rem)] p-2'
              : 'w-72 max-h-[68vh] p-3 border-2'
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#E7DAC6] pb-2 mb-2">
            <div className="flex items-center gap-1.5">
              <Headphones className="w-4 h-4 text-[#1C6E52]" />
              <span className="text-xs font-extrabold tracking-wide uppercase">
                Voice Chat Meja
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="rounded-lg p-1 text-[#6C5840] hover:bg-[#EFE6D7]"
              aria-label="Tutup Panel Voice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mode Toggle: Push-to-Talk (Default) vs Open Mic */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2E8D8] p-1 mb-2">
            <button
              type="button"
              onClick={() => void tableVoiceManager.setVoiceMode('ptt')}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition ${
                voiceMode === 'ptt'
                  ? 'bg-[#241D15] text-[#FDE68A] shadow'
                  : 'text-[#5C4B38] hover:bg-white/60'
              }`}
            >
              Push-to-Talk {!isTouchDevice && '[T]'}
            </button>
            <button
              type="button"
              disabled={micDisabled}
              onClick={() => void tableVoiceManager.setVoiceMode('open')}
              title={micDisabled ? effectiveTooltip : 'Aktifkan Open Mic otomatis'}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition ${
                micDisabled
                  ? 'opacity-45 cursor-not-allowed text-[#7C6A54]'
                  : voiceMode === 'open'
                  ? 'bg-emerald-700 text-white shadow'
                  : 'text-[#5C4B38] hover:bg-white/60'
              }`}
            >
              Open Mic
            </button>
          </div>

          {/* Mic status / fallback notice */}
          {micDisabled && (
            <div className="mb-2 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-snug text-amber-950">
              {effectiveTooltip}
            </div>
          )}

          {/* Mute All Players toggle */}
          <button
            type="button"
            onClick={toggleMuteAllRemote}
            className={`w-full mb-2 flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-bold transition active:scale-[0.98] ${
              muteAllRemote
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-[#F8F3EA] border-[#DFD2BE] text-[#241D15] hover:bg-[#EFE6D7]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {muteAllRemote ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-600" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#1C6E52]" />
              )}
              <span>{muteAllRemote ? 'Semua Pemain Dibisukan' : 'Mute Semua Suara Pemain'}</span>
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                muteAllRemote ? 'bg-rose-200 text-rose-900' : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {muteAllRemote ? 'MUTE' : 'ON'}
            </span>
          </button>

          {/* Per-Player Mute List */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#7A6347] px-0.5">
              <span>Pemain di Meja ({seatedHumans.length + 1})</span>
              <span>P2P WebRTC</span>
            </div>

            {seatedHumans.length === 0 ? (
              <div className="rounded-xl bg-[#F6EFE2] px-2.5 py-2 text-[11px] text-[#6C5840] italic">
                Belum ada pemain manusia lain di meja ini. Voice chat otomatis terhubung saat 2–4 pemain duduk bersama.
              </div>
            ) : (
              seatedHumans.map((seat) => {
                const pid = seat.playerId!;
                const isMuted = muteAllRemote || Boolean(mutedPlayers[pid]);
                const isTalking = Boolean(speakingPlayers[pid]);
                const isLinked = Boolean(connectedPeers[pid]);

                return (
                  <div
                    key={pid}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition ${
                      isTalking
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-[#FBF7F0] border-[#E7DAC6]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isTalking
                            ? 'bg-emerald-500 animate-ping'
                            : isLinked
                            ? 'bg-emerald-500'
                            : 'bg-amber-400'
                        }`}
                      />
                      <span className="truncate text-xs font-bold text-[#241D15]">
                        {seat.nickname || `Kursi ${seat.seatIndex + 1}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={muteAllRemote}
                      onClick={() => toggleMutePlayer(pid)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold transition ${
                        muteAllRemote
                          ? 'opacity-45 cursor-not-allowed bg-stone-200 text-stone-600'
                          : isMuted
                          ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                          : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      }`}
                      title={isMuted ? 'Unmute pemain ini' : 'Mute pemain ini'}
                    >
                      {isMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      <span>{isMuted ? 'Muted' : 'Suara'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Primary Floating Controls Row: Voice Panel Toggle + Floating Push-to-Talk Mic */}
      <div className="flex items-center gap-1">
        {/* Panel / Mute-All quick toggle button */}
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className={`relative inline-flex items-center justify-center gap-1 backdrop-blur-md shadow-lg font-extrabold transition active:scale-95 ${
            isPhoneLandscape
              ? 'h-7 w-7 rounded-lg border text-[10px]'
              : isCompactHUD
              ? 'h-9 px-2.5 rounded-xl border-2 text-[11px]'
              : 'h-10 px-3 rounded-2xl border-2 text-xs'
          } ${
            panelOpen
              ? 'bg-[#241D15] border-[#FACC15] text-[#FFF8E7]'
              : muteAllRemote
              ? 'bg-rose-50/95 border-rose-400 text-rose-700'
              : 'bg-[#FFFDF9]/95 hover:bg-white border-[#D4AF37]/65 text-[#241D15]'
          }`}
          aria-label="Pengaturan Voice Chat Meja"
          title="Panel Voice Chat Meja (Mode Mic & Mute Pemain)"
        >
          {muteAllRemote ? (
            <VolumeX className={isPhoneLandscape ? 'w-3.5 h-3.5 text-rose-600' : 'w-4 h-4 text-rose-600'} />
          ) : (
            <Users className={isPhoneLandscape ? 'w-3.5 h-3.5 text-[#B8860B]' : 'w-4 h-4 text-[#B8860B]'} />
          )}
          {!isCompactHUD && <span>Voice</span>}
          {remoteSpeakingCount > 0 && !muteAllRemote && (
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </button>

        {/* Floating Push-to-Talk / Open Mic Button */}
        <button
          type="button"
          disabled={false}
          title={effectiveTooltip}
          aria-label={
            micDisabled
              ? 'Mikrofon tidak aktif'
              : voiceMode === 'ptt'
              ? 'Tahan untuk berbicara (Push-to-Talk)'
              : 'Mode Open Mic aktif'
          }
          onMouseEnter={() => {
            if (micDisabled) setShowDisabledTooltip(true);
          }}
          onMouseLeave={() => {
            setShowDisabledTooltip(false);
          }}
          onClick={() => {
            if (micDisabled) {
              setShowDisabledTooltip((v) => !v);
              return;
            }
            if (voiceMode === 'open') {
              void tableVoiceManager.setVoiceMode('ptt');
            }
          }}
          onPointerDown={(e) => {
            if (micDisabled || voiceMode !== 'ptt') return;
            e.preventDefault();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore pointer capture error
            }
            void tableVoiceManager.startPushToTalk();
          }}
          onPointerUp={() => {
            if (voiceMode === 'ptt') tableVoiceManager.stopPushToTalk();
          }}
          onPointerCancel={() => {
            if (voiceMode === 'ptt') tableVoiceManager.stopPushToTalk();
          }}
          className={`relative inline-flex items-center justify-center gap-1 backdrop-blur-md shadow-lg font-extrabold transition touch-none ${
            isPhoneLandscape
              ? 'h-7 px-2 rounded-lg border text-[10px]'
              : isCompactHUD
              ? 'h-9 px-2.5 rounded-xl border-2 text-xs'
              : 'h-10 px-3.5 rounded-2xl border-2 text-xs sm:text-sm'
          } ${
            micDisabled
              ? 'bg-stone-200/85 border-stone-400/70 text-stone-500 cursor-not-allowed'
              : isTransmitting
              ? 'bg-emerald-600 border-emerald-300 text-white scale-105 ring-2 ring-emerald-400/35'
              : voiceMode === 'open'
              ? 'bg-emerald-700/95 border-emerald-300 text-white'
              : 'bg-[#241D15]/95 hover:bg-[#342A1F] border-[#D4AF37]/80 text-[#FFF8E7] active:scale-95'
          }`}
        >
          {micDisabled ? (
            <MicOff className={isPhoneLandscape ? 'w-3 h-3 shrink-0' : 'w-4 h-4 shrink-0'} />
          ) : voiceMode === 'open' ? (
            <Radio
              className={`${isPhoneLandscape ? 'w-3 h-3' : 'w-4 h-4'} shrink-0 ${
                isLocalSpeaking ? 'animate-pulse' : ''
              }`}
            />
          ) : (
            <Mic
              className={`${isPhoneLandscape ? 'w-3 h-3' : 'w-4 h-4'} shrink-0 ${
                isTransmitting ? 'animate-bounce' : 'text-[#FACC15]'
              }`}
            />
          )}

          <span>
            {micDisabled
              ? isPhoneLandscape
                ? 'Off'
                : 'Mic Off'
              : isTransmitting
              ? 'Bicara'
              : voiceMode === 'open'
              ? 'Open'
              : isPhoneLandscape
              ? 'Mic'
              : isTouchDevice
              ? 'Tahan Mic'
              : 'Bicara'}
          </span>

          {!micDisabled && voiceMode === 'ptt' && !isTouchDevice && !isPhoneLandscape && (
            <kbd className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-mono text-[#FACC15]">
              T
            </kbd>
          )}
        </button>
      </div>
    </div>
  );
};
