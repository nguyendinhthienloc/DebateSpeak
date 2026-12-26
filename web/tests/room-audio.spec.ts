import { expect, test, type Page } from '@playwright/test';
import { installFakeLiveKit } from './helpers/fakeLiveKit';
import { openLiveRoom, roomId, samId } from './helpers/rooms';

test('the real audio layer opens the mic once LiveKit connects', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__lk.mic)).toBe(true);
});

test('Mute pressed while LiveKit connects keeps the mic off', async ({ page }) => {
  await installFakeLiveKit(page, { hold: true });
  await openLiveRoom(page, { liveKit: true });
  await expect.poll(() => page.evaluate(() => window.__lk.rooms.length)).toBe(1);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.evaluate(() => window.__lk.open());
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__lk.micEverOn)).toBe(false);
});

test('Mute pressed while the token is on its way keeps the mic off', async ({ page }) => {
  let releaseToken = () => {};
  const tokenHeld = new Promise<void>(resolve => { releaseToken = resolve; });
  await openLiveRoom(page, { startsInSeconds: 3 });
  await page.route(`**/api/v1/rooms/${roomId}/token`, async route => {
    await tokenHeld;
    await route.fulfill({ status: 200, json: { token: 'media-token', url: 'wss://livekit.test' } });
  });
  const mute = page.getByRole('button', { name: 'Mute', exact: true });
  await expect(mute).toBeEnabled({ timeout: 6000 });
  await mute.click();
  releaseToken();
  await expect.poll(() => page.evaluate(() => window.__audio.connects.length)).toBe(1);
  expect(await page.evaluate(() => window.__audio.connects[0].startMuted)).toBe(true);
});

test('the partner chip follows their mic when it is published after they join', async ({ page }) => {
  type Room = { remoteParticipants: Map<string, { identity: string; isMicrophoneEnabled: boolean }>; emit(event: string, ...args: unknown[]): void };
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const chip = page.getByTestId('partner-chip');
  // Both debaters connect at countdown zero, so Sam often arrives before his mic is published.
  await page.evaluate(id => {
    const room = window.__lk.rooms[0] as unknown as Room;
    const sam = { identity: id, isMicrophoneEnabled: false };
    room.remoteParticipants.set('sam', sam);
    room.emit('ParticipantConnected', sam);
  }, samId);
  await expect(chip).toContainText('Muted');
  await page.evaluate(() => {
    const room = window.__lk.rooms[0] as unknown as Room;
    const sam = room.remoteParticipants.get('sam')!;
    sam.isMicrophoneEnabled = true;
    room.emit('TrackPublished', { source: 'microphone' }, sam);
  });
  await expect(chip).toContainText('Live');
  await page.evaluate(() => {
    const room = window.__lk.rooms[0] as unknown as Room;
    const sam = room.remoteParticipants.get('sam')!;
    sam.isMicrophoneEnabled = false;
    room.emit('TrackUnpublished', { source: 'microphone' }, sam);
  });
  await expect(chip).toContainText('Muted');
});

test('someone else in the call is never taken for the partner', async ({ page }) => {
  type Room = { remoteParticipants: Map<string, { identity: string; isMicrophoneEnabled: boolean }>; emit(event: string, ...args: unknown[]): void };
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const chip = page.getByTestId('partner-chip');
  const send = (identity: string, event: string) => page.evaluate(([id, name]) => {
    const room = window.__lk.rooms[0] as unknown as Room;
    const person = room.remoteParticipants.get(id) ?? { identity: id, isMicrophoneEnabled: true };
    if (name === 'ParticipantDisconnected') room.remoteParticipants.delete(id); else room.remoteParticipants.set(id, person);
    room.emit(name, person);
  }, [identity, event]);
  await send('mai-listener', 'ParticipantConnected');
  await page.waitForTimeout(300);
  await expect(chip).toContainText('Connecting…');
  await send(samId, 'ParticipantConnected');
  await expect(chip).toContainText('Live');
  await send('mai-listener', 'ParticipantDisconnected');
  await page.waitForTimeout(300);
  await expect(chip).toContainText('Live');
  await expect(page.getByText('Sam lost connection. Waiting up to 60 seconds.')).toHaveCount(0);
  await send(samId, 'ParticipantDisconnected');
  await expect(page.getByText('Sam lost connection. Waiting up to 60 seconds.')).toBeVisible();
});

