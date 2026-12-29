import type {
  SeatInfo,
  VoiceAnswerPayload,
  VoiceIceCandidatePayload,
  VoiceOfferPayload,
} from '@3dgames/shared';
import { getSocket } from '../socketClient';
import { useVoiceStore, VoiceMode } from './useVoiceStore';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface PeerSession {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  makingOffer: boolean;
  audioSender: RTCRtpSender | null;
  audioTransceiver: RTCRtpTransceiver | null;
}

/**
 * WebRTC Peer-to-Peer Mesh Voice Manager for 2-4 seated human players at the same table.
 * - Uses Socket.IO (`voice:offer`, `voice:answer`, `voice:ice-candidate`, `voice:speaking`) for signaling.
 * - Defaults to Push-to-Talk (muted until held) with optional Open Mic + Web Audio VAD.
 * - Graceful fallback if browser lacks microphone or user denies mic permission (can still listen & mute).
 */
class TableVoiceManager {
  private tableId: string | null = null;
  private localPlayerId: string | null = null;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, PeerSession>();
  private socketAttached = false;
  private modalMuted = false;

  // Autoplay-blocked remote <audio> elements waiting for next user gesture
  private blockedAudioEls = new Set<HTMLAudioElement>();
  private autoplayUnlockAttached = false;

  // Open Mic VAD resources
  private audioCtx: AudioContext | null = null;
  private vadRafId: number | null = null;
  private vadSilentSince = 0;
  private lastEmittedSpeaking = false;

