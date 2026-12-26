import { expect, test, type Page } from '@playwright/test';
import { linhId, mockTopics, signInAs } from './helpers/rooms';

type Row = Record<string, unknown>;
const later = 'Your past debates will appear here in a later release.';
const history = (page: Page) => page.getByRole('region', { name: 'Debate history', exact: true });
const recent = (page: Page) => page.getByRole('region', { name: 'Recent debates', exact: true });
const roomNumber = (n: number) => `6f1c2a9e-4b7d-4c8e-9a1f-${String(n).padStart(12, '0')}`;

function row(n: number, overrides: Row = {}): Row {
  return {
    room_id: roomNumber(n), motion: `Motion ${n}`, partner_name: 'Sam', side: 'FOR',
    started_at: '2026-12-01T12:00:00Z', ended_at: '2026-12-01T12:08:00Z', end_reason: 'TIMER', report_status: 'UNAVAILABLE', ...overrides,
  };
}

/** Signs in as Linh and serves history pages; `answer` can be replaced while the page is open. */
async function setUp(page: Page, pages: Row[][]) {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.route('**/api/v1/users/me', route => route.fulfill({ status: 200, json: {
    id: linhId, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z', native_language: null, goals: [],
  } }));
  const server = { status: 200, pages, asked: [] as number[] };
  await page.route('**/api/v1/me/debates?*', route => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));
    server.asked.push(number);
    return route.fulfill(server.status === 200
      ? { status: 200, json: { debates: server.pages[number - 1] ?? [], next_page: number < server.pages.length ? number + 1 : null } }
      : { status: server.status, json: {} });
  });
  return server;
}

test('a row says who, which side, when, how long, how it ended and the report status', async ({ page }) => {
  await setUp(page, [[
    row(1, { end_reason: 'CONCEDED', report_status: 'READY' }),
    row(2, { end_reason: 'MANUAL', side: 'AGAINST', partner_name: null, ended_at: '2026-12-01T12:00:20Z', report_status: 'PROCESSING' }),
    row(3, { end_reason: 'DISCONNECT' }),
    row(4),
  ]]);
  await page.goto('/#/profile/history');
  const rows = history(page).getByRole('listitem');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText('Motion 1');
  await expect(rows.nth(0)).toContainText('You argued For, with Sam');
  await expect(rows.nth(0)).toContainText(/Dec 1, 2026|1 Dec 2026/);
  await expect(rows.nth(0)).toContainText('8 minutes');
  await expect(rows.nth(0)).toContainText('Conceded');
  await expect(rows.nth(0)).toContainText('Report ready');
  await expect(rows.nth(1)).toContainText('You argued Against');
  await expect(rows.nth(1)).not.toContainText('with');
  await expect(rows.nth(1)).toContainText('Under a minute');
  await expect(rows.nth(1)).toContainText('Ended early');
  await expect(rows.nth(1)).toContainText('Report in progress');
  await expect(rows.nth(2)).toContainText('Connection lost');
  await expect(rows.nth(3)).toContainText('Time ran out');
  await expect(rows.nth(3)).toContainText('Report not available');
  expect(await history(page).innerText()).not.toMatch(/\b(win|wins|won|winner|lose|loses|lost the|loser|loss|forfeit|defeat|score|streak|rank)\b/i);
});

test('a row whose report can be tried again links to its page', async ({ page }) => {
  await setUp(page, [[row(1, { report_can_retry: true }), row(2, { has_transcript: true }), row(3, { has_transcript: true, report_can_retry: false })]]);
  await page.goto('/#/profile/history');
  const rows = history(page).getByRole('listitem');
  await expect(rows.nth(0).getByRole('link', { name: 'Check report of Motion 1', exact: true })).toHaveAttribute('href', `#/feedback/${roomNumber(1)}`);
  await expect(rows.nth(1).getByRole('link', { name: /report/ })).toHaveCount(0);
  await expect(rows.nth(2).getByRole('link', { name: /report/ })).toHaveCount(0);
});

test('Show more adds the next page once, without repeats, and moves focus to the first new row', async ({ page }) => {
  const first = Array.from({ length: 20 }, (_, index) => row(index + 1));
  // A debate that finished since page 1 was read pushes row 20 onto page 2.
  const server = await setUp(page, [first, [row(20), row(21), row(22)]]);
  await page.goto('/#/profile/history');
  const rows = history(page).getByRole('listitem');
  await expect(rows).toHaveCount(20);
  await history(page).getByRole('button', { name: 'Show more', exact: true }).click();
  await expect(rows).toHaveCount(22);
  await expect(rows.nth(20)).toBeFocused();
  await expect(history(page).getByRole('button', { name: 'Show more', exact: true })).toHaveCount(0);
  expect(server.asked.filter(number => number === 2)).toHaveLength(1);
});

