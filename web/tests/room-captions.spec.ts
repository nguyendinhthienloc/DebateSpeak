import { expect, test, type Page } from '@playwright/test';
import { installFakeLiveKit } from './helpers/fakeLiveKit';
import { linhId, openLiveRoom, samId } from './helpers/rooms';

const on = { captions: 'ON' };
const lines = (page: Page) => page.getByTestId('spotlight-caption');
const caption = (page: Page, userId: string, segment: number, text: string, final = false) =>
  page.evaluate(event => window.__audio.emit(event), { type: 'caption', userId, segment, text, final });
const speak = (page: Page, ids: string[]) => page.evaluate(list => window.__audio.emit({ type: 'speakers', ids: list }), ids);

async function turnOn(page: Page) {
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Show captions' }).check();
  await page.keyboard.press('Escape');
}

test('captions are off until asked for, then follow the speaker', async ({ page }) => {
  await openLiveRoom(page, { fields: on });
  await speak(page, [samId]);
  await caption(page, samId, 1, 'Cars are');
  await expect(page.getByTestId('spotlight-name')).toHaveText('Sam');
  await expect(lines(page)).toHaveCount(0);
  await turnOn(page);
  await expect(lines(page)).toHaveText('Cars are');
  await expect(lines(page)).toHaveAttribute('data-final', 'false');
  await caption(page, samId, 1, 'Cars are noisy.', true);
  await expect(lines(page)).toHaveText('Cars are noisy.');
  await expect(lines(page)).toHaveAttribute('data-final', 'true');
  // A screen reader must not read captions over the debate.
  expect(await lines(page).evaluate(node => Boolean(node.closest('[aria-live], [role="status"], [role="alert"], [role="log"]')))).toBe(false);
});

test('a repeated final, a late partial and an older segment change nothing', async ({ page }) => {
  await openLiveRoom(page, { fields: on });
  await turnOn(page);
  await speak(page, [samId]);
  await caption(page, samId, 2, 'Buses are better.', true);
  await caption(page, samId, 2, 'Buses are bet');
  await caption(page, samId, 2, 'Buses are better.', true);
  await caption(page, samId, 1, 'An old line', true);
  await expect(lines(page)).toHaveText(['Buses are better.']);
});

test('two people speaking each keep their own words', async ({ page }) => {
  await openLiveRoom(page, { fields: on });
  await turnOn(page);
  await speak(page, [linhId, samId]);
  await caption(page, linhId, 1, 'No, wait');
  await caption(page, samId, 1, 'Let me finish');
  const person = (name: string) => page.locator('.spot-person').filter({ hasText: name });
  await expect(person('Linh').getByTestId('spotlight-caption')).toHaveText('No, wait');
  await expect(person('Sam').getByTestId('spotlight-caption')).toHaveText('Let me finish');
});

test('an old caption goes away by itself', async ({ page }) => {
  await openLiveRoom(page, { fields: on });
  await turnOn(page);
  await speak(page, [samId]);
  await caption(page, samId, 1, 'Cars are noisy.', true);
  await expect(lines(page)).toBeVisible();
  await expect(lines(page)).toHaveCount(0, { timeout: 10_000 });
});

test('a server without speech-to-text offers no captions', async ({ page }) => {
  await openLiveRoom(page);
  await expect(page.getByText('Live · Audio not saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Audio settings' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Show captions' })).toHaveCount(0);
});

test('when transcription stops the stage says so and the debate goes on', async ({ page }) => {
  const room = await openLiveRoom(page, { fields: on });
  await expect(page.getByText('Live · Transcribing · Audio not saved', { exact: true })).toBeVisible();
  room.patch({ captions: 'UNAVAILABLE' });
  await expect(page.getByText('Transcription stopped. The debate goes on.', { exact: true })).toBeVisible({ timeout: 7000 });
  await expect(page.getByText('Live · Not transcribing · Audio not saved', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__audio.disconnects)).toBe(0);
});

test('on LiveKit, captions count only from the server, never from the other debater', async ({ page }) => {
  await installFakeLiveKit(page);
  await openLiveRoom(page, { liveKit: true, fields: on });
  await expect.poll(() => page.evaluate(() => window.__lk.connected)).toBe(1);
  await turnOn(page);
  const send = (text: string, sender?: object) => page.evaluate(([words, from, sam]) => {
    const room = window.__lk.rooms[0];
    room.emit('ActiveSpeakersChanged', [{ identity: sam }]);
    const payload = new TextEncoder().encode(JSON.stringify({ user_id: sam, segment: 1, text: words, final: true }));
    room.emit('DataReceived', payload, from ?? undefined, 0, 'caption');
  }, [text, sender ?? null, samId] as const);
  await send('Words Sam never said', { identity: samId });
  await expect(page.getByTestId('spotlight-name')).toHaveText('Sam');
  expect(await lines(page).count()).toBe(0);
  await send('Cars are noisy.');
  await expect(lines(page)).toHaveText('Cars are noisy.');
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`at ${width} × ${height} a long caption keeps its newest words and the stage does not scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openLiveRoom(page, { fields: on });
    await turnOn(page);
    await speak(page, [samId]);
    const before = await page.evaluate(() => document.documentElement.scrollHeight);
    await caption(page, samId, 1, `${'Cars are noisy and they fill the streets. '.repeat(12)}LAST`);
    await expect(lines(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(Math.max(before, height));
    const visible = await lines(page).evaluate(node => {
      const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      let last: Node | null = null;
      while (text.nextNode()) last = text.currentNode;
      const range = document.createRange();
      range.setStart(last!, last!.textContent!.length - 4);
      range.setEnd(last!, last!.textContent!.length);
      const word = range.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return word.bottom <= box.bottom + 1 && word.top >= box.top - 1;
    });
    expect(visible).toBe(true);
  });
}
