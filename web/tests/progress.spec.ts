import { expect, test, type Page } from '@playwright/test';
import { linhId, mockTopics, signInAs } from './helpers/rooms';

const room = (n: number) => `6f1c2a9e-4b7d-4c8e-9a1f-${String(n).padStart(12, '0')}`;
const reports = (count: number) => Array.from({ length: count }, (_, index) => ({ room_id: room(index + 1), ended_at: `2026-11-${String(20 + index).padStart(2, '0')}T12:00:00Z` }));
const progress = (page: Page) => page.getByRole('region', { name: 'Your progress', exact: true });

/** Linh, one row of history, and `answer` for GET /me/progress (a status number for an error). */
async function setUp(page: Page, answer: unknown) {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.route('**/api/v1/me/debates?*', route => route.fulfill({ status: 200, json: { next_page: null, debates: [{
    room_id: room(9), motion: 'Motion 9', partner_name: 'Sam', side: 'FOR', started_at: '2026-12-01T12:00:00Z',
    ended_at: '2026-12-01T12:08:00Z', end_reason: 'TIMER', report_status: 'READY' }] } }));
  const server = { answer, calls: 0 };
  await page.route('**/api/v1/me/progress', route => {
    server.calls++;
    return typeof server.answer === 'number' ? route.fulfill({ status: server.answer, json: {} }) : route.fulfill({ status: 200, json: server.answer });
  });
  return server;
}

const four = {
  reports: reports(4),
  metrics: {
    fillers_per_100_words: [9.1, 8, null, 6],
    words_per_minute: [112, 118, 121, 131],
    longest_pause_ms: [2600, 2400, 2500, 2500],
    lexical_diversity: [0.41, 0.44, 0.43, 0.46],
  },
  recurring: [],
};

test('after 3 reports each measure is one plain sentence: up, down or about the same', async ({ page }) => {
  await setUp(page, four);
  await page.goto('/#/profile/history');
  const sentences = progress(page).getByRole('list', { name: 'Speaking, from your oldest to your newest report' }).getByRole('listitem');
  await expect(sentences).toHaveText([
    'Speaking speed: up from 112 to 131 words per minute.',
    'Filler words: down from 9.1 to 6.0 per 100 words.',
    'Longest pause: about the same, 2.6 to 2.5 seconds.',
    'Different words: up from 41% to 46% of all words.',
  ]);
  await expect(progress(page)).toContainText('Across your last 4 debates with a feedback report.');
  await expect(progress(page)).toContainText('They are not a level or a grade.');
  for (const text of await sentences.allInnerTexts()) expect(text).not.toMatch(/\b(better|worse|improv\w*|level|grade|score|rank\w*)\b/i);
  // Above the list of debates.
  const list = (await page.getByRole('region', { name: 'Debate history', exact: true }).getByRole('listitem').first().boundingBox())!;
  expect((await progress(page).boundingBox())!.y).toBeLessThan(list.y);
});

test('a measure with a value in fewer than 3 reports is left out', async ({ page }) => {
  await setUp(page, { ...four, metrics: { ...four.metrics, lexical_diversity: [null, null, 0.5, 0.6], words_per_minute: [null, null, null, null] } });
  await page.goto('/#/profile/history');
  const sentences = progress(page).getByRole('listitem');
  await expect(sentences).toHaveCount(2);
  await expect(progress(page)).not.toContainText('Different words');
  await expect(progress(page)).not.toContainText('Speaking speed');
});

test('with fewer than 3 reports the section says how many there are, and nothing else', async ({ page }) => {
  await setUp(page, { reports: reports(2), metrics: { words_per_minute: [110, 140] }, recurring: [] });
  await page.goto('/#/profile/history');
  await expect(progress(page)).toContainText('Trends appear after 3 debates with a feedback report. You have 2 so far.');
  await expect(progress(page).getByRole('listitem')).toHaveCount(0);
});

test('a pattern that came back links to each report it is in; one naming an unknown report is left out', async ({ page }) => {
  await setUp(page, { ...four, recurring: [
    { kind: 'EVIDENCE', label: 'You make a claim and give nothing to back it up.', room_ids: [room(1), room(3), room(4)] },
    { kind: 'GRAMMAR', label: 'Not shown: one report is not in the list.', room_ids: [room(2), room(8)] },
    { kind: 'CLARITY', label: 'Not shown: only once.', room_ids: [room(2)] },
  ] });
  await page.goto('/#/profile/history');
  const again = progress(page).getByRole('list', { name: 'Comes up again' }).getByRole('listitem');
  await expect(again).toHaveCount(1);
  await expect(again).toContainText('You make a claim and give nothing to back it up.');
  await expect(again).toContainText('In 3 of your last 4 debates');
  const links = again.getByRole('link');
  await expect(links).toHaveCount(3);
  await expect(links.first()).toHaveAttribute('href', `#/feedback/${room(1)}`);
  await expect(links.first()).toHaveAccessibleName(/^Report from (Nov 20, 2026|20 Nov 2026)$/);
  await expect(progress(page)).not.toContainText('Not shown');
});

test('a backend without progress shows no section; a failure says so and Try again recovers', async ({ page }) => {
  const server = await setUp(page, 404);
  await page.goto('/#/profile/history');
  await expect(page.getByRole('region', { name: 'Debate history', exact: true }).getByRole('listitem')).toHaveCount(1);
  await expect.poll(() => server.calls).toBeGreaterThan(0);
  await expect(progress(page)).toHaveCount(0);

  server.answer = 500;
  await page.reload();
  await expect(progress(page).getByText('Your progress could not be loaded.', { exact: true })).toBeVisible();
  server.answer = four;
  await progress(page).getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(progress(page).getByRole('listitem')).toHaveCount(4);
});

test('an answer the page does not understand is a failure, not a broken page', async ({ page }) => {
  // One value too few for four reports.
  await setUp(page, { ...four, metrics: { words_per_minute: [112, 118, 121] } });
  await page.goto('/#/profile/history');
  await expect(progress(page).getByText('Your progress could not be loaded.', { exact: true })).toBeVisible();
});

test('the section reflows at 320px with enlarged text', async ({ page }) => {
  await setUp(page, { ...four, recurring: [{ kind: 'EVIDENCE', label: 'You make a claim and give nothing to back it up.', room_ids: [room(1), room(2), room(3), room(4)] }] });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/#/profile/history');
  await expect(progress(page).getByRole('listitem')).toHaveCount(5);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
