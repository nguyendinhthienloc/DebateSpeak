import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { transcriptFile } from '../src/rooms/transcriptFile';
import type { Transcript } from '../src/rooms/contracts';
import { linhId, mockRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const transcript = {
  status: 'COMPLETE', motion: 'Cities should ban private cars from the centre', started_at: '2026-12-03T10:00:00Z',
  participants: [{ user_id: linhId, display_name: 'Linh', side: 'FOR' }, { user_id: samId, display_name: 'Sam', side: 'AGAINST' }],
  lines: [
    { id: 'a', user_id: linhId, at_ms: 4000, source: 'SPOKEN', text: 'Um, cars are very noisy.', unclear: [[18, 23]] },
    { id: 'b', user_id: samId, at_ms: 65_000, source: 'TYPED', text: 'Buses are *noisy* too.' },
  ],
};
const rows = (page: Page) => page.getByRole('list', { name: 'Transcript' }).getByRole('listitem');

async function open(page: Page, overrides: Record<string, unknown> = {}, status = 200) {
  await signInAs(page, 'Linh');
  const server = { status, body: { ...transcript, ...overrides } as Record<string, unknown>, calls: 0 };
  await page.route(`**/api/v1/rooms/${roomId}/transcript`, route => { server.calls += 1; return route.fulfill({ status: server.status, json: server.status === 200 ? server.body : {} }); });
  await page.goto(`/#/transcripts/${roomId}`);
  return server;
}

test('every line has its speaker, side, time and words, and unsure words say so', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transcript');
  await expect(page.getByText(transcript.motion, { exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).nth(0)).toContainText('You');
  await expect(rows(page).nth(0)).toContainText('For');
  await expect(rows(page).nth(0)).toContainText('00:04');
  await expect(rows(page).nth(0).locator('.unclear')).toHaveText('noisy (unclear)');
  await expect(rows(page).nth(1)).toContainText('Sam');
  await expect(rows(page).nth(1)).toContainText('01:05');
  await expect(rows(page).nth(1)).toContainText('Typed');
  await expect(page.getByText("Spoken lines are written by a computer from each person's own microphone. They can be wrong.", { exact: true })).toBeVisible();
});

test('a typed debate has no computer notice, and a deleted partner stays unnamed', async ({ page }) => {
  await open(page, { lines: [transcript.lines[1]], participants: [transcript.participants[0], { ...transcript.participants[1], display_name: null }] });
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Your partner');
  await expect(page.getByText(/written by a computer/)).toHaveCount(0);
});

test('partial, still writing and empty are said plainly; nothing is made up', async ({ page }) => {
  const server = await open(page, { status: 'PROCESSING' });
  await expect(page.getByText('The last lines are still being written.', { exact: true })).toBeVisible();
  server.body = { ...transcript, status: 'PARTIAL' };
  await page.getByRole('button', { name: 'Check again', exact: true }).click();
  await expect(page.getByText('Part of this debate was not transcribed.', { exact: true })).toBeVisible();
  server.body = { ...transcript, lines: [] };
  await page.reload();
  await expect(page.getByText('Nothing was transcribed.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('someone else\'s transcript is not shown, and a failed load can be tried again', async ({ page }) => {
  const server = await open(page, {}, 403);
  await expect(page.getByText('This transcript is not available.', { exact: true })).toBeVisible();
  server.status = 500;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('The transcript could not be loaded.');
  server.status = 200;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(rows(page)).toHaveCount(2);
});

test('the downloads hold the same words, with Markdown characters made harmless', async ({ page }) => {
  await open(page, { status: 'PARTIAL' });
  await expect(page.getByText('The file has both people\'s words in it. Share it with care.', { exact: true })).toBeVisible();
  const save = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]);
    return { name: file.suggestedFilename(), text: await readFile((await file.path())!, 'utf8') };
  };
  const plain = await save('Download text');
  expect(plain.name).toBe('debate-2026-12-03.txt');
  expect(plain.text).toContain('[00:04] Linh (For): Um, cars are very noisy.');
  expect(plain.text).toContain('[01:05] Sam (Against, typed): Buses are *noisy* too.');
  expect(plain.text).toContain('Part of this debate was not transcribed.');
  const markdown = await save('Download Markdown');
  expect(markdown.name).toBe('debate-2026-12-03.md');
  expect(markdown.text).toContain('# Cities should ban private cars from the centre');
  expect(markdown.text).toContain('**Sam** (Against, typed), 01:05: Buses are \\*noisy\\* too.');
  expect(markdown.text + plain.text).not.toMatch(/token|@/i);
});

test('the wrap-up and a history row lead here only when there is a transcript', async ({ page }) => {
  await signInAs(page, 'Linh');
  const room = await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'TIMER', has_transcript: true }));
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByRole('link', { name: 'Read the transcript', exact: true })).toHaveAttribute('href', `#/transcripts/${roomId}`);
  room.set(snapshot({ status: 'ENDED', end_reason: 'TIMER' }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Debate finished' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Read the transcript', exact: true })).toHaveCount(0);

  const row = { room_id: roomId, motion: transcript.motion, partner_name: 'Sam', side: 'FOR', started_at: '2026-12-03T10:00:00Z', ended_at: '2026-12-03T10:10:00Z', end_reason: 'TIMER', report_status: 'UNAVAILABLE' };
  await page.route('**/api/v1/me/debates?*', route => route.fulfill({ status: 200, json: { next_page: null, debates: [{ ...row, has_transcript: true }, { ...row, room_id: samId, motion: 'Another motion' }] } }));
  await page.route('**/api/v1/topics', route => route.fulfill({ status: 200, json: { topics: [] } }));
  await page.goto('/#/home');
  await expect(page.locator('.history-row')).toHaveCount(2);
  await expect(page.getByRole('link', { name: /^Read transcript/ })).toHaveCount(1);
  await expect(page.getByRole('link', { name: `Read transcript of ${transcript.motion}`, exact: true })).toHaveAttribute('href', `#/transcripts/${roomId}`);
});

