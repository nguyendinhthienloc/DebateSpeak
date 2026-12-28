import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './helpers/rooms';

const pages = ['/profile', '/profile/history', '/account/appearance', '/account/sessions', '/account/delete', '/admin/users', '/admin/reports', '/admin/topics'];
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
  await page.route('**/api/v1/me/debates?*', route => route.fulfill({ status: 200, json: { debates: [], next_page: null } }));
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Account settings' });

test('every account page shares one heading line and one account menu, on the left, the pair centred', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const places: string[] = [];
  for (const path of pages) {
    await page.goto(`/#${path}`);
    await expect(nav(page).getByRole('link')).toHaveText(['Profile', 'Debate history', 'Appearance', 'Change password', 'Active sessions', 'Manage accounts', 'Reports', 'Manage motions', 'Delete account']);
    await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
    await page.locator('main').evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    const heading = (await page.locator('h1').boundingBox())!;
    const pane = (await nav(page).boundingBox())!;
    places.push([heading.x, heading.y, pane.x, pane.y, pane.width].map(Math.round).join(' '));
    expect(pane.x + pane.width, path).toBeLessThan(heading.x);
    expect(Math.abs(pane.y - heading.y), path).toBeLessThanOrEqual(8);
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(Math.abs(pane.x - (width - (heading.x + heading.width))), path).toBeLessThanOrEqual(2);
  }
  expect(new Set(places).size).toBe(1);
});

test('narrow, the account menu sits above the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'LEARNER');
  for (const path of pages) {
    await page.goto(`/#${path}`);
    // Until the session is restored, Profile shows the signed-out sample without the menu.
    await expect(nav(page)).toBeVisible();
    const heading = (await page.locator('h1').boundingBox())!;
    const pane = (await nav(page).boundingBox())!;
    expect(pane.y + pane.height, path).toBeLessThan(heading.y);
  }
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

test('on a phone the four levels fit one row inside the profile card', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, 'LEARNER');
  await page.goto('/#/profile');
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  const tops = await page.getByRole('radio').evaluateAll(radios => radios.map(radio => Math.round(radio.closest('label')!.getBoundingClientRect().top)));
  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
});

test('example text in a field is fainter than typed text but still readable', async ({ page }) => {
  await open(page, 'LEARNER');
  await page.goto('/#/profile');
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click();
  const colours = await page.getByLabel('Native language (optional)').evaluate(input => [
    getComputedStyle(input, '::placeholder').color, getComputedStyle(input).color, getComputedStyle(input).backgroundColor]);
  const luminance = (colour: string) => {
    const [r, g, b] = colour.match(/\d+/g)!.slice(0, 3).map(Number).map(value => {
      const c = value / 255;
      return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + .05) / (low + .05);
  };
  const [example, typed, field] = colours;
  expect(contrast(example, field)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(example, field)).toBeLessThan(contrast(typed, field) / 2);
});
