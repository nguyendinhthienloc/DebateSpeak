import { expect, test, type Page } from '@playwright/test';
import { linhId, mockRoom, openLiveRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const form = (page: Page) => page.getByRole('form', { name: 'Report a problem', exact: true });
const reason = (page: Page) => form(page).getByLabel('What is the problem?', { exact: true });
const note = (page: Page) => form(page).getByLabel('What happened? (optional)', { exact: true });
const receipt = (page: Page) => page.getByText('Report sent. A moderator will review it.', { exact: true });

/** Serves the report endpoint; `status` can be changed while the page is open. */
async function mockReports(page: Page, log: string[] = []) {
  const server = { status: 201, sent: [] as unknown[] };
  await page.route(`**/api/v1/rooms/${roomId}/reports`, route => {
    log.push('report');
    server.sent.push(route.request().postDataJSON());
    return route.fulfill({ status: server.status, json: server.status === 201 ? { id: 'report-1' } : {} });
  });
  return server;
}

async function openForm(page: Page) {
  await button(page, 'Audio settings').click();
  await button(page, 'Report a problem').click();
  await expect(form(page)).toBeVisible();
}

const live = { can_report: true };

test('a report goes from audio settings to a receipt, and the debate goes on', async ({ page }) => {
  const calls = await openLiveRoom(page, { fields: live });
  const server = await mockReports(page);
  await expect(button(page, 'Report a problem')).toHaveCount(0);
  await openForm(page);
  await expect(page.getByRole('region', { name: 'Audio settings' })).toHaveCount(0);
  await expect(reason(page)).toBeFocused();
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(form(page).getByText('Choose a problem.', { exact: true })).toBeVisible();
  await expect(reason(page)).toBeFocused();
  expect(server.sent).toEqual([]);
  await reason(page).selectOption({ label: 'Insults or harassment' });
  await note(page).fill('  He keeps shouting names.  ');
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(receipt(page)).toBeVisible();
  expect(server.sent).toEqual([{ reason: 'HARASSMENT', note: 'He keeps shouting names.' }]);
  expect(calls.ended()).toBe(0);
  await button(page, 'Close').click();
  await expect(receipt(page)).toHaveCount(0);
  await expect(button(page, 'Audio settings')).toBeFocused();
});

test('Also end the debate now sends the report first, then a normal End', async ({ page }) => {
  const log: string[] = [];
  const calls = await openLiveRoom(page, { fields: live });
  await mockReports(page, log);
  page.on('request', request => { if (request.url().endsWith('/end')) log.push('end'); });
  await openForm(page);
  await reason(page).selectOption({ label: 'Hate speech' });
  await form(page).getByRole('checkbox', { name: 'Also end the debate now' }).check();
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible();
  await expect(receipt(page)).toBeVisible();
  expect(calls.endReason()).toBe('MANUAL');
  expect(log).toEqual(['report', 'end']);
});

test('a report that fails ends nothing, keeps the words and can be sent again', async ({ page }) => {
  const calls = await openLiveRoom(page, { fields: live });
  const server = await mockReports(page);
  server.status = 503;
  await openForm(page);
  await reason(page).selectOption({ label: 'Something else' });
  await note(page).fill('Playing music over me.');
  await form(page).getByRole('checkbox', { name: 'Also end the debate now' }).check();
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Your report was not sent. Try again, or end the debate first and report it afterwards.');
  await expect(note(page)).toHaveValue('Playing music over me.');
  expect(calls.ended()).toBe(0);
  await expect(button(page, 'End debate').first()).toBeEnabled();
  server.status = 201;
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible();
});

test('a click outside keeps the words; Escape and Cancel discard them', async ({ page }) => {
  await openLiveRoom(page, { fields: live });
  await openForm(page);
  await note(page).fill('Half a sentence');
  await page.locator('.stage-motion').click();
  await expect(note(page)).toHaveValue('Half a sentence');
  await note(page).press('Escape');
  await expect(form(page)).toHaveCount(0);
  await expect(button(page, 'Audio settings')).toBeFocused();
  await openForm(page);
  await expect(note(page)).toHaveValue('');
  await form(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
});

test('if the partner ends the debate first, the half-written report continues on the wrap-up', async ({ page }) => {
  const room = await openLiveRoom(page, { fields: live });
  const server = await mockReports(page);
  await openForm(page);
  await reason(page).selectOption({ label: 'Sexual content' });
  await note(page).fill('Half a sentence');
  room.patch({ status: 'ENDED', end_reason: 'MANUAL', ended_by: samId, ended_at: new Date().toISOString() });
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible({ timeout: 7000 });
  await expect(reason(page)).toHaveValue('SEXUAL');
  await expect(note(page)).toHaveValue('Half a sentence');
  await expect(form(page).getByRole('checkbox')).toHaveCount(0);
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(receipt(page)).toBeVisible();
  expect(server.sent).toEqual([{ reason: 'SEXUAL', note: 'Half a sentence' }]);
});

test('the wrap-up offers Report a problem too', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'MANUAL', ended_by: samId, can_report: true }));
  const server = await mockReports(page);
  await page.goto(`/#/rooms/${roomId}`);
  await button(page, 'Report a problem').click();
  await reason(page).selectOption({ label: 'Insults or harassment' });
  server.status = 429;
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Your report was not sent. Wait a moment, then try again.');
  server.status = 201;
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(receipt(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to home', exact: true })).toBeVisible();
});

