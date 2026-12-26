import { expect, test, type Page } from '@playwright/test';
import type { Transcript } from '../src/rooms/contracts';
import { safeLink, shownFeedback, shownVerdict, type Feedback } from '../src/rooms/feedback';
import { transcriptFile } from '../src/rooms/transcriptFile';
import { linhId, mockRoom, roomId, samId, signInAs, snapshot } from './helpers/rooms';

const motion = 'Cities should ban private cars from the centre';
const transcript = {
  status: 'COMPLETE', motion, started_at: '2026-12-03T10:00:00Z',
  participants: [{ user_id: linhId, display_name: 'Linh', side: 'FOR' }, { user_id: samId, display_name: 'Sam', side: 'AGAINST' }],
  lines: [
    { id: 'l1', user_id: linhId, at_ms: 4000, source: 'SPOKEN', text: 'Cars is bad because it reduce clean air.', flagged: false },
    { id: 's1', user_id: samId, at_ms: 21_000, source: 'SPOKEN', text: 'Buses do not run at night.', flagged: false },
    { id: 'l2', user_id: linhId, at_ms: 38_000, source: 'SPOKEN', text: 'One bus carries fifty people.', flagged: false },
    { id: 'l3', user_id: linhId, at_ms: 65_000, source: 'TYPED', text: 'Night buses can be added.' },
  ],
};
const score = (name: string, value: number, more: Record<string, unknown> = {}) => ({ name, score: value, reason: `Reason for ${name}.`, contested: false, ...more });
const source = { title: 'City transport figures', publisher: 'Example Institute', url: 'https://example.org/buses', snippet: 'A full bus carries about fifty people.' };
const feedback = {
  motion, can_retry: false,
  summary: { status: 'READY', text: 'Your position was clear. Two of your three points had no evidence.', judge: 'AI judge v1', evaluators: 1, scores: [score('ARGUMENT_QUALITY', 62), score('REBUTTAL', 48, { contested: true })] },
  language: {
    status: 'READY', scores: [score('GRAMMAR', 55)],
    metrics: { words: 212, words_per_minute: 118, fillers_per_100_words: 4.2, pauses: 9, longest_pause_ms: 2400, talk_share: 0.54, lexical_diversity: null, words_per_sentence: 9.5 },
    notes: [{ id: 'n1', kind: 'GRAMMAR', quote: { line_id: 'l1', text: 'it reduce clean air' }, problem: "Use -s with 'it' in the present simple.", repair: 'it reduces clean air' }],
  },
  argument: {
    status: 'READY',
    points: [
      { id: 'p1', quote: { line_id: 's1', text: 'Buses do not run at night' }, outcome: 'ANSWERED', answer: { line_id: 'l3', text: 'Night buses can be added' }, comment: 'This answers the point, but gives no cost.' },
      { id: 'p2', quote: { line_id: 'l2', text: 'One bus carries fifty people' }, outcome: 'NO_ANSWER', answer: null, comment: '' },
    ],
    notes: [{ id: 'n2', kind: 'FALLACY', quote: { line_id: 'l1', text: 'Cars is bad because' }, problem: 'Possible hasty generalisation.', repair: 'Name one street or city where this happened.' }],
  },
  evidence: {
    status: 'READY',
    claims: [
      { id: 'c1', quote: { line_id: 'l2', text: 'One bus carries fifty people' }, claim: 'One city bus can carry fifty people.', verdict: 'SUPPORTED', contested: false, assessments: [{ by: 'EVALUATOR', verdict: 'SUPPORTED', confidence: 0.7, reason: 'The source gives the same number.' }], sources: [source] },
    ],
  },
  practice: { status: 'READY', drills: [{ id: 'd1', title: 'It + verb-s', task: "Say five sentences about buses that start with 'it'.", note_id: 'n1' }] },
};
type Json = Record<string, unknown>;

