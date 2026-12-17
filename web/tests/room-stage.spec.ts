import { expect, test } from '@playwright/test';
import { openLiveRoom } from './helpers/rooms';

test('a typed debate never talks about audio, even when the audio link drops', async ({ page }) => {
  await openLiveRoom(page, { myInput: 'TYPE', partnerInput: 'TYPE' });
  await page.evaluate(() => window.__audio.emit({ type: 'dropped' }));
  await expect(page.getByText('Typed debate · no audio', { exact: true })).toBeVisible();
  await expect(page.getByText(/Audio is not connected|Connecting audio|Connected/)).toHaveCount(0);
});

test('a dropped voice debate shows one audio state, not two', async ({ page }) => {
  await openLiveRoom(page);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__audio.emit({ type: 'dropped' }));
  await expect(page.getByRole('alert')).toContainText('Audio is not connected');
  await expect(page.getByText('Audio not connected', { exact: true })).toBeVisible();
  await expect(page.getByText(/^(Connected|Connecting audio…)$/)).toHaveCount(0);
});

test('End debate is an outline, so the exit is not the loudest control', async ({ page }) => {
  await openLiveRoom(page);
  const end = page.getByRole('button', { name: 'End debate', exact: true });
  await expect(end).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await end.click();
  // The confirm step reuses the dock's button elements, so its fill fades in over the colour transition.
  await expect(page.getByRole('button', { name: 'End for both of you', exact: true })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('stage notes keep a 3:1 edge on Ink', async ({ page }) => {
  await openLiveRoom(page);
  await page.evaluate(() => window.__audio.emit({ type: 'dropped' }));
  await expect(page.getByRole('alert')).toHaveCSS('border-top-color', 'rgba(255, 255, 255, 0.4)');
});

test('the empty spotlight has stage weight before anyone speaks', async ({ page }) => {
  await openLiveRoom(page);
  const open = page.getByText('The floor is open', { exact: true });
  await expect(open).toBeVisible();
  const size = await open.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  expect(size).toBeGreaterThanOrEqual(36);
});

for (const [width, height] of [[390, 844], [360, 640]]) {
  test(`at ${width} × ${height} the stage fits one screen and the dock is one row`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openLiveRoom(page);
    const tops = await page.locator('.dock-actions .action').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
  });

  test(`at ${width} × ${height} the type sheet opens over the stage without a page scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openLiveRoom(page, { myInput: 'TYPE' });
    await expect(page.getByRole('textbox', { name: 'Type your turn' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
    await expect(page.getByTestId('clock-digits')).toBeInViewport();
    await expect(page.locator('.stage-motion')).toBeInViewport();
  });
}

test('at 320px the dock buttons break between words, never inside one', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openLiveRoom(page);
  for (const label of ['Type', 'Mute']) {
    const lines = await page.getByRole('button', { name: label, exact: true }).evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element.firstChild!);
      return range.getClientRects().length;
    });
    expect(lines, label).toBe(1);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