const samIsGone = 'Sam lost connection. Waiting up to 60 seconds.';

/** Sends LiveKit's events in one go. Sam enters and leaves the newest call with his own two events. */
const livekitSays = (page: Page, ...events: string[]) => page.evaluate(([id, ...names]) => {
  type Room = { remoteParticipants: Map<string, { identity: string; isMicrophoneEnabled: boolean }>; emit(event: string, ...args: unknown[]): void };
  const room = window.__lk.rooms.at(-1) as unknown as Room;
  const sam = { identity: id, isMicrophoneEnabled: true };
  for (const name of names) {
    if (name === 'ParticipantConnected') room.remoteParticipants.set(id, sam);
    if (name === 'ParticipantDisconnected') room.remoteParticipants.delete(id);
    room.emit(name, sam);
  }
}, [samId, ...events]);

test('a partner who never connects gets the 60-second limit', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  const calls = await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.clock.fastForward(8_000);
  await expect(page.getByTestId('partner-chip')).toContainText('Connecting…');
  await expect(page.getByText(samIsGone)).toHaveCount(0);
  await page.clock.fastForward(3_000);
  await expect(page.getByText(samIsGone)).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect.poll(() => calls.endReason()).toBe('DISCONNECT');
});

test('a partner who connects a little later is not shown as gone', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.clock.fastForward(5_000);
  await livekitSays(page, 'ParticipantConnected');
  await page.clock.fastForward(6_000);
  await expect(page.getByTestId('partner-chip')).toContainText('Live');
  await expect(page.getByText(samIsGone)).toHaveCount(0);
});

test('after Try again, a partner who left is shown as gone', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await livekitSays(page, 'ParticipantConnected');
  await expect(page.getByTestId('partner-chip')).toContainText('Live');
  await livekitSays(page, 'Disconnected');
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(2);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.getByText(samIsGone)).toBeVisible();
});

test('a partner who leaves while the browser still asks for my microphone is shown as gone', async ({ page }) => {
  await installFakeLiveKit(page, { prompt: true });
  await openLiveRoom(page, { liveKit: true });
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(1);
  await livekitSays(page, 'ParticipantConnected');
  await expect(page.getByTestId('partner-chip')).toContainText('Live');
  await livekitSays(page, 'ParticipantDisconnected');
  await expect(page.getByText(samIsGone)).toBeVisible();
});

test('a typing partner who never joins the call can go on debating', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  const calls = await openLiveRoom(page, { liveKit: true, myInput: 'TYPE', partnerInput: 'TYPE' });
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(1);
  await page.clock.fastForward(11_000);
  await page.clock.fastForward(61_000);
  await expect(page.getByTestId('partner-chip')).toContainText('Typing');
  await expect(page.getByText(samIsGone)).toHaveCount(0);
  expect(calls.ended()).toBe(0);
});

test('the wait for a lost partner stops while my own link is down', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  const calls = await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await livekitSays(page, 'ParticipantConnected');
  await livekitSays(page, 'ParticipantDisconnected');
  await expect(page.getByText(samIsGone)).toBeVisible();
  await livekitSays(page, 'Reconnecting');
  await expect(page.getByText(samIsGone)).toHaveCount(0);
  await page.clock.fastForward(61_000);
  expect(calls.ended()).toBe(0);
  await livekitSays(page, 'Reconnected');
  await page.clock.fastForward(11_000);
  await expect(page.getByText(samIsGone)).toBeVisible();
});

// LiveKit lets everyone go when it starts over, before or after it says so.
for (const events of [['Reconnecting', 'ParticipantDisconnected'], ['ParticipantDisconnected', 'Reconnecting']]) {
  test(`my own reconnect does not blame the partner (${events.join(', ')})`, async ({ page }) => {
    await page.clock.install();
    await installFakeLiveKit(page);
    const calls = await openLiveRoom(page, { liveKit: true });
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    await livekitSays(page, 'ParticipantConnected');
    await expect(page.getByTestId('partner-chip')).toContainText('Live');
    await livekitSays(page, ...events);
    await expect(page.getByText('Weak connection', { exact: true })).toBeVisible();
    await page.clock.fastForward(11_000);
    await expect(page.getByText(samIsGone)).toHaveCount(0);
    await livekitSays(page, 'ParticipantConnected', 'Reconnected');
    await page.clock.fastForward(61_000);
    await expect(page.getByTestId('partner-chip')).toContainText('Live');
    expect(calls.ended()).toBe(0);
  });
}

