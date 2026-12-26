import { expect, test, type Page } from '@playwright/test';
import { ratingOf, ratingResultOf, signed, suggestedLevel } from '../src/rooms/rating';
import { linhId, mockHome, mockLookup, mockRoom, mockTopics, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const profile = { id: linhId, email: 'linh@example.com', display_name: 'Linh', cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z', role: 'LEARNER', native_language: null, goals: [] };
const mockProfile = (page: Page, extra: Record<string, unknown> = {}) =>
  page.route('**/api/v1/users/me', route => route.fulfill({ status: 200, json: { ...profile, ...extra } }));

test('only a rating that adds up is read', () => {
  const read = (rating: unknown) => ratingResultOf({ rating });
  expect(read({ status: 'RATED', before: 1000, after: 1012, change: 12 })).toBeDefined();
  expect(read({ status: 'NOT_RATED', reason: 'PRACTICE' })).toBeDefined();
  for (const broken of [undefined, null, 'RATED', { status: 'RATED', before: 1000, after: 1012, change: 8 }, { status: 'RATED', before: 1000 },
    { status: 'NOT_RATED', reason: 'LOST' }, { status: 'NOT_RATED', reason: 'toString' }]) expect(read(broken)).toBeUndefined();
  expect(ratingOf({ rating: '1012' })).toBeUndefined();
  expect([signed(12), signed(-8)]).toEqual(['+12', '−8']);
});

test('only the next level up is ever suggested', () => {
  const read = (cefr_level: 'A2' | 'B1' | 'C1', suggested_level: unknown) => suggestedLevel({ cefr_level, suggested_level });
  expect(read('B1', 'B2')).toBe('B2');
  for (const [now, next] of [['B1', 'A2'], ['B1', 'B1'], ['B1', 'C1'], ['B1', null], ['C1', undefined], ['A2', 'Z9']] as const) expect(read(now, next)).toBeUndefined();
});

async function createWith(page: Page, extra: Record<string, unknown>) {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await mockProfile(page, extra);
  const state: { body?: Record<string, unknown> } = {};
  await page.route('**/api/v1/rooms', route => { state.body = route.request().postDataJSON(); return route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) }); });
  await mockRoom(page, snapshot({ status: 'LOBBY' }));
  const loaded = page.waitForResponse('**/api/v1/users/me');
  await page.goto('/#/rooms/new');
  await loaded;
  return state;
}
const create = (page: Page) => page.getByRole('button', { name: 'Create room', exact: true }).click();

