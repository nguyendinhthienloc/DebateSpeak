import type { Participant, RemoteTrack, Room } from 'livekit-client';

/** Point of information messages between the two browsers (FR-62). Nothing is saved. */
export type PointAction = 'offer' | 'accept' | 'decline';
const pointActions: unknown[] = ['offer', 'accept', 'decline'];

/** What the stage hears from the audio layer. Participant identity is the user id. */
export type AudioEvent =
  | { type: 'speakers'; ids: string[] }
  | { type: 'connection'; quality: 'good' | 'poor' | 'lost' }
  /** `present` is undefined while our own link is down: nobody can be seen then. */
  | { type: 'partner'; present: boolean | undefined; muted: boolean }
  | { type: 'playback-blocked' }
  | { type: 'turn'; seq: number }
  | { type: 'point'; action: PointAction; turn: number }
  | { type: 'dropped' }
  /** Live speech-to-text of one person. A partial is replaced by the next message with the same `segment`. */
  | { type: 'caption'; userId: string; segment: number; text: string; final: boolean }
  /** Our own mic: `stopped` when LiveKit or the device stopped it without the debater pressing Mute. */
  | { type: 'mic'; state: 'live' | 'stopped' };

export type DeviceKind = 'audioinput' | 'audiooutput';
export interface AudioDevice { id: string; label: string }

/** How the call is doing, with the words people see. */
export type Connection = 'connecting' | 'good' | 'poor' | 'lost';
export const connectionText: Record<Connection, string> = {
  connecting: 'Connecting audio…', good: 'Connected', poor: 'Weak connection', lost: 'Connection lost. Reconnecting…',
};

/** Whether this browser can send the partner's voice to a chosen speaker (not Safari). */
export function canChooseSpeaker(): boolean {
  return typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
}

export interface DebateAudio {
  /** `partnerId` is the other debater. Without it (a listener) nobody is the partner and no `partner` events come. */
  connect(options: { url: string; token: string; publishMic: boolean; startMuted: boolean; deviceId?: string; partnerId?: string }): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  resumePlayback(): Promise<void>;
  announceTurn(seq: number): Promise<void>;
  /** Rejects when there is no connection to send it on. `turn` is the index in `timedPhases`. */
  sendPoint(action: PointAction, turn: number): Promise<void>;
  disconnect(): Promise<void>;
  /** Devices of one kind, without asking for permission. */
  listDevices(kind: DeviceKind): Promise<AudioDevice[]>;
  activeDevice(kind: DeviceKind): string | undefined;
  /** Rejects when the device cannot be used. */
  switchDevice(kind: DeviceKind, id: string): Promise<void>;
  /** The published microphone track, for a level meter. Never stop it. */
  micTrack(): MediaStreamTrack | undefined;
  /** The loudness of everyone else in the call, 0 to 1. Kept for this debate and applied again when they rejoin. */
  setPartnerVolume(volume: number): void;
  /** How loud the partner is right now, 0 to 1, from LiveKit's speaker levels. 0 before they connect. */
  partnerLevel(): number;
  subscribe(listener: (event: AudioEvent) => void): () => void;
}

type LiveKit = typeof import('livekit-client');

/** How long the partner has to appear once our own link is up, before they count as gone. */
const partnerArrivesMs = 10_000;

