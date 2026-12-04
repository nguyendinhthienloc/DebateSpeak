import { expect, test, type Locator } from '@playwright/test';
import { linhSeat, mockHome, mockRoom, mockTopics, openReadyRoom, roomId, signInAs, snapshot } from './helpers/rooms';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const bottom = async (locator: Locator) => { const area = await box(locator); return area.y + area.height; };

test('Home keeps Recent debates right under the doors', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, 'Linh');
  await mockHome(page);
  await page.goto('/#/home');
  await expect(page.locator('.home-topic')).toHaveCount(4);
  expect((await box(page.locator('.home-history'))).y - await bottom(page.locator('.home-doors'))).toBeLessThanOrEqual(56);
});

for (const height of [900, 1080]) {
  test(`at 1440 × ${height} Create room follows the last choice without a hole`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height });
    await signInAs(page, 'Linh');
    await mockTopics(page);
    await page.goto('/#/rooms/new');
    const groups = page.locator('.create-form fieldset');
    const gaps = [
      (await box(groups.nth(1))).y - await bottom(groups.nth(0)),
      (await box(groups.nth(2))).y - await bottom(groups.nth(1)),
      (await box(page.locator('.create-actions'))).y - await bottom(groups.nth(2)),
    ];
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(2);
  });
}

for (const width of [320, 360, 390, 1440]) {
  test(`at ${width}px the options in a row are equally wide on Create`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, 'Linh');
    await mockTopics(page);
    await page.goto('/#/rooms/new');
    await expect(page.locator('.create-form .choices')).toHaveCount(3);
    for (const row of await page.locator('.create-form .choices').all()) {
      const options = await row.locator('.choice').evaluateAll(items => items.map(item => {
        const area = item.getBoundingClientRect();
        return { width: area.width, top: area.top };
      }));
      const widths = options.map(option => option.width);
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
      // Small phones pair the four lengths two by two; every other row stays one line.
      expect(new Set(options.map(option => Math.round(option.top))).size).toBe(width < 380 && options.length === 4 ? 2 : 1);
    }
  });
}

test('Create does not overflow a narrow phone with large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  await expect(page.locator('.create-form .choices')).toHaveCount(3);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('the invite spans the content column and keeps the giant code above the seats', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, 'Linh');
  await mockRoom(page, snapshot({ status: 'LOBBY', participants: [linhSeat] }));
  await page.goto(`/#/rooms/${roomId}`);
  const panel = page.locator('.invite-panel');
  await expect(panel).toBeVisible();
  expect((await box(panel)).width).toBeGreaterThan(1250);
  expect((await box(page.locator('.seats'))).y).toBeGreaterThan(await bottom(panel));
  expect((await box(panel.getByRole('button', { name: 'Copy invite link' }))).x).toBeGreaterThan((await box(page.locator('.invite-code'))).x + 600);
  // The filled seat is as tall as its content, not a 13rem box with a hole in it.
  expect((await box(page.locator('.seat').first())).height).toBeLessThan(190);
});

test('a guest leaving shows a note with a full edge, not a side stripe', async ({ page }) => {
  await signInAs(page, 'Linh');
  const room = await mockRoom(page, snapshot({ status: 'READY' }));
  await page.goto(`/#/rooms/${roomId}`);
  await expect(page.getByTestId('room-view')).toHaveAttribute('data-status', 'READY');
  room.set(snapshot({ status: 'LOBBY', participants: [linhSeat] }));
  const note = page.getByText('Sam left. The seat is open again.', { exact: true });
  await expect(note).toBeVisible({ timeout: 4000 });
  const edges = await note.evaluate(element => {
    const style = getComputedStyle(element);
    return [style.borderLeftWidth, style.borderTopWidth, style.borderRightWidth];
  });
  expect(new Set(edges).size).toBe(1);
  expect(parseFloat(edges[0])).toBeGreaterThan(0);
});

test('on a phone the ready hint and a failed Ready stay in view with the button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReadyRoom(page);
  const ready = page.getByRole('button', { name: "I'm ready", exact: true });
  await expect(ready).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#ready-hint')).toBeInViewport({ ratio: 1 });
  await page.route(`**/api/v1/rooms/${roomId}/ready`, route => route.fulfill({ status: 500, json: {} }));
  await page.getByRole('button', { name: 'Type instead', exact: true }).click();
  await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
  await ready.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByText('That did not go through. Try again.', { exact: true })).toBeInViewport({ ratio: 1 });
});

test('the agree cards fill the content column and the terms show as a list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openReadyRoom(page);
  await expect(page.locator('.agree-cards')).toBeVisible();
  expect((await box(page.locator('.agree-cards'))).width).toBeGreaterThan(1250);
  await expect(page.locator('.agree-list')).toHaveCSS('list-style-type', 'disc');
});
