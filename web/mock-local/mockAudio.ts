// Stands in for LiveKit on the mock API, in the browser. No sound travels: it opens the real microphone for its level and
// relays who is here, muted, how loud, typed-turn news and points of information through the mock server. Development only.
import type { AudioEvent, DebateAudio, DeviceKind } from '../src/rooms/debateAudio';

/** `from` is set only for a listener, who hears both debaters. */
type Relayed = AudioEvent | { type: 'level'; value: number; from?: string };
const speech = 0.05;

function mockAudio(): DebateAudio {
  const listeners = new Set<(event: AudioEvent) => void>();
  const emit = (event: AudioEvent) => listeners.forEach(listener => listener(event));
  let source: EventSource | undefined;
  let query = '';
  let track: MediaStreamTrack | undefined;
  let analyser: AnalyserNode | undefined;
  let deviceId: string | undefined;
  let publishing = false;
  let muted = true;
  const heard: Record<string, number> = {};
  let partner = '';
  let wasSpeaking = '';
  let timer = 0;
  // No speech-to-text runs here: the caption says so and only follows who is making sound.
  const captionOf: Record<string, number> = {};
  const fakeCaption = (userId: string, final: boolean) => {
    if (!final) captionOf[userId] = (captionOf[userId] ?? 0) + 1;
    emit({ type: 'caption', userId, segment: captionOf[userId] ?? 1, final, text: `Mock caption ${captionOf[userId] ?? 1}: what was said shows here${final ? '.' : ''}` });
  };

  const post = async (event: Relayed | { type: 'state'; muted: boolean }) => {
    const reply = await fetch(`/mock-audio?${query}`, { method: 'POST', body: JSON.stringify(event) });
    if (!reply.ok) throw new Error('Not connected');
  };

  async function openMic() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { deviceId } : true });
    track?.stop();
    track = stream.getAudioTracks()[0];
    const context = new AudioContext();
    analyser = context.createAnalyser();
    // Longer than the 200 ms between looks: a shorter window can fall between the fake microphone's beeps every time.
    analyser.fftSize = 16384;
    context.createMediaStreamSource(stream).connect(analyser);
  }

  function myLevel() {
    if (!analyser || muted) return 0;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
  }

  async function setMuted(next: boolean) {
    muted = next;
    if (!publishing) return;
    if (!next && !track) await openMic();
    if (track) track.enabled = !muted;
    await post({ type: 'state', muted });
    if (!muted) emit({ type: 'mic', state: 'live' });
  }

  return {
    async connect(options) {
      query = `token=${encodeURIComponent(options.token)}`;
      publishing = options.publishMic;
      deviceId = options.deviceId;
      muted = options.startMuted;
      source = new EventSource(`/mock-audio?${query}`);
      const [me, other] = options.token.split(':').slice(1);
      partner = other;
      source.onmessage = message => {
        const event = JSON.parse(message.data) as Relayed;
        if (event.type === 'level') heard[event.from ?? partner] = event.value;
        else emit(event);
      };
      await new Promise<void>((resolve, reject) => { source!.onopen = () => resolve(); source!.onerror = () => reject(new Error('No mock audio')); });
      source.onerror = null;
      if (publishing) await setMuted(muted);
      let last = 0;
      timer = window.setInterval(() => {
        const level = myLevel();
        if (level !== last) { last = level; post({ type: 'level', value: level }).catch(() => {}); }
        const ids = [...(level > speech ? [me] : []), ...Object.keys(heard).filter(id => heard[id] > speech)];
        if (ids.join() !== wasSpeaking) {
          const before = wasSpeaking.split(',').filter(Boolean);
          ids.filter(id => !before.includes(id)).forEach(id => fakeCaption(id, false));
          before.filter(id => !ids.includes(id)).forEach(id => fakeCaption(id, true));
          wasSpeaking = ids.join();
          emit({ type: 'speakers', ids });
        }
      }, 200);
    },
    setMuted,
    async resumePlayback() {},
    announceTurn: seq => post({ type: 'turn', seq }),
    sendPoint: (action, turn) => post({ type: 'point', action, turn }),
    async disconnect() {
      window.clearInterval(timer);
      source?.close();
      track?.stop();
    },
    async listDevices(kind) {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter(device => device.kind === kind && device.deviceId).map(device => ({ id: device.deviceId, label: device.label }));
    },
    activeDevice: (kind: DeviceKind) => (kind === 'audioinput' ? track?.getSettings().deviceId ?? deviceId : 'default'),
    async switchDevice(kind, id) {
      if (kind !== 'audioinput') return;
      deviceId = id;
      if (track) { await openMic(); track.enabled = !muted; }
    },
    micTrack: () => track,
    setPartnerVolume() {},
    partnerLevel: () => heard[partner] ?? 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

(window as { __debateAudioFactory?: () => DebateAudio }).__debateAudioFactory = mockAudio;