  private isWebRtcSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.RTCPeerConnection !== 'undefined';
  }

  private isMicApiSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices) &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    );
  }

  private attachSocketListeners(): void {
    if (this.socketAttached) return;
    this.socketAttached = true;

    const socket = getSocket();

    socket.on('voice:offer', (payload) => {
      void this.handleIncomingOffer(payload);
    });

    socket.on('voice:answer', (payload) => {
      void this.handleIncomingAnswer(payload);
    });

    socket.on('voice:ice-candidate', (payload) => {
      void this.handleIncomingIceCandidate(payload);
    });

    socket.on('voice:speaking', (payload) => {
      if (!this.tableId || payload.tableId !== this.tableId) return;
      if (payload.playerId === this.localPlayerId) return;
      useVoiceStore.getState().setPlayerSpeaking(payload.playerId, Boolean(payload.isSpeaking));
    });
  }

  /**
   * Synchronize active table session and seated human peers (called reactively from TableVoiceHUD).
   */
  syncTableSession(
    tableId: string | null,
    localPlayerId: string | null,
    seats: readonly SeatInfo[]
  ): void {
    this.attachSocketListeners();

    if (!tableId || !localPlayerId) {
      this.leaveTableSession();
      return;
    }

    if (this.tableId !== tableId || this.localPlayerId !== localPlayerId) {
      this.leaveTableSession();
      this.tableId = tableId;
      this.localPlayerId = localPlayerId;
      useVoiceStore.getState().setSessionActive(tableId);

      // Detect mic/WebRTC unavailability early without triggering a permission prompt
      if (!this.isWebRtcSupported() || !this.isMicApiSupported()) {
        useVoiceStore
          .getState()
          .setMicStatus(
            'unavailable',
            'Browser atau perangkat ini tidak mendukung akses mikrofon WebRTC. Game tetap berjalan normal.'
          );
      } else if (useVoiceStore.getState().micStatus === 'idle') {
        useVoiceStore
          .getState()
          .setMicStatus('idle', 'Tahan [T] atau tombol Mic untuk mulai Push-to-Talk.');
      }
    }

    if (!this.isWebRtcSupported()) return;

    // Collect other seated, connected human players at this exact table
    const remoteHumanIds = new Set<string>();
    for (const s of seats) {
      if (s.playerId && !s.isBot && s.connected && s.playerId !== localPlayerId) {
        remoteHumanIds.add(s.playerId);
      }
    }

    // Tear down peers who left or disconnected
    for (const existingPeerId of Array.from(this.peers.keys())) {
      if (!remoteHumanIds.has(existingPeerId)) {
        this.closePeer(existingPeerId);
        useVoiceStore.getState().setPlayerSpeaking(existingPeerId, false);
      }
    }

    // Connect to new human peers (deterministic initiator prevents offer glare)
    for (const peerId of remoteHumanIds) {
      if (!this.peers.has(peerId)) {
        const shouldInitiate = localPlayerId < peerId;
        this.createPeer(peerId, shouldInitiate);
      }
    }

    this.applyRemoteMuteStates();
  }

  /**
   * Lazily request microphone access when the user presses PTT or switches to Open Mic.
   */
  async ensureMicrophone(): Promise<MediaStream | null> {
    if (!this.tableId) return null;

    if (this.localStream) {
      const hasLiveTrack = this.localStream
        .getAudioTracks()
        .some((t) => t.readyState === 'live');
      if (hasLiveTrack) {
        return this.localStream;
      }
      this.stopLocalStream();
    }

    if (!this.isWebRtcSupported() || !this.isMicApiSupported()) {
      useVoiceStore
        .getState()
        .setMicStatus(
          'unavailable',
          'Mikrofon tidak tersedia di browser ini (butuh HTTPS / izin perangkat). Anda tetap bisa mendengar pemain lain.'
        );
      return null;
    }

    const currentStatus = useVoiceStore.getState().micStatus;
    if (currentStatus === 'requesting') return null;

    useVoiceStore
      .getState()
      .setMicStatus('requesting', 'Meminta izin mikrofon...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      // Player may have already left the table while the browser permission prompt was open
      if (!this.tableId) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // ignore
          }
        }
        return null;
      }

      // Immediately mute track until PTT is held or Open Mic is active
      for (const track of stream.getAudioTracks()) {
        track.enabled = false;
      }

      this.localStream = stream;
      useVoiceStore.getState().setMicStatus('ready', null);

      // Attach audio track to all existing peer connections & renegotiate
      await this.attachLocalTrackToPeers();
      return stream;
    } catch (err) {
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: string }).name)
          : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        useVoiceStore
          .getState()
          .setMicStatus(
            'denied',
            'Izin mikrofon ditolak browser. Aktifkan izin mic di pengaturan situs untuk berbicara — game tetap berjalan normal.'
          );
      } else {
        useVoiceStore
          .getState()
          .setMicStatus(
            'unavailable',
            'Perangkat mikrofon tidak ditemukan atau diblokir. Game tetap berjalan normal.'
          );
      }
      return null;
    }
  }

  private async attachLocalTrackToPeers(): Promise<void> {
    if (!this.localStream || !this.tableId) return;
    const audioTrack = this.localStream.getAudioTracks()[0];
    if (!audioTrack) return;

    for (const session of this.peers.values()) {
      try {
        if (session.audioSender) {
          await session.audioSender.replaceTrack(audioTrack);
        } else {
          const existingTransceiver =
            session.audioTransceiver ??
            (typeof session.pc.getTransceivers === 'function'
              ? session.pc
                  .getTransceivers()
                  .find(
                    (t) =>
                      t.receiver?.track?.kind === 'audio' ||
                      t.sender?.track?.kind === 'audio'
                  ) ?? null
              : null);

          if (existingTransceiver) {
            existingTransceiver.direction = 'sendrecv';
            await existingTransceiver.sender.replaceTrack(audioTrack);
            session.audioTransceiver = existingTransceiver;
            session.audioSender = existingTransceiver.sender;
          } else {
            session.audioSender = session.pc.addTrack(audioTrack, this.localStream);
          }
          await this.sendOffer(session);
        }
      } catch {
        // Ignore transient peer renegotiation errors
      }
    }
  }

  /**
   * Temporarily mutes local microphone transmission while blocking modals (Pause/Avatar/etc.) are open.
   */
  setModalMuted(muted: boolean): void {
    if (this.modalMuted === muted) return;
    this.modalMuted = muted;

    if (muted) {
      this.stopPushToTalk();
      this.setLocalTracksEnabled(false);
      this.emitSpeakingState(false);
      return;
    }

    // Restore Open Mic transmission once modal closes
    if (this.tableId && useVoiceStore.getState().voiceMode === 'open' && this.localStream) {
      this.setLocalTracksEnabled(true);
    }
  }

  async startPushToTalk(): Promise<void> {
    const store = useVoiceStore.getState();
    if (!this.tableId || this.modalMuted || store.voiceMode !== 'ptt') return;
    if (store.micStatus === 'denied' || store.micStatus === 'unavailable') return;

    store.setPttPressed(true);
    const stream = await this.ensureMicrophone();
    // User might have released the button, left table, or opened a modal while permission prompt was open
    if (!stream || this.modalMuted || !useVoiceStore.getState().isPttPressed) {
      this.setLocalTracksEnabled(false);
      this.emitSpeakingState(false);
      return;
    }

    this.setLocalTracksEnabled(true);
    this.emitSpeakingState(true);
  }

  stopPushToTalk(): void {
    const store = useVoiceStore.getState();
    if (store.isPttPressed) {
      store.setPttPressed(false);
    }
    if (store.voiceMode === 'ptt') {
      this.setLocalTracksEnabled(false);
      this.emitSpeakingState(false);
    }
  }

  async setVoiceMode(mode: VoiceMode): Promise<void> {
    const store = useVoiceStore.getState();
    if (mode === 'open') {
      if (store.micStatus === 'denied' || store.micStatus === 'unavailable') return;
      const stream = await this.ensureMicrophone();
      if (!stream) {
        store.setVoiceMode('ptt');
        return;
      }
      store.setVoiceMode('open');
      store.setPttPressed(false);
      this.setLocalTracksEnabled(!this.modalMuted);
      this.startOpenMicVad();
    } else {
      this.stopOpenMicVad();
      store.setVoiceMode('ptt');
      store.setPttPressed(false);
      this.setLocalTracksEnabled(false);
      this.emitSpeakingState(false);
    }
  }

  private setLocalTracksEnabled(enabled: boolean): void {
    if (!this.localStream) return;
    const effective = enabled && !this.modalMuted;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = effective;
    }
  }

  private emitSpeakingState(isSpeaking: boolean): void {
    const store = useVoiceStore.getState();
    store.setLocalSpeaking(isSpeaking, this.localPlayerId);

    if (this.lastEmittedSpeaking === isSpeaking) return;
    this.lastEmittedSpeaking = isSpeaking;

    if (!this.tableId) return;
    const socket = getSocket();
    if (socket.connected) {
      socket.emit('voice:speaking', {
        tableId: this.tableId,
        isSpeaking,
      });
    }
  }

  private startOpenMicVad(): void {
    this.stopOpenMicVad();
    if (!this.localStream || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.emitSpeakingState(true);
      return;
    }

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(this.localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      this.audioCtx = ctx;

      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!this.audioCtx || useVoiceStore.getState().voiceMode !== 'open') return;
        if (this.modalMuted) {
          this.vadSilentSince = 0;
          this.emitSpeakingState(false);
          this.vadRafId = window.requestAnimationFrame(tick);
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const now = performance.now();
        if (rms > 0.025) {
          this.vadSilentSince = 0;
          this.emitSpeakingState(true);
        } else {
          if (this.vadSilentSince === 0) this.vadSilentSince = now;
          if (now - this.vadSilentSince > 380) {
            this.emitSpeakingState(false);
          }
        }
        this.vadRafId = window.requestAnimationFrame(tick);
      };
      this.vadRafId = window.requestAnimationFrame(tick);
    } catch {
      this.emitSpeakingState(true);
    }
  }

  private stopOpenMicVad(): void {
    if (this.vadRafId !== null) {
      window.cancelAnimationFrame(this.vadRafId);
      this.vadRafId = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.vadSilentSince = 0;
  }

  applyRemoteMuteStates(): void {
    const { muteAllRemote, mutedPlayers } = useVoiceStore.getState();
    for (const [peerId, session] of this.peers.entries()) {
      session.audioEl.muted = muteAllRemote || Boolean(mutedPlayers[peerId]);
    }
  }

  private handleAutoplayUnlock = (): void => {
    this.detachAutoplayUnlock();
    const pending = Array.from(this.blockedAudioEls);
    this.blockedAudioEls.clear();
    for (const audioEl of pending) {
      if (!audioEl.srcObject) continue;
      void audioEl.play().catch(() => {
        this.queueAutoplayRetry(audioEl);
      });
    }
  };

  private queueAutoplayRetry(audioEl: HTMLAudioElement): void {
    if (typeof window === 'undefined') return;
    this.blockedAudioEls.add(audioEl);
    if (!this.autoplayUnlockAttached) {
      this.autoplayUnlockAttached = true;
      window.addEventListener('pointerdown', this.handleAutoplayUnlock, { once: true });
      window.addEventListener('keydown', this.handleAutoplayUnlock, { once: true });
    }
  }

  private detachAutoplayUnlock(): void {
    if (!this.autoplayUnlockAttached || typeof window === 'undefined') return;
    this.autoplayUnlockAttached = false;
    window.removeEventListener('pointerdown', this.handleAutoplayUnlock);
    window.removeEventListener('keydown', this.handleAutoplayUnlock);
  }

  private createPeer(peerId: string, initiateOffer: boolean): PeerSession {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    (audioEl as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;

    const session: PeerSession = {
      peerId,
      pc,
      audioEl,
      pendingIce: [],
      remoteDescSet: false,
      makingOffer: false,
      audioSender: null,
      audioTransceiver: null,
    };

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        session.audioSender = pc.addTrack(track, this.localStream);
      }
    } else if (typeof pc.addTransceiver === 'function') {
      // Allow listening to remote players even before/without granting local microphone permission
      session.audioTransceiver = pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate || !this.tableId) return;
      const socket = getSocket();
      if (!socket.connected) return;
      socket.emit('voice:ice-candidate', {
        tableId: this.tableId,
        targetPlayerId: peerId,
        candidate: event.candidate.toJSON(),
      });
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        session.audioEl.srcObject = stream;
        this.applyRemoteMuteStates();
        void session.audioEl.play().catch(() => {
          this.queueAutoplayRetry(session.audioEl);
        });
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      const connected = st === 'connected';
      useVoiceStore.getState().setPeerConnected(peerId, connected);
      if (st === 'failed' || st === 'closed') {
        useVoiceStore.getState().setPeerConnected(peerId, false);
      }
    };

    this.peers.set(peerId, session);
    this.applyRemoteMuteStates();

    if (initiateOffer) {
      void this.sendOffer(session);
    }

    return session;
  }

  private async sendOffer(session: PeerSession): Promise<void> {
    if (!this.tableId || session.makingOffer) return;
    const socket = getSocket();
    if (!socket.connected) return;

    try {
      session.makingOffer = true;
      const offer = await session.pc.createOffer({ offerToReceiveAudio: true });
      await session.pc.setLocalDescription(offer);
      socket.emit('voice:offer', {
        tableId: this.tableId,
        targetPlayerId: session.peerId,
        sdp: session.pc.localDescription,
      });
    } catch {
      // Ignore transient signaling error
    } finally {
      session.makingOffer = false;
    }
  }

  private async handleIncomingOffer(
    payload: VoiceOfferPayload & { fromPlayerId: string }
  ): Promise<void> {
    if (!this.tableId || payload.tableId !== this.tableId) return;
    if (!this.isWebRtcSupported()) return;

    const peerId = payload.fromPlayerId;
    if (!peerId || peerId === this.localPlayerId) return;

    let session = this.peers.get(peerId);
    if (!session) {
      session = this.createPeer(peerId, false);
    }

    try {
      const polite = Boolean(this.localPlayerId && this.localPlayerId > peerId);
      const offerCollision =
        session.makingOffer || session.pc.signalingState !== 'stable';
      if (offerCollision && !polite) {
        return;
      }
      if (offerCollision && polite && session.pc.signalingState !== 'stable') {
        await session.pc.setLocalDescription({ type: 'rollback' });
      }

      await session.pc.setRemoteDescription(
        new RTCSessionDescription(payload.sdp as RTCSessionDescriptionInit)
      );
      session.remoteDescSet = true;
      await this.flushPendingIce(session);

      const answer = await session.pc.createAnswer();
      await session.pc.setLocalDescription(answer);

      const socket = getSocket();
      if (socket.connected) {
        socket.emit('voice:answer', {
          tableId: this.tableId,
          targetPlayerId: peerId,
          sdp: session.pc.localDescription,
        });
      }
    } catch {
      // Ignore malformed/stale SDP offer
    }
  }

  private async handleIncomingAnswer(
    payload: VoiceAnswerPayload & { fromPlayerId: string }
  ): Promise<void> {
    if (!this.tableId || payload.tableId !== this.tableId) return;
    const session = this.peers.get(payload.fromPlayerId);
    if (!session) return;

    try {
      if (session.pc.signalingState === 'have-local-offer') {
        await session.pc.setRemoteDescription(
          new RTCSessionDescription(payload.sdp as RTCSessionDescriptionInit)
        );
        session.remoteDescSet = true;
        await this.flushPendingIce(session);
      }
    } catch {
      // Ignore stale answer
    }
  }

  private async handleIncomingIceCandidate(
    payload: VoiceIceCandidatePayload & { fromPlayerId: string }
  ): Promise<void> {
    if (!this.tableId || payload.tableId !== this.tableId) return;
    const session = this.peers.get(payload.fromPlayerId);
    if (!session || !payload.candidate) return;

    const candidate = payload.candidate as RTCIceCandidateInit;
    if (!session.remoteDescSet) {
      session.pendingIce.push(candidate);
      return;
    }

    try {
      await session.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore late/stale candidate
    }
  }

  private async flushPendingIce(session: PeerSession): Promise<void> {
    while (session.pendingIce.length > 0) {
      const cand = session.pendingIce.shift()!;
      try {
        await session.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private closePeer(peerId: string): void {
    const session = this.peers.get(peerId);
    if (!session) return;
    this.peers.delete(peerId);
    this.blockedAudioEls.delete(session.audioEl);
    try {
      session.pc.onicecandidate = null;
      session.pc.ontrack = null;
      session.pc.onconnectionstatechange = null;
      session.pc.close();
    } catch {
      // ignore
    }
    try {
      session.audioEl.pause();
      session.audioEl.srcObject = null;
    } catch {
      // ignore
    }
    useVoiceStore.getState().setPeerConnected(peerId, false);
  }

  private stopLocalStream(): void {
    if (!this.localStream) return;
    for (const track of this.localStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    this.localStream = null;
  }

  leaveTableSession(): void {
    if (this.lastEmittedSpeaking && this.tableId) {
      const socket = getSocket();
      if (socket.connected) {
        socket.emit('voice:speaking', {
          tableId: this.tableId,
          isSpeaking: false,
        });
      }
    }
    this.lastEmittedSpeaking = false;
    this.modalMuted = false;
    this.stopOpenMicVad();
    this.blockedAudioEls.clear();
    this.detachAutoplayUnlock();

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    this.stopLocalStream();
    this.tableId = null;
    this.localPlayerId = null;
    useVoiceStore.getState().resetTableSession();
  }
}

export const tableVoiceManager = new TableVoiceManager();
