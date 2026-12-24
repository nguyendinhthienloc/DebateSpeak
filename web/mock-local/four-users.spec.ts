import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// The mock keeps its data between tests, so they run in order and the account-changing one comes last.
test.describe.configure({ mode: 'serial' });

const password = 'debate-practice';

/** Opens a person's own address (its cookies are separate) in a new tab and signs in. */
async function signIn(context: BrowserContext, name: string, secret = password) {
  const page = await context.newPage();
  await page.goto(`http://${name}.localhost:5175/#/sign-in`);
  await submit(page, name, secret);
  return page;
}

async function submit(page: Page, name: string, secret = password) {
  await page.getByLabel('Email', { exact: true }).fill(`${name}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** One desktop and one phone picture of the same screen. */
async function bothSizes(page: Page, path: (size: string) => string) {
  // A full-page picture of a scrolled page shows the hidden skip link in the middle of it.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path('desktop'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path('phone'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
}

/** Pictures to look through by eye. Not committed; `node scripts/review.mjs` clears and refills the folder. */
const picture = (folder: string, file: string) => `ui-review/${folder}/${file}.png`;

const go = (page: Page, hash: string) => page.evaluate(next => { window.location.hash = next; }, hash);

async function createRoom(page: Page) {
  await go(page, '/rooms/new');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  const code = page.locator('.invite-code');
  await expect(code).toBeVisible();
  return (await code.innerText()).replace(/\s/g, '');
}

async function join(page: Page, code: string) {
  await go(page, `/join/${code}`);
  await page.getByRole('button', { name: 'Take the open seat', exact: true }).click();
  await expect(page.getByTestId('room-view')).toHaveAttribute('data-status', 'READY');
}

async function readyByTyping(page: Page) {
  await page.getByRole('button', { name: 'Type instead', exact: true }).click();
  await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
  await page.getByRole('button', { name: "I'm ready", exact: true }).click();
}

test('the screens before signing in', async ({ page }) => {
  for (const [index, name] of ['welcome', 'sign-in', 'register', 'forgot-password', 'reset-password', 'verify-email'].entries()) {
    await page.goto(`http://linh.localhost:5175/#/${name}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await bothSizes(page, size => picture('1-before-sign-in', `${index + 1}-${name}-${size}`));
  }
});

