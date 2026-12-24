import { expect, test, type Page } from '@playwright/test';
import { audience, fakeMic, linhId, linhSeat, maiId, openLiveRoom, passAgree, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const allow = (page: Page) => page.getByRole('switch', { name: 'Allow listeners', exact: true });
const box = (page: Page) => page.getByRole('checkbox', { name: 'Let listeners hear this debate' });

/** Opens a room before the start. The two audience calls change it as the server would, unless `fail` is set. */
async function openRoom(page: Page, options: { as?: 'Linh' | 'Sam'; room: Record<string, unknown> }) {
  await signInAs(page, options.as ?? 'Linh');
  const me = options.as === 'Sam' ? samId : linhId;
  const state = { room: snapshot(options.room) as Record<string, unknown>, sent: [] as unknown[], fail: false };
  await page.route(`**/api/v1/rooms/${roomId}`, route => route.fulfill({ status: 200, json: state.room }));
  await page.route(`**/api/v1/rooms/${roomId}/audience{,/consent}`, route => {
    const body = route.request().postDataJSON();
    state.sent.push(body);
    if (state.fail) return route.fulfill({ status: 500, json: {} });
    const now = state.room.audience as ReturnType<typeof audience>;
    state.room = { ...state.room, audience: 'allowed' in body ? audience({ allowed: body.allowed, code: body.allowed ? 'W4TC8HXZ' : null })
      : { ...now, consent: { ...now.consent, [me]: body.consent } } };
    return route.fulfill({ status: 200, json: state.room });
  });
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByTestId('room-view')).toBeVisible();
  return state;
}

const lobby = { status: 'LOBBY', participants: [linhSeat] };

for (const [name, room] of [['LOBBY', lobby], ['READY', {}]] as const) {
  test(`${name}: a server without listeners shows no switch and no box`, async ({ page }) => {
    await openRoom(page, { room });
    await expect(allow(page)).toHaveCount(0);
    await expect(box(page)).toHaveCount(0);
    await expect(page.getByText(/listener/i)).toHaveCount(0);
  });
}

test('turning listeners on shows a listener link, and turning them off removes it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const state = await openRoom(page, { room: { ...lobby, audience: audience({ allowed: false, code: null }) } });
  await expect(allow(page)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('Up to 5 people can listen. They cannot speak or type.', { exact: true })).toBeVisible();
  const copy = page.getByRole('button', { name: 'Copy listener link', exact: true });
  await expect(copy).toHaveCount(0);
  await allow(page).click();
  await expect(allow(page)).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.listener-code')).toHaveText('W4TC 8HXZ');
  await copy.click();
  await expect(page.getByText('Listener link copied', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#\/watch\/W4TC8HXZ$/);
  await allow(page).click();
  await expect(copy).toHaveCount(0);
  expect(state.sent).toEqual([{ allowed: true }, { allowed: false }]);
});

test('a switch that did not reach the server stays as it was', async ({ page }) => {
  const state = await openRoom(page, { room: { ...lobby, audience: audience({ allowed: false, code: null }) } });
  state.fail = true;
  await allow(page).click();
  await expect(page.getByRole('alert')).toHaveText('That did not go through. Try again.');
  await expect(allow(page)).toHaveAttribute('aria-checked', 'false');
});

test('the creator can still switch listeners on once the partner is here, and only the creator', async ({ page }) => {
  await openRoom(page, { room: { audience: audience() } });
  await expect(allow(page)).toBeVisible();
});

test('the partner sees the box but not the switch', async ({ page }) => {
  await openRoom(page, { as: 'Sam', room: { audience: audience() } });
  await expect(box(page)).toBeVisible();
  await expect(allow(page)).toHaveCount(0);
});

test('the box starts unticked and is not needed for Ready', async ({ page }) => {
  await fakeMic(page, { signal: true });
  await openRoom(page, { room: { audience: audience() } });
  await expect(page.getByText('They hear both of you and see typed turns. You can stop it at any time.', { exact: true })).toBeVisible();
  await expect(box(page)).not.toBeChecked();
  await passAgree(page);
  await expect(page.getByRole('button', { name: "I'm ready", exact: true })).toBeEnabled();
  await expect(box(page)).not.toBeChecked();
});

test('ticking and unticking send the answer', async ({ page }) => {
  const state = await openRoom(page, { room: { audience: audience() } });
  await box(page).check();
  await expect(box(page)).toBeEnabled();
  await box(page).uncheck();
  await expect(box(page)).not.toBeChecked();
  expect(state.sent).toEqual([{ consent: true }, { consent: false }]);
});

test("the partner's answer is never shown", async ({ page }) => {
  await openRoom(page, { room: { audience: audience({ consent: { [samId]: true } }) } });
  await expect(box(page)).not.toBeChecked();
  await expect(page.locator('p, span, label, button').filter({ hasText: /Sam.*(listen|agree)|(listen|agree).*Sam/i })).toHaveCount(0);
});

test('a consent that did not reach the server is not shown as given', async ({ page }) => {
  const state = await openRoom(page, { room: { audience: audience() } });
  state.fail = true;
  await box(page).click();
  await expect(page.getByRole('alert')).toHaveText('That did not go through. Try again.');
  await expect(box(page)).not.toBeChecked();
});

test('the box goes when the creator turns listening off', async ({ page }) => {
  const state = await openRoom(page, { as: 'Sam', room: { audience: audience() } });
  await box(page).check();
  await expect(box(page)).toBeChecked();
  state.room = snapshot({ audience: audience({ allowed: false, code: null }) });
  await expect(box(page)).toHaveCount(0, { timeout: 6000 });
});

test('at 390 px neither page scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await openRoom(page, { room: { ...lobby, audience: audience() } });
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  await expect(page.locator('.listener-code')).toBeVisible();
  expect(await width()).toBeLessThanOrEqual(390);
  state.room = snapshot({ audience: audience() });
  await expect(box(page)).toBeVisible({ timeout: 6000 });
  expect(await width()).toBeLessThanOrEqual(390);
});