test('a failed Show more keeps the rows and can be pressed again', async ({ page }) => {
  const server = await setUp(page, [[row(1)], [row(2)]]);
  await page.goto('/#/profile/history');
  const more = history(page).getByRole('button', { name: 'Show more', exact: true });
  await expect(more).toBeVisible();
  server.status = 500;
  await more.click();
  await expect(history(page).getByText('More debates could not be loaded.', { exact: true })).toBeVisible();
  await expect(history(page).getByRole('listitem')).toHaveCount(1);
  server.status = 200;
  await more.click();
  await expect(history(page).getByRole('listitem')).toHaveCount(2);
  await expect(history(page).getByText('More debates could not be loaded.', { exact: true })).toHaveCount(0);
});

for (const [path, region] of [['/profile/history', history], ['/home', recent]] as const) {
  test(`${path}: a failed load says so and Try again recovers`, async ({ page }) => {
    const server = await setUp(page, [[row(1)]]);
    server.status = 500;
    await page.goto(`/#${path}`);
    await expect(region(page).getByText('Your debates could not be loaded.', { exact: true })).toBeVisible();
    server.status = 200;
    await region(page).getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(region(page).getByText('Motion 1', { exact: true })).toBeVisible();
  });

  test(`${path}: no debates yet is an invitation, not a bare sentence`, async ({ page }) => {
    await setUp(page, [[]]);
    await page.goto(`/#${path}`);
    const empty = region(page).getByText('No debates yet. Your first one will appear here.', { exact: true });
    await expect(empty).toBeVisible();
    await expect(region(page).locator('.history-empty')).toHaveCSS('border-top-style', 'dashed');
    await expect(region(page).getByRole('link', { name: 'Set up room', exact: true })).toHaveCount(path === '/profile/history' ? 1 : 0);
    await expect(region(page).getByRole('link', { name: 'See all', exact: true })).toHaveCount(0);
  });
}

test('Home shows the latest three, and See all opens Profile at the history', async ({ page }) => {
  await setUp(page, [Array.from({ length: 12 }, (_, index) => row(index + 1))]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/home');
  await expect(recent(page).getByRole('listitem')).toHaveCount(3);
  const text = await recent(page).getByRole('link', { name: 'See all', exact: true }).evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().right;
  });
  const list = (await recent(page).getByRole('list').boundingBox())!;
  expect(Math.abs(text - (list.x + list.width))).toBeLessThanOrEqual(1);
  await recent(page).getByRole('link', { name: 'See all', exact: true }).click();
  await expect(page).toHaveURL(/#\/profile\/history$/);
  const heading = page.getByRole('heading', { level: 1, name: 'Debate history', exact: true });
  await expect(heading).toBeFocused();
  // At the top, not just inside the bottom edge.
  await expect.poll(async () => (await heading.boundingBox())!.y).toBeLessThanOrEqual(120);
  await expect(page.getByRole('link', { name: 'Account', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('a backend without history keeps the old words on Home and on the history page', async ({ page }) => {
  const server = await setUp(page, []);
  server.status = 404;
  await page.goto('/#/home');
  await expect(recent(page).getByText(later, { exact: true })).toBeVisible();
  await page.goto('/#/profile/history');
  await expect(page.getByRole('heading', { level: 1, name: 'Debate history', exact: true })).toBeVisible();
  await expect(page.getByText(later, { exact: true })).toBeVisible();
});

test('Profile and Debate history are two pages of the account menu', async ({ page }) => {
  await setUp(page, [[row(1)]]);
  const menu = page.getByRole('navigation', { name: 'Account settings' });
  await page.goto('/#/profile');
  await expect(page.getByRole('heading', { level: 1, name: 'Your profile', exact: true })).toBeVisible();
  await expect(history(page)).toHaveCount(0);
  await menu.getByRole('link', { name: 'Debate history', exact: true }).click();
  await expect(page).toHaveURL(/#\/profile\/history$/);
  await expect(history(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Your profile', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: 'Debate history', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(menu.getByRole('link', { name: 'Profile', exact: true })).not.toHaveAttribute('aria-current', 'page');
});

test('a long motion and a long name wrap at 320px with enlarged text', async ({ page }) => {
  await setUp(page, [[row(1, { motion: 'Governments should fund ocean research before space travel '.repeat(3), partner_name: 'Nguyenthiminhkhai'.repeat(4) })]]);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of ['/home', '/profile/history']) {
    await page.goto(`/#${path}`);
    await expect((path === '/home' ? recent : history)(page).getByRole('listitem')).toHaveCount(1);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
  }
});
