import { expect, test, type Page } from '@playwright/test';

const user = {
  id: 'd817b684-08e9-49c0-806a-a045fb7f060c', email: 'learner@example.com', display_name: 'Linh', cefr_level: 'B2',
  created_at: '2026-11-12T08:00:00Z', role: 'LEARNER',
};
const key = 'debatespeak-appearance';
const blue = 'rgb(90, 169, 255)';
const green = 'rgb(63, 203, 126)';
const darkPage = 'rgb(20, 24, 22)';
const lightPage = 'rgb(246, 245, 241)';

async function open(page: Page, path = '/account/appearance') {
  await page.route('**/api/v1/auth/refresh', route => route.fulfill({ status: 200,
    json: { access_token: 'test-access-token', token_type: 'bearer', expires_in: 900, user } }));
  await page.goto(`/#${path}`);
}

const current = (page: Page) => page.locator('.account-menu [aria-current="page"]');
const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

test('starts Blue and matching the device, and stores nothing until a choice is made', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Appearance', level: 1 })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Blue' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Match my device' })).toBeChecked();
  await expect(current(page)).toHaveText('Appearance');
  await expect(current(page)).toHaveCSS('background-color', blue);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('a choice applies at once and survives a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Green', exact: true }).check();
  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(current(page)).toHaveCSS('background-color', green);
  await expect.poll(() => ground(page)).toBe(darkPage);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Green' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();
  await expect(current(page)).toHaveCSS('background-color', green);
  expect(await ground(page)).toBe(darkPage);
});

test('the saved choice is on the page before the app starts', async ({ page }) => {
  await page.addInitScript(([name, value]) => localStorage.setItem(name, value), [key, JSON.stringify({ accent: 'red', mode: 'dark' })]);
  await page.route('**/src/main.tsx*', route => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'red');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
});

test('Match my device follows the device while the page is open; Light does not', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page);
  await expect.poll(() => ground(page)).toBe(lightPage);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => ground(page)).toBe(darkPage);
  await page.getByRole('radio', { name: 'Light', exact: true }).check();
  await expect.poll(() => ground(page)).toBe(lightPage);
});

test('another open tab changes too', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await open(second);
  await page.getByRole('radio', { name: 'Red', exact: true }).check();
  await expect(second.getByRole('radio', { name: 'Red' })).toBeChecked();
  await expect(second.locator('html')).toHaveAttribute('data-accent', 'red');
});

for (const saved of ['not json', '{"accent":"pink","mode":7}', 'null']) {
  test(`a broken saved choice falls back to the defaults: ${saved}`, async ({ page }) => {
    await page.addInitScript(([name, value]) => localStorage.setItem(name, value), [key, saved]);
    await open(page);
    await expect(page.getByRole('radio', { name: 'Blue' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Match my device' })).toBeChecked();
    await expect(current(page)).toHaveCSS('background-color', blue);
  });
}

test('a browser that blocks storage can still change colour', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await open(page);
  await page.getByRole('radio', { name: 'Green', exact: true }).check();
  await expect(current(page)).toHaveCSS('background-color', green);
});

test('no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page);
  await expect(page.getByRole('radio', { name: 'Blue' })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

// Text needs 4.5:1, edges and control marks 3:1 (DESIGN.md, Appearance).
const text: [string, string][] = [
  ['--ink', '--background'], ['--ink', '--surface'], ['--muted', '--background'], ['--muted', '--surface'], ['--placeholder', '--surface'],
  ['--link', '--background'], ['--link', '--surface'], ['--on-accent', '--accent'], ['--on-accent', '--accent-hover'], ['--on-accent', '--on-ink'],
  ['--on-ink', '--pane'], ['--accent', '--pane'], ['--accent', '--stage-floor'], ['--success', '--surface'], ['--warning', '--surface'],
  ['--error', '--surface'], ['--error', '--background'],
];
const marks: [string, string][] = [['--border', '--background'], ['--border', '--surface'], ['--ink', '--background']];

test('every pair reads in all four colours, light and dark', async ({ page }) => {
  await page.goto('/#/welcome');
  await expect(page.locator('h1')).toBeVisible();
  const failures = await page.evaluate(([textPairs, markPairs]) => {
    const root = document.documentElement;
    const probe = document.body.appendChild(document.createElement('i'));
    const luminance = (token: string) => {
      probe.style.color = `var(${token})`;
      const [r, g, b] = getComputedStyle(probe).color.match(/[\d.]+/g)!.slice(0, 3).map(Number)
        .map(value => value / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (one: string, two: string) => {
      const [low, high] = [luminance(one), luminance(two)].sort((a, b) => a - b);
      return (high + 0.05) / (low + 0.05);
    };
    const found: string[] = [];
    for (const accent of ['blue', 'red', 'yellow', 'green']) for (const mode of ['light', 'dark']) {
      root.dataset.accent = accent;
      root.dataset.mode = mode;
      for (const [pairs, least] of [[textPairs, 4.5], [markPairs, 3]] as const) for (const [one, two] of pairs) {
        const value = ratio(one, two);
        if (value < least) found.push(`${accent} ${mode} ${one} on ${two}: ${value.toFixed(2)}`);
      }
    }
    return found;
  }, [text, marks] as const);
  expect(failures).toEqual([]);
});
