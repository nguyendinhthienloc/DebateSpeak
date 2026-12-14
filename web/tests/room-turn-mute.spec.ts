import { expect, test, type Page } from '@playwright/test';
import { installFakeLiveKit } from './helpers/fakeLiveKit';
import { fakeMic, linhSeat, openLiveRoom, openReadyRoom, roomId, samSeat, snapshot } from './helpers/rooms';

// Linh is For. Timed turns, in seconds: For 0-60, Against 60-120, For 120-165, Against 165-210, both 210-330, For 330-360, Against 360-390.
const openAt = (page: Page, elapsed: number, options: Parameters<typeof openLiveRoom>[1] = {}) =>
  openLiveRoom(page, { format: 'TIMED_TURNS', secondsLeft: 390 - elapsed, ...options });
const muteCalls = (page: Page) => page.evaluate(() => window.__audio.muted);
const turnMuted = (page: Page) => page.getByRole('button', { name: 'Stay muted', exact: true });
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

test("in Sam's turn your mic connects muted and the status says why", async ({ page }) => {
  await openAt(page, 70);
  expect(await page.evaluate(() => window.__audio.connects[0].startMuted)).toBe(true);
  await expect(status(page, "Muted · Sam's turn")).toBeVisible();
  await expect(turnMuted(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.stage-dock').getByTestId('level-mark')).toHaveCount(0);
});

test('Stay muted keeps your mic closed at your turn, and can be taken back', async ({ page }) => {
  await openAt(page, 108);
  await turnMuted(page).click();
  await expect(turnMuted(page)).toHaveAttribute('aria-pressed', 'true');
  await turnMuted(page).click();
  await expect(turnMuted(page)).toHaveAttribute('aria-pressed', 'false');
  await turnMuted(page).click();
  await expect(status(page, 'Your turn · you are muted')).toBeVisible({ timeout: 14_000 });
  // Nothing ever reached the mic: the choice only decides what the turn change does.
  expect(await muteCalls(page)).toEqual([]);
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  expect(await muteCalls(page)).toEqual([false]);
});

test('your turn warns before it ends, then the mic closes', async ({ page }) => {
  await openAt(page, 50);
  await expect(status(page, 'Your turn · mic on')).toBeVisible();
  await expect(status(page, 'Your turn ends in 5 seconds')).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([]);
  await expect(turnMuted(page)).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([true]);
});

test('your mic opens at your turn, with a warning first', async ({ page }) => {
  await openAt(page, 110);
  await expect(status(page, 'Your mic opens in 5 seconds')).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([]);
  await expect(status(page, 'Your turn · mic on')).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([false]);
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeEnabled();
});

test('a self-muted debater stays muted when the turn returns', async ({ page }) => {
  test.slow();
  const room = await openAt(page, 10);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(status(page, 'Your turn · you are muted')).toBeVisible();
  room.jumpTo(70);
  await expect(turnMuted(page)).toBeVisible({ timeout: 9000 });
  room.jumpTo(112);
  await expect(page.getByTestId('turn-line')).toHaveText(/0:0[1-5]$/, { timeout: 12_000 });
  await expect(status(page, 'Your mic opens in 5 seconds')).toHaveCount(0);
  await expect(status(page, 'Your turn · you are muted')).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([true]);
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeEnabled();
});

test('cross-talk opens both mics and says so', async ({ page }) => {
  await openAt(page, 204);
  await expect(turnMuted(page)).toBeVisible();
  await expect(status(page, 'Cross-talk · mic on')).toBeVisible({ timeout: 9000 });
  expect(await muteCalls(page)).toEqual([false]);
});

test('free flow never mutes anyone', async ({ page }) => {
  await openLiveRoom(page, { secondsLeft: 530 });
  expect(await page.evaluate(() => window.__audio.connects[0].startMuted)).toBe(false);
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeEnabled();
  await expect(status(page, 'Your turn')).toHaveCount(0);
});

test('a turn that cannot reopen the mic raises the stopped-mic alert', async ({ page }) => {
  await openAt(page, 114);
  await page.evaluate(() => { window.__audio.failUnmute = true; });
  await expect(page.getByRole('alert').filter({ hasText: 'Your microphone stopped.' })).toBeVisible({ timeout: 9000 });
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeEnabled();
  await expect(status(page, 'mic on')).toHaveCount(0);
});

test('when the time is up the last turn mute holds', async ({ page }) => {
  await openAt(page, 385);
  await expect(page.getByTestId('clock-digits')).toHaveText('00:00', { timeout: 9000 });
  await page.waitForTimeout(700);
  expect(await muteCalls(page)).toEqual([]);
  await expect(turnMuted(page)).toBeVisible();
});

test('audio settings offers Stay muted too, and cannot lift the turn mute', async ({ page }) => {
  await openAt(page, 70);
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  const toggle = page.getByRole('region', { name: 'Audio settings' }).getByRole('button', { name: 'Stay muted', exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  expect(await muteCalls(page)).toEqual([]);
});

test('off-turn you can draft a typed turn but not send it', async ({ page }) => {
  const room = await openAt(page, 70, { myInput: 'TYPE' });
  const box = page.getByRole('textbox', { name: 'Type your turn' });
  await box.fill('Cities were here before cars.');
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await expect(page.getByText("You can send when it's your turn", { exact: true })).toBeVisible();
  await box.press('Enter');
  await expect(box).toHaveValue('Cities were here before cars.');
  expect(room.turns()).toEqual([]);
  room.jumpTo(125);
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled({ timeout: 9000 });
  await box.press('Enter');
  await expect.poll(() => room.turns().length).toBe(1);
});

test('a voice debater cannot type around the turn', async ({ page }) => {
  await openAt(page, 70);
  await page.getByRole('button', { name: 'Type', exact: true }).click();
  await page.getByRole('textbox', { name: 'Type your turn' }).fill('One more thing');
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
});

test('the real audio layer keeps the mic closed off-turn and opens it at your turn', async ({ page }) => {
  await installFakeLiveKit(page);
  await openAt(page, 112, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__lk.micEverOn)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.__lk.mic), { timeout: 12_000 }).toBe(true);
});

test('someone who starts off-turn still gets the mic they picked in the lobby', async ({ page }) => {
  await installFakeLiveKit(page);
  await fakeMic(page, { signal: true, devices: ['Built-in microphone', 'USB headset'] });
  const calls = await openReadyRoom(page);
  await page.route(`**/api/v1/rooms/${roomId}/token`, route => route.fulfill({ status: 200, json: { token: 'media-token', url: 'wss://livekit.test' } }));
  await page.getByRole('button', { name: 'Test microphone', exact: true }).click();
  await page.getByLabel('Microphone', { exact: true }).selectOption({ label: 'USB headset' });
  await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
  await page.getByRole('button', { name: "I'm ready", exact: true }).click();
  await expect.poll(() => calls.ready()).toEqual({ consent: true, input: 'VOICE' });
  calls.set(snapshot({
    status: 'LIVE', format: 'TIMED_TURNS', duration_seconds: 390,
    started_at: new Date(Date.now() - 70_000).toISOString(), server_now: new Date().toISOString(),
    participants: [{ ...linhSeat, ready: true, input: 'VOICE' }, { ...samSeat, ready: true, input: 'VOICE' }],
  }));
  await expect.poll(() => page.evaluate(() => window.__lk.connected), { timeout: 8000 }).toBe(1);
  expect(await page.evaluate(() => window.__lk.micEverOn)).toBe(false);
  // LiveKit opens the mic with these defaults whenever the turn comes.
  expect(await page.evaluate(() => window.__lk.rooms[0].options.audioCaptureDefaults?.deviceId)).toBe('mic-2');
});

test('Mute pressed while the mic is still opening is not undone', async ({ page }) => {
  await installFakeLiveKit(page);
  await openAt(page, 10, { liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  // The next unmute takes a while, like a first getUserMedia.
  await page.evaluate(() => {
    const me = (window.__lk.rooms[0] as unknown as { localParticipant: { setMicrophoneEnabled(on: boolean): Promise<void> } }).localParticipant;
    me.setMicrophoneEnabled = on => new Promise(resolve => setTimeout(resolve, on ? 600 : 0));
  });
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await page.waitForTimeout(900);
  await expect(page.getByRole('button', { name: 'Unmute', exact: true })).toBeVisible();
});

for (const [width, height] of [[390, 844], [360, 640], [320, 700]]) {
  test(`at ${width} × ${height} the turn-muted dock keeps one row`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openAt(page, 62, { partnerName: 'Nguyen Thi Minh Khai Very Long Name' });
    await expect(turnMuted(page)).toBeVisible();
    expect((await page.locator('.turn-status').boundingBox())!.height).toBeLessThanOrEqual(24);
    const boxes = await page.locator('.dock-actions .action').evaluateAll(buttons => buttons.map(button => {
      const { top, height: tall } = button.getBoundingClientRect();
      return [Math.round(top), tall];
    }));
    expect(new Set(boxes.map(([top]) => top)).size).toBe(1);
    expect(Math.max(...boxes.map(([, tall]) => tall))).toBeLessThanOrEqual(64);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('before anyone speaks the stage names who has the floor', async ({ page }) => {
  const room = await openAt(page, 20);
  await expect(page.getByText('You have the floor', { exact: true })).toBeVisible();
  room.jumpTo(70);
  await expect(page.getByText('Sam has the floor', { exact: true })).toBeVisible({ timeout: 9000 });
  room.jumpTo(220);
  await expect(page.getByText('The floor is open', { exact: true })).toBeVisible({ timeout: 9000 });
});
