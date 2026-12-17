import { expect, test, type Page } from '@playwright/test';
import { linhId, mockRoom, openLiveRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const meaning = "You accept Sam's side of the motion. The debate ends for both of you.";

test('End debate offers Concede, which says what it means before it acts', async ({ page }) => {
  const calls = await openLiveRoom(page);
  await button(page, 'End debate').click();
  await expect(button(page, 'End for both of you')).toBeFocused();
  await expect(button(page, 'Keep debating')).toBeVisible();
  await button(page, 'Concede the motion').click();
  await expect(page.getByRole('group', { name: meaning, exact: true })).toBeVisible();
  // The safe way out has the focus, so a repeated Enter never concedes.
  await expect(button(page, 'Keep debating')).toBeFocused();
  await expect(button(page, 'End for both of you')).toHaveCount(0);
  expect(calls.ended()).toBe(0);
  await button(page, 'Concede the motion').click();
  await expect.poll(() => calls.endReason()).toBe('CONCEDED');
  await expect(page.getByText('You conceded the motion.', { exact: true })).toBeVisible();
});

test('a double click on Concede does not skip the confirmation', async ({ page }) => {
  const calls = await openLiveRoom(page);
  await button(page, 'End debate').click();
  await button(page, 'Concede the motion').dblclick();
  await page.waitForTimeout(400);
  expect(calls.ended()).toBe(0);
});

test('Keep debating leaves the Concede question and puts focus back on End debate', async ({ page }) => {
  const calls = await openLiveRoom(page);
  await button(page, 'End debate').click();
  await button(page, 'Concede the motion').click();
  await button(page, 'Keep debating').click();
  await expect(button(page, 'End debate')).toBeFocused();
  // The next time starts from the three choices again.
  await button(page, 'End debate').click();
  await expect(button(page, 'End for both of you')).toBeVisible();
  expect(calls.ended()).toBe(0);
});

test('a server that refuses Concede leaves the debate running and a way to end it', async ({ page }) => {
  await openLiveRoom(page);
  await page.route(`**/api/v1/rooms/${roomId}/end`, route => route.fulfill({ status: 422, json: { code: 'validation' } }));
  await button(page, 'End debate').click();
  await button(page, 'Concede the motion').click();
  await button(page, 'Concede the motion').click();
  await expect(page.getByRole('alert')).toHaveText('Conceding did not work. The debate is still on, and you can still end it.');
  await expect(button(page, 'End debate')).toBeVisible();
  await expect(page.getByTestId('room-view')).toHaveAttribute('data-status', 'LIVE');
});

for (const [ended_by, text] of [[linhId, 'You conceded the motion.'], [samId, 'Sam conceded the motion.'], [null, 'The debate ended when the motion was conceded.']] as const) {
  test(`wrap up says "${text}" and names no winner`, async ({ page }) => {
    await signInAs(page, 'Linh');
    await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'CONCEDED', ended_by }));
    await page.goto(`/#/rooms/${roomId}`);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(/\b(win|wins|won|winner|lose|loses|lost|loser|loss|forfeit|defeat|score)\b/i);
  });
}

for (const [width, height] of [[390, 844], [320, 700]]) {
  test(`at ${width} × ${height} both end questions fit a phone, even with a long name`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openLiveRoom(page, { partnerName: 'Nguyen Thi Minh Khai Very Long Name' });
    const fits = async () => {
      for (const action of await page.locator('.dock-actions .action').all()) await expect(action).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
    };
    await button(page, 'End debate').click();
    await fits();
    await button(page, 'Concede the motion').click();
    await fits();
  });
}

test('there is nothing to concede during the countdown', async ({ page }) => {
  await openLiveRoom(page, { startsInSeconds: 8 });
  await button(page, 'End debate').click();
  await expect(button(page, 'End for both of you')).toBeVisible();
  await expect(button(page, 'Concede the motion')).toHaveCount(0);
  await expect(button(page, 'Concede the motion')).toBeVisible({ timeout: 10_000 });
});
