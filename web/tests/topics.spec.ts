import { expect, test, type Page } from '@playwright/test';
import { mockRoom, mockTopics, roomId, signInAs, snapshot, topics } from './helpers/rooms';

const cards = (page: Page) => page.locator('.topics-grid li');
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search motions', exact: true });
const level = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

async function open(page: Page, path = '/topics') {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto(`/#${path}`);
}

test('Home leads to every motion', async ({ page }) => {
  await open(page, '/home');
  await page.getByRole('link', { name: 'Browse all motions', exact: true }).click();
  await expect(heading(page)).toHaveText('Motions');
  await expect(cards(page)).toHaveCount(topics.length);
  await expect(page.locator('main').getByRole('status')).toHaveText('6 motions');
});

test('level, category and words narrow the list together', async ({ page }) => {
  await open(page);
  await level(page, 'B1');
  await expect(cards(page)).toHaveCount(3);
  await page.getByLabel('Category', { exact: true }).selectOption('Education');
  await expect(cards(page)).toHaveText([/Homework should be optional/]);
  await expect(page.locator('main').getByRole('status')).toHaveText('1 motion');
  await level(page, 'All');
  await page.getByLabel('Category', { exact: true }).selectOption({ label: 'All categories' });
  await search(page).fill('  ONLINE friend ');
  await expect(cards(page)).toHaveText([/Online friendships/]);
});

test('a motion at the learner\'s own level says so, and nothing is called certified', async ({ page }) => {
  await open(page);
  await expect(cards(page).filter({ hasText: 'B1 · Your level' })).toHaveCount(3);
  await expect(cards(page).filter({ hasText: 'Your level' })).toHaveCount(3);
  expect(await page.locator('main').innerText()).not.toMatch(/certified|recommended/i);
});

test('no match keeps the words until Clear filters', async ({ page }) => {
  await open(page);
  await search(page).fill('zebra');
  await level(page, 'C1');
  await expect(page.getByText('No motions match.', { exact: true })).toBeVisible();
  await expect(search(page)).toHaveValue('zebra');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(search(page)).toHaveValue('');
  await expect(search(page)).toBeFocused();
  await expect(cards(page)).toHaveCount(topics.length);
});

test('the choices made before browsing survive it, until a room is created', async ({ page }) => {
  await open(page, '/rooms/new');
  let body: unknown;
  await page.route('**/api/v1/rooms', route => { body = route.request().postDataJSON(); return route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) }); });
  await mockRoom(page, snapshot({ status: 'LOBBY' }));
  await page.getByRole('radio', { name: '15 min', exact: true }).check({ force: true });
  await page.getByRole('radio', { name: 'Against', exact: true }).check({ force: true });
  await page.getByRole('link', { name: 'Browse all motions', exact: true }).click();
  await page.getByRole('button', { name: /Video games should count/ }).click();
  await expect(heading(page)).toHaveText('Video games should count as a sport');
  await expect(page.getByRole('radio', { name: '15 min', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Against', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  expect(body).toEqual({ topic_id: 'topic-5', format: 'FREE_FLOW', duration_minutes: 15, side: 'AGAINST' });
  await page.goto('/#/rooms/new');
  await expect(page.getByRole('radio', { name: '10 min', exact: true })).toBeChecked();
});

test('a retired motion is refused, and no other one is picked for the learner', async ({ page }) => {
  await open(page, '/rooms/new');
  await page.getByRole('radio', { name: /Homework should be optional/ }).check({ force: true });
  await page.getByRole('radio', { name: '20 min', exact: true }).check({ force: true });
  let created = 0;
  await page.route('**/api/v1/rooms', route => { created += 1; return route.fulfill({ status: 422, json: { code: 'validation_error' } }); });
  await page.route('**/api/v1/topics', route => route.fulfill({ status: 200, json: { topics: topics.filter(topic => topic.id !== 'topic-3') } }));
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('That motion is no longer available. Choose another one.');
  await expect(heading(page)).toHaveText('Choose a motion');
  await expect(page.getByRole('radio', { name: '20 min', exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  expect(created).toBe(1);
  await page.getByRole('radio', { name: /Cities should ban/ }).check({ force: true });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(heading(page)).toHaveText('Cities should ban private cars from the centre');
});

test('useful words show under the chosen motion, and only when there are some', async ({ page }) => {
  await signInAs(page, 'Linh');
  await page.route('**/api/v1/topics', route => route.fulfill({ status: 200, json: { topics: [{ ...topics[0], vocabulary: ['peer pressure', 'screen time'] }, topics[1]] } }));
  await page.goto('/#/rooms/new');
  await expect(page.getByText('Useful words: peer pressure, screen time', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: /Cities should ban/ }).check({ force: true });
  await expect(page.getByText(/Useful words/)).toHaveCount(0);
});

test('a failed load can be tried again', async ({ page }) => {
  await signInAs(page, 'Linh');
  await page.route('**/api/v1/topics', route => route.fulfill({ status: 500, json: {} }));
  await page.goto('/#/topics');
  await expect(page.getByRole('alert')).toContainText('The motions could not be loaded.');
  await mockTopics(page);
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(cards(page)).toHaveCount(topics.length);
});

for (const [width, scale] of [[320, '200%'], [390, '100%']] as const) {
  test(`motions reflow at ${width}px with ${scale} text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    await expect(cards(page)).toHaveCount(topics.length);
    await page.evaluate(size => { document.documentElement.style.fontSize = size; }, scale);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
