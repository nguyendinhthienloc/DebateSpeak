import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers/rooms';

const pages = ['/profile', '/account/sessions', '/account/delete', '/admin/users', '/admin/reports', '/admin/topics'];
const id = 'd817b684-08e9-49c0-806a-a045fb7f060c';
const created_at = '2026-11-12T08:00:00Z';

async function open(page: Page, role: 'ADMIN' | 'LEARNER' = 'ADMIN') {
  await signInAs(page, 'Linh');
  const user = { id, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at, role };
  await page.route('**/api/v1/auth/refresh', route => route.fulfill({ status: 200,
    json: { access_token: 'token', token_type: 'bearer', expires_in: 900, user } }));
  await page.route('**/api/v1/users/me', route => route.fulfill({ status: 200, json: { ...user, native_language: null, goals: [] } }));
  await page.route('**/api/v1/auth/sessions', route => route.fulfill({ status: 200, json: { sessions: [
    { id, created_at, last_used_at: created_at, device: 'Chrome on Windows', current: true },
  ] } }));
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Account settings' });

test('every account page shares one heading line and one links pane', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const places: string[] = [];
  for (const path of pages) {
    await page.goto(`/#${path}`);
    await expect(nav(page).getByRole('link')).toHaveText(['Profile', 'Change password', 'Active sessions', 'Manage accounts', 'Reports', 'Manage motions', 'Delete account']);
    await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
    await page.locator('main').evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    const heading = (await page.locator('h1').boundingBox())!;
    const pane = (await nav(page).boundingBox())!;
    places.push([heading.x, heading.y, pane.x, pane.y, pane.width].map(Math.round).join(' '));
  }
  expect(new Set(places).size).toBe(1);
});

test('learners get the same pane without Manage accounts', async ({ page }) => {
  await open(page, 'LEARNER');
  for (const path of pages) {
    await page.goto(`/#${path}`);
    await expect(nav(page).getByRole('link', { name: 'Active sessions', exact: true })).toBeVisible();
    await expect(nav(page).getByRole('link', { name: 'Manage accounts', exact: true })).toHaveCount(0);
  }
});

test('Delete account stands apart from the everyday links', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.goto('/#/profile');
  const link = nav(page).getByRole('link', { name: 'Delete account', exact: true });
  await expect(link).toHaveCSS('color', 'rgb(168, 35, 68)');
  const signOut = (await nav(page).getByRole('button', { name: 'Sign out', exact: true }).boundingBox())!;
  expect((await link.boundingBox())!.y).toBeGreaterThan(signOut.y + signOut.height + 8);
});

test('the delete page keeps its way out beside the delete button', async ({ page }) => {
  await open(page);
  await page.goto('/#/account/delete');
  await expect(page.locator('.note-warning')).toHaveCSS('border-top-color', 'rgb(129, 80, 0)');
  await page.getByRole('link', { name: 'Keep my account', exact: true }).click();
  await expect(page).toHaveURL(/#\/profile$/);
});

test('session and admin cards have panel padding, and nothing overflows a phone', async ({ page }) => {
  await open(page);
  await page.goto('/#/account/sessions');
  await expect(page.locator('.session-item')).toHaveCSS('padding-left', '24px');
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of pages) {
    await page.goto(`/#${path}`);
    await expect(nav(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
  }
});
