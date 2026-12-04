import { expect, test } from '@playwright/test';
import { mockRoom, mockTopics, roomId, signInAs, snapshot, topics } from './helpers/rooms';

test('defaults are chosen and creating a room opens it', async ({ page }) => {
  await signInAs(page, 'Linh');
  let body: unknown;
  await mockTopics(page);
  await page.route('**/api/v1/rooms', route => { body = route.request().postDataJSON(); return route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) }); });
  await mockRoom(page, snapshot({ status: 'LOBBY' }));
  await page.goto('/#/rooms/new');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  expect(body).toMatchObject({ topic_id: 'topic-1', format: 'FREE_FLOW', duration_minutes: 10, side: 'RANDOM' });
});

test('choosing a motion updates the headline', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  await page.getByRole('radio', { name: /Homework should be optional/ }).check({ force: true });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Homework should be optional in secondary school');
});

test('timed turns replaces the length choice', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  await page.getByRole('radio', { name: 'Timed turns', exact: true }).check({ force: true });
  await expect(page.getByText('About 7 minutes', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: '10 min', exact: true })).toHaveCount(0);
});

test('the two columns fill the page at 1440 by 900', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  const form = (await page.getByTestId('create-form').boundingBox())!;
  const list = (await page.getByTestId('motion-pane').boundingBox())!;
  expect(list.x).toBeGreaterThan(form.x + form.width - 1);
  expect(Math.abs(list.height - form.height)).toBeLessThanOrEqual(1);
  expect(list.y + list.height).toBeGreaterThan(740);
});

test('a failed create keeps the choices and explains', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.route('**/api/v1/rooms', route => route.fulfill({ status: 500, json: {} }));
  await page.goto('/#/rooms/new');
  await page.getByRole('radio', { name: '15 min', exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The room could not be created. Try again.');
  await expect(page.getByRole('radio', { name: '15 min', exact: true })).toBeChecked();
});

test('below 960px the motion list opens from a button and Create room sticks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/rooms/new');
  await expect(page.getByRole('radio', { name: /Homework should be optional/ })).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'Choose another motion', exact: true });
  await toggle.click();
  // Picking closes the list, so click rather than check (check re-reads the removed radio).
  await page.getByRole('radio', { name: /Homework should be optional/ }).click({ force: true });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Homework should be optional in secondary school');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  const bar = page.getByRole('button', { name: 'Create room', exact: true });
  expect(await bar.evaluate(element => getComputedStyle(element.parentElement!).position)).toBe('sticky');
});

test('a topic picked on Home is preselected', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  await page.goto('/#/home');
  await page.getByRole('button', { name: /Cities should ban private cars/ }).click();
  await expect(page).toHaveURL(/#\/rooms\/new$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cities should ban private cars from the centre');
});

test('the chosen format and side are what is sent', async ({ page }) => {
  await signInAs(page, 'Linh');
  let body: unknown;
  await mockTopics(page);
  await page.route('**/api/v1/rooms', route => { body = route.request().postDataJSON(); return route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) }); });
  await mockRoom(page, snapshot({ status: 'LOBBY' }));
  await page.goto('/#/rooms/new');
  await page.getByRole('radio', { name: /Homework should be optional/ }).check({ force: true });
  await page.getByRole('radio', { name: 'Timed turns', exact: true }).check({ force: true });
  await page.getByRole('radio', { name: 'For', exact: true }).check({ force: true });
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  expect(body).toMatchObject({ topic_id: 'topic-3', format: 'TIMED_TURNS', side: 'FOR' });
});

test('motions that fail to load can be tried again', async ({ page }) => {
  await signInAs(page, 'Linh');
  let fail = true;
  await page.route('**/api/v1/topics', route => (fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ status: 200, json: { topics } })));
  await page.goto('/#/rooms/new');
  await expect(page.getByRole('alert')).toContainText('The motions could not be loaded.');
  await expect(page.getByRole('button', { name: 'Create room', exact: true })).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Create room', exact: true })).toBeVisible();
});

test('with no motion to choose, the page says so and creates nothing', async ({ page }) => {
  await signInAs(page, 'Linh');
  let posts = 0;
  await page.route('**/api/v1/topics', route => route.fulfill({ status: 200, json: { topics: [] } }));
  await page.route('**/api/v1/rooms', route => { posts++; return route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) }); });
  await page.goto('/#/rooms/new');
  await expect(page.getByRole('alert')).toContainText('There are no motions to choose from yet, so a room cannot be created.');
  await expect(page.getByRole('button', { name: 'Create room', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Back to home', exact: true })).toBeVisible();
  expect(posts).toBe(0);
});

test('pressing Create room twice sends one request', async ({ page }) => {
  await signInAs(page, 'Linh');
  await mockTopics(page);
  let posts = 0;
  let answer = () => {};
  await page.route('**/api/v1/rooms', async route => {
    posts++;
    await new Promise<void>(resolve => { answer = resolve; });
    await route.fulfill({ status: 201, json: snapshot({ status: 'LOBBY' }) });
  });
  await mockRoom(page, snapshot({ status: 'LOBBY' }));
  await page.goto('/#/rooms/new');
  await page.getByRole('button', { name: 'Create room', exact: true }).dblclick();
  await expect.poll(() => posts).toBe(1);
  answer();
  await expect(page).toHaveURL(new RegExp(`#/rooms/${roomId}$`));
  expect(posts).toBe(1);
});

for (const [name, answer] of [['a lost', 'abort'], ['an unreadable', { status: 201, json: { created: true } }]] as const) {
  test(`${name} answer is shown as unconfirmed and never sent again by itself`, async ({ page }) => {
    await signInAs(page, 'Linh');
    await mockTopics(page);
    let posts = 0;
    await page.route('**/api/v1/rooms', route => { posts++; return answer === 'abort' ? route.abort() : route.fulfill(answer); });
    await page.goto('/#/rooms/new');
    await page.getByRole('button', { name: 'Create room', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('We could not confirm the room was created. If it was, it closes by itself in 30 minutes.');
    await page.waitForTimeout(500);
    expect(posts).toBe(1);
    await expect(page.getByRole('button', { name: 'Create room', exact: true })).toBeEnabled();
  });
}
