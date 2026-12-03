import { expect, test, type Page } from '@playwright/test';
import { installFakeLiveKit } from './helpers/fakeLiveKit';
import { openLiveRoom } from './helpers/rooms';

// Linh is For. Turn indexes: 0 For 0-60, 1 Against 60-120, 2 For 120-165, 3 Against 165-210, 4 both 210-330, 5 For 330-360, 6 Against 360-390.
async function openAt(page: Page, elapsed: number, options: Parameters<typeof openLiveRoom>[1] = {}) {
  const room = await openLiveRoom(page, { format: 'TIMED_TURNS', secondsLeft: 390 - elapsed, ...options });
  await page.evaluate(() => window.__audio.emit({ type: 'partner', present: true, muted: false }));
  return room;
}
const hear = (page: Page, action: string, turn: number) =>
  page.evaluate(event => window.__audio.emit(event), { type: 'point', action, turn });
const sent = (page: Page) => page.evaluate(() => window.__audio.points);
const muteCalls = (page: Page) => page.evaluate(() => window.__audio.muted);
const offer = (page: Page) => page.getByRole('button', { name: 'Offer a point', exact: true });
const card = (page: Page) => page.getByRole('group', { name: 'Sam offers a point', exact: true });
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
const timeLeft = (page: Page) => page.getByRole('progressbar', { name: 'Point time left' });

test('an accepted point opens your mic for 15 seconds, then the turn mute returns', async ({ page }) => {
  test.slow();
  await openAt(page, 75);
  await offer(page).click();
  expect(await sent(page)).toEqual([{ action: 'offer', turn: 1 }]);
  await expect(page.getByRole('button', { name: 'Point offered', exact: true })).toBeDisabled();
  await expect(status(page, 'Waiting for Sam')).toBeVisible();
  expect(await muteCalls(page)).toEqual([]);

  await hear(page, 'accept', 1);
  await expect(status(page, 'Your point · mic on')).toBeVisible();
  await expect(timeLeft(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mute', exact: true })).toBeEnabled();
  expect(await muteCalls(page)).toEqual([false]);

  await expect(page.getByRole('button', { name: "Muted · Sam's turn", exact: true })).toBeVisible({ timeout: 17_000 });
  expect(await muteCalls(page)).toEqual([false, true]);
  await expect(offer(page)).toHaveCount(0);
});

test('a declined offer says Not taken, and the turn allows no second one', async ({ page }) => {
  await openAt(page, 75);
  await offer(page).click();
  await hear(page, 'decline', 1);
  await expect(status(page, 'Not taken')).toBeVisible();
  await expect(offer(page)).toHaveCount(0);
  // A late answer changes nothing.
  await hear(page, 'accept', 1);
  await expect(status(page, 'Not taken')).toBeVisible();
  expect(await muteCalls(page)).toEqual([]);
});

test('an offer nobody answers reads Not taken', async ({ page }) => {
  await openAt(page, 75);
  await offer(page).click();
  await expect(status(page, 'Not taken')).toBeVisible({ timeout: 14_000 });
});

test('an offer that could not be sent can be tried again', async ({ page }) => {
  await openAt(page, 75);
  await page.evaluate(() => { window.__audio.failPoint = true; });
  await offer(page).click();
  await expect(offer(page)).toBeEnabled();
  await expect(status(page, 'Waiting for Sam')).toHaveCount(0);
});

for (const [when, elapsed] of [['in your own turn', 30], ['in the first 10 seconds', 61], ['in the last 10 seconds', 111], ['in cross-talk', 250], ['in Closing', 372]] as const) {
  test(`no point can be offered ${when}`, async ({ page }) => {
    await openAt(page, elapsed);
    await expect(page.getByTestId('turn-line')).toBeVisible();
    await expect(page.getByTestId('partner-chip')).toContainText('Live');
    await expect(offer(page)).toHaveCount(0);
  });
}

test('no point can be offered while the partner is away', async ({ page }) => {
  await openAt(page, 75);
  await expect(offer(page)).toBeVisible();
  await page.evaluate(() => window.__audio.emit({ type: 'partner', present: false, muted: false }));
  await expect(offer(page)).toHaveCount(0);
});

test('someone who muted themselves stays muted when their point is accepted', async ({ page }) => {
  const room = await openAt(page, 10);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  room.jumpTo(72);
  await offer(page).click({ timeout: 9000 });
  await hear(page, 'accept', 1);
  await expect(status(page, 'Your point · you are muted')).toBeVisible();
  expect(await muteCalls(page)).toEqual([true]);
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  expect(await muteCalls(page)).toEqual([true, false]);
});

test("the turn holder sees a card that never takes focus, and Accept shows the 15 seconds on Sam's chip", async ({ page }) => {
  await openAt(page, 15);
  const mute = page.getByRole('button', { name: 'Mute', exact: true });
  await mute.focus();
  await hear(page, 'offer', 0);
  await expect(card(page)).toBeVisible();
  await expect(status(page, 'Sam offers a point')).toHaveCount(1);
  await expect(mute).toBeFocused();
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await sent(page)).toEqual([{ action: 'accept', turn: 0 }]);
  await expect(page.getByTestId('partner-chip').getByRole('progressbar', { name: 'Point time left' })).toBeVisible();
  // Your own mic and turn go on.
  await expect(status(page, 'Your turn · mic on')).toBeVisible();
  expect(await muteCalls(page)).toEqual([]);
});

test('Decline closes the card, and a second offer in the same turn is ignored', async ({ page }) => {
  await openAt(page, 15);
  await hear(page, 'offer', 0);
  await card(page).getByRole('button', { name: 'Decline', exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await sent(page)).toEqual([{ action: 'decline', turn: 0 }]);
  await hear(page, 'offer', 0);
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);
});

test('the card closes itself after 10 seconds and counts as declined', async ({ page }) => {
  await openAt(page, 15);
  await hear(page, 'offer', 0);
  await page.waitForTimeout(8500);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveCount(0, { timeout: 3000 });
  expect(await sent(page)).toEqual([{ action: 'decline', turn: 0 }]);
});

test('offers for another turn, or when you do not hold the turn, are ignored', async ({ page }) => {
  await openAt(page, 75);
  await hear(page, 'offer', 0);
  await hear(page, 'offer', 1);
  await hear(page, 'accept', 1);
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);
  expect(await muteCalls(page)).toEqual([]);
});

