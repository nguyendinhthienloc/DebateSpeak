import { expect, test, type Page } from '@playwright/test';
import { linhId, signInAs } from './helpers/rooms';

const cars = { id: 'topic-2', motion: 'Cities should ban private cars from the centre', category: 'Environment', cefr_level: 'B1', vocabulary: ['congestion'], is_active: true, version: 3 };
const old = { id: 'topic-9', motion: 'Fax machines should come back', category: 'Technology', cefr_level: 'A2', vocabulary: [], is_active: false, version: 1 };
const item = (page: Page, text: string) => page.getByRole('listitem').filter({ hasText: text });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function setUp(page: Page, role: 'ADMIN' | 'LEARNER' = 'ADMIN') {
  await signInAs(page, 'Linh');
  const user = { id: linhId, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z', role };
  await page.route('**/api/v1/auth/refresh', route => route.fulfill({ status: 200, json: { access_token: 'token', token_type: 'bearer', expires_in: 900, user } }));
  const server = { topics: [old, cars] as (typeof cars | typeof old)[], listStatus: 200, saveStatus: 200, listed: 0, saved: [] as unknown[] };
  await page.route('**/api/v1/admin/topics', route => { server.listed += 1; return route.fulfill({ status: server.listStatus, json: { topics: server.topics } }); });
  const save = (id: string | undefined, body: Record<string, unknown>) => {
    server.saved.push(id ? [id, body] : body);
    if (server.saveStatus !== 200) return { status: server.saveStatus, json: {} };
    const next = { ...(server.topics.find(topic => topic.id === id) ?? { ...cars, id: 'topic-10', version: 0 }), ...body } as typeof cars;
    next.version += 1;
    server.topics = [...server.topics.filter(topic => topic.id !== id), next];
    return { status: id ? 200 : 201, json: next };
  };
  await page.route('**/api/v1/topics', route => route.fulfill(save(undefined, route.request().postDataJSON())));
  await page.route('**/api/v1/topics/*', route => route.fulfill(save(route.request().url().split('/').pop(), route.request().postDataJSON())));
  await page.goto('/#/admin/topics');
  return server;
}

test('motions on offer come first, retired ones are marked', async ({ page }) => {
  await setUp(page);
  await expect(page.getByRole('listitem').locator('.label')).toHaveText([/^Cities should ban/, /^Fax machines.*Retired$/]);
});

test('adding checks the fields, then saves what was typed', async ({ page }) => {
  const server = await setUp(page);
  await button(page, 'Add a motion').click();
  await expect(page.getByRole('heading', { name: 'Add a motion', exact: true })).toBeFocused();
  await button(page, 'Save motion').click();
  await expect(page.getByText('Write a motion of up to 200 characters.', { exact: true })).toBeVisible();
  await expect(page.getByText('Give a category of up to 80 characters.', { exact: true })).toBeVisible();
  await expect(page.getByText('Choose A2, B1, B2 or C1.', { exact: true })).toBeVisible();
  await expect(field(page, 'Motion')).toBeFocused();
  expect(server.saved).toEqual([]);
  await field(page, 'Motion').fill('  Zoos should close ');
  await field(page, 'Category').fill('Society');
  await page.getByRole('radio', { name: 'A2', exact: true }).check({ force: true });
  await field(page, 'Useful words (optional)').fill('captivity\n\n  wildlife \n');
  await button(page, 'Save motion').click();
  await expect(page.getByText('Motion added.', { exact: true })).toBeVisible();
  await expect(item(page, 'Zoos should close')).toBeVisible();
  expect(server.saved).toEqual([{ motion: 'Zoos should close', category: 'Society', cefr_level: 'A2', vocabulary: ['captivity', 'wildlife'] }]);
});

test('too many or too long useful words are refused', async ({ page }) => {
  const server = await setUp(page);
  await item(page, 'Cities should ban').getByRole('button', { name: /^Edit/ }).click();
  await field(page, 'Useful words (optional)').fill(Array.from({ length: 11 }, (_, index) => `word ${index}`).join('\n'));
  await button(page, 'Save motion').click();
  await expect(page.getByText('Use up to 10 lines of up to 60 characters.', { exact: true })).toBeVisible();
  await field(page, 'Useful words (optional)').fill('x'.repeat(61));
  await button(page, 'Save motion').click();
  await expect(page.getByText('Use up to 10 lines of up to 60 characters.', { exact: true })).toBeVisible();
  expect(server.saved).toEqual([]);
});

test('an edit starts from the saved values and sends the version that was read', async ({ page }) => {
  const server = await setUp(page);
  await item(page, 'Cities should ban').getByRole('button', { name: /^Edit/ }).click();
  await expect(field(page, 'Useful words (optional)')).toHaveValue('congestion');
  await expect(page.getByRole('radio', { name: 'B1', exact: true })).toBeChecked();
  await field(page, 'Category').fill('Transport');
  await button(page, 'Save motion').click();
  await expect(page.getByText('Motion saved.', { exact: true })).toBeVisible();
  expect(server.saved).toEqual([['topic-2', { motion: cars.motion, category: 'Transport', cefr_level: 'B1', vocabulary: ['congestion'], version: 3 }]]);
});

test('an edit that lost the race keeps the draft', async ({ page }) => {
  const server = await setUp(page);
  server.saveStatus = 409;
  await item(page, 'Cities should ban').getByRole('button', { name: /^Edit/ }).click();
  await field(page, 'Motion').fill('Cities should ban cars');
  await button(page, 'Save motion').click();
  await expect(page.getByRole('alert')).toHaveText('Someone else changed this motion first. Copy your changes, go back to the list and open it again.');
  await expect(field(page, 'Motion')).toHaveValue('Cities should ban cars');
});

test('retiring asks again; bringing back does not', async ({ page }) => {
  const server = await setUp(page);
  const row = item(page, 'Cities should ban');
  await row.getByRole('button', { name: /^Retire/ }).dblclick();
  await expect(row.getByText('Retire this motion? Nobody can start a new room with it. Finished debates keep it.', { exact: true })).toBeVisible();
  expect(server.saved).toEqual([]);
  await row.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(row.getByText(/Retire this motion/)).toHaveCount(0);
  await row.getByRole('button', { name: /^Retire/ }).click();
  await row.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Motion retired.', { exact: true })).toBeVisible();
  await expect(row).toContainText('Retired');
  await item(page, 'Fax machines').getByRole('button', { name: /^Bring back/ }).click();
  await expect(page.getByText('Motion is on offer again.', { exact: true })).toBeVisible();
  expect(server.saved).toEqual([['topic-2', { is_active: false, version: 3 }], ['topic-9', { is_active: true, version: 1 }]]);
});

test('a server without this says so; learners never ask', async ({ page }) => {
  const server = await setUp(page);
  server.listStatus = 404;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Motions cannot be managed on this server yet.');
});

test('learners cannot see the list and nothing is requested', async ({ page }) => {
  const server = await setUp(page, 'LEARNER');
  await expect(page.getByText('Only administrators can manage motions.', { exact: true })).toBeVisible();
  expect(server.listed).toBe(0);
});

test('a long motion reflows at 320px with enlarged text', async ({ page }) => {
  const server = await setUp(page);
  server.topics = [{ ...cars, motion: 'x'.repeat(200), category: 'y'.repeat(80) }];
  await page.setViewportSize({ width: 320, height: 800 });
  await page.reload();
  await expect(page.getByRole('button', { name: /^Edit/ })).toBeVisible();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: /^Edit/ }).click();
  await expect(field(page, 'Motion')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('on a phone the four levels share one row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setUp(page);
  await page.getByRole('button', { name: 'Add a motion', exact: true }).click();
  await expect(field(page, 'Motion')).toBeVisible();
  const tops = await page.locator('.choice').evaluateAll(choices => choices.map(choice => Math.round(choice.getBoundingClientRect().top)));
  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
});