async function open(page: Page, overrides: Json = {}, text: Json = transcript) {
  await signInAs(page, 'Linh');
  const server = { status: 200, body: { ...feedback, ...overrides } as Json, text, flagStatus: 200, flags: [] as string[], retries: 0, retryStatus: 200 };
  await page.route(`**/api/v1/rooms/${roomId}/feedback`, route => route.fulfill({ status: server.status, json: server.status === 200 ? server.body : {} }));
  await page.route(`**/api/v1/rooms/${roomId}/feedback/retry`, route => {
    server.retries += 1;
    return route.fulfill({ status: server.retryStatus, json: server.retryStatus === 200 ? server.body : {} });
  });
  await page.route(`**/api/v1/rooms/${roomId}/transcript`, route => route.fulfill({ status: 200, json: server.text }));
  await page.route(`**/api/v1/rooms/${roomId}/transcript/*/flag`, route => {
    const id = route.request().url().split('/').at(-2);
    const flagged = route.request().method() === 'PUT';
    server.flags.push(`${route.request().method()} ${id}`);
    const line = transcript.lines.find(item => item.id === id);
    if (server.flagStatus === 200) server.text = { ...server.text, lines: (server.text.lines as Json[]).map(item => (item.id === id ? { ...item, flagged } : item)) };
    return route.fulfill({ status: server.flagStatus, json: server.flagStatus === 200 ? { ...line, flagged } : {} });
  });
  await page.goto(`/#/feedback/${roomId}`);
  return server;
}
const part = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const line = (page: Page, text: string) => page.getByRole('list', { name: 'Transcript', exact: true }).getByRole('listitem').filter({ hasText: text });

const shown = (overrides: Json = {}, text: Json = transcript) =>
  shownFeedback({ ...feedback, ...overrides } as unknown as Feedback, text as unknown as Transcript, linhId);

test('a quote must be in its line letter for letter, and a note must be about your own words', () => {
  const note = feedback.language.notes[0];
  const withNote = (quote: Json) => shown({ language: { ...feedback.language, notes: [{ ...note, quote }] } });
  expect(shown()).toMatchObject({ unsupported: 0, flagged: 0 });
  for (const quote of [{ line_id: 'l1', text: 'it reduces clean air' }, { line_id: 'l1', text: ' ' }, { line_id: 'gone', text: 'it reduce clean air' }, { line_id: 's1', text: 'Buses do not run' }]) {
    const result = withNote(quote);
    expect(result.languageNotes).toEqual([]);
    expect(result.unsupported).toBe(1);
    // The drill was built on that note.
    expect(result.drills).toEqual([]);
  }
});

test('an answer must be the other person’s real words, or the whole point goes', () => {
  const [point] = feedback.argument.points;
  for (const answer of [{ line_id: 's1', text: 'Buses do not run' }, { line_id: 'l3', text: 'invented' }, null]) {
    const result = shown({ argument: { ...feedback.argument, points: [{ ...point, answer }] } });
    expect(result.points).toEqual([]);
    expect(result.unsupported).toBe(1);
  }
});

test('items on a flagged line go, and are counted apart', () => {
  const result = shown({}, { ...transcript, lines: transcript.lines.map(item => (item.id === 'l1' ? { ...item, flagged: true } : item)) });
  expect(result).toMatchObject({ unsupported: 0, flagged: 2, languageNotes: [], argumentNotes: [], drills: [] });
});

test('without a source there is no verdict, and only web links open', () => {
  expect(shownVerdict('CONTRADICTED', 0)).toBe('INSUFFICIENT_EVIDENCE');
  expect(shownVerdict('NOT_VERIFIABLE', 0)).toBe('NOT_VERIFIABLE');
  expect(shownVerdict('CONTRADICTED', 1)).toBe('CONTRADICTED');
  expect(safeLink('https://example.org/a')).toBe('https://example.org/a');
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'not a link']) expect(safeLink(url)).toBeUndefined();
});

test('a downloaded transcript says which lines were marked as wrong', () => {
  const file = transcriptFile({ ...transcript, lines: [{ ...transcript.lines[0], flagged: true }, transcript.lines[1]] } as unknown as Transcript, 'text');
  expect(file.content).toContain('Linh (For, marked as wrong by the speaker): Cars is bad');
  expect(file.content).toContain('Sam (Against): Buses');
});

