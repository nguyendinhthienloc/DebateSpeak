// Checks answers from the backend with the page's own code, and says what the page would refuse or hide.
// From web/:
//   node scripts/check-contract.mjs --me <user id> --transcript a.json --feedback b.json --progress c.json --room d.json
//   node scripts/check-contract.mjs --api http://localhost:8080/api/v1 --email linh@example.com --password … --room-id <id>
// Exit 1 when the page would refuse an answer or hide part of it. Lines marked "?" are worth a look but hide nothing.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  stdin: { contents: "export * from './src/rooms/contracts'; export * from './src/rooms/feedback'; export * from './src/rooms/progress'; export * from './src/rooms/rating';", resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent',
});
const page = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const args = {};
for (let index = 2; index < process.argv.length; index += 2) args[process.argv[index].replace(/^--/, '')] = process.argv[index + 1];
const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
const label = item => (isRecord(item) && typeof item.id === 'string' ? ` (${item.id})` : '');
let problems = 0;
const say = {
  ok: (name, more = '') => console.log(`${name}: accepted${more}`),
  refused: name => console.log(`${name}: refused, the page shows an error instead`),
  problem: text => { problems++; console.log(`  ! ${text}`); },
  look: text => console.log(`  ? ${text}`),
};

/** With one list at a time reduced to one item, finds the items the page refuses. */
function narrow(valid, value, prefix = '') {
  if (!isRecord(value)) return say.problem(`${prefix || 'the answer'} is not a JSON object`);
  const lists = Object.keys(value).filter(key => Array.isArray(value[key]));
  const emptied = { ...value, ...Object.fromEntries(lists.map(key => [key, []])) };
  if (!valid(emptied)) return say.problem(`${prefix.replace(/\.$/, '') || 'a top-level field'}: a field is missing or has the wrong type (see API_CONTRACT.md)`);
  for (const key of lists) value[key].forEach((item, index) => {
    if (!valid({ ...emptied, [key]: [item] })) say.problem(`${prefix}${key}[${index}]${label(item)} does not match the shape`);
  });
}

function unique(name, items) {
  const seen = new Set();
  for (const item of items) if (seen.has(item.id)) say.problem(`${name}: the id ${item.id} is used twice; ids must be unique in one answer`); else seen.add(item.id);
}

function checkRoom(room) {
  if (!page.isRoomSnapshot(room)) { say.refused('room'); return narrow(page.isRoomSnapshot, room); }
  say.ok('room', ` (${room.status})`);
  if (room.audience !== undefined && !page.audienceOf(room)) say.problem('audience does not match the shape, so nothing about listeners is shown (N5)');
  if (room.status !== 'ENDED') return;
  if (room.report_status === undefined) say.look('no report_status: the wrap-up and history offer no report');
  if (room.has_transcript !== true) say.look('no has_transcript: the transcript is not offered');
  if ((room.report_status === 'READY' || room.report_status === 'PROCESSING') && room.has_transcript !== true) say.problem('a room with a report must have a transcript');
}

function checkTranscript(transcript) {
  if (!page.isTranscript(transcript)) { say.refused('transcript'); narrow(page.isTranscript, transcript); return undefined; }
  say.ok('transcript', ` (${transcript.status}, ${transcript.lines.length} lines)`);
  unique('transcript.lines', transcript.lines);
  transcript.lines.forEach((line, index) => {
    if (index > 0 && line.at_ms < transcript.lines[index - 1].at_ms) say.problem(`lines[${index}]${label(line)} is earlier than the line before it; send them in time order`);
    if (!transcript.participants.some(person => person.user_id === line.user_id)) say.problem(`lines[${index}]${label(line)}: ${line.user_id} is not a participant`);
    for (const [start, end] of line.unclear ?? []) if (start < 0 || end > line.text.length || start >= end) say.problem(`lines[${index}]${label(line)}: unclear [${start}, ${end}] is outside the text`);
    if (line.source === 'SPOKEN' && line.flagged === undefined) say.look(`lines[${index}]${label(line)}: no flagged field, so "Not what I said" is not offered`);
  });
  return transcript;
}

