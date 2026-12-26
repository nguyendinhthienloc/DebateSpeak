import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { isRoomSnapshot, isTranscript } from '../src/rooms/contracts';
import { isFeedback, shownFeedback } from '../src/rooms/feedback';
import { isProgress, measureLines, recurringShown } from '../src/rooms/progress';

// The example answers in web/contract/ are what the backend teams copy. They must stay true to what the page accepts.
const example = (name: string) => JSON.parse(readFileSync(`contract/${name}.json`, 'utf8'));
const me = 'user-linh';

test('every example answer is one the page accepts', () => {
  expect(isTranscript(example('transcript'))).toBe(true);
  expect(isFeedback(example('feedback'))).toBe(true);
  expect(isFeedback(example('feedback-processing'))).toBe(true);
  expect(isProgress(example('progress'))).toBe(true);
  const ended = example('room-ended');
  expect(isRoomSnapshot(ended)).toBe(true);
  expect(ended).toMatchObject({ status: 'ENDED', has_transcript: true, report_status: 'READY' });
});

test('every quote in the example report holds, so the page hides nothing', () => {
  const feedback = example('feedback');
  const shown = shownFeedback(feedback, example('transcript'), me);
  expect(shown).toMatchObject({ unsupported: 0, flagged: 0 });
  expect(shown.languageNotes).toHaveLength(feedback.language.notes.length);
  expect(shown.argumentNotes).toHaveLength(feedback.argument.notes.length);
  expect(shown.points).toHaveLength(feedback.argument.points.length);
  expect(shown.claims).toHaveLength(feedback.evidence.claims.length);
  expect(shown.drills).toHaveLength(feedback.practice.drills.length);
});

test('the example progress gives a sentence for every measure and one pattern', () => {
  const progress = example('progress');
  expect(measureLines(progress)).toHaveLength(4);
  expect(recurringShown(progress)).toHaveLength(1);
});

test('the example captions are one partial line replaced, then made final', () => {
  const messages = example('captions');
  expect(messages.map((message: { segment: number }) => message.segment)).toEqual([1, 1, 1]);
  expect(messages.map((message: { final: boolean }) => message.final)).toEqual([false, false, true]);
});

const check = (...args: string[]) => {
  try {
    return { code: 0, out: execFileSync('node', ['scripts/check-contract.mjs', ...args], { encoding: 'utf8' }) };
  } catch (error) {
    const failed = error as { status: number; stdout: string };
    return { code: failed.status, out: failed.stdout };
  }
};

test('the checker passes the examples', () => {
  const result = check('--me', me, '--transcript', 'contract/transcript.json', '--feedback', 'contract/feedback.json', '--progress', 'contract/progress.json');
  expect(result.out).toContain('transcript: accepted');
  expect(result.out).toContain('feedback: accepted');
  expect(result.out).toContain('progress: accepted');
  expect(result.code).toBe(0);
});

test('the checker names what the page would refuse or hide', () => {
  const folder = mkdtempSync(join(tmpdir(), 'contract-'));
  const feedback = example('feedback');
  feedback.language.notes[0].quote.text = 'Words nobody said.';
  feedback.argument.points[0].outcome = 'ANSWERD';
  writeFileSync(join(folder, 'feedback.json'), JSON.stringify(feedback));
  const result = check('--me', me, '--transcript', 'contract/transcript.json', '--feedback', join(folder, 'feedback.json'));
  expect(result.out).toContain('feedback: refused');
  expect(result.out).toContain('argument.points[0]');
  expect(result.code).toBe(1);

  feedback.argument.points[0].outcome = 'ANSWERED';
  writeFileSync(join(folder, 'feedback.json'), JSON.stringify(feedback));
  const hidden = check('--me', me, '--transcript', 'contract/transcript.json', '--feedback', join(folder, 'feedback.json'));
  expect(hidden.out).toContain('feedback: accepted');
  expect(hidden.out).toContain('language.notes[0] (language-1) is hidden: its quote is not in line line-1');
  expect(hidden.code).toBe(1);
});

test('the checker says when the audience or the rating would be hidden', () => {
  const folder = mkdtempSync(join(tmpdir(), 'contract-'));
  const file = (name: string, value: unknown) => { const path = join(folder, name); writeFileSync(path, JSON.stringify(value)); return path; };
  const room = check('--me', me, '--room', file('room.json', { ...example('room-ended'), audience: { allowed: true } }));
  expect(room.code).toBe(1);
  expect(room.out).toContain('audience does not match the shape');
  const report = check('--me', me, '--transcript', 'contract/transcript.json', '--feedback',
    file('feedback.json', { ...example('feedback'), rating: { status: 'RATED', before: 1000, after: 1012, change: 5 } }));
  expect(report.code).toBe(1);
  expect(report.out).toContain('rating does not match the shape');
});