test('every part is there, and each note has the quote, what happened and what to try', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Feedback report');
  await expect(page.getByText('Written by AI from the transcript of this debate. Both can be wrong.', { exact: true })).toBeVisible();
  for (const name of ['Summary', 'Language', 'Argument', 'Evidence', 'Practice next', 'Transcript']) await expect(part(page, name)).toBeVisible();
  const note = part(page, 'Language').getByRole('article');
  await expect(note).toContainText('it reduce clean air');
  await expect(note).toContainText("Use -s with 'it' in the present simple.");
  await expect(note).toContainText('it reduces clean air');
  await expect(part(page, 'Language')).toContainText('118');
  await expect(part(page, 'Language').getByRole('definition').filter({ hasText: 'Not enough data' })).toHaveCount(1);
  await expect(part(page, 'Argument')).toContainText('No answer in the saved transcript');
  await expect(part(page, 'Argument')).toContainText('Night buses can be added');
  await expect(part(page, 'Practice next')).toContainText('It + verb-s');
});

test('scores wait until asked for, are only your own, and say what they are not', async ({ page }) => {
  await open(page);
  const summary = part(page, 'Summary');
  await expect(summary).toContainText('Your position was clear.');
  await expect(summary.getByText('62', { exact: true })).toBeHidden();
  await summary.getByText('Show scores', { exact: true }).click();
  await expect(summary.getByText('62', { exact: true })).toBeVisible();
  await expect(summary).toContainText('Reason for ARGUMENT_QUALITY.');
  await expect(summary).toContainText('Contested');
  await expect(summary).toContainText('Scores are one aid to reflection. They do not measure you or certify your English level.');
  await expect(summary).toContainText('One AI judge (AI judge v1)');
  expect(await page.locator('main').innerText()).not.toMatch(/winner|you won|you lost|total score/i);
});

test('the summary says when some scores are missing', async ({ page }) => {
  const names = ['ARGUMENT_QUALITY', 'RELEVANCE', 'EVIDENCE', 'REASONING', 'REBUTTAL', 'COUNTERARGUMENTS'];
  const summary = part(page, 'Summary');
  const server = await open(page, { summary: { ...feedback.summary, scores: names.slice(0, 5).map(name => score(name, 60)) } });
  await expect(summary).toContainText('Your position was clear.');
  await expect(summary.getByText('Some scores are missing because there was too little evidence.')).toBeVisible();

  server.body = { ...feedback, summary: { ...feedback.summary, scores: [] } };
  await page.reload();
  await expect(summary.getByText('There are no scores because there was too little evidence.')).toBeVisible();

  server.body = { ...feedback, summary: { ...feedback.summary, scores: names.map(name => score(name, 60)) } };
  await page.reload();
  await expect(summary.getByText('Show scores', { exact: true })).toBeVisible();
  await expect(summary).not.toContainText('too little evidence');
});

test('an invented quote is left out and the page says so', async ({ page }) => {
  const notes = [...feedback.language.notes, { id: 'n9', kind: 'GRAMMAR', quote: { line_id: 'l1', text: 'I never said this' }, problem: 'x', repair: 'y' }];
  await open(page, { language: { ...feedback.language, notes } });
  await expect(page.getByText('1 item was left out because its quote is not in the transcript.', { exact: true })).toBeVisible();
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(1);
  await expect(page.getByText('I never said this')).toHaveCount(0);
});

test('verdicts are words; disagreement shows both checkers; no source means insufficient evidence', async ({ page }) => {
  const [claim] = feedback.evidence.claims;
  await open(page, { evidence: { status: 'READY', claims: [
    claim,
    { ...claim, id: 'c2', contested: true, verdict: 'PARTIALLY_SUPPORTED', assessments: [
      { by: 'EVALUATOR', verdict: 'PARTIALLY_SUPPORTED', confidence: 0.7, reason: 'Part of it.' }, { by: 'SKEPTIC', verdict: 'INSUFFICIENT_EVIDENCE', confidence: 0.65, reason: 'No size given.' }] },
    { ...claim, id: 'c3', verdict: 'CONTRADICTED', sources: [] },
    { ...claim, id: 'c4', sources: [{ ...source, url: 'javascript:alert(1)' }] },
  ] } });
  const claims = part(page, 'Evidence').getByRole('article');
  await expect(part(page, 'Evidence')).toContainText('Read the source yourself before you use a claim.');
  await expect(claims.nth(0)).toContainText('Supported');
  await expect(claims.nth(0)).toContainText('A full bus carries about fifty people.');
  await expect(claims.nth(0).getByRole('link', { name: /City transport figures/ })).toHaveAttribute('href', 'https://example.org/buses');
  await expect(claims.nth(1)).toContainText('Contested');
  await expect(claims.nth(1)).toContainText('Partially supported');
  await expect(claims.nth(1)).toContainText('No size given.');
  await expect(claims.nth(2)).toContainText('Insufficient evidence');
  await expect(claims.nth(2)).toContainText('No sources were found.');
  await expect(claims.nth(2)).not.toContainText('Contradicted');
  await expect(claims.nth(3)).toContainText('City transport figures');
  await expect(claims.nth(3).getByRole('link')).toHaveCount(0);
});