/** Why a quote fails, in the same order as the page checks it. */
function whyHidden(quote, transcript, mustBe) {
  const line = transcript.lines.find(item => item.id === quote.line_id);
  if (!line) return `its line ${quote.line_id} is not in the transcript`;
  if (!quote.text.trim() || !line.text.includes(quote.text)) return `its quote is not in line ${line.id}, letter for letter`;
  if (mustBe && !mustBe(line.user_id)) return `line ${line.id} is by the wrong person`;
  if (line.flagged) return `line ${line.id} is flagged by its speaker`;
  return 'it follows a hidden item';
}

function checkFeedback(feedback, transcript, me) {
  if (isRecord(feedback) && feedback.rating !== undefined && !page.ratingResultOf(feedback)) say.problem('rating does not match the shape or does not add up, so it is not shown (N6)');
  const parts = ['summary', 'language', 'argument', 'evidence', 'practice'];
  if (!page.isFeedback(feedback)) {
    say.refused('feedback');
    if (!isRecord(feedback)) return say.problem('the answer is not a JSON object');
    const off = Object.fromEntries(parts.map(part => [part, { status: 'UNAVAILABLE' }]));
    if (!page.isFeedback({ ...feedback, ...off })) return say.problem('motion (text) or can_retry (true or false) is missing or wrong');
    for (const part of parts) {
      const valid = value => page.isFeedback({ ...feedback, ...off, [part]: value });
      if (valid(feedback[part])) continue;
      if (!isRecord(feedback[part]) || feedback[part].status !== 'READY') say.problem(`${part}.status must be READY, PROCESSING or UNAVAILABLE`);
      else narrow(valid, feedback[part], `${part}.`);
    }
    return;
  }
  say.ok('feedback', ` (${parts.map(part => `${part} ${feedback[part].status}`).join(', ')})`);
  const { language, argument, evidence, practice } = feedback;
  const ready = part => feedback[part].status === 'READY';
  unique('feedback notes', [...(ready('language') ? language.notes : []), ...(ready('argument') ? argument.notes : [])]);
  if (ready('language')) for (const [name, value] of Object.entries(language.metrics)) if (value === 0) say.look(`language.metrics.${name} is 0; if there was not enough data, send null`);
  for (const part of ['summary', 'language']) if (ready(part)) feedback[part].scores.forEach((item, index) => {
    if (item.score < 0 || item.score > 100) say.problem(`${part}.scores[${index}] (${item.name}) is outside 0 to 100`);
  });
  if (ready('evidence')) evidence.claims.forEach((claim, index) => {
    if (page.shownVerdict(claim.verdict, claim.sources.length) !== claim.verdict) say.look(`evidence.claims[${index}]${label(claim)} has no source, so it shows as Insufficient evidence`);
    claim.sources.forEach((source, at) => { if (!page.safeLink(source.url)) say.look(`evidence.claims[${index}].sources[${at}] is not an http(s) address and gets no link`); });
  });
  if (!transcript) return say.look('quotes not checked: give the transcript too');
  if (!me) return say.look('quotes not checked: give --me, the user id of the person the report is for');
  const shown = page.shownFeedback(feedback, transcript, me);
  const speaker = quote => transcript.lines.find(line => line.id === quote.line_id)?.user_id;
  const hidden = (name, all, kept, why) => all.forEach((item, index) => {
    if (kept.includes(item)) return;
    const reason = why(item);
    // The speaker said these are not their words: hiding them is right, but the next analysis must leave the line out.
    (reason.includes('flagged') ? say.look : say.problem)(`${name}[${index}]${label(item)} is hidden: ${reason}`);
  });
  const mine = note => whyHidden(note.quote, transcript, id => id === me);
  // A point needs its own quote, and unless nobody answered, an answer by the other person.
  const point = item => {
    const own = whyHidden(item.quote, transcript);
    if (!own.startsWith('it follows') || item.outcome === 'NO_ANSWER') return own;
    if (!item.answer) return `it is ${item.outcome} but has no answer quote`;
    return `its answer: ${whyHidden(item.answer, transcript, id => id !== speaker(item.quote))}`;
  };
  if (ready('language')) hidden('language.notes', language.notes, shown.languageNotes, mine);
  if (ready('argument')) {
    hidden('argument.notes', argument.notes, shown.argumentNotes, mine);
    hidden('argument.points', argument.points, shown.points, point);
  }
  if (ready('evidence')) hidden('evidence.claims', evidence.claims, shown.claims, claim => whyHidden(claim.quote, transcript));
  if (ready('practice')) practice.drills.forEach((drill, index) => {
    if (!shown.drills.includes(drill)) say.problem(`practice.drills[${index}]${label(drill)} is hidden: its note ${drill.note_id} is missing or hidden`);
  });
}

