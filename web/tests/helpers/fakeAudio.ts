import type { Page } from '@playwright/test';

type Connect = { url: string; token: string; publishMic: boolean; startMuted: boolean; deviceId?: string; partnerId?: string };
type Kind = 'audioinput' | 'audiooutput';
type Device = { id: string; label: string };

declare global {
  interface Window {
    __audio: {
      connects: Connect[]; disconnects: number; resumed: number; announced: number[]; muted: boolean[];
      devices: Record<Kind, Device[]>; active: Record<Kind, string>; switched: [Kind, string][]; failSwitch: boolean; failUnmute: boolean;
      /** Peak volume of the fake live mic (0 is silence); `track` is that mic once the stage asked for it. */
      micTone: number; track?: MediaStreamTrack; volumes: number[];
      /** What the partner's level reads, 0 to 1 (LiveKit's audioLevel). */
      partnerLevel: number;
      /** Point of information messages sent to the partner. */
      points: { action: string; turn: number }[]; failPoint: boolean;
      emit(event: unknown): void;
    };
    __debateAudioFactory?: () => unknown;
  }
}

/** Replaces LiveKit with a recorder. Tests drive audio events through `window.__audio.emit(event)`. */
export async function installFakeAudio(page: Page) {
  await page.addInitScript(() => {
    const listeners = new Set<(event: unknown) => void>();
    let micGain: GainNode | undefined;
    window.__audio = {
      connects: [], disconnects: 0, resumed: 0, announced: [], muted: [],
      devices: {
        audioinput: [{ id: 'mic-1', label: 'Built-in microphone' }, { id: 'mic-2', label: 'USB headset' }],
        audiooutput: [{ id: 'spk-1', label: 'Speakers' }, { id: 'spk-2', label: 'Headphones' }],
      },
      active: { audioinput: 'mic-1', audiooutput: 'spk-1' }, switched: [], failSwitch: false, failUnmute: false, micTone: 0, volumes: [], partnerLevel: 0,
      points: [], failPoint: false,
      emit(event) { listeners.forEach(listener => listener(event)); },
    };
    window.__debateAudioFactory = () => ({
      async connect(options: Connect) { window.__audio.connects.push(options); },
      async setMuted(muted: boolean) {
        window.__audio.muted.push(muted);
        if (!muted && window.__audio.failUnmute) throw new Error('no microphone');
      },
      async resumePlayback() { window.__audio.resumed += 1; },
      async announceTurn(seq: number) { window.__audio.announced.push(seq); },
      async sendPoint(action: string, turn: number) {
        if (window.__audio.failPoint) throw new Error('not connected');
        window.__audio.points.push({ action, turn });
      },
      async disconnect() { window.__audio.disconnects += 1; },
      // One track for the whole debate; its loudness follows micTone on every call, so a test can turn the tone on later.
      micTrack() {
        if (!micGain) {
          const context = new AudioContext();
          const output = context.createMediaStreamDestination();
          const tone = context.createOscillator();
          micGain = context.createGain();
          tone.connect(micGain).connect(output);
          tone.start();
          window.__audio.track = output.stream.getAudioTracks()[0];
        }
        micGain.gain.value = window.__audio.micTone;
        return window.__audio.track;
      },
      setPartnerVolume(volume: number) { window.__audio.volumes.push(volume); },
      partnerLevel() { return window.__audio.partnerLevel; },
      async listDevices(kind: Kind) { return window.__audio.devices[kind]; },
      activeDevice(kind: Kind) { return window.__audio.active[kind]; },
      async switchDevice(kind: Kind, id: string) {
        if (window.__audio.failSwitch) throw new Error('device failed');
        window.__audio.switched.push([kind, id]);
        window.__audio.active[kind] = id;
      },
      subscribe(listener: (event: unknown) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    });
  });
}
