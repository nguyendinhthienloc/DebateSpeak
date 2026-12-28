import type { Page } from '@playwright/test';

type FakeRoom = { emit(event: string, ...args: unknown[]): void; options: { audioCaptureDefaults?: { deviceId?: string } } };

declare global {
  interface Window {
    __lk: {
      rooms: FakeRoom[]; connected: number; mic: boolean; refuseMic?: boolean; tracksStopped: number; tracksMuted: number; micEverOn: boolean; open(): void; allowMic(): void;
      devices: { deviceId: string; label: string; kind: string }[]; switched: [string, string][];
      /** setVolume calls on remote participants, as [identity, volume]. */
      volumes: [string, number][];
      /** Data messages sent, as [topic, decoded JSON]. */
      sent: [string, unknown][];
    };
  }
}

/** A stand-in for the `livekit-client` module, so the real audio layer in src/rooms/debateAudio.ts runs. */
const fakeModule = `
const lk = window.__lk;
export const ConnectionQuality = { Excellent: 'excellent', Good: 'good', Poor: 'poor', Lost: 'lost' };
export const RoomEvent = new Proxy({}, { get: (_, name) => name });
export const Track = { Kind: { Audio: 'audio' }, Source: { Microphone: 'microphone' } };
export class Room {
  static async getLocalDevices(kind) { return lk.devices.filter(device => device.kind === kind); }
  constructor(options) {
    this.options = options;
    this.handlers = {};
    this.remoteParticipants = new Map();
    this.canPlaybackAudio = true;
    this.active = { audioinput: 'default', audiooutput: 'default' };
    this.localParticipant = {
      async createTracks() { await lk.prompt; return [{ isMuted: false, stop() { lk.tracksStopped += 1; }, async mute() { this.isMuted = true; lk.tracksMuted += 1; } }]; },
      async setMicrophoneEnabled(on) { if (on && lk.refuseMic) throw new Error('NotAllowedError'); const tracks = on ? await this.createTracks({ audio: true }) : []; lk.mic = tracks.some(track => !track.isMuted); if (lk.mic) lk.micEverOn = true; },
      async publishData(bytes, { topic }) { lk.sent.push([topic, JSON.parse(new TextDecoder().decode(bytes))]); },
      getTrackPublication() { return undefined; },
    };
    lk.rooms.push(this);
  }
  on(event, handler) { (this.handlers[event] ||= []).push(handler); return this; }
  emit(event, ...args) { (this.handlers[event] || []).forEach(handler => handler(...args)); }
  async connect() { await lk.gate; lk.connected += 1; }
  async disconnect() { lk.mic = false; this.emit('Disconnected'); }
  async startAudio() {}
  getActiveDevice(kind) { return this.active[kind]; }
  async switchActiveDevice(kind, id) { lk.switched.push([kind, id]); this.active[kind] = id; return true; }
}
`;

/**
 * Serves the fake module in place of Vite's pre-bundled livekit-client. With `hold`, LiveKit's connect waits
 * until the test calls `window.__lk.open()`. With `prompt`, the browser's microphone question stays open until
 * `window.__lk.allowMic()`.
 */
export async function installFakeLiveKit(page: Page, { hold = false, prompt = false } = {}) {
  await page.addInitScript(([holdConnect, holdMic]) => {
    let release = () => {};
    const gate = holdConnect ? new Promise<void>(resolve => { release = resolve; }) : Promise.resolve();
    let allowMic = () => {};
    const answered = holdMic ? new Promise<void>(resolve => { allowMic = resolve; }) : Promise.resolve();
    const devices = [
      { deviceId: 'mic-1', label: 'Built-in microphone', kind: 'audioinput' }, { deviceId: 'mic-2', label: 'USB headset', kind: 'audioinput' },
      { deviceId: 'spk-1', label: 'Speakers', kind: 'audiooutput' }, { deviceId: 'spk-2', label: 'Headphones', kind: 'audiooutput' },
    ];
    Object.assign(window, { __lk: { rooms: [], connected: 0, mic: false, micEverOn: false, tracksStopped: 0, tracksMuted: 0, gate, open: () => release(), prompt: answered, allowMic: () => allowMic(), devices, switched: [], volumes: [], sent: [] } });
  }, [hold, prompt]);
  await page.route('**/node_modules/.vite/deps/livekit-client.js*', route =>
    route.fulfill({ contentType: 'text/javascript', body: fakeModule }));
}