function checkProgress(progress) {
  if (!page.isProgress(progress)) {
    say.refused('progress');
    if (!isRecord(progress) || !Array.isArray(progress.reports) || !isRecord(progress.metrics) || !Array.isArray(progress.recurring)) return say.problem('reports, metrics and recurring must all be there');
    progress.reports.forEach((item, index) => { if (!page.isProgress({ reports: [item], metrics: {}, recurring: [] })) say.problem(`reports[${index}] does not match the shape`); });
    for (const [name, values] of Object.entries(progress.metrics)) {
      if (!page.isProgress({ reports: progress.reports, metrics: { [name]: values }, recurring: [] })) say.problem(`metrics.${name} needs one number or null per report (${progress.reports.length})`);
    }
    progress.recurring.forEach((item, index) => { if (!page.isProgress({ reports: [], metrics: {}, recurring: [item] })) say.problem(`recurring[${index}] does not match the shape`); });
    return;
  }
  const lines = page.measureLines(progress);
  say.ok('progress', ` (${progress.reports.length} reports, ${lines.length} sentences)`);
  if (progress.reports.length > 5) say.look('more than 5 reports; the contract says the last 5');
  if (progress.reports.length < page.enoughReports) say.look(`fewer than ${page.enoughReports} reports: the page says how many more it needs`);
  const late = progress.reports.findIndex((report, index) => index > 0 && report.ended_at < progress.reports[index - 1].ended_at);
  if (late > 0) say.problem(`reports[${late}] ended before the one above it; send the oldest first, or every trend reads backwards`);
  const shown = page.recurringShown(progress);
  progress.recurring.forEach((item, index) => { if (!shown.includes(item)) say.problem(`recurring[${index}] is hidden: it needs 2 or more of the listed reports, and only the first 3 show`); });
  for (const line of lines) console.log(`  - ${line}`);
}

const read = path => JSON.parse(readFileSync(path, 'utf8'));

async function live() {
  const base = args.api.replace(/\/+$/, '');
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-DebateSpeak-Client': 'web' };
  const login = await fetch(`${base}/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email: args.email, password: args.password ?? process.env.CHECK_PASSWORD }) });
  if (!login.ok) { problems++; return console.log(`sign-in failed (${login.status})`); }
  const session = await login.json();
  const get = async path => {
    const response = await fetch(`${base}${path}`, { headers: { ...headers, Authorization: `Bearer ${session.access_token}` } });
    if (response.status === 404) { console.log(`${path}: 404, not on this server yet`); return undefined; }
    if (!response.ok) { problems++; console.log(`${path}: ${response.status}`); return undefined; }
    return response.json();
  };
  const room = await get(`/rooms/${args['room-id']}`);
  if (room) checkRoom(room);
  const transcript = await get(`/rooms/${args['room-id']}/transcript`);
  const kept = transcript && checkTranscript(transcript);
  const feedback = await get(`/rooms/${args['room-id']}/feedback`);
  if (feedback) checkFeedback(feedback, kept, session.user?.id);
  const progress = await get('/me/progress');
  if (progress) checkProgress(progress);
}

if (args.api) await live();
else {
  if (args.room) checkRoom(read(args.room));
  const transcript = args.transcript && checkTranscript(read(args.transcript));
  if (args.feedback) checkFeedback(read(args.feedback), transcript, args.me);
  if (args.progress) checkProgress(read(args.progress));
  if (!args.room && !args.transcript && !args.feedback && !args.progress) console.log('Nothing to check. See the top of this file for how to run it.');
}
console.log(problems ? `${problems} problem${problems === 1 ? '' : 's'}.` : 'No problems.');
// Not process.exit(): on Windows it can abort while fetch is still closing its connections.
process.exitCode = problems ? 1 : 0;