test('after my reconnect, a partner who really left is shown as gone', async ({ page }) => {
  await page.clock.install();
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await livekitSays(page, 'ParticipantConnected');
  await expect(page.getByTestId('partner-chip')).toContainText('Live');
  await livekitSays(page, 'ParticipantDisconnected', 'Reconnecting');
  await expect(page.getByText('Weak connection', { exact: true })).toBeVisible();
  await livekitSays(page, 'Reconnected');
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByText(samIsGone)).toHaveCount(0);
  await page.clock.fastForward(11_000);
  await expect(page.getByText(samIsGone)).toBeVisible();
});

test('when LiveKit drops the call, Try again reconnects', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__lk.rooms[0].emit('Disconnected'));
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(2);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
});

test('the real audio layer switches the mic through LiveKit', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await page.getByLabel('Microphone', { exact: true }).selectOption({ label: 'USB headset' });
  await expect.poll(() => page.evaluate(() => window.__lk.switched)).toContainEqual(['audioinput', 'mic-2']);
});

test('LiveKit muting the mic on its own raises the alert', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__lk.rooms[0].emit('TrackMuted', { source: 'microphone' }, { isLocal: true }));
  await expect(page.getByRole('alert').filter({ hasText: 'Your microphone stopped.' })).toBeVisible();
});

test('pressing Mute does not raise the alert', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.evaluate(() => window.__lk.rooms[0].emit('TrackMuted', { source: 'microphone' }, { isLocal: true }));
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeVisible();
  await expect(page.getByText('Your microphone stopped.', { exact: false })).toHaveCount(0);
});

test('the partner comes back at the chosen volume', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await page.getByLabel("Sam's volume", { exact: true }).fill('40');
  await page.evaluate(() => {
    const sam = { identity: 'sam', isLocal: false, setVolume: (volume: number) => window.__lk.volumes.push(['sam', volume]) };
    const track = { kind: 'audio', attach: () => document.createElement('audio'), detach: () => [] };
    window.__lk.rooms[0].emit('TrackSubscribed', track, { source: 'microphone' }, sam);
  });
  await expect.poll(() => page.evaluate(() => window.__lk.volumes)).toContainEqual(['sam', 0.4]);
});

test('a mic brought back by Unmute clears the stopped alert', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__lk.rooms[0].emit('MediaDevicesError', new Error('device lost'), 'audioinput'));
  const alert = page.getByRole('alert').filter({ hasText: 'Your microphone stopped.' });
  await expect(alert).toBeVisible();
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__lk.mic)).toBe(true);
});

test('a refused microphone says so, and the partner and the sound still work', async ({ page }) => {
  await installFakeLiveKit(page);
  await page.addInitScript(() => { window.__lk.refuseMic = true; });
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Your microphone stopped.');
  await expect(page.getByText('Audio is not connected.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeVisible();
});

test('a microphone allowed after Mute is muted before it is published', async ({ page }) => {
  await installFakeLiveKit(page, { prompt: true });
  await openLiveRoom(page, { liveKit: true });
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(1);
  // The browser is still asking for the microphone.
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.evaluate(() => window.__lk.allowMic());
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeVisible();
  expect(await page.evaluate(() => [window.__lk.tracksMuted, window.__lk.micEverOn])).toEqual([1, false]);
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__lk.mic)).toBe(true);
});

test('a microphone granted after leaving is stopped at once', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const outcome = await page.evaluate(async () => {
    type Me = { createTracks(options: unknown): Promise<unknown> };
    const me = (window.__lk.rooms[0] as unknown as { localParticipant: Me }).localParticipant;
    window.location.hash = '/home';
    await new Promise(resolve => { setTimeout(resolve, 500); });
    return me.createTracks({ audio: true }).then(() => 'kept', () => window.__lk.tracksStopped);
  });
  expect(outcome).toBe(1);
});
