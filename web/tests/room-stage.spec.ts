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