/** Wires a LiveKit room to the stage's events. Loaded on demand so LiveKit stays out of the main bundle. */
function wire(kit: LiveKit, emit: (event: AudioEvent) => void, userMuted: () => boolean, volume: () => number, deviceId?: string, partnerId?: string): Room {
  const { ConnectionQuality, Room: LiveKitRoom, RoomEvent, Track } = kit;
  const qualities: Partial<Record<string, 'good' | 'poor' | 'lost'>> = {
    [ConnectionQuality.Excellent]: 'good',
    [ConnectionQuality.Good]: 'good',
    [ConnectionQuality.Poor]: 'poor',
    [ConnectionQuality.Lost]: 'lost',
  };
  // The lobby's mic is a default, not a connect option: off-turn the mic first opens minutes later.
  const room = new LiveKitRoom({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(deviceId && { deviceId }) } });
  // Someone else in the call, such as a listener, must never be taken for the partner.
  const partnerState = (person: Participant) => {
    if (person.identity === partnerId) emit({ type: 'partner', present: true, muted: !person.isMicrophoneEnabled });
  };

  room
    .on(RoomEvent.ActiveSpeakersChanged, speakers => emit({ type: 'speakers', ids: speakers.map(speaker => speaker.identity) }))
    .on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
      const mapped = qualities[quality];
      if (participant.isLocal && mapped) emit({ type: 'connection', quality: mapped });
    })
    .on(RoomEvent.Reconnecting, () => emit({ type: 'connection', quality: 'poor' }))
    .on(RoomEvent.Reconnected, () => emit({ type: 'connection', quality: 'good' }))
    .on(RoomEvent.Disconnected, () => emit({ type: 'dropped' }))
    .on(RoomEvent.ParticipantConnected, person => partnerState(person))
    // LiveKit reports our own mic here too, including when it mutes a track whose device went away.
    .on(RoomEvent.TrackMuted, (publication, participant) => {
      if (!participant.isLocal) partnerState(participant);
      else if (publication.source === Track.Source.Microphone && !userMuted()) emit({ type: 'mic', state: 'stopped' });
    })
    .on(RoomEvent.TrackUnmuted, (publication, participant) => {
      if (!participant.isLocal) partnerState(participant);
      else if (publication.source === Track.Source.Microphone) emit({ type: 'mic', state: 'live' });
    })
    .on(RoomEvent.MediaDevicesError, (_error, kind) => { if (kind === 'audioinput') emit({ type: 'mic', state: 'stopped' }); })
    // A partner who joins before publishing their mic only becomes unmuted here; mute events need a published track.
    .on(RoomEvent.TrackPublished, (_publication, person) => partnerState(person))
    .on(RoomEvent.TrackUnpublished, (_publication, person) => partnerState(person))
    .on(RoomEvent.AudioPlaybackStatusChanged, () => { if (!room.canPlaybackAudio) emit({ type: 'playback-blocked' }); })
    .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
      if (topic !== 'turn' && topic !== 'poi' && topic !== 'caption') return;
      // Captions come from the server, which has no participant. One from a debater would put words in the other's mouth.
      if (topic === 'caption' && participant) return;
      try {
        const message = JSON.parse(new TextDecoder().decode(payload));
        if (topic === 'poi') {
          if (pointActions.includes(message.action) && Number.isInteger(message.turn)) emit({ type: 'point', action: message.action, turn: message.turn });
          return;
        }
        if (topic === 'caption') {
          const { user_id: userId, segment, text, final } = message;
          if (typeof userId === 'string' && Number.isInteger(segment) && typeof text === 'string') emit({ type: 'caption', userId, segment, text, final: final === true });
          return;
        }
        const seq = Number(message.seq);
        if (Number.isInteger(seq)) emit({ type: 'turn', seq });
      } catch { /* not a message we know */ }
    })
    .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _publication, participant) => {
      if (track.kind !== Track.Kind.Audio) return;
      const element = track.attach();
      element.dataset.remote = '';
      document.body.append(element);
      participant.setVolume(volume());
    })
    .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => track.detach().forEach(element => element.remove()));
  return room;
}

