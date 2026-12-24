import { expect, test, type Page } from '@playwright/test';
import { audience, linhId, linhSeat, maiId, mockHome, mockSignInFlow, openListenerRoom, roomId, samId, samSeat, signInAs, snapshot, submitSignIn } from './helpers/rooms';

const preview = { room_id: null, motion: 'Cities should ban private cars from the centre', format: 'FREE_FLOW', duration_seconds: 600, debaters: ['Linh', 'Sam'], state: 'OPEN' };
const link = '/#/watch/W4TC8HXZ';

async function lookup(page: Page, answer: Record<string, unknown>, status = 200) {
  await mockHome(page);
  await page.route('**/api/v1/rooms/watch/lookup', route => route.fulfill({ status, json: status === 200 ? { ...preview, ...answer } : answer }));
}

test('the dialog names both debaters and the motion, and Listen opens the room', async ({ page }) => {
  await signInAs(page, 'Mai');
  await lookup(page, {});
  let sent: unknown;
  await page.route('**/api/v1/rooms/watch', route => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 200, json: snapshot({ viewer: 'LISTENER', code: null, audience: audience({ code: null }) }) });
  });
  await page.goto(link);
  const dialog = page.getByRole('dialog', { name: 'Listen to Linh and Sam' });
  await expect(dialog).toContainText(preview.motion);
  await expect(dialog).toContainText('Free flow · 10 min');
  await expect(dialog.getByRole('button', { name: 'Not now', exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Listen to a debate/);
  await dialog.getByRole('button', { name: 'Listen', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  expect(sent).toEqual({ code: 'W4TC8HXZ' });
});

test('Not now goes back to Home', async ({ page }) => {
  await signInAs(page, 'Mai');
  await lookup(page, {});
  await page.goto(link);
  await page.getByRole('button', { name: 'Not now', exact: true }).click();
  await expect(page).toHaveURL(/#\/home$/);
});

for (const [name, answer, status, title] of [
  ['a wrong or expired code', { code: 'invite_invalid' }, 404, 'This listener link no longer works'],
  ['a server without listeners', { code: 'not_implemented' }, 501, 'This listener link no longer works'],
  ['a full audience', { state: 'FULL' }, 200, '5 people are already listening'],
  ['debaters who did not agree', { state: 'CLOSED' }, 200, 'Linh and Sam have not agreed to listeners'],
] as const) {
  test(`${name}: ${title}`, async ({ page }) => {
    await signInAs(page, 'Mai');
    await lookup(page, answer, status);
    await page.goto(link);
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveCount(0);
  });
}

for (const [status, title] of [[409, '5 people are already listening'], [403, 'Linh and Sam have not agreed to listeners']] as const) {
  test(`refused with ${status} after the preview`, async ({ page }) => {
    await signInAs(page, 'Mai');
    await lookup(page, {});
    await page.route('**/api/v1/rooms/watch', route => route.fulfill({ status, json: { code: 'refused' } }));
    await page.goto(link);
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
  });
}

test("a debater's own listener link opens their room", async ({ page }) => {
  await signInAs(page, 'Linh');
  await lookup(page, { room_id: roomId });
  await page.route(`**/api/v1/rooms/${roomId}`, route => route.fulfill({ status: 200, json: snapshot({ status: 'LOBBY', participants: [linhSeat] }) }));
  await page.goto(link);
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  await expect(page.locator('.invite-code')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('signed out, sign in, then back to the listener link', async ({ page }) => {
  await mockSignInFlow(page, 'Mai');
  await lookup(page, {});
  await page.goto(link);
  await expect(page).toHaveURL(/#\/sign-in$/);
  await submitSignIn(page);
  await expect(page).toHaveURL(/#\/watch\/W4TC8HXZ$/);
  await expect(page.getByRole('dialog', { name: 'Listen to Linh and Sam' })).toBeVisible();
});

test('at 390 px the dialog does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, 'Mai');
  await lookup(page, {});
  await page.goto(link);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// Inside the room.
const connects = (page: Page) => page.evaluate(() => window.__audio.connects);
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const line = (page: Page) => page.getByText('Listening · you cannot speak', { exact: true });

test('waiting before the start connects nothing', async ({ page }) => {
  const room = await openListenerRoom(page, { status: 'READY', started_at: null });
  await expect(heading(page, 'Waiting for the debate to start')).toBeVisible();
  expect(await connects(page)).toEqual([]);
  room.patch({ status: 'LIVE', started_at: new Date(Date.now() + 5000).toISOString() });
  await expect(page.getByText(/^Starting in \d$/)).toBeVisible({ timeout: 6000 });
  expect(await connects(page)).toEqual([]);
  await expect(line(page)).toBeVisible({ timeout: 9000 });
});

test('the live stage is read-only', async ({ page }) => {
  await openListenerRoom(page);
  await expect(line(page)).toBeVisible();
  await expect(heading(page, preview.motion)).toBeVisible();
  await expect(page.getByTestId('clock-digits')).toHaveText(/^09:|^9:/);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  for (const name of ['Mute', 'Unmute', 'Type', 'End debate', 'Offer a point', 'Concede the motion', 'Stop listeners']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  await expect(page.getByTestId('partner-chip')).toHaveCount(0);
  const all = await connects(page);
  expect(all.at(-1)).toMatchObject({ publishMic: false, startMuted: true });
  expect(all.at(-1)!.partnerId).toBeUndefined();
});

test('no microphone is ever asked for, also after a reload', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { micAsked: number }).micAsked = 0;
    navigator.mediaDevices.getUserMedia = async () => { (window as unknown as { micAsked: number }).micAsked += 1; throw new Error('no'); };
  });
  await openListenerRoom(page);
  const asked = () => page.evaluate(() => (window as unknown as { micAsked: number }).micAsked);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  expect(await asked()).toBe(0);
  await page.reload();
  await expect(line(page)).toBeVisible();
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  expect(await asked()).toBe(0);
});

test('the spotlight follows both debaters and their typed turns', async ({ page }) => {
  const room = await openListenerRoom(page);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const speak = (id: string) => page.evaluate(who => window.__audio.emit({ type: 'speakers', ids: [who] }), id);
  await speak(samId);
  await expect(page.getByTestId('spotlight-name')).toHaveText('Sam');
  await speak(linhId);
  await expect(page.getByTestId('spotlight-name')).toHaveText('Linh');
  room.addTurn({ seq: 1, user_id: samId, text: 'Cars pollute.', at_ms: 1000 });
  await page.evaluate(() => { window.__audio.emit({ type: 'speakers', ids: [] }); window.__audio.emit({ type: 'turn', seq: 1 }); });
  await expect(page.getByTestId('spotlight-text')).toHaveText('Cars pollute.', { timeout: 7000 });
});

test('audio settings have one volume and no microphone', async ({ page }) => {
  await openListenerRoom(page, { captions: 'ON' });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await page.getByRole('slider', { name: 'Volume', exact: true }).fill('40');
  expect(await page.evaluate(() => window.__audio.volumes.at(-1))).toBe(0.4);
  await expect(page.getByLabel('Microphone', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /mute/i })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Show captions' })).not.toBeChecked();
});

test('a typed debate is read, not heard', async ({ page }) => {
  await openListenerRoom(page, { participants: [{ ...linhSeat, input: 'TYPE' }, { ...samSeat, input: 'TYPE' }] });
  await expect(page.getByText('Reading · you cannot type', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Audio settings', exact: true })).toHaveCount(0);
  expect(await connects(page)).toEqual([]);
});

test('timed turns name who has the floor', async ({ page }) => {
  await openListenerRoom(page, { format: 'TIMED_TURNS', duration_seconds: 390 });
  await expect(page.getByTestId('turn-line')).toContainText('Linh');
  await expect(page.getByText('Linh has the floor', { exact: true })).toBeVisible();
});

test('stopped by a debater: the stage goes, the audio disconnects, and Home is one press away', async ({ page }) => {
  const room = await openListenerRoom(page);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const before = await page.evaluate(() => window.__audio.disconnects);
  room.patch({ audience: audience({ code: null, stopped_by: samId }) });
  await expect(heading(page, 'Sam stopped sharing this debate')).toBeVisible({ timeout: 6000 });
  await expect(line(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__audio.disconnects)).toBe(before + 1);
  await page.getByRole('link', { name: 'Back to home', exact: true }).click();
  await expect(page).toHaveURL(/#\/home$/);
});

test('the debate ends', async ({ page }) => {
  const room = await openListenerRoom(page);
  await expect(line(page)).toBeVisible();
  room.patch({ status: 'ENDED', end_reason: 'MANUAL', ended_by: linhId, ended_at: new Date().toISOString(), has_transcript: true, report_status: 'READY' });
  await expect(heading(page, 'The debate has ended')).toBeVisible({ timeout: 6000 });
  await expect(page.getByRole('link', { name: /transcript|report/i })).toHaveCount(0);
});

for (const [from, reason, title] of [
  ['READY', 'CANCELLED', 'This debate was cancelled'], ['LOBBY', 'EXPIRED', 'This room expired before the debate started'],
] as const) {
  test(`${reason.toLowerCase()} while waiting`, async ({ page }) => {
    const room = await openListenerRoom(page, { status: from, started_at: null });
    await expect(heading(page, 'Waiting for the debate to start')).toBeVisible();
    room.patch({ status: 'CANCELLED', end_reason: reason });
    await expect(heading(page, title)).toBeVisible({ timeout: 6000 });
    const reads = room.reads();
    await page.waitForTimeout(3000);
    expect(room.reads()).toBe(reads);
    expect(await connects(page)).toEqual([]);
    await page.getByRole('link', { name: 'Back to home', exact: true }).click();
    await expect(page).toHaveURL(/#\/home$/);
  });
}

test('not agreed at the start shows nothing of the debate', async ({ page }) => {
  await openListenerRoom(page, { audience: audience({ code: null }) });
  await expect(heading(page, 'Linh and Sam have not agreed to listeners')).toBeVisible();
  expect(await connects(page)).toEqual([]);
});

test('a listener with a malformed audience is not let in', async ({ page }) => {
  await openListenerRoom(page, { audience: { allowed: true, listeners: [{ user_id: maiId }] } });
  await expect(heading(page, 'This room is not available')).toBeVisible();
  expect(await connects(page)).toEqual([]);
});

test('at 390 px the listener stage does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openListenerRoom(page);
  await expect(line(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Volume', exact: true })).toBeVisible();
});

test('a listener who was removed before the start is told', async ({ page }) => {
  const room = await openListenerRoom(page, { status: 'READY', started_at: null });
  await expect(heading(page, 'Waiting for the debate to start')).toBeVisible();
  room.patch({ audience: audience({ code: null }) });
  await expect(heading(page, 'This debate no longer takes listeners')).toBeVisible({ timeout: 6000 });
});

for (const width of [390, 1280]) {
  test(`at ${width} px a listener can read every typed turn, and the dock stays free`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const room = await openListenerRoom(page);
    await expect(page.getByText('Connected', { exact: true })).toBeVisible();
    room.addTurn({ seq: 1, user_id: samId, text: 'Buses can replace cars.', at_ms: 5000 });
    await page.evaluate(() => window.__audio.emit({ type: 'turn', seq: 1 }));
    await expect(page.getByRole('log', { name: 'Typed turns' })).toContainText('Buses can replace cars.');
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
    await expect(page.getByRole('slider', { name: 'Volume', exact: true })).toBeVisible();
  });
}