test('an accepted point lets a typist send one typed turn', async ({ page }) => {
  const room = await openAt(page, 75, { myInput: 'TYPE' });
  await offer(page).click();
  await hear(page, 'accept', 1);
  await expect(status(page, 'Your point · send one typed turn')).toBeVisible();
  const box = page.getByRole('textbox', { name: 'Type your turn' });
  await box.fill('On that point: trams.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => room.turns().length).toBe(1);
  await box.fill('And another.');
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await expect(status(page, 'Point sent')).toBeVisible();
});

test('the real audio layer carries points as LiveKit data messages and drops bad ones', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { format: 'TIMED_TURNS', secondsLeft: 375, liveKit: true });
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  const deliver = (message: string) => page.evaluate(text => {
    window.__lk.rooms[0].emit('DataReceived', new TextEncoder().encode(text), undefined, undefined, 'poi');
  }, message);
  await deliver('not json');
  await deliver('{"action":"shout","turn":0}');
  await deliver('{"action":"offer","turn":"0"}');
  await page.waitForTimeout(400);
  await expect(card(page)).toHaveCount(0);
  await deliver('{"action":"offer","turn":0}');
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click();
  expect(await page.evaluate(() => window.__lk.sent)).toEqual([['poi', { action: 'accept', turn: 0 }]]);
});

for (const [width, height] of [[1440, 900], [390, 844], [320, 700]]) {
  test(`at ${width} × ${height} the offer card covers neither the spotlight nor the dock`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openAt(page, 15);
    await page.evaluate(() => window.__audio.emit({ type: 'speakers', ids: ['d817b684-08e9-49c0-806a-a045fb7f060c'] }));
    await expect(page.getByTestId('spotlight-name')).toHaveText('Linh');
    await hear(page, 'offer', 0);
    const box = (await card(page).boundingBox())!;
    const name = (await page.getByTestId('spotlight-name').boundingBox())!;
    const dock = (await page.locator('.dock-actions').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(name.y + name.height);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('on a phone the card stays reachable above the open type sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAt(page, 15, { myInput: 'TYPE' });
  await hear(page, 'offer', 0);
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click({ timeout: 3000 });
  expect(await sent(page)).toEqual([{ action: 'accept', turn: 0 }]);
});

test('on a phone Offer a point gets its own row and the other buttons do not move', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAt(page, 66);
  const end = page.getByRole('button', { name: 'End debate', exact: true });
  const before = (await end.boundingBox())!;
  await expect(offer(page)).toBeVisible({ timeout: 9000 });
  expect((await end.boundingBox())!).toEqual(before);
  expect((await offer(page).boundingBox())!.y).toBeLessThan(before.y - 40);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(844);
});
