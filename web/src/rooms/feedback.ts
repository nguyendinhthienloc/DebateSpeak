import { isRecord, type Transcript } from './contracts';

/** One learner's own feedback report. The browser checks every quote again before it shows anything. */
export type SectionStatus = 'READY' | 'PROCESSING' | 'UNAVAILABLE';
export type Section<T> = ({ status: 'READY' } & T) | { status: 'PROCESSING' | 'UNAVAILABLE' };
export interface Quote { line_id: string; text: string }
export interface FeedbackNote { id: string; kind: string; quote: Quote; problem: string; repair: string }
export interface Score { name: string; score: number; reason: string; contested: boolean }
/** `null` is "not enough data", never zero. */
export interface Metrics {
  words: number | null; words_per_minute: number | null; fillers_per_100_words: number | null; pauses: number | null;
  longest_pause_ms: number | null; talk_share: number | null; lexical_diversity: number | null; words_per_sentence: number | null;
}
export interface Point { id: string; quote: Quote; outcome: 'ANSWERED' | 'CONCEDED' | 'NO_ANSWER'; answer: Quote | null; comment: string }
export type Verdict = 'SUPPORTED' | 'PARTIALLY_SUPPORTED' | 'CONTRADICTED' | 'INSUFFICIENT_EVIDENCE' | 'NOT_VERIFIABLE';
export interface Claim {
  id: string; quote: Quote; claim: string; verdict: Verdict; contested: boolean;
  /** FG-08 may give confidence as a word, or none. */
  assessments: { by: 'EVALUATOR' | 'SKEPTIC'; verdict: Verdict; confidence?: number | 'LOW' | 'MEDIUM' | 'HIGH'; reason: string }[];
  sources: { title: string; publisher?: string; url: string; snippet: string }[];
  /** `false`: the search or the evaluation failed, so there is no verdict. */
  checked?: boolean;
  /** Why there are no sources. */
  why?: 'OPINION' | 'PREDICTION' | 'NO_RESULTS' | null;
}
export interface Drill { id: string; title: string; task: string; note_id: string }
export interface Feedback {
  motion: string;
  can_retry: boolean;
  summary: Section<{ text: string; judge: string; evaluators: number; scores: Score[] }>;
  language: Section<{ metrics: Metrics; notes: FeedbackNote[]; scores: Score[] }>;
  argument: Section<{ points: Point[]; notes: FeedbackNote[] }>;
  evidence: Section<{ claims: Claim[] }>;
  practice: Section<{ drills: Drill[] }>;
  /** Read it through `ratingResultOf`. */
  rating?: unknown;
}

const verdicts: readonly unknown[] = ['SUPPORTED', 'PARTIALLY_SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT_EVIDENCE', 'NOT_VERIFIABLE'];
const metricNames = ['words', 'words_per_minute', 'fillers_per_100_words', 'pauses', 'longest_pause_ms', 'talk_share', 'lexical_diversity', 'words_per_sentence'];
type Check = (value: unknown) => boolean;
const texts = (value: unknown, ...names: string[]): value is Record<string, unknown> => isRecord(value) && names.every(name => typeof value[name] === 'string');
const list = (value: unknown, valid: Check) => Array.isArray(value) && value.every(valid);
const isQuote: Check = value => texts(value, 'line_id', 'text');
const isNote: Check = value => texts(value, 'id', 'kind', 'problem', 'repair') && isQuote(value.quote);
const isScore: Check = value => texts(value, 'name', 'reason') && typeof value.score === 'number' && typeof value.contested === 'boolean';
const isPoint: Check = value => texts(value, 'id', 'comment') && isQuote(value.quote) && ['ANSWERED', 'CONCEDED', 'NO_ANSWER'].includes(value.outcome as string)
  && (value.answer === null || isQuote(value.answer));