test('four tabs of one browser stay four people after a reload', async ({ context }) => {
  const people = [];
  for (const name of ['linh', 'sam', 'mai', 'alex']) {
    const page = await signIn(context, name);
    await expect(page).toHaveURL(/#\/home$/);
    people.push(page);
  }
  for (const [index, name] of ['Linh', 'Sam', 'Mai', 'Alex'].entries()) {
    await people[index].reload();
    await expect(people[index].getByText(`Signed in as ${name}`, { exact: true })).toBeVisible();
    // Browsers offer the microphone only on a secure address.
    expect(await people[index].evaluate(() => window.isSecureContext && 'mediaDevices' in navigator)).toBe(true);
  }
});

test('two rooms run at once, and a third person is refused', async ({ context }) => {
  // Two whole debates, four people and two pages of history: about 30 s on a quiet machine.
  test.setTimeout(90_000);
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('2-two-rooms', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const sam = await signIn(context, 'sam');
  const mai = await signIn(context, 'mai');
  const alex = await signIn(context, 'alex');
  for (const page of [linh, sam, mai, alex]) await expect(page).toHaveURL(/#\/home$/);
  await expect(linh.locator('.history-row')).toHaveCount(3);
  await shot(linh, '1-home');
  await expect(alex.getByText('No debates yet. Your first one will appear here.', { exact: true })).toBeVisible();
  await shot(alex, '1a-home-empty');
  await go(linh, '/rooms/new');
  await expect(linh.getByRole('button', { name: 'Create room', exact: true })).toBeVisible();
  await shot(linh, '2-create');

  const first = await createRoom(linh);
  await shot(linh, '3-invite');
  await join(sam, first);
  await go(mai, `/join/${first}`);
  await expect(mai.getByText('This room already has two debaters')).toBeVisible();
  await shot(mai, '4-room-full');

  const second = await createRoom(mai);
  await join(alex, second);
  await expect(linh.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  await shot(linh, '5-agree');

  await readyByTyping(linh);
  await readyByTyping(sam);
  await expect(linh.getByText('Typed debate · no audio', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(linh.getByTestId('countdown')).toHaveCount(0, { timeout: 8000 });
  // The other pair is still deciding: one room going live changes nothing in the other.
  await expect(alex.getByTestId('room-view')).toHaveAttribute('data-status', 'READY');

  await sam.getByRole('textbox', { name: 'Type your turn' }).fill('Cities were here before cars.');
  await sam.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(linh.getByTestId('spotlight-text')).toHaveText('Cities were here before cars.', { timeout: 8000 });
  await shot(linh, '6-live');

  // Linh asks for more time; Sam accepts, and both clocks move past the 10 minutes they started with.
  await linh.getByRole('button', { name: 'End debate', exact: true }).click();
  await shot(linh, '6a-end-choices');
  await linh.getByRole('button', { name: 'Ask for 2 more minutes', exact: true }).click();
  await expect(linh.getByText('Asked Sam for 2 more minutes', { exact: true })).toBeVisible();
  await linh.screenshot({ path: picture('2-two-rooms', '6b-asked') });
  const more = sam.getByRole('group', { name: 'Linh asks for 2 more minutes', exact: true });
  await expect(more).toBeVisible({ timeout: 7000 });
  await shot(sam, '6c-more-time');
  await more.getByRole('button', { name: 'Accept', exact: true }).click();
  for (const page of [linh, sam]) {
    await expect(page.getByText('2 minutes added', { exact: true })).toBeVisible({ timeout: 4000 });
    await expect(page.getByTestId('clock-digits')).toHaveText(/^1[01]:/);
  }
  await linh.getByRole('button', { name: 'End debate', exact: true }).click();
  await linh.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(sam.getByText('Linh ended the debate.', { exact: true })).toBeVisible({ timeout: 8000 });
  await shot(sam, '7-wrap');

  // The second pair finishes with a concession.
  await readyByTyping(mai);
  await readyByTyping(alex);
  await expect(alex.getByText('The floor is open', { exact: true })).toBeVisible({ timeout: 15_000 });
  // On a phone the typed turns lie over the dock, so the pictures of it need them closed.
  await alex.getByRole('button', { name: 'Close', exact: true }).click();
  await alex.getByRole('button', { name: 'End debate', exact: true }).click();
  await shot(alex, '8-end-choices');
  await alex.getByRole('button', { name: 'Concede the motion', exact: true }).click();
  await shot(alex, '9-concede');
  await alex.getByRole('button', { name: 'Concede the motion', exact: true }).click();
  await expect(alex.getByText('You conceded the motion.', { exact: true })).toBeVisible();
  await expect(mai.getByText('Alex conceded the motion.', { exact: true })).toBeVisible({ timeout: 8000 });
  await shot(mai, '10-conceded');

  // The debate that just ended is the newest row for both, and Linh's 24 debates take two pages.
  await go(alex, '/profile/history');
  await expect(alex.locator('.history-row')).toHaveCount(1);
  await expect(alex.locator('.history-row')).toContainText('Conceded');
  await go(linh, '/home');
  await linh.getByRole('link', { name: 'See all', exact: true }).click();
  await expect(linh.getByRole('heading', { name: 'Debate history', exact: true })).toBeFocused();
  await expect(linh.locator('.history-row')).toHaveCount(20);
  await shot(linh, '11-history');
  await linh.getByRole('button', { name: 'Show more', exact: true }).click();
  await expect(linh.locator('.history-row')).toHaveCount(24);
});

test('a moderator changes the motions, and a learner browses them', async ({ context }) => {
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('5-motions', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const alex = await signIn(context, 'alex');
  for (const page of [linh, alex]) await expect(page).toHaveURL(/#\/home$/);
  await go(linh, '/rooms/new');
  await linh.getByRole('radio', { name: /Homework should be optional/ }).check({ force: true });
  await shot(linh, '1-create');

  await go(alex, '/admin/topics');
  await shot(alex, '2-manage');
  const row = alex.getByRole('listitem').filter({ hasText: 'Homework should be optional' });
  await row.getByRole('button', { name: /^Retire/ }).click();
  await row.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(alex.getByText('Motion retired.', { exact: true })).toBeVisible();
  await alex.getByRole('button', { name: 'Add a motion', exact: true }).click();
  await alex.getByLabel('Motion', { exact: true }).fill('Zoos should close');
  await alex.getByLabel('Category', { exact: true }).fill('Environment');
  await alex.getByRole('radio', { name: 'B1', exact: true }).check({ force: true });
  await alex.getByLabel('Useful words (optional)', { exact: true }).fill('captivity\nwildlife');
  await shot(alex, '3-add');
  await alex.getByRole('button', { name: 'Save motion', exact: true }).click();
  await expect(alex.getByText('Motion added.', { exact: true })).toBeVisible();

  // Linh still has the old list: the server refuses, and nothing is chosen for Linh.
  await linh.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(linh.getByText('That motion is no longer available. Choose another one.', { exact: true })).toBeVisible();
  await shot(linh, '4-retired');
  await linh.getByRole('link', { name: 'Browse all motions', exact: true }).click();
  await shot(linh, '5-browse');
  await linh.getByRole('searchbox', { name: 'Search motions', exact: true }).fill('zebra');
  await shot(linh, '6-no-match');
  await linh.getByRole('searchbox', { name: 'Search motions', exact: true }).fill('zoo');
  await linh.getByRole('button', { name: /Zoos should close/ }).click();
  await expect(linh.getByText('Useful words: captivity, wildlife', { exact: true })).toBeVisible();
  await linh.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(linh.locator('.invite-code')).toBeVisible();
  // Finished debates keep the motion that was retired.
  await go(linh, '/profile/history');
  await expect(linh.locator('.history-row').filter({ hasText: 'Homework should be optional' }).first()).toBeVisible();
});

test('a finished debate can be read and downloaded', async ({ context }) => {
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('6-transcript', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  // Four seeded debates have spoken lines; this is the newest, whose report is still being written.
  await expect(linh).toHaveURL(/#\/home$/);
  await go(linh, '/profile/history');
  await linh.locator('.history-row').filter({ hasText: 'Report in progress' }).getByRole('link', { name: /^Read transcript/ }).click();
  await expect(linh.getByRole('list', { name: 'Transcript' }).getByRole('listitem')).toHaveCount(5);
  await shot(linh, '1-transcript');
  const [file] = await Promise.all([linh.waitForEvent('download'), linh.getByRole('button', { name: 'Download Markdown', exact: true }).click()]);
  expect(file.suggestedFilename()).toMatch(/^debate-\d{4}-\d\d-\d\d\.md$/);

  const sam = await signIn(context, 'sam');
  await expect(sam).toHaveURL(/#\/home$/);
  await join(sam, await createRoom(linh));
  await expect(linh.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  await readyByTyping(linh);
  await readyByTyping(sam);
  await linh.getByLabel('Type your turn', { exact: true }).fill('Social media steals sleep.', { timeout: 15_000 });
  await linh.getByRole('button', { name: 'Send', exact: true }).click();
  await linh.getByRole('button', { name: 'End debate', exact: true }).click();
  await linh.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(sam.getByRole('link', { name: 'Read the transcript', exact: true })).toBeVisible({ timeout: 8000 });
  await shot(sam, '2-wrap-up');
  await sam.getByRole('link', { name: 'Read the transcript', exact: true }).click();
  await expect(sam.getByText('Social media steals sleep.', { exact: true })).toBeVisible();
  // Mai was not there.
  const mai = await signIn(context, 'mai');
  await expect(mai).toHaveURL(/#\/home$/);
  await go(mai, new URL(sam.url()).hash.slice(1));
  await expect(mai.getByText('This transcript is not available.', { exact: true })).toBeVisible();
});

test('a feedback report opens from history, and a wrong line can be marked', async ({ context }) => {
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('8-feedback', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  await expect(linh).toHaveURL(/#\/home$/);
  await go(linh, '/profile/history');
  const reports = linh.getByRole('link', { name: /^Open report/ });
  await expect(reports).toHaveCount(4);
  // Three finished reports are enough to compare.
  await expect(linh.getByRole('region', { name: 'Your progress', exact: true }).getByRole('list', { name: /^Speaking/ }).getByRole('listitem')).toHaveCount(4);
  await shot(linh, '1-history');
  await reports.first().click();
  const evidence = linh.getByRole('region', { name: 'Evidence', exact: true });
  await expect(evidence).toContainText('This part could not be made.');
  await shot(linh, '2-parts-missing');
  await linh.getByRole('button', { name: 'Try the missing parts again', exact: true }).click();
  await expect(evidence).toContainText('This part is still being written.');
  await linh.getByRole('button', { name: 'Check again', exact: true }).click();
  await expect(evidence.getByRole('article')).toHaveCount(2);

  await go(linh, '/profile/history');
  await reports.nth(1).click();
  // The sample has one note with words nobody said.
  await expect(linh.getByText('1 item was left out because its quote is not in the transcript.', { exact: true })).toBeVisible();
  await expect(linh.getByText('Must not be shown.')).toHaveCount(0);
  await shot(linh, '3-report');
  await linh.getByText('Show scores', { exact: true }).first().click();
  await shot(linh, '4-scores');
  const line = linh.getByRole('list', { name: 'Transcript', exact: true }).getByRole('listitem').first();
  await line.getByRole('button', { name: /^Not what I said/ }).click();
  await expect(line).toContainText('Marked as wrong.');
  await expect(linh.getByText(/left out because their line is marked as wrong/)).toBeVisible();
  await shot(linh, '5-line-marked');
  await line.getByRole('button', { name: /^Undo/ }).click();

  // Sam gets notes about Sam's lines, and cannot mark Linh's. Mai was not there.
  const sam = await signIn(context, 'sam');
  await expect(sam).toHaveURL(/#\/home$/);
  await go(sam, new URL(linh.url()).hash.slice(1));
  await expect(sam.getByRole('region', { name: 'Language', exact: true }).getByRole('article')).toContainText('Tired students can still do');
  await expect(sam.getByRole('list', { name: 'Transcript', exact: true }).getByRole('button', { name: /^Not what I said/ })).toHaveCount(2);
  const mai = await signIn(context, 'mai');
  await expect(mai).toHaveURL(/#\/home$/);
  await go(mai, new URL(linh.url()).hash.slice(1));
  await expect(mai.getByText('This feedback report is not available.', { exact: true })).toBeVisible();
});

test('a report reaches the moderator, who ends the debate for both', async ({ context }) => {
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('4-report', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const mai = await signIn(context, 'mai');
  const alex = await signIn(context, 'alex');
  for (const page of [linh, mai, alex]) await expect(page).toHaveURL(/#\/home$/);
  await join(mai, await createRoom(linh));
  await expect(linh.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  await readyByTyping(linh);
  await readyByTyping(mai);
  await linh.getByRole('button', { name: 'Audio settings', exact: true }).click({ timeout: 15_000 });
  await shot(linh, '1-audio-settings');
  await linh.getByRole('button', { name: 'Report a problem', exact: true }).click();
  await linh.getByLabel('What is the problem?', { exact: true }).selectOption({ label: 'Insults or harassment' });
  await linh.getByLabel('What happened? (optional)', { exact: true }).fill('Mai keeps insulting me.');
  await shot(linh, '2-report-form');
  await linh.getByRole('button', { name: 'Send report', exact: true }).click();
  await expect(linh.getByText('Report sent. A moderator will review it.', { exact: true })).toBeVisible();

  await go(alex, '/admin/reports');
  await expect(alex.locator('.session-item')).toHaveCount(2);
  await expect(alex.locator('.session-item').first()).toContainText('Live now');
  await shot(alex, '3-queue');
  await alex.getByRole('button', { name: 'Review Report about Mai', exact: true }).click();
  await alex.getByLabel('Outcome', { exact: true }).selectOption({ label: 'End the debate' });
  await alex.getByLabel('Reason for this decision', { exact: true }).fill('Insults during the debate');
  await alex.getByRole('button', { name: 'Save decision', exact: true }).click();
  await shot(alex, '4-decision');
  await alex.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(alex.getByText('Debate ended.', { exact: true })).toBeVisible();
  await expect(alex.locator('.session-item')).toHaveCount(1);
  for (const page of [linh, mai]) await expect(page.getByText('A moderator ended the debate.', { exact: true })).toBeVisible({ timeout: 8000 });
  expect(await mai.locator('main').innerText()).not.toMatch(/insult|report sent/i);
  await mai.getByRole('button', { name: 'Report a problem', exact: true }).click();
  await shot(mai, '5-wrap-report');
});

test('timed turns by voice: the turn mute, a point of information and its 15 seconds', async ({ context }) => {
  test.setTimeout(150_000);
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('3-timed-turns', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const sam = await signIn(context, 'sam');
  for (const page of [linh, sam]) await expect(page).toHaveURL(/#\/home$/);
  await go(linh, '/rooms/new');
  await linh.getByRole('radio', { name: 'Timed turns', exact: true }).check({ force: true });
  await linh.getByRole('radio', { name: 'For', exact: true }).check({ force: true });
  await linh.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(linh.locator('.invite-code')).toBeVisible();
  await join(sam, (await linh.locator('.invite-code').innerText()).replace(/\s/g, ''));
  await expect(linh.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  for (const page of [linh, sam]) {
    await page.bringToFront();
    await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
    await page.getByRole('button', { name: 'Test microphone', exact: true }).click();
    const ready = page.getByRole('button', { name: "I'm ready", exact: true });
    await expect(ready).toBeEnabled({ timeout: 10_000 });
    await ready.click();
  }

  // Opening, For: Linh speaks and Sam is muted by the turn.
  await expect(linh.getByText('Your turn · mic on', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(sam.getByText("Muted · Linh's turn", { exact: true })).toBeVisible();
  await expect(linh.getByTestId('partner-chip')).toContainText('Muted');
  await shot(sam, '1-turn-muted');

  await sam.getByRole('button', { name: 'Offer a point', exact: true }).click({ timeout: 20_000 });
  const card = linh.getByRole('group', { name: 'Sam offers a point', exact: true });
  await expect(card).toBeVisible();
  await shot(linh, '2-point-card');
  await card.getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(sam.getByText('Your point · mic on', { exact: true })).toBeVisible();
  await expect(linh.getByTestId('partner-chip')).toContainText('Live');
  await shot(sam, '3-point-open');
  await shot(linh, '4-point-partner');
  await expect(sam.getByText("Muted · Linh's turn", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(linh.getByTestId('partner-chip')).toContainText('Muted');

  // Opening, Against: the two swap.
  await expect(sam.getByText('Your turn · mic on', { exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(linh.getByText("Muted · Sam's turn", { exact: true })).toBeVisible();
  await expect(linh.getByTestId('partner-chip')).toContainText('Live');
  await linh.getByRole('button', { name: 'Audio settings', exact: true }).click();
  await linh.getByRole('checkbox', { name: 'Show captions' }).check();
  await shot(linh, '5-captions-setting');
  await linh.keyboard.press('Escape');
  // Linh's last line from her own turn can still be on screen, so look at Sam's.
  await expect(linh.locator('.spot-person').filter({ hasText: 'Sam' }).getByTestId('spotlight-caption')).toContainText('Mock caption');
  await shot(linh, '6-captions');
  await sam.getByRole('button', { name: 'End debate', exact: true }).click();
  await sam.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(linh.getByText('Sam ended the debate.', { exact: true })).toBeVisible({ timeout: 8000 });
});

test('one debate, from signing in to its feedback report', async ({ context }) => {
  // The whole learner path in one go (SCRUM-81). The mock's report is a sample and says so; no AI runs.
  test.setTimeout(90_000);
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('9-sign-in-to-report', `${name}-${file}`));
  const sam = await signIn(context, 'sam');
  const alex = await signIn(context, 'alex');
  for (const page of [sam, alex]) await expect(page).toHaveURL(/#\/home$/);
  await join(alex, await createRoom(sam));
  await expect(sam.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  await readyByTyping(sam);
  await readyByTyping(alex);
  await expect(sam.getByTestId('countdown')).toHaveCount(0, { timeout: 15_000 });
  const turns: [Page, Page, string][] = [
    [sam, alex, 'Teenagers spend four hours a day on social media.'],
    [alex, sam, 'Those hours are often spent talking to friends.'],
    [sam, alex, 'Talking to friends online is not the same as meeting them.'],
    [alex, sam, 'For shy teenagers it can be the first step.'],
  ];
  for (const [speaker, listener, text] of turns) {
    await speaker.getByRole('textbox', { name: 'Type your turn' }).fill(text);
    await speaker.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(listener.getByTestId('spotlight-text')).toHaveText(text, { timeout: 8000 });
  }
  await sam.getByRole('button', { name: 'End debate', exact: true }).click();
  await sam.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(sam.getByText('Your feedback report is ready.', { exact: true })).toBeVisible({ timeout: 8000 });
  await shot(sam, '1-wrap');
  await sam.getByRole('link', { name: 'Open the report', exact: true }).click();
  await expect(sam.getByRole('region', { name: 'Language', exact: true }).getByRole('article').first()).toContainText('Teenagers spend four');
  await shot(sam, '2-report');
  // Alex reads a report on Alex's own lines, from the same debate.
  await expect(alex.getByText('Your feedback report is ready.', { exact: true })).toBeVisible({ timeout: 8000 });
  await alex.getByRole('link', { name: 'Open the report', exact: true }).click();
  await expect(alex.getByRole('region', { name: 'Language', exact: true }).getByRole('article').first()).toContainText('Those hours are often');
});

test('a rated debate moves two private ratings, and a level is only suggested', async ({ context }) => {
  test.setTimeout(90_000);
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('11-rating', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const alex = await signIn(context, 'alex');
  const mai = await signIn(context, 'mai');
  for (const page of [linh, alex, mai]) await expect(page).toHaveURL(/#\/home$/);
  await go(linh, '/rooms/new');
  await linh.getByRole('radio', { name: 'Rated', exact: true }).check();
  await shot(linh, '1-create');
  await linh.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(linh.locator('.invite-code')).toBeVisible();
  const code = (await linh.locator('.invite-code').innerText()).replace(/\s/g, '');
  await go(alex, `/join/${code}`);
  await expect(alex.getByRole('dialog').getByText(/^Rated:/)).toBeVisible();
  await shot(alex, '2-invite');
  await join(alex, code);
  await expect(alex.getByText(/^This debate is rated\./)).toBeVisible();
  await shot(alex, '3-agree');
  await readyByTyping(linh);
  await readyByTyping(alex);
  await expect(linh.getByTestId('countdown')).toHaveCount(0, { timeout: 15_000 });
  // The sample judge needs 100 words from each of them.
  const long = (start: string) => `${start} ${'and people see it every day '.repeat(9)}`.trim();
  for (const [speaker, listener, start] of [[linh, alex, 'Cars are loud'], [alex, linh, 'Buses are loud too'], [linh, alex, 'Buses carry more people'], [alex, linh, 'Not at night']] as const) {
    await speaker.getByRole('textbox', { name: 'Type your turn' }).fill(long(start));
    await speaker.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(listener.getByTestId('spotlight-text')).toHaveText(long(start), { timeout: 8000 });
  }
  await linh.getByRole('button', { name: 'End debate', exact: true }).click();
  await linh.getByRole('button', { name: 'End for both of you', exact: true }).click();
  // Linh (1012, against 1400) scores 62 where 47 was expected; Alex (1400) scores 48 where 74 was, and a change stops at 20.
  await linh.getByRole('link', { name: 'Open the report', exact: true }).click();
  await expect(linh.getByText('Rating +15', { exact: true })).toBeVisible();
  await shot(linh, '4-report');
  await alex.getByRole('link', { name: 'Open the report', exact: true }).click({ timeout: 8000 });
  await expect(alex.getByText('Rating −20', { exact: true })).toBeVisible();
  await go(linh, '/profile');
  await expect(linh.getByText('B1 · Rating 1027')).toBeVisible();
  await shot(linh, '5-profile');

  // Nothing changes until Mai says so. Mai stays at A2 here, as the next tests expect.
  await go(mai, '/profile');
  await expect(mai.getByText('A2 · Rating 1003')).toBeVisible();
  await expect(mai.getByRole('button', { name: 'Change my level to B1', exact: true })).toBeVisible();
  await shot(mai, '6-suggestion');
});

test('a classmate listens, and a debater stops it', async ({ context }) => {
  test.setTimeout(90_000);
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('10-listeners', `${name}-${file}`));
  const linh = await signIn(context, 'linh');
  const sam = await signIn(context, 'sam');
  const mai = await signIn(context, 'mai');
  for (const page of [linh, sam, mai]) await expect(page).toHaveURL(/#\/home$/);
  const seat = await createRoom(linh);
  await linh.getByRole('switch', { name: 'Allow listeners', exact: true }).click();
  const code = (await linh.locator('.listener-code').innerText()).replace(/\s/g, '');
  await shot(linh, '1-invite');

  await go(mai, `/watch/${code}`);
  await expect(mai.getByRole('dialog', { name: 'Listen to Linh', exact: true })).toBeVisible();
  await shot(mai, '2-dialog');
  await mai.getByRole('button', { name: 'Listen', exact: true }).click();
  await expect(mai.getByRole('heading', { name: 'Waiting for the debate to start', exact: true })).toBeVisible();
  await shot(mai, '3-waiting');

  await join(sam, seat);
  await expect(linh.getByTestId('room-view')).toHaveAttribute('data-status', 'READY', { timeout: 8000 });
  await shot(linh, '4-agree');
  for (const page of [linh, sam]) {
    await page.bringToFront();
    await page.getByRole('checkbox', { name: 'Let listeners hear this debate' }).check();
    await page.getByRole('checkbox', { name: 'I agree for this debate' }).check();
    await page.getByRole('button', { name: 'Test microphone', exact: true }).click();
    const ready = page.getByRole('button', { name: "I'm ready", exact: true });
    await expect(ready).toBeEnabled({ timeout: 10_000 });
    await ready.click();
  }

  await expect(linh.getByText('1 listening: Mai', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(mai.getByText('Listening · you cannot speak', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(linh.getByTestId('partner-chip')).toContainText('Live', { timeout: 10_000 });
  await expect(linh.getByTestId('partner-chip')).toContainText('Sam');
  // Both fake microphones beep; with Linh muted, only Sam is heard.
  await linh.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(mai.getByTestId('spotlight-name')).toHaveText('Sam', { timeout: 10_000 });
  await shot(linh, '5-stage');
  await shot(mai, '6-listening');

  await sam.getByRole('button', { name: 'Stop listeners', exact: true }).click();
  await expect(sam.getByText('Listeners stopped by you', { exact: true })).toBeVisible();
  await expect(mai.getByRole('heading', { name: 'Sam stopped sharing this debate', exact: true })).toBeVisible({ timeout: 8000 });
  await expect(linh.getByText('Listeners stopped by Sam', { exact: true })).toBeVisible({ timeout: 8000 });
  await expect(linh.getByTestId('partner-chip')).toContainText('Live');
  await shot(mai, '7-stopped');
  // The old link lets nobody back in.
  await go(mai, `/watch/${code}`);
  await expect(mai.getByRole('dialog', { name: 'Linh and Sam have not agreed to listeners', exact: true })).toBeVisible();
  await sam.getByRole('button', { name: 'End debate', exact: true }).click();
  await sam.getByRole('button', { name: 'End for both of you', exact: true }).click();
  await expect(linh.getByText('Sam ended the debate.', { exact: true })).toBeVisible({ timeout: 8000 });
});

test('sessions, suspension and deletion work between accounts', async ({ context, browser }) => {
  const shot = (page: Page, name: string) => bothSizes(page, file => picture('7-accounts', `${name}-${file}`));
  const mai = await signIn(context, 'mai');
  await expect(mai).toHaveURL(/#\/home$/);
  const elsewhere = await browser.newContext();
  const maiElsewhere = await signIn(elsewhere, 'mai');
  await expect(maiElsewhere).toHaveURL(/#\/home$/);

  await go(mai, '/profile');
  await expect(mai.getByRole('region', { name: 'Your details', exact: true })).toContainText('Mai');
  await shot(mai, '1-profile');
  await mai.getByRole('button', { name: 'Edit profile', exact: true }).click();
  await expect(mai.getByLabel('Display name', { exact: true })).toHaveValue('Mai');
  await shot(mai, '1-profile-edit');
  await go(mai, '/profile/history');
  await expect(mai.locator('.history-row').first()).toBeVisible();
  await shot(mai, '1-profile-history');
  await go(mai, '/account/sessions');
  await expect(mai.getByText('This device', { exact: true })).toHaveCount(1);
  await shot(mai, '2-sessions');
  const rows = mai.locator('.session-item');
  const before = await rows.count();
  expect(before).toBeGreaterThan(1);
  // The newest other session is the one that just signed in elsewhere.
  await rows.last().getByRole('button', { name: /^Sign out / }).click();
  await mai.getByRole('button', { name: 'Confirm sign out', exact: true }).click();
  await expect(rows).toHaveCount(before - 1);
  await go(maiElsewhere, '/profile');
  await expect(maiElsewhere).toHaveURL(/#\/sign-in$/);

  const alex = await signIn(context, 'alex');
  await expect(alex).toHaveURL(/#\/home$/);
  await go(alex, '/admin/users');
  await alex.getByLabel('Account email').fill('mai@example.com');
  await alex.getByRole('button', { name: 'Find account', exact: true }).click();
  await alex.getByLabel('Reason for suspension').fill('Testing the mock');
  await shot(alex, '3-admin');
  await alex.getByRole('button', { name: 'Suspend account', exact: true }).click();
  await alex.getByRole('button', { name: 'Confirm suspension', exact: true }).click();
  await expect(alex.getByText(/Account suspended/)).toBeVisible();
  await go(mai, '/profile');
  await expect(mai).toHaveURL(/#\/sign-in$/);
  await submit(mai, 'mai');
  await expect(mai.getByRole('alert')).toContainText('This account is suspended.');
  await alex.getByRole('button', { name: 'Reactivate account', exact: true }).click();
  await expect(alex.getByText('Account reactivated.', { exact: true })).toBeVisible();
  await submit(mai, 'mai');
  await expect(mai).toHaveURL(/#\/home$/);

  await go(mai, '/account/delete');
  await mai.getByRole('checkbox').check();
  await mai.getByLabel('Password', { exact: true }).fill(password);
  await shot(mai, '4-delete');
  await mai.getByRole('button', { name: 'Delete my account', exact: true }).click();
  await expect(mai.getByText(/Your account is deleted/)).toBeVisible();
  await submit(mai, 'mai');
  await expect(mai.getByRole('alert')).toContainText('Email or password is incorrect.');
  await elsewhere.close();
});
