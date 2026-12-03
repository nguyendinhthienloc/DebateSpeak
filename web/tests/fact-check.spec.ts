import { expect, test, type Page } from '@playwright/test';
import { linhId, mockRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const claims = [
  {
    seq: 1, speaker_id: linhId, speaker_name: 'Linh',
    quote: 'Cars cause 40 percent of city air pollution.',
    claim: 'Cars cause 40 percent of urban air pollution.',
    verdict: 'PARTIALLY_SUPPORTED', confidence: 'MEDIUM',
    explanation: 'Sources link traffic to a large share of urban pollution, but the share varies by city.',
    sources: [{ title: 'Air quality in Europe', url: 'https://www.eea.europa.eu/air-quality' }],
  },
  {
    seq: 2, speaker_id: samId, speaker_name: 'Sam',
    quote: 'Everyone hates traffic jams.', claim: 'Everyone hates traffic jams.',
    verdict: 'NOT_VERIFIABLE', confidence: 'MEDIUM',
    explanation: 'This is an opinion, a prediction or too vague to check against sources.', sources: [],
  },
];

function result(overrides: Record<string, unknown> = {}) {
  return { room_id: roomId, mode: 'LIVE', checked_at: '2026-12-04T10:12:00Z', claims, ...overrides };
}

/** Serves `POST /rooms/{id}/fact-check` with whatever `respond` returns at the time of the call. */
async function mockFactCheck(page: Page, respond: () => { status: number; json: unknown }) {
  const calls: string[] = [];
  await page.route(`**/api/v1/rooms/${roomId}/fact-check`, route => {
    calls.push(route.request().method());
    return route.fulfill(respond());
  });
  return calls;
}

async function openWrapUp(page: Page) {
  await signInAs(page, 'Linh');
  await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'TIMER' }));
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible();
}

test('the wrap-up shows each checked claim with verdict, quote and sources', async ({ page }) => {
  const calls = await mockFactCheck(page, () => ({ status: 200, json: result() }));
  await openWrapUp(page);
  const panel = page.getByTestId('fact-check');
  await expect(panel.getByRole('heading', { name: 'Fact check' })).toBeVisible();
  await expect(panel.getByText('Partially supported', { exact: true })).toBeVisible();
  await expect(panel.getByText('“Cars cause 40 percent of city air pollution.”')).toBeVisible();
  await expect(panel.getByText('Checked as: Cars cause 40 percent of urban air pollution.')).toBeVisible();
  await expect(panel.getByText('Not verifiable', { exact: true })).toBeVisible();
  await expect(panel.getByText('Sam said')).toBeVisible();
  const link = panel.getByRole('link', { name: 'Air quality in Europe' });
  await expect(link).toHaveAttribute('href', 'https://www.eea.europa.eu/air-quality');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(panel.getByText('Verdicts reflect only the sources found, not absolute truth.')).toBeVisible();
  await expect(panel.getByText(/Demo mode/)).toHaveCount(0);
  expect(calls.every(method => method === 'POST')).toBe(true);
});

test('demo results say they are not a real check', async ({ page }) => {
  await mockFactCheck(page, () => ({ status: 200, json: result({ mode: 'DEMO' }) }));
  await openWrapUp(page);
  await expect(page.getByText('Demo mode: these results come from an offline fake, not a real search. Do not rely on them.')).toBeVisible();
});

test('a debate without checkable claims says so', async ({ page }) => {
  await mockFactCheck(page, () => ({ status: 200, json: result({ claims: [] }) }));
  await openWrapUp(page);
  await expect(page.getByText('No checkable factual claims were found in this debate.')).toBeVisible();
});

test('an unavailable check can be tried again', async ({ page }) => {
  let available = false;
  await mockFactCheck(page, () => available
    ? { status: 200, json: result() }
    : { status: 503, json: { code: 'fact_check_unavailable' } });
  await openWrapUp(page);
  await expect(page.getByText('Fact-checking is unavailable right now.')).toBeVisible();
  available = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Partially supported', { exact: true })).toBeVisible();
});

test('a malformed answer is treated as unavailable', async ({ page }) => {
  await mockFactCheck(page, () => ({ status: 200, json: { claims: [{ quote: 'x', verdict: 'TRUE' }] } }));
  await openWrapUp(page);
  await expect(page.getByText('Fact-checking is unavailable right now.')).toBeVisible();
});
