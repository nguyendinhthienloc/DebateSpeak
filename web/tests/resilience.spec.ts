import { expect, test, type Page } from '@playwright/test';
import { linhId, mockHome, mockRoom, mockTopics, openLiveRoom, openReadyRoom, roomId, signInAs, snapshot, submitSignIn } from './helpers/rooms';

const user = { id: linhId, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z' };
const token = { access_token: 'token-Linh', token_type: 'bearer', expires_in: 900, user };

test('a page translated by the browser keeps working when an option is chosen', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  await expect(page.locator('.create-form .choices')).toHaveCount(3);
  // What Google Translate does: every text becomes <font><font>text</font></font>.
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.getElementById('root')!, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      const outer = document.createElement('font');
      const inner = document.createElement('font');
      outer.append(inner);
      text.replaceWith(outer);
      inner.append(text);
    }
  });
  // Every option of a row in turn: the check mark moves in and out beside the translated words.
  for (const row of [0, 1, 2]) {
    const options = page.locator('.create-form .choices').nth(row).locator('input');
    for (let index = await options.count() - 1; index >= 0; index -= 1) {
      await options.nth(index).check({ force: true });
      await expect(options.nth(index)).toBeChecked();
    }
  }
  await page.goto('/#/home');
  await expect(page.locator('h1')).toHaveCount(1);
});

/** Answers each refresh with the next step; the last one repeats. */
async function refreshSteps(page: Page, ...steps: { status: number; json: unknown }[]) {
  let calls = 0;
  await page.route('**/api/v1/auth/refresh', route => route.fulfill(steps[Math.min(calls++, steps.length - 1)]));
  return () => calls;
}
const ok = (more: object = {}) => ({ status: 200, json: { ...token, ...more } });

test('a server that is down at the start is asked again, not taken for signed out', async ({ page }) => {
  await refreshSteps(page, { status: 502, json: {} }, ok());
  await mockHome(page);
  await page.goto('/#/home');
  await expect(page.getByText('The server could not be reached. Trying again…', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
  await expect(page.getByText('Signed in as Linh', { exact: true })).toBeVisible({ timeout: 8000 });
});

test('a failed renewal keeps the session and tries again', async ({ page }) => {
  const calls = await refreshSteps(page, ok({ expires_in: 2 }), { status: 503, json: {} }, ok());
  await mockHome(page);
  await page.goto('/#/home');
  await expect(page.getByText('Signed in as Linh', { exact: true })).toBeVisible();
  await expect.poll(calls, { timeout: 12_000 }).toBeGreaterThanOrEqual(3);
  await expect(page.getByText('Signed in as Linh', { exact: true })).toBeVisible();
});

test('a renewal that answers with someone else signs this tab out', async ({ page }) => {
  await refreshSteps(page, ok({ expires_in: 2 }), ok({ user: { ...user, id: '3a9b0c1d-2e3f-4a5b-8c6d-7e8f9a0b1c2d', display_name: 'Sam' } }));
  await mockHome(page);
  await page.goto('/#/home');
  await expect(page.getByText('Your session expired. Sign in again.', { exact: true })).toBeVisible({ timeout: 8000 });
});

test('a room opened signed out comes back after signing in', async ({ page }) => {
  await page.route('**/api/v1/auth/*', route => route.request().url().endsWith('/refresh')
    ? route.fulfill({ status: 401, json: {} }) : route.fulfill({ status: 200, json: token }));
  await mockRoom(page, snapshot());
  await page.goto(`/#/rooms/${roomId}`);
  await page.locator('main').getByRole('link', { name: 'Sign in', exact: true }).click();
  await submitSignIn(page);
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
});

test('answers slower than the poll still reach the screen', async ({ page }) => {
  await signInAs(page, 'Linh');
  await page.route(`**/api/v1/rooms/${roomId}`, async route => {
    await new Promise(resolve => { setTimeout(resolve, 2600); });
    await route.fulfill({ status: 200, json: { ...snapshot({ status: 'CANCELLED', end_reason: 'CANCELLED' }), ...(first ? snapshot() : {}) } });
    first = false;
  });
  let first = true;
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 6000 });
  await expect(page.getByTestId('room-view')).toHaveAttribute('data-status', 'CANCELLED', { timeout: 9000 });
});

test('Leave does not wait for a slow Ready', async ({ page }) => {
  await openReadyRoom(page);
  await page.route(`**/api/v1/rooms/${roomId}/ready`, () => { /* never answers */ });
  await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
  await page.getByRole('button', { name: 'Type instead', exact: true }).click();
  await page.getByRole('button', { name: "I'm ready", exact: true }).click();
  await page.getByRole('button', { name: 'Leave room', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Leave room', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /left/i })).toBeVisible();
});

test('ending a debate that is already over shows its end, not an error', async ({ page }) => {
  const room = await openLiveRoom(page);
  await page.route(`**/api/v1/rooms/${roomId}/end`, route => {
    room.patch({ status: 'ENDED', end_reason: 'TIMER', ended_at: new Date().toISOString() });
    return route.fulfill({ status: 409, json: { code: 'not_live' } });
  });
  await page.getByRole('button', { name: 'End debate', exact: true }).click();
  await page.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible({ timeout: 3000 });
});