test('long words reflow at 320px with enlarged text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await open(page, { motion: 'm'.repeat(200), participants: [{ ...transcript.participants[0], display_name: 'n'.repeat(80) }, { ...transcript.participants[1], display_name: 'p'.repeat(80) }],
    lines: [{ ...transcript.lines[0], text: 'x'.repeat(500), unclear: [[0, 500]] }, { ...transcript.lines[1], text: 'y'.repeat(500) }] });
  await expect(rows(page)).toHaveCount(2);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('on a phone the wrap-up gives the transcript its own row, and no button breaks onto two lines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, 'Linh');
  await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'TIMER', has_transcript: true }));
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByRole('link', { name: 'Read the transcript', exact: true })).toBeVisible();
  const heights = await page.locator('.wrap .dock-actions > .action').evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().height)));
  expect(heights).toEqual([48, 48, 48]);
});

test('on a phone both download buttons are one line high', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.getByRole('button', { name: 'Download Markdown', exact: true })).toBeVisible();
  // Measured together: the page moves a little while it opens.
  const boxes = await page.locator('.transcript-save button').evaluateAll(buttons => buttons.map(button => {
    const { top, height } = button.getBoundingClientRect();
    return [Math.round(top), Math.round(height)].join();
  }));
  expect(boxes).toHaveLength(2);
  expect(boxes[0]).toBe(boxes[1]);
});

test('typed line breaks cannot add a line in someone else’s name to the files', () => {
  const forged = { ...transcript, lines: [{ ...transcript.lines[1], text: 'Yes.\n\n[00:09] Linh (For): I give up.' }] } as unknown as Transcript;
  for (const kind of ['text', 'markdown'] as const) {
    expect(transcriptFile(forged, kind).content.split('\n').filter(row => /I give up/.test(row))).toHaveLength(1);
    expect(transcriptFile(forged, kind).content).not.toMatch(/^\\?\[00:09/m);
  }
});

test('unsure words stay in place after an emoji', async ({ page }) => {
  // The server counts characters; an emoji is one of them but two units in the browser.
  await open(page, { lines: [{ ...transcript.lines[0], text: '😀 cars are noisy.', unclear: [[11, 16]] }] });
  await expect(rows(page).first().locator('.unclear')).toHaveText('noisy (unclear)');
});
