import { expect, test, type Page } from '@playwright/test';
import { linhId, signInAs } from './helpers/rooms';

const reportId = '7d0f4a52-9f0e-4c1b-8a53-3f1c2b4d5e6f';
const row = {
  id: reportId, created_at: '2026-12-03T10:00:00Z', reason: 'HARASSMENT', motion: 'Cities should ban private cars from the centre',
  room_live: true, reported_name: 'Sam', reporter_name: 'Mai',
};
const report = { ...row, note: 'Sam keeps shouting names.', own_debate: false, context: [{ name: 'Sam', text: 'You are an idiot.' }, { name: 'Mai', text: 'Please stop.' }] };
const card = (page: Page) => page.getByRole('region', { name: 'Report about Sam', exact: true });
const open = (page: Page) => page.getByRole('button', { name: /Report about Sam/ }).click();

async function setUp(page: Page, overrides: Record<string, unknown> = {}, role: 'ADMIN' | 'LEARNER' = 'ADMIN') {
  await signInAs(page, 'Linh');
  const user = { id: linhId, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z', role };
  await page.route('**/api/v1/auth/refresh', route => route.fulfill({ status: 200, json: { access_token: 'token', token_type: 'bearer', expires_in: 900, user } }));
  const server = { rows: [row] as unknown[], listStatus: 200, resolveStatus: 200, opened: 0, listed: 0, resolved: [] as unknown[] };
  await page.route('**/api/v1/admin/reports', route => {
    server.listed += 1;
    return route.fulfill({ status: server.listStatus, json: { reports: server.rows } });
  });
  await page.route(`**/api/v1/admin/reports/${reportId}`, route => { server.opened += 1; return route.fulfill({ status: 200, json: { ...report, ...overrides } }); });
  await page.route(`**/api/v1/admin/reports/${reportId}/resolve`, route => {
    server.resolved.push(route.request().postDataJSON());
    if (server.resolveStatus === 200) server.rows = [];
    return route.fulfill({ status: server.resolveStatus, json: server.resolveStatus === 200 ? { status: 'resolved' } : {} });
  });
  return server;
}

test('the queue shows no note or transcript until a report is opened', async ({ page }) => {
  const server = await setUp(page);
  await page.goto('/#/admin/reports');
  const item = page.getByRole('listitem').filter({ hasText: 'Report about Sam' });
  await expect(item).toContainText('Insults or harassment');
  await expect(item).toContainText('Live now');
  expect(server.opened).toBe(0);
  await open(page);
  await expect(card(page).getByRole('heading', { name: 'Report about Sam', exact: true })).toBeFocused();
  await expect(card(page)).toContainText('Sent by Mai');
  await expect(card(page)).toContainText('Sam keeps shouting names.');
  await expect(card(page)).toContainText('You are an idiot.');
  expect(server.opened).toBe(1);
  expect(await page.locator('main').innerText()).not.toContain('@');
  await card(page).getByRole('button', { name: 'Back to reports', exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(item).toBeVisible();
});

test('dismissing needs an outcome and a reason, and takes the report off the list', async ({ page }) => {
  const server = await setUp(page);
  await page.goto('/#/admin/reports');
  await open(page);
  await card(page).getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(card(page).getByText('Choose an outcome.', { exact: true })).toBeVisible();
  await expect(card(page).getByText('Give a reason of up to 500 characters.', { exact: true })).toBeVisible();
  await expect(card(page).getByLabel('Outcome', { exact: true })).toBeFocused();
  await card(page).getByLabel('Outcome', { exact: true }).selectOption({ label: 'Dismiss the report' });
  await card(page).getByLabel('Reason for this decision', { exact: true }).fill(' Normal debate. ');
  await card(page).getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(page.getByText('Report dismissed.', { exact: true })).toBeVisible();
  await expect(page.getByText('No reports are waiting.', { exact: true })).toBeVisible();
  expect(server.resolved).toEqual([{ action: 'DISMISS', reason: 'Normal debate.' }]);
});

for (const [label, action, question, saved] of [
  ['End the debate', 'END_DEBATE', 'End this debate for both people? They read only that a moderator ended it.', 'Debate ended.'],
  ['Suspend Sam', 'SUSPEND', 'Suspend Sam? They are signed out on every device and cannot sign in until reactivated. The debate ends if it is still on.', 'Account suspended.'],
] as const) {
  test(`${label} asks again before it acts`, async ({ page }) => {
    const server = await setUp(page);
    await page.goto('/#/admin/reports');
    await open(page);
    await card(page).getByLabel('Outcome', { exact: true }).selectOption({ label });
    await card(page).getByLabel('Reason for this decision', { exact: true }).fill('Repeated insults');
    await card(page).getByRole('button', { name: 'Save decision', exact: true }).dblclick();
    await expect(card(page).getByText(question, { exact: true })).toBeVisible();
    expect(server.resolved).toEqual([]);
    // Changing the outcome takes the question back.
    await card(page).getByLabel('Outcome', { exact: true }).selectOption({ label: 'Dismiss the report' });
    await expect(card(page).getByText(question, { exact: true })).toHaveCount(0);
    await card(page).getByLabel('Outcome', { exact: true }).selectOption({ label });
    await card(page).getByRole('button', { name: 'Save decision', exact: true }).click();
    await card(page).getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.getByText(saved, { exact: true })).toBeVisible();
    expect(server.resolved).toEqual([{ action, reason: 'Repeated insults' }]);
  });
}

test('a finished debate cannot be ended again, and a debate without a transcript says so', async ({ page }) => {
  await setUp(page, { room_live: false, context: [], note: '' });
  await page.goto('/#/admin/reports');
  await open(page);
  await expect(card(page).getByLabel('Outcome', { exact: true }).locator('option')).toHaveText(['Choose…', 'Dismiss the report', 'Suspend Sam']);
  await expect(card(page)).toContainText('There is no transcript to show. Audio is never saved.');
  await expect(card(page)).toContainText('No note was added.');
});

test('an admin who took part cannot decide', async ({ page }) => {
  await setUp(page, { own_debate: true });
  await page.goto('/#/admin/reports');
  await open(page);
  await expect(card(page)).toContainText('You took part in this debate. Another administrator must decide.');
  await expect(card(page).getByLabel('Outcome', { exact: true })).toHaveCount(0);
});

test('a conflict says so and keeps the reason', async ({ page }) => {
  const server = await setUp(page);
  server.resolveStatus = 409;
  await page.goto('/#/admin/reports');
  await open(page);
  await card(page).getByLabel('Outcome', { exact: true }).selectOption({ label: 'Dismiss the report' });
  await card(page).getByLabel('Reason for this decision', { exact: true }).fill('Normal debate.');
  await card(page).getByRole('button', { name: 'Save decision', exact: true }).click();
  await expect(card(page).getByRole('alert')).toHaveText('This report or its debate changed while you were reading. Go back to the list and open it again.');
  await expect(card(page).getByLabel('Reason for this decision', { exact: true })).toHaveValue('Normal debate.');
});

test('a server without reports says so; a failed load can be tried again', async ({ page }) => {
  const server = await setUp(page);
  server.listStatus = 404;
  await page.goto('/#/admin/reports');
  await expect(page.getByRole('alert')).toContainText('Reports are not available on this server yet.');
  server.listStatus = 200;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('button', { name: /Report about Sam/ })).toBeVisible();
});

test('learners cannot see the queue and nothing is requested', async ({ page }) => {
  const server = await setUp(page, {}, 'LEARNER');
  await page.goto('/#/admin/reports');
  await expect(page.getByText('Only administrators can review reports.', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Account settings' }).getByRole('link', { name: 'Reports', exact: true })).toHaveCount(0);
  expect(server.listed).toBe(0);
});

test('the queue and a long report reflow at 320px with enlarged text', async ({ page }) => {
  await setUp(page, { note: 'x'.repeat(500), context: [{ name: 'Nguyenthiminhkhai'.repeat(4), text: 'y'.repeat(500) }] });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/#/admin/reports');
  await expect(page.getByRole('button', { name: /Report about Sam/ })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await open(page);
  await expect(card(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