test('a server without ratings gets no choice and no field', async ({ page }) => {
  const state = await createWith(page, {});
  await expect(page.getByRole('radio', { name: '10 min', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Rated', exact: true })).toHaveCount(0);
  await create(page);
  await expect(page).toHaveURL(new RegExp(roomId));
  expect(state.body).not.toHaveProperty('rated');
});

test('a debate is practice unless the creator picks Rated', async ({ page }) => {
  const state = await createWith(page, { rating: 1000 });
  await expect(page.getByRole('radio', { name: 'Practice', exact: true })).toBeChecked();
  await create(page);
  await expect(page).toHaveURL(new RegExp(roomId));
  expect(state.body).toMatchObject({ rated: false });
});

test('Rated is sent, and says what it means', async ({ page }) => {
  const state = await createWith(page, { rating: 1000 });
  await page.getByRole('radio', { name: 'Rated', exact: true }).check();
  await expect(page.getByText('In a rated debate, the AI judges’ scores move your private ratings. No one wins or loses.', { exact: true })).toBeVisible();
  await create(page);
  await expect(page).toHaveURL(new RegExp(roomId));
  expect(state.body).toMatchObject({ rated: true });
});

test('the create page still fits 1440 by 900 and 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createWith(page, { rating: 1000 });
  await expect(page.getByRole('radio', { name: 'Rated', exact: true })).toBeVisible();
  const button = (await page.getByRole('button', { name: 'Create room', exact: true }).boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(900);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

for (const [rated, invite, agree] of [
  [true, 'Rated: the AI judges’ scores move your private ratings.', 'This debate is rated. The AI judges’ scores can move your private rating up or down.'],
  [false, 'Practice: your ratings do not change.', 'This is a practice debate. Your rating does not change.'],
] as const) {
  test(`the partner is told before agreeing: ${rated ? 'rated' : 'practice'}`, async ({ page }) => {
    await signInAs(page, 'Sam');
    await mockHome(page);
    await mockLookup(page, { rated });
    await page.goto('/#/join/K7Q2M9XA');
    await expect(page.getByRole('dialog').getByText(invite, { exact: true })).toBeVisible();
    await mockRoom(page, snapshot({ rated }));
    await page.goto(`/#/rooms/${roomId}`);
    await expect(page.getByText(agree, { exact: true })).toBeVisible();
  });
}

test('without the field, neither the invite nor the agreement mentions ratings', async ({ page }) => {
  await signInAs(page, 'Sam');
  await mockHome(page);
  await mockLookup(page);
  await page.goto('/#/join/K7Q2M9XA');
  await expect(page.getByRole('dialog', { name: 'Linh invited you to debate' })).toBeVisible();
  await expect(page.getByText(/rated|rating|practice debate/i)).toHaveCount(0);
  await mockRoom(page, snapshot());
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByRole('heading', { name: 'Agree to this debate' })).toBeVisible();
  await expect(page.getByText(/rated|rating|practice debate/i)).toHaveCount(0);
});

test('Profile shows the rating beside the level, and nothing without one', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockProfile(page, { rating: 1012 });
  await page.goto('/#/profile');
  await expect(page.getByText('B1 · Rating 1012')).toBeVisible();
  await expect(page.getByText('Only you can see your rating.', { exact: false })).toBeVisible();
  await mockProfile(page);
  await page.reload();
  await expect(page.getByText('Level is self-assessed.')).toBeVisible();
  await expect(page.getByText(/rating/i)).toHaveCount(0);
});

test('a level is suggested, and only the learner changes it', async ({ page }) => {
  await signInAs(page, 'Linh');
  const patches: unknown[] = [];
  let status = 500;
  await page.route('**/api/v1/users/me', route => {
    if (route.request().method() === 'GET') return route.fulfill({ status: 200, json: { ...profile, rating: 1204, suggested_level: 'B2' } });
    patches.push(route.request().postDataJSON());
    return route.fulfill({ status, json: status === 200 ? { ...profile, cefr_level: 'B2', rating: 1204, suggested_level: null } : {} });
  });
  await page.goto('/#/profile');
  const change = page.getByRole('button', { name: 'Change my level to B2', exact: true });
  await expect(change).toBeVisible();
  expect(patches).toEqual([]);
  await change.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(change).toBeEnabled();
  status = 200;
  await change.click();
  await expect(page.getByText('B2 · Rating 1204')).toBeVisible();
  await expect(change).toHaveCount(0);
  expect(patches).toEqual([{ cefr_level: 'B2', native_language: profile.native_language }, { cefr_level: 'B2', native_language: profile.native_language }]);
});

const none = { status: 'UNAVAILABLE' };
async function openReport(page: Page, rating: unknown) {
  await signInAs(page, 'Linh');
  const report = { motion: 'Cities', can_retry: false, summary: none, language: none, argument: none, evidence: none, practice: none, ...(rating ? { rating } : {}) };
  await page.route(`**/api/v1/rooms/${roomId}/feedback`, route => route.fulfill({ status: 200, json: report }));
  await page.route(`**/api/v1/rooms/${roomId}/transcript`, route => route.fulfill({ status: 200, json: { status: 'COMPLETE', motion: 'Cities', started_at: '2026-12-03T10:00:00Z',
    participants: [{ user_id: linhId, display_name: 'Linh', side: 'FOR' }, { user_id: samId, display_name: 'Sam', side: 'AGAINST' }],
    lines: [{ id: 'l1', user_id: linhId, at_ms: 1, source: 'TYPED', text: 'One bus.' }] } }));
  await page.goto(`/#/feedback/${roomId}`);
  await expect(page.getByRole('heading', { name: 'Summary', exact: true })).toBeVisible();
}
const box = (page: Page) => page.getByRole('region', { name: 'Your rating', exact: true });

for (const [change, title, reason] of [
  [12, 'Rating +12', 'The AI judges scored you above what was expected for you in this debate.'],
  [-8, 'Rating −8', 'The AI judges scored you below what was expected for you in this debate.'],
  [0, 'Rating unchanged', 'The AI judges scored you about as expected for you in this debate.'],
] as const) {
  test(`the report says why the rating moved: ${title}`, async ({ page }) => {
    await openReport(page, { status: 'RATED', before: 1000, after: 1000 + change, change });
    await expect(box(page).getByText(title, { exact: true })).toBeVisible();
    await expect(box(page)).toContainText(reason);
    await expect(box(page)).toContainText(`It is now ${1000 + change}.`);
    await expect(box(page).getByText(/\b(win|won|lose|lost|beat)\b/i)).toHaveCount(0);
  });
}

test('a debate that was not rated gives the reason', async ({ page }) => {
  await openReport(page, { status: 'NOT_RATED', reason: 'JUDGES_DISAGREE' });
  await expect(box(page).getByText('Not rated', { exact: true })).toBeVisible();
  await expect(box(page)).toContainText('The AI judges disagreed too much about your score.');
});

test('a rating still being worked out can be checked again', async ({ page }) => {
  await openReport(page, { status: 'PROCESSING' });
  await expect(box(page)).toContainText('Your rating is still being worked out.');
  await expect(page.getByRole('button', { name: 'Check again', exact: true })).toBeVisible();
});

test('a report without a rating, or with one that does not add up, shows none', async ({ page }) => {
  await openReport(page, { status: 'RATED', before: 1000, after: 1012, change: 40 });
  await expect(box(page)).toHaveCount(0);
});