test('without can_report there is no button on the stage or the wrap-up', async ({ page }) => {
  const room = await openLiveRoom(page);
  await button(page, 'Audio settings').click();
  await expect(page.getByRole('region', { name: 'Audio settings' })).toBeVisible();
  await expect(button(page, 'Report a problem')).toHaveCount(0);
  room.patch({ status: 'ENDED', end_reason: 'TIMER' });
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible({ timeout: 7000 });
  await expect(button(page, 'Report a problem')).toHaveCount(0);
});

test('a debate closed by a moderator says so neutrally', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'MODERATED', ended_by: null }));
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByText('A moderator ended the debate.', { exact: true })).toBeVisible();
});

test('on a wide screen the dock keeps the only End debate button, and Report a problem lines up with the panel', async ({ page }) => {
  await openLiveRoom(page, { fields: live });
  await button(page, 'Audio settings').click();
  const panel = page.getByRole('region', { name: 'Audio settings' });
  const label = (await panel.getByText('Speaker', { exact: true }).boundingBox())!;
  const words = await button(page, 'Report a problem').evaluate(node => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect().left; });
  expect(Math.abs(words - label.x)).toBeLessThan(1);
  await button(page, 'Report a problem').click();
  await expect(button(page, 'End debate')).toHaveCount(1);
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`at ${width} × ${height} the form fits, scrolls inside itself and still offers End debate`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const calls = await openLiveRoom(page, { fields: live });
    await openForm(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const end = form(page).getByRole('button', { name: 'End debate', exact: true });
    await end.scrollIntoViewIfNeeded();
    await expect(end).toBeInViewport({ ratio: 1 });
    await end.click();
    await expect(form(page)).toHaveCount(0);
    await button(page, 'End for both of you').click();
    await expect.poll(() => calls.ended()).toBe(1);
    await expect(form(page)).toHaveCount(0);
  });
}

test('the reporter is linhId and the body never names anyone', async ({ page }) => {
  await openLiveRoom(page, { fields: live });
  const server = await mockReports(page);
  await openForm(page);
  await reason(page).selectOption({ label: 'Something else' });
  await form(page).getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(receipt(page)).toBeVisible();
  // The server works out both people from the token and the room.
  expect(JSON.stringify(server.sent)).not.toContain(linhId);
  expect(JSON.stringify(server.sent)).not.toContain(samId);
});
