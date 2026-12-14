import { expect, test, type Page } from '@playwright/test';
import { extensionFrom, linhId, openLiveRoom, roomId, samId } from './helpers/rooms';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ask = (page: Page) => button(page, 'Ask for 2 more minutes');
const card = (page: Page) => page.getByRole('group', { name: 'Sam asks for 2 more minutes', exact: true });
const status = (page: Page, text: string) => page.getByRole('status').filter({ hasText: new RegExp(`^${text}$`) });
const secondsOnClock = async (page: Page) => {
  const [minutes, seconds] = (await page.getByTestId('clock-digits').innerText()).split(':').map(Number);
  return minutes * 60 + seconds;
};

test('asking from End debate waits for the partner, then adds 2 minutes', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true, secondsLeft: 200 });
  await button(page, 'End debate').click();
  await ask(page).click();
  await expect(status(page, 'Asked Sam for 2 more minutes')).toBeVisible();
  await expect(button(page, 'End debate')).toBeFocused();
  expect(calls.extensionCalls()).toEqual(['REQUEST']);
  expect(await secondsOnClock(page)).toBeLessThanOrEqual(200);
  calls.patch({ duration_seconds: 720, extension: { ...extensionFrom(linhId), status: 'ACCEPTED' } });
  // An open request is polled every 2 seconds, not every 5.
  await expect(status(page, '2 minutes added')).toBeVisible({ timeout: 3500 });
  expect(await secondsOnClock(page)).toBeGreaterThan(250);
  await expect(status(page, '2 minutes added')).toHaveCount(0, { timeout: 8000 });
  await button(page, 'End debate').click();
  await expect(button(page, 'Keep debating')).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});

test('a declined request says so without blame and is used up', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true });
  await button(page, 'End debate').click();
  await ask(page).click();
  calls.patch({ extension: { ...extensionFrom(linhId), status: 'DECLINED' } });
  await expect(status(page, 'No extra time this time')).toBeVisible({ timeout: 3500 });
  await button(page, 'End debate').click();
  await expect(button(page, 'Keep debating')).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});

test("the asker waits for the server's answer even after the request's own time is over", async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true });
  await button(page, 'End debate').click();
  await ask(page).click();
  calls.patch({ extension: extensionFrom(linhId, -3) });
  await page.waitForTimeout(2600);
  await expect(status(page, 'Asked Sam for 2 more minutes')).toBeVisible();
});

test("the partner's request is a card that takes no focus, and Accept moves the clock", async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true, secondsLeft: 200 });
  await button(page, 'Mute').focus();
  calls.patch({ extension: extensionFrom(samId) });
  await expect(card(page)).toBeVisible({ timeout: 7000 });
  await expect(status(page, 'Sam asks for 2 more minutes')).toHaveCount(1);
  await expect(button(page, 'Mute')).toBeFocused();
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(status(page, '2 minutes added')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(calls.extensionCalls()).toEqual(['ACCEPT']);
  expect(await secondsOnClock(page)).toBeGreaterThan(250);
});

test('Not now closes the card and leaves the clock alone', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true, secondsLeft: 200 });
  calls.patch({ extension: extensionFrom(samId) });
  await card(page).getByRole('button', { name: 'Not now', exact: true }).click({ timeout: 7000 });
  await expect(card(page)).toHaveCount(0);
  await expect.poll(calls.extensionCalls).toEqual(['DECLINE']);
  expect(await secondsOnClock(page)).toBeLessThanOrEqual(200);
});

test('an unanswered card closes by itself when the request expires', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true });
  calls.patch({ extension: extensionFrom(samId, 9) });
  await expect(card(page)).toBeVisible({ timeout: 7000 });
  await expect(card(page)).toHaveCount(0, { timeout: 10_000 });
  expect(calls.extensionCalls()).toEqual([]);
});

test('a poll already on its way cannot undo an answer', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true, secondsLeft: 200 });
  const stale = extensionFrom(samId);
  calls.patch({ extension: stale });
  await expect(card(page)).toBeVisible({ timeout: 7000 });
  // Hold the next poll, answer while it is open, then let it return what the server said before the answer.
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  let polled = () => {};
  const polling = new Promise<void>(resolve => { polled = resolve; });
  await page.route(`**/api/v1/rooms/${roomId}`, async route => {
    polled();
    await held;
    await route.fulfill({ status: 200, json: {
      id: roomId, code: null, status: 'LIVE', motion: 'Stale', format: 'FREE_FLOW', duration_seconds: 600, expires_at: '2026-11-19T10:30:00Z',
      started_at: new Date(Date.now() - 400_000).toISOString(), ended_at: null, end_reason: null, ended_by: null, server_now: new Date().toISOString(),
      participants: [], extension: stale,
    } }).catch(() => {});
  }, { times: 1 });
  await polling;
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(status(page, '2 minutes added')).toBeVisible();
  release();
  await page.waitForTimeout(500);
  // Read once: a retrying check would wait for the next poll to repair the screen.
  expect(await page.getByRole('heading', { level: 1 }).innerText()).not.toBe('Stale');
  expect(await card(page).count()).toBe(0);
});

test('a refused request or a refused Accept says what happened', async ({ page }) => {
  const calls = await openLiveRoom(page, { extension: true });
  await page.route(`**/api/v1/rooms/${roomId}/extension`, route => route.fulfill({ status: 409, json: { code: 'invalid_room_state' } }));
  await button(page, 'End debate').click();
  await ask(page).click();
  await expect(page.getByRole('alert')).toHaveText('Asking for more time did not work.');
  calls.patch({ extension: extensionFrom(samId) });
  await card(page).getByRole('button', { name: 'Accept', exact: true }).click({ timeout: 7000 });
  await expect(page.getByRole('alert')).toHaveText('The 2 minutes were not added.');
  await expect(card(page)).toBeVisible();
});

for (const [why, options] of [
  ['the server does not support it', {}],
  ['the debate is in timed turns', { extension: true, format: 'TIMED_TURNS' }],
  ['15 seconds or less are left', { extension: true, secondsLeft: 15 }],
  ['the countdown is still running', { extension: true, startsInSeconds: 8 }],
] as const) {
  test(`more time is not offered when ${why}`, async ({ page }) => {
    await openLiveRoom(page, options);
    await button(page, 'End debate').click();
    await expect(button(page, 'Keep debating')).toBeVisible();
    await expect(ask(page)).toHaveCount(0);
  });
}

test('more time is not offered while the partner is away', async ({ page }) => {
  await openLiveRoom(page, { extension: true });
  await button(page, 'End debate').click();
  await expect(ask(page)).toBeVisible();
  await page.evaluate(() => window.__audio.emit({ type: 'partner', present: false, muted: false }));
  await expect(ask(page)).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [320, 700]]) {
  test(`at ${width} × ${height} the four end choices and the card fit a phone, even with a long name`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const calls = await openLiveRoom(page, { extension: true, partnerName: 'Nguyen Thi Minh Khai Very Long Name' });
    const fits = async () => {
      for (const action of await page.locator('.dock-actions .action, .point-card .action').all()) await expect(action).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
    };
    await button(page, 'End debate').click();
    await expect(ask(page)).toBeVisible();
    await fits();
    await button(page, 'Keep debating').click();
    calls.patch({ extension: extensionFrom(samId) });
    await expect(page.locator('.point-card')).toBeVisible({ timeout: 7000 });
    await fits();
  });
}
