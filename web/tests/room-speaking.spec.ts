import { expect, test } from '@playwright/test';
import { openLiveRoom } from './helpers/rooms';

const partnerLive = { type: 'partner', present: true, muted: false };

test('the partner chip shows a level mark only while their mic is live', async ({ page }) => {
  await openLiveRoom(page);
  const chip = page.getByTestId('partner-chip');
  await page.evaluate(event => { window.__audio.partnerLevel = 0.4; window.__audio.emit(event); }, partnerLive);
  await expect(chip.getByTestId('level-mark')).toBeVisible();
  await expect(chip).toContainText('Speaking');
  await page.evaluate(() => window.__audio.emit({ type: 'partner', present: true, muted: true }));
  await expect(chip.getByTestId('level-mark')).toHaveCount(0);
  await expect(chip).toContainText('Muted');
});

test('a quiet partner keeps the mark, flat, and is not called speaking', async ({ page }) => {
  await openLiveRoom(page);
  const chip = page.getByTestId('partner-chip');
  await page.evaluate(event => window.__audio.emit(event), partnerLive);
  await expect(chip.getByTestId('level-mark')).toBeVisible();
  await expect(chip).not.toContainText('Speaking');
});

test('a typing partner gets no level mark', async ({ page }) => {
  await openLiveRoom(page, { partnerInput: 'TYPE' });
  await page.evaluate(event => { window.__audio.partnerLevel = 0.4; window.__audio.emit(event); }, partnerLive);
  await expect(page.getByTestId('partner-chip')).toContainText('Typing');
  await expect(page.getByTestId('partner-chip').getByTestId('level-mark')).toHaveCount(0);
});

test('Mute carries your own level mark until you mute', async ({ page }) => {
  await openLiveRoom(page);
  const mute = page.getByRole('button', { name: 'Mute', exact: true });
  await expect(mute.getByTestId('level-mark')).toBeVisible();
  await mute.click();
  await expect(page.getByRole('button', { name: 'Unmute', exact: true }).getByTestId('level-mark')).toHaveCount(0);
});

test('the spotlight speaker gets the mark', async ({ page }) => {
  await openLiveRoom(page);
  await page.evaluate(event => {
    window.__audio.partnerLevel = 0.4;
    window.__audio.emit(event);
    window.__audio.emit({ type: 'speakers', ids: ['3a9b0c1d-2e3f-4a5b-8c6d-7e8f9a0b1c2d'] });
  }, partnerLive);
  await expect(page.getByTestId('spotlight-name')).toHaveText('Sam');
  await expect(page.locator('.spot-person').getByTestId('level-mark')).toBeVisible();
});

test('under reduced motion the bars stop and the word Speaking shows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openLiveRoom(page);
  const chip = page.getByTestId('partner-chip');
  await page.evaluate(event => { window.__audio.partnerLevel = 0.4; window.__audio.emit(event); }, partnerLive);
  await expect(chip.getByText('Speaking', { exact: true })).toBeVisible();
  await expect(chip.locator('.level-bar').first()).toBeHidden();
});