const isClaim: Check = value => texts(value, 'id', 'claim') && isQuote(value.quote) && verdicts.includes(value.verdict) && typeof value.contested === 'boolean'
  && (value.checked === undefined || typeof value.checked === 'boolean')
  && (value.why === undefined || value.why === null || typeof value.why === 'string')
  && list(value.assessments, item => texts(item, 'by', 'reason') && verdicts.includes(item.verdict)
    && (item.confidence === undefined || typeof item.confidence === 'number' || ['LOW', 'MEDIUM', 'HIGH'].includes(item.confidence as string)))
  && list(value.sources, item => texts(item, 'title', 'url', 'snippet') && (item.publisher === undefined || typeof item.publisher === 'string'));
const isMetrics: Check = value => isRecord(value) && metricNames.every(name => value[name] === null || typeof value[name] === 'number');

const section = (value: unknown, ready: (value: Record<string, unknown>) => boolean) =>
  isRecord(value) && (value.status === 'PROCESSING' || value.status === 'UNAVAILABLE' || (value.status === 'READY' && ready(value)));

export function isFeedback(value: unknown): value is Feedback {
  return texts(value, 'motion') && typeof value.can_retry === 'boolean'
    && section(value.summary, item => texts(item, 'text', 'judge') && typeof item.evaluators === 'number' && list(item.scores, isScore))
    && section(value.language, item => isMetrics(item.metrics) && list(item.notes, isNote) && list(item.scores, isScore))
    && section(value.argument, item => list(item.points, isPoint) && list(item.notes, isNote))
    && section(value.evidence, item => list(item.claims, isClaim))
    && section(value.practice, item => list(item.drills, drill => texts(drill, 'id', 'title', 'task', 'note_id')));
}

/** The words must be in the named line, letter for letter. This proves the words, not that the criticism is right. */
function checkQuote(quote: Quote, transcript: Transcript, said: (userId: string) => boolean): 'ok' | 'flagged' | 'missing' {
  const line = transcript.lines.find(item => item.id === quote.line_id);
  if (!line || !quote.text.trim() || !line.text.includes(quote.text) || !said(line.user_id)) return 'missing';
  return line.flagged ? 'flagged' : 'ok';
}

/** The items whose quotes hold, and how many did not. A drill goes with the note it was built on. */
export function shownFeedback(feedback: Feedback, transcript: Transcript, me?: string) {
  const left = { unsupported: 0, flagged: 0 };
  const speaker = (quote: Quote) => transcript.lines.find(item => item.id === quote.line_id)?.user_id;
  const keep = (...results: ('ok' | 'flagged' | 'missing')[]) => {
    if (results.every(result => result === 'ok')) return true;
    if (results.includes('missing')) left.unsupported += 1; else left.flagged += 1;
    return false;
  };
  const mine = (note: FeedbackNote) => keep(checkQuote(note.quote, transcript, id => id === me));
  const { language, argument, evidence, practice } = feedback;
  const languageNotes = language.status === 'READY' ? language.notes.filter(mine) : [];
  const argumentNotes = argument.status === 'READY' ? argument.notes.filter(mine) : [];
  const points = argument.status === 'READY' ? argument.points.filter(point => {
    const quote = checkQuote(point.quote, transcript, () => true);
    if (point.outcome === 'NO_ANSWER') return keep(quote);
    return keep(quote, point.answer ? checkQuote(point.answer, transcript, id => id !== speaker(point.quote)) : 'missing');
  }) : [];
  const claims = evidence.status === 'READY' ? evidence.claims.filter(claim => keep(checkQuote(claim.quote, transcript, () => true))) : [];
  const notes = new Set([...languageNotes, ...argumentNotes].map(note => note.id));
  const drills = practice.status === 'READY' ? practice.drills.filter(drill => notes.has(drill.note_id)) : [];
  return { languageNotes, argumentNotes, points, claims, drills, ...left };
}

/** A verdict with nothing behind it is not a verdict. */
export function shownVerdict(verdict: Verdict, sources: number): Verdict {
  return sources > 0 || verdict === 'NOT_VERIFIABLE' ? verdict : 'INSUFFICIENT_EVIDENCE';
}

/** Source addresses come from a web search, so only web pages open. */
export function safeLink(url: string): string | undefined {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}