function liveKitAudio(): DebateAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  let room: Room | undefined;
  let kit: LiveKit | undefined;
  let publishing = false;
  let muted = false;
  let volume = 1;
  let closed = false;
  let partnerIs: string | undefined;
  /** Our own link to the call is up. */
  let linked = false;
  let arrival: number | undefined;
  const partner = () => [...room?.remoteParticipants.values() ?? []].find(person => person.identity === partnerIs);
  // After our own disconnect, LiveKit's events are not news.
  const emit = (event: AudioEvent) => { if (!closed) listeners.forEach(listener => listener(event)); };
  const tellPartner = () => {
    if (!linked || !partnerIs) return;
    const here = partner();
    emit({ type: 'partner', present: Boolean(here), muted: Boolean(here && !here.isMicrophoneEnabled) });
  };
  const linkUp = () => {
    linked = true;
    window.clearTimeout(arrival);
    if (partner()) tellPartner();
    else arrival = window.setTimeout(tellPartner, partnerArrivesMs);
  };
  const linkDown = () => {
    linked = false;
    if (partnerIs) emit({ type: 'partner', present: undefined, muted: false });
  };
  const micTrack = () => (kit ? room?.localParticipant.getTrackPublication(kit.Track.Source.Microphone)?.track?.mediaStreamTrack : undefined);

  return {
    async connect({ url, token, publishMic, startMuted, deviceId, partnerId }) {
      muted = startMuted;
      partnerIs = partnerId;
      kit = await import('livekit-client');
      if (closed) return;
      room = wire(kit, emit, () => muted, () => volume, deviceId, partnerId);
      room
        .on(kit.RoomEvent.Reconnecting, linkDown)
        .on(kit.RoomEvent.Disconnected, linkDown)
        .on(kit.RoomEvent.Reconnected, linkUp)
        // When our own link starts over, LiveKit lets everyone go just before it says Reconnecting: look after that.
        .on(kit.RoomEvent.ParticipantDisconnected, person => { if (person.identity === partnerId) window.setTimeout(tellPartner); });
      // The browser may hand over the microphone after the debate is over (a late answer to its question). LiveKit would
      // keep it open for another 15 s while it waits to publish.
      const me = room.localParticipant;
      const createTracks = me.createTracks.bind(me);
      me.createTracks = async options => {
        const tracks = await createTracks(options);
        if (!closed) {
          // LiveKit forgets a mute pressed more than 10 s before the microphone is allowed.
          if (muted) await Promise.all(tracks.map(track => track.mute()));
          return tracks;
        }
        tracks.forEach(track => track.stop());
        throw new Error('The debate is over');
      };
      await room.connect(url, token);
      if (closed) { await room.disconnect(true); return; }
      linkUp();
      publishing = publishMic;
      // Mute may have been pressed while connecting.
      if (publishMic && !muted) {
        // Without a microphone the debater can still hear the partner and type, so the connection stands.
        try { await me.setMicrophoneEnabled(true); } catch { emit({ type: 'mic', state: 'stopped' }); }
      }
      if (!room.canPlaybackAudio) emit({ type: 'playback-blocked' });
    },
    async setMuted(next) {
      muted = next;
      if (!room || !publishing) return;
      await room.localParticipant.setMicrophoneEnabled(!next);
      // A fresh track is published, not unmuted, so LiveKit sends no TrackUnmuted for it: say it ourselves,
      // unless a mute came in while the mic was opening.
      if (!next && !muted) emit({ type: 'mic', state: 'live' });
    },
    async resumePlayback() {
      await room?.startAudio();
    },
    async announceTurn(seq) {
      await room?.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ seq })), { reliable: true, topic: 'turn' });
    },
    async sendPoint(action, turn) {
      if (!room) throw new Error('Not connected');
      await room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ action, turn })), { reliable: true, topic: 'poi' });
    },
    async disconnect() {
      closed = true;
      window.clearTimeout(arrival);
      await room?.disconnect(true);
      document.querySelectorAll('audio[data-remote]').forEach(element => element.remove());
    },
    async listDevices(kind) {
      const { Room: LiveKitRoom } = kit ?? await import('livekit-client');
      const devices = await LiveKitRoom.getLocalDevices(kind, false);
      return devices.filter(device => device.deviceId).map(device => ({ id: device.deviceId, label: device.label }));
    },
    micTrack,
    setPartnerVolume(next) {
      volume = next;
      room?.remoteParticipants.forEach(participant => participant.setVolume(next));
    },
    partnerLevel() {
      return partner()?.audioLevel ?? 0;
    },
    activeDevice(kind) {
      // The live track knows the real input, even after LiveKit fell back to another one.
      const track = kind === 'audioinput' ? micTrack() : undefined;
      return track?.getSettings().deviceId ?? room?.getActiveDevice(kind);
    },
    async switchDevice(kind, id) {
      if (!room || !(await room.switchActiveDevice(kind, id))) throw new Error(`Could not use ${kind} ${id}`);
      // A mic LiveKit had to stop comes back on the new device, unless the debater muted it.
      if (kind === 'audioinput' && publishing && !muted) {
        await room.localParticipant.setMicrophoneEnabled(true, { deviceId: id });
        emit({ type: 'mic', state: 'live' });
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** LiveKit audio for a debate. In development, tests may swap in a recorder through `window.__debateAudioFactory`. */
export function createDebateAudio(): DebateAudio {
  if (import.meta.env.DEV) {
    const factory = (window as { __debateAudioFactory?: () => DebateAudio }).__debateAudioFactory;
    if (factory) return factory();
  }
  return liveKitAudio();
}