// The live stage.
const both = { [linhId]: true, [samId]: true };
const mai = { user_id: maiId, display_name: 'Mai' };
const alex = { user_id: 'c0a1b2c3-0000-4000-8000-000000000001', display_name: 'Alex' };
const stop = (page: Page) => page.getByRole('button', { name: 'Stop listeners', exact: true });

test('no line on the stage unless both agreed', async ({ page }) => {
  await openLiveRoom(page, { fields: { audience: audience({ consent: { [linhId]: true, [samId]: false } }) } });
  await expect(page.getByText(/listen/i)).toHaveCount(0);
});

test('the stage names who is listening', async ({ page }) => {
  const room = await openLiveRoom(page, { fields: { audience: audience({ consent: both }) } });
  await expect(page.getByText('Listeners allowed · nobody yet', { exact: true })).toBeVisible();
  room.patch({ audience: audience({ consent: both, listeners: [mai, alex] }) });
  await expect(page.getByText('2 listening: Mai, Alex', { exact: true })).toBeVisible({ timeout: 7000 });
  room.patch({ audience: audience({ consent: both, listeners: [{ ...mai, display_name: null }] }) });
  await expect(page.getByText('1 listening: a listener', { exact: true })).toBeVisible({ timeout: 7000 });
});

test('Stop listeners is one press, and final', async ({ page }) => {
  const room = await openLiveRoom(page, { fields: { audience: audience({ consent: both, listeners: [mai] }) } });
  const sent: unknown[] = [];
  await page.route(`**/api/v1/rooms/${roomId}/audience/consent`, async route => {
    sent.push(route.request().postDataJSON());
    const stopped = { audience: audience({ consent: { ...both, [linhId]: false }, stopped_by: linhId }) };
    room.patch(stopped);
    await route.fulfill({ status: 200, json: { ...snapshot({ status: 'LIVE', started_at: new Date(Date.now() - 9000).toISOString() }), server_now: new Date().toISOString(), ...stopped } });
  });
  await stop(page).dblclick();
  await expect(page.getByText('Listeners stopped by you', { exact: true })).toBeVisible();
  await expect(stop(page)).toHaveCount(0);
  expect(sent).toEqual([{ consent: false }]);
});

test('the partner stopping it is named', async ({ page }) => {
  await openLiveRoom(page, { fields: { audience: audience({ consent: { ...both, [samId]: false }, stopped_by: samId }) } });
  await expect(page.getByText('Listeners stopped by Sam', { exact: true })).toBeVisible();
  await expect(stop(page)).toHaveCount(0);
});

test('a stop that fails says so and leaves the line', async ({ page }) => {
  await openLiveRoom(page, { fields: { audience: audience({ consent: both, listeners: [mai, alex] }) } });
  await page.route(`**/api/v1/rooms/${roomId}/audience/consent`, route => route.fulfill({ status: 500, json: {} }));
  await stop(page).click();
  await expect(page.getByRole('alert')).toHaveText('Listeners could not be stopped. Try again.');
  await expect(page.getByText('2 listening: Mai, Alex', { exact: true })).toBeVisible();
  await expect(stop(page)).toBeEnabled();
});

test('a malformed audience leaves the stage as it was', async ({ page }) => {
  await openLiveRoom(page, { fields: { audience: { allowed: true, listeners: 'Mai' } } });
  await expect(page.getByTestId('partner-chip')).toContainText('Sam');
  await expect(page.getByText(/listen/i)).toHaveCount(0);
});