test('an opinion card says it was not searched', async ({ page }) => {
  const [claim] = feedback.evidence.claims;
  const bare = { ...claim, verdict: 'NOT_VERIFIABLE', assessments: [], sources: [] };
  await open(page, { evidence: { status: 'READY', claims: [
    { ...bare, why: 'OPINION' }, { ...bare, id: 'c2', why: 'PREDICTION' }, { ...bare, id: 'c3', verdict: 'INSUFFICIENT_EVIDENCE', why: 'NO_RESULTS' }, { ...claim, id: 'c4', why: null }] } });
  const claims = part(page, 'Evidence').getByRole('article');
  await expect(claims.nth(0)).toContainText('This is an opinion, so it was not checked.');
  await expect(claims.nth(1)).toContainText('This is a prediction, so it was not checked.');
  for (const index of [0, 1]) await expect(claims.nth(index)).not.toContainText('No sources were found.');
  await expect(claims.nth(2)).toContainText('No sources were found.');
  await expect(claims.nth(3)).toContainText('Supported');
});

test('a claim whose check failed says so, next to a finished verdict', async ({ page }) => {
  const [claim] = feedback.evidence.claims;
  await open(page, { evidence: { status: 'READY', claims: [claim, { ...claim, id: 'c2', verdict: 'NOT_VERIFIABLE', assessments: [], sources: [], checked: false }] } });
  const claims = part(page, 'Evidence').getByRole('article');
  await expect(claims.nth(0)).toContainText('Supported');
  await expect(claims.nth(1)).toContainText('Not checked');
  await expect(claims.nth(1)).not.toContainText('Not verifiable');
  await expect(claims.nth(1)).not.toContainText('No sources were found.');
});

test('a claim as the fact-check stage writes it: confidence as a word or not at all, no publisher, no snippet', async ({ page }) => {
  // FG-08 gives no number for confidence (Python stage) or LOW/MEDIUM/HIGH (Java endpoint), and no publisher.
  const [claim] = feedback.evidence.claims;
  const plain = { title: 'City transport figures', url: 'https://example.org/buses', snippet: '' };
  await open(page, { evidence: { status: 'READY', claims: [{ ...claim, contested: true, sources: [plain], assessments: [
    { by: 'EVALUATOR', verdict: 'SUPPORTED', confidence: 'MEDIUM', reason: 'The source gives the same number.' },
    { by: 'SKEPTIC', verdict: 'PARTIALLY_SUPPORTED', reason: 'The source counts full buses only.' }] }] } });
  const card = part(page, 'Evidence').getByRole('article');
  await expect(card).toContainText('It rates its own confidence as medium.');
  await expect(card).toContainText('The source counts full buses only.');
  await expect(card.getByText(/confidence at/)).toHaveCount(0);
  await expect(card.locator('.feedback-sources blockquote')).toHaveCount(0);
  await expect(card.getByRole('link', { name: /City transport figures/ })).toBeVisible();
});

