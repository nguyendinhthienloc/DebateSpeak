import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { audience, linhId, linhSeat, maiId, mockHome, mockTopics, openListenerRoom, openLiveRoom, openReadyRoom, mockRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

/** Reads real screens: each visible piece of text against the nearest fill behind it (WCAG AA). */
function unreadable() {
  type Colour = [number, number, number, number];
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const parse = (value: string): Colour => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = value;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: Colour, under: Colour): Colour => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Colour;
  const light = ([r, g, b]: Colour) => [r, g, b].map(value => value / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  const behind = (element: Element | null): Colour => {
    if (!element) return [255, 255, 255, 1];
    const fill = parse(getComputedStyle(element).backgroundColor);
    return fill[3] === 1 ? fill : over(fill, behind(element.parentElement));
  };
  const found = new Set<string>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const element = walker.currentNode.parentElement!;
    const words = walker.currentNode.textContent!.trim();
    if (!words || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || element.closest('.sr-only, .skip-link, script, style, option')) continue;
    // The welcome header floats over the stage, so its parents say nothing about what is behind it.
    if (element.closest('.welcome .stage-bar')) continue;
    const style = getComputedStyle(element);
    const ground = behind(element);
    const [low, high] = [light(over(parse(style.color), ground)), light(ground)].sort((a, b) => a - b);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const ratio = (high + 0.05) / (low + 0.05);
    if (ratio < (large ? 3 : 4.5)) found.add(`${ratio.toFixed(2)} ${element.className || element.tagName}: ${words.slice(0, 40)}`);
  }
  return [...found];
}

/** The contract's example answers, with the signed-in test people in them so no quote is left out. */
const example = (name: string) => JSON.parse(readFileSync(new URL(`../contract/${name}.json`, import.meta.url), 'utf8')
  .replaceAll('user-linh', linhId).replaceAll('user-sam', samId)) as Record<string, unknown>;

async function openReport(page: Page) {
  await signInAs(page, 'Linh');
  await page.route(`**/api/v1/rooms/${roomId}/feedback`, route => route.fulfill({ status: 200, json: { ...example('feedback'), rating: { status: 'RATED', before: 1000, after: 1012, change: 12 } } }));
  await page.route(`**/api/v1/rooms/${roomId}/transcript`, route => route.fulfill({ status: 200, json: example('transcript') }));
}

async function openAccount(page: Page) {
  await signInAs(page, 'Linh');
  const row = { room_id: roomId, motion: 'Cities should ban private cars', partner_name: 'Sam', side: 'FOR', started_at: '2026-12-01T10:00:00Z',
    ended_at: '2026-12-01T10:10:00Z', end_reason: 'TIMER', report_status: 'READY', has_transcript: true };
  await page.route('**/api/v1/me/debates?*', route => route.fulfill({ status: 200, json: { debates: [row], next_page: null } }));
  await page.route('**/api/v1/users/me', route => route.fulfill({ status: 200, json: { id: linhId, email: 'linh@example.com', display_name: 'Linh',
    cefr_level: 'B1', created_at: '2026-11-12T08:00:00Z', role: 'LEARNER', native_language: null, goals: [], rating: 1204, suggested_level: 'B2' } }));
}

const listeners = audience({ consent: { [linhId]: true, [samId]: true }, listeners: [{ user_id: maiId, display_name: 'Mai' }] });

/** Opens a screen and returns something that is on it once it has settled. */
const screens: [string, (page: Page) => Promise<string>][] = [
  ['welcome', async page => { await page.goto('/#/welcome'); return 'h1'; }],
  ['sign in', async page => { await page.goto('/#/sign-in'); return '.auth-plate'; }],
  ['register', async page => { await page.goto('/#/register'); return '.auth-plate'; }],
  ['home', async page => { await mockHome(page); await openAccount(page); await page.goto('/#/home'); return '.home-topic'; }],
  ['motions', async page => { await signInAs(page, 'Linh'); await mockTopics(page); await page.goto('/#/topics'); return '.home-topic'; }],
  ['create', async page => { await openAccount(page); await mockTopics(page); await page.goto('/#/rooms/new'); return '.create-kind'; }],
  ['profile', async page => { await openAccount(page); await page.goto('/#/profile'); return '.profile-card'; }],
  ['history', async page => { await openAccount(page); await page.goto('/#/profile/history'); return '.history-row'; }],
  ['appearance', async page => { await signInAs(page, 'Linh'); await page.goto('/#/account/appearance'); return '.swatch'; }],
  ['report', async page => { await openReport(page); await page.goto(`/#/feedback/${roomId}`); return '.feedback-quote'; }],
  ['invite', async page => { await signInAs(page, 'Linh'); await mockRoom(page, snapshot({ status: 'LOBBY', participants: [{ ...linhSeat, side: null }] })); await page.goto(`/#/rooms/${roomId}`); return '.invite-panel'; }],
  ['agree', async page => { await openReadyRoom(page); return '.agree-check'; }],
  ['invite with listeners', async page => { await signInAs(page, 'Linh'); await mockRoom(page, snapshot({ status: 'LOBBY', participants: [linhSeat], audience: audience() })); await page.goto(`/#/rooms/${roomId}`); return '.listener-code'; }],
  ['agree with listeners', async page => { await signInAs(page, 'Linh'); await mockRoom(page, snapshot({ rated: true, audience: audience({ allowed: true }) })); await page.goto(`/#/rooms/${roomId}`); return '.listener-consent'; }],
  ['live', async page => { await openLiveRoom(page, { fields: { audience: listeners } }); return '.audience-line'; }],
  ['listening', async page => { await openListenerRoom(page); return '.listening-line'; }],
  ['wrap up', async page => {
    await signInAs(page, 'Linh');
    await mockRoom(page, snapshot({ status: 'ENDED', code: null, started_at: '2026-12-01T10:00:00Z', ended_at: '2026-12-01T10:08:00Z', end_reason: 'MANUAL',
      ended_by: samId, report_status: 'READY', has_transcript: true, can_report: true }));
    await page.goto(`/#/rooms/${roomId}`);
    return '.wrap-title';
  }],
];

for (const [name, open] of screens) {
  test(`${name}: all text reads in every colour, light and dark`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const ready = await open(page);
    await expect(page.locator(ready).first()).toBeVisible();
    const failures: string[] = [];
    for (const accent of ['blue', 'red', 'yellow', 'green']) for (const mode of ['light', 'dark']) {
      await page.evaluate(([colour, look]) => Object.assign(document.documentElement.dataset, { accent: colour, mode: look }), [accent, mode]);
      if (process.env.SHOTS && accent === 'blue') await page.screenshot({ path: `${process.env.SHOTS}/${name.replaceAll(' ', '-')}-${mode}.png` });
      failures.push(...(await page.evaluate(unreadable)).map(line => `${accent} ${mode} ${line}`));
    }
    expect(failures, info.title).toEqual([]);
  });
}