test('missing and unfinished parts say so; retry and check again bring them in', async ({ page }) => {
  const server = await open(page, { can_retry: true, evidence: { status: 'UNAVAILABLE' }, practice: { status: 'PROCESSING' } });
  await expect(part(page, 'Evidence')).toContainText('This part could not be made.');
  await expect(part(page, 'Practice next')).toContainText('This part is still being written.');
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(1);

  server.retryStatus = 429;
  await page.getByRole('button', { name: 'Try the missing parts again', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('That did not start. Try again later. The parts you have are safe.');
  server.retryStatus = 200;
  server.body = { ...feedback, evidence: { status: 'PROCESSING' } };
  await page.getByRole('button', { name: 'Try the missing parts again', exact: true }).click();
  await expect(part(page, 'Evidence')).toContainText('This part is still being written.');
  expect(server.retries).toBe(2);
  await expect(page.getByRole('button', { name: 'Try the missing parts again', exact: true })).toHaveCount(0);

  server.body = feedback;
  await page.getByRole('button', { name: 'Check again', exact: true }).click();
  await expect(part(page, 'Evidence').getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Check again', exact: true })).toHaveCount(0);
});

test('no finding is not praise', async ({ page }) => {
  await open(page, { language: { ...feedback.language, notes: [] }, evidence: { status: 'READY', claims: [] }, practice: { status: 'READY', drills: [] } });
  await expect(part(page, 'Language')).toContainText('No notes that a quote could back up. That does not mean there were no mistakes.');
  await expect(part(page, 'Evidence')).toContainText('No claims were checked. That does not mean they are true.');
  await expect(part(page, 'Practice next')).toContainText('No drills this time.');
});

test('a line you did not say can be flagged and unflagged; its notes go and come back', async ({ page }) => {
  const server = await open(page);
  const mine = line(page, 'Cars is bad');
  await expect(line(page, 'Buses do not run at night').getByRole('button')).toHaveCount(0);
  await expect(line(page, 'Night buses can be added').getByRole('button')).toHaveCount(0);

  server.flagStatus = 500;
  await mine.getByRole('button', { name: /^Not what I said/ }).click();
  await expect(mine.getByRole('alert')).toHaveText('That was not saved. Try again.');
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(1);

  server.flagStatus = 200;
  await mine.getByRole('button', { name: /^Not what I said/ }).click();
  await expect(mine).toContainText('Marked as wrong. Notes about this line are hidden.');
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(0);
  await expect(page.getByText('2 items were left out because their line is marked as wrong.', { exact: true })).toBeVisible();
  await expect(mine.getByRole('button', { name: /^Undo/ })).toBeFocused();
  await mine.getByRole('button', { name: /^Undo/ }).click();
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(1);
  expect(server.flags).toEqual(['PUT l1', 'PUT l1', 'DELETE l1']);
});

test('flagging after a failed check again keeps the focus on the line', async ({ page }) => {
  const server = await open(page, { practice: { status: 'PROCESSING' } });
  await expect(part(page, 'Summary')).toBeVisible();
  server.status = 500;
  await page.getByRole('button', { name: 'Check again', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('The feedback report could not be loaded again. This is the last version.');
  const mine = line(page, 'Cars is bad');
  await mine.getByRole('button', { name: /^Not what I said/ }).click();
  await expect(mine.getByRole('button', { name: /^Undo/ })).toBeFocused();
});

test('the transcript page offers flagging too, only when the server supports it', async ({ page }) => {
  await open(page);
  await page.goto(`/#/transcripts/${roomId}`);
  await line(page, 'Cars is bad').getByRole('button', { name: /^Not what I said/ }).click();
  await expect(line(page, 'Cars is bad')).toContainText('Marked as wrong.');
  await page.unroute(`**/api/v1/rooms/${roomId}/transcript`);
  await page.route(`**/api/v1/rooms/${roomId}/transcript`, route => route.fulfill({ status: 200, json: { ...transcript, lines: transcript.lines.map(({ flagged: _flagged, ...rest }) => rest) } }));
  await page.reload();
  await expect(line(page, 'Cars is bad')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Not what I said/ })).toHaveCount(0);
});

test('a quote leads to its line and back', async ({ page }) => {
  await open(page);
  const quote = part(page, 'Language').getByRole('article').getByRole('button', { name: /See it in the transcript/ });
  await quote.click();
  await expect(line(page, 'Cars is bad')).toBeFocused();
  await page.getByRole('button', { name: 'Back to the note', exact: true }).click();
  await expect(quote).toBeFocused();
  await part(page, 'Practice next').getByRole('button', { name: /See the note/ }).click();
  await expect(part(page, 'Language').getByRole('article')).toBeFocused();
});

test('someone else’s report is not shown, and a failed load can be tried again', async ({ page }) => {
  const server = await open(page);
  server.status = 404;
  await page.reload();
  await expect(page.getByText('This feedback report is not available.', { exact: true })).toBeVisible();
  server.status = 500;
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('The feedback report could not be loaded.');
  server.status = 200;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(part(page, 'Summary')).toBeVisible();
});

test('an answer the page does not understand is an error, not a broken page', async ({ page }) => {
  await open(page, { language: { status: 'READY', notes: 'none' } });
  await expect(page.getByRole('alert')).toContainText('The feedback report could not be loaded.');
});

for (const [status, text, link] of [
  ['READY', 'Your feedback report is ready.', 1],
  ['PROCESSING', 'Your feedback report is being written. You can open it now, or later from Debate history.', 1],
  ['UNAVAILABLE', 'There is no feedback report for this debate.', 0],
] as const) {
  test(`the wrap-up and history follow a report that is ${status}`, async ({ page }) => {
    await signInAs(page, 'Linh');
    await mockRoom(page, snapshot({ status: 'ENDED', end_reason: 'TIMER', report_status: status }));
    await page.goto(`/#/rooms/${roomId}`);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open the report', exact: true })).toHaveCount(link);

    const row = { room_id: roomId, motion, partner_name: 'Sam', side: 'FOR', started_at: '2026-12-03T10:00:00Z', ended_at: '2026-12-03T10:10:00Z', end_reason: 'TIMER', report_status: status };
    await page.route('**/api/v1/me/debates?*', route => route.fulfill({ status: 200, json: { next_page: null, debates: [row] } }));
    await page.route('**/api/v1/topics', route => route.fulfill({ status: 200, json: { topics: [] } }));
    await page.goto('/#/home');
    await expect(page.locator('.history-row')).toHaveCount(1);
    const open = page.getByRole('link', { name: `Open report of ${motion}`, exact: true });
    await expect(open).toHaveCount(link);
    if (link) await expect(open).toHaveAttribute('href', `#/feedback/${roomId}`);
  });
}

test('long words reflow at 320px with enlarged text', async ({ page }) => {
  const long = 'x'.repeat(300);
  await page.setViewportSize({ width: 320, height: 800 });
  await open(page, {
    summary: { ...feedback.summary, text: long, judge: long },
    language: { ...feedback.language, notes: [{ ...feedback.language.notes[0], quote: { line_id: 'l1', text: long }, problem: long, repair: long }] },
    argument: { ...feedback.argument, notes: [], points: [{ ...feedback.argument.points[0], quote: { line_id: 's1', text: long }, outcome: 'NO_ANSWER', answer: null, comment: long }] },
    evidence: { status: 'READY', claims: [{ ...feedback.evidence.claims[0], quote: { line_id: 'l1', text: long }, claim: long, sources: [{ title: long, publisher: long, url: 'https://example.org', snippet: long }] }] },
    practice: { status: 'READY', drills: [{ id: 'd1', title: long, task: long, note_id: 'n1' }] },
  }, { ...transcript, lines: transcript.lines.map(item => ({ ...item, text: long })) });
  await expect(part(page, 'Language').getByRole('article')).toHaveCount(1);
  await part(page, 'Summary').getByText('Show scores', { exact: true }).click();
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('flagging a line reads the report again, because the server writes it again', async ({ page }) => {
  const server = await open(page);
  const mine = line(page, 'Cars is bad');
  await expect(mine).toContainText('Marking a line writes this report again without it, for both of you.');
  server.body = { ...feedback, summary: { status: 'READY', text: 'Written again without that line.', judge: 'AI judge v1', evaluators: 1, scores: [score('ARGUMENT_QUALITY', 58.33333)] } };
  await mine.getByRole('button', { name: /^Not what I said/ }).click();
  await expect(part(page, 'Summary')).toContainText('Written again without that line.');
  await expect(part(page, 'Summary').locator('dd strong')).toHaveText('58');
});
