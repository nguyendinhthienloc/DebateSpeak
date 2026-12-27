import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, CircleHelp, CircleSlash, Scale, X, type LucideIcon } from 'lucide-react';
import { useSession } from '../auth/session';
import { ActionLink, PageHeading } from '../components/ui';
import type { Transcript } from '../rooms/contracts';
import { safeLink, shownFeedback, shownVerdict, type Claim, type FeedbackNote, type Metrics, type Point, type Quote, type Score, type SectionStatus, type Verdict } from '../rooms/feedback';
import { noRatingReasons, ratingResultOf, signed, type RatingResult } from '../rooms/rating';
import { transcriptGaps } from '../rooms/transcriptFile';
import { useFeedback } from '../rooms/useFeedback';
import { TranscriptLines } from './TranscriptLines';
import './feedback.css';

const statusWords: Record<SectionStatus, string> = { READY: 'Ready', PROCESSING: 'Being written', UNAVAILABLE: 'Could not be made' };
const kinds: Record<string, string> = {
  GRAMMAR: 'Grammar', VOCABULARY: 'Vocabulary', CLARITY: 'Clarity', SENTENCE_STRUCTURE: 'Sentence structure',
  STRUCTURE: 'Structure', REBUTTAL: 'Rebuttal', EVIDENCE: 'Evidence', RELEVANCE: 'Relevance', FALLACY: 'Possible fallacy',
  FLUENCY: 'Fluency', ARGUMENT_QUALITY: 'Argument quality', REASONING: 'Reasoning', COUNTERARGUMENTS: 'Counterarguments',
};
const kindName = (kind: string) => kinds[kind] ?? 'Other';
const verdictWords: Record<Verdict, [string, LucideIcon]> = {
  SUPPORTED: ['Supported', Check], PARTIALLY_SUPPORTED: ['Partially supported', CircleSlash], CONTRADICTED: ['Contradicted', X],
  INSUFFICIENT_EVIDENCE: ['Insufficient evidence', CircleHelp], NOT_VERIFIABLE: ['Not verifiable', CircleHelp],
};
const metricRows: [keyof Metrics, string, (value: number) => string][] = [
  ['words_per_minute', 'Speed', value => `${Math.round(value)} words per minute`],
  ['talk_share', 'Talking time', value => `${Math.round(value * 100)}% of the time either of you spoke`],
  ['fillers_per_100_words', 'Fillers, like “um”', value => `${value} in every 100 words`],
  ['pauses', 'Pauses', value => String(value)],
  ['longest_pause_ms', 'Longest pause', value => `${(value / 1000).toFixed(1)} seconds`],
  ['words_per_sentence', 'Sentence length', value => `${value} words on average`],
  ['lexical_diversity', 'Different words', value => `${Math.round(value * 100)}% of your words`],
];

function Part({ id, title, status, className = '', children }: { id: string; title: string; status: SectionStatus; className?: string; children?: ReactNode }) {
  return <section className={`feedback-part ${className}`} aria-labelledby={`part-${id}`}>
    <h2 id={`part-${id}`} tabIndex={-1}>{title}</h2>
    {status === 'READY' ? children : <p className="feedback-missing">{status === 'PROCESSING' ? 'This part is still being written.' : 'This part could not be made.'}</p>}
  </section>;
}

/** Closed by default: the words come before the numbers. Own scores only, no total and no winner. */
function Scores({ scores, children }: { scores: Score[]; children?: ReactNode }) {
  if (scores.length === 0) return null;
  return <details className="feedback-scores">
    <summary>Show scores</summary>
    <p className="small">Scores are one aid to reflection. They do not measure you or certify your English level.{children}</p>
    <dl>{scores.map(item => <div key={item.name}>
      <dt>{kindName(item.name)}</dt>
      <dd><p><strong>{Math.round(item.score)}</strong> <span className="small">out of 100{item.contested && ' · Contested: treat it with care'}</span></p><p className="small">{item.reason}</p></dd>
    </div>)}</dl>
  </details>;
}

/** The learner's own rating after this debate (FR-66): what moved and why, never who did better. */
function Rating({ result }: { result: RatingResult }) {
  if (result.status === 'PROCESSING') return <section className="feedback-rating" aria-label="Your rating"><p>Your rating is still being worked out.</p></section>;
  const title = result.status === 'NOT_RATED' ? 'Not rated' : result.change === 0 ? 'Rating unchanged' : `Rating ${signed(result.change)}`;
  const why = result.status === 'NOT_RATED' ? `${noRatingReasons[result.reason]} Your rating did not change.`
    : `The AI judges scored you ${result.change === 0 ? 'about as expected' : result.change > 0 ? 'above what was expected' : 'below what was expected'} for you in this debate. It is now ${result.after}.`;
  return <section className="feedback-rating" aria-label="Your rating">
    <p className="feedback-rating-change">{title}</p>
    <div><p>{why}</p><p className="small muted">Only you can see your rating. It is an AI estimate, not a grade.</p></div>
  </section>;
}

const summaryScores = 6;

type Jump = (quote: Quote, from: HTMLElement) => void;

function Quoted({ quote, who, onJump }: { quote: Quote; who?: string; onJump: Jump }) {
  return <div className="feedback-quote">
    {who && <p className="label">{who}</p>}
    <blockquote>“{quote.text}”</blockquote>
    <button type="button" className="action action-text" onClick={event => onJump(quote, event.currentTarget)}>See it in the transcript<span className="sr-only">: {quote.text}</span></button>
  </div>;
}

function Notes({ notes, onJump }: { notes: FeedbackNote[]; onJump: Jump }) {
  if (notes.length === 0) return <p>No notes that a quote could back up. That does not mean there were no mistakes.</p>;
  return <>{notes.map(note => <article key={note.id} id={`note-${note.id}`} tabIndex={-1} className="feedback-card" aria-label={`${kindName(note.kind)} note`}>
    <h3>{kindName(note.kind)}</h3>
    <Quoted quote={note.quote} who="You said" onJump={onJump} />
    <dl>
      <div><dt>What happened</dt><dd>{note.problem}</dd></div>
      <div><dt>Try this</dt><dd>{note.repair}</dd></div>
    </dl>
  </article>)}</>;
}

function Points({ points, nameOf, onJump }: { points: Point[]; nameOf: (quote: Quote) => string; onJump: Jump }) {
  if (points.length === 0) return <p>No points and answers to show.</p>;
  return <ul className="feedback-points" aria-label="Points and answers">{points.map(point => <li key={point.id}>
    <Quoted quote={point.quote} who={`${nameOf(point.quote)} said`} onJump={onJump} />
    {point.outcome !== 'NO_ANSWER' && point.answer
      ? <Quoted quote={point.answer} who={`${nameOf(point.answer)} ${point.outcome === 'CONCEDED' ? 'accepted the point' : 'answered'}`} onJump={onJump} />
      : <p className="label">No answer in the saved transcript</p>}
    {point.comment && <p>{point.comment}</p>}
  </li>)}</ul>;
}

function VerdictTag({ verdict }: { verdict: Verdict }) {
  const [word, Icon] = verdictWords[verdict];
  return <span className="feedback-verdict"><Icon size={16} aria-hidden="true" />{word}</span>;
}

function ClaimCard({ claim, who, onJump }: { claim: Claim; who: string; onJump: Jump }) {
  const checked = claim.checked !== false;
  const backed = checked && claim.sources.length > 0;
  return <article className="feedback-card" aria-label={`Claim: ${claim.claim}`}>
    {!checked ? <span className="feedback-verdict"><CircleHelp size={16} aria-hidden="true" />Not checked</span>
      : backed && claim.contested ? <span className="feedback-verdict"><Scale size={16} aria-hidden="true" />Contested: the checkers disagree</span>
      : <VerdictTag verdict={shownVerdict(claim.verdict, claim.sources.length)} />}
    <h3>{claim.claim}</h3>
    <Quoted quote={claim.quote} who={`${who} said`} onJump={onJump} />
    {!checked ? <p>The check could not be finished. This says nothing about whether the claim is right.</p>
      : !backed ? <p>{claim.why === 'OPINION' ? 'This is an opinion, so it was not checked.'
        : claim.why === 'PREDICTION' ? 'This is a prediction, so it was not checked.' : 'No sources were found.'}</p> : <>
      <ul className="feedback-checks">{claim.assessments.map((item, index) => <li key={index}>
        <p className="label">{item.by === 'SKEPTIC' ? 'Second checker, looking for problems' : 'First checker'}</p>
        <p>{verdictWords[item.verdict][0]}. {item.reason}</p>
        {typeof item.confidence === 'number' && <p className="small muted">It puts its own confidence at {Math.round(item.confidence * 100)}%.</p>}
        {typeof item.confidence === 'string' && <p className="small muted">It rates its own confidence as {item.confidence.toLowerCase()}.</p>}
      </li>)}</ul>
      <p className="label">Sources</p>
      <ul className="feedback-sources">{claim.sources.map((source, index) => {
        const link = safeLink(source.url);
        return <li key={index}>
          <p>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{source.title}<span className="sr-only"> (opens a new tab)</span></a> : source.title} {source.publisher && <span className="small muted">{source.publisher}</span>}</p>
          {source.snippet.trim() && <blockquote className="small">“{source.snippet}”</blockquote>}
        </li>;
      })}</ul>
    </>}
  </article>;
}

const leftOut = (count: number, one: string, many: string) => (count === 0 ? null : <p>{count === 1 ? `1 item was left out because its ${one}` : `${count} items were left out because their ${many}`}</p>);

/** UC-06 to UC-10. A missing part says so; nothing is filled in. */
export function FeedbackPage({ roomId }: { roomId: string }) {
  const { session } = useSession();
  const me = session?.user.id;
  const { data, error, load, retry, retrying, setLine } = useFeedback(roomId);
  const [jump, setJump] = useState<{ lineId: string; from: HTMLElement }>();
  const navTitle = useId();
  const parts = useRef<HTMLParagraphElement>(null);
  const asked = useRef(false);
  const shown = useMemo(() => data && shownFeedback(data.feedback, data.transcript, me), [data, me]);

  // The button that asked can be gone by now, so focus goes to the list with the new statuses.
  useEffect(() => {
    if (asked.current) parts.current?.focus();
    asked.current = false;
  }, [data]);

  function go(target: HTMLElement | null) {
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }
  const toLine: Jump = (quote, from) => { setJump({ lineId: quote.line_id, from }); go(document.getElementById(`line-${quote.line_id}`)); };
  const back = () => { go(jump?.from ?? null); setJump(undefined); };
  const ask = (action: () => void) => { asked.current = true; action(); };

  const history = <ActionLink to="/profile/history" variant="text" className="transcript-back">Debate history</ActionLink>;
  if (error === 'denied') return <div className="transcript"><PageHeading title="Feedback report">This feedback report is not available.</PageHeading>{history}</div>;
  if (!data || !shown) {
    return <div className="transcript"><PageHeading title="Feedback report" />
      {error ? <div className="stack-12" role="alert"><p>The feedback report could not be loaded.</p>
        <button type="button" className="action action-secondary short-action" onClick={load}>Try again</button></div>
        : <p className="small muted" role="status">Loading the feedback report…</p>}
      {history}</div>;
  }

  const { feedback, transcript } = data;
  const { summary, language, argument, evidence, practice } = feedback;
  const nameOf = (quote: Quote) => speakerName(transcript, quote, me);
  const sections: [string, string, SectionStatus][] = [
    ['summary', 'Summary', summary.status], ['language', 'Language', language.status], ['argument', 'Argument', argument.status],
    ['evidence', 'Evidence', evidence.status], ['practice', 'Practice next', practice.status], ['transcript', 'Transcript', 'READY'],
  ];
  const rating = ratingResultOf(feedback);
  const waiting = rating?.status === 'PROCESSING' || sections.some(([, , status]) => status === 'PROCESSING');

  return <div className="transcript feedback">
    <PageHeading title="Feedback report">{feedback.motion}</PageHeading>
    <p className="small">Written by AI from the transcript of this debate. Both can be wrong.</p>
    <nav className="feedback-nav" aria-labelledby={navTitle}>
      <p id={navTitle} ref={parts} tabIndex={-1} className="label">Parts of this report</p>
      <ul>{sections.map(([id, title, status]) => <li key={id}>
        <button type="button" onClick={() => { const heading = document.getElementById(`part-${id}`); heading?.focus({ preventScroll: true }); heading?.scrollIntoView(); }}>{title}</button>
        {status !== 'READY' && <span className="small"> {statusWords[status]}</span>}
      </li>)}</ul>
      {(waiting || feedback.can_retry) && <div className="feedback-more">
        {waiting && <button type="button" className="action action-secondary" onClick={() => ask(load)}>Check again</button>}
        {feedback.can_retry && <button type="button" className="action action-secondary" aria-disabled={retrying === 'pending'} onClick={() => { if (retrying !== 'pending') ask(retry); }}>Try the missing parts again</button>}
      </div>}
      {retrying === 'failed' && <p className="small field-error" role="alert">That did not start. Try again later. The parts you have are safe.</p>}
      {error && <p className="small field-error" role="alert">The feedback report could not be loaded again. This is the last version.</p>}
    </nav>
    {(shown.unsupported > 0 || shown.flagged > 0) && <div className="feedback-left small" role="status">
      {leftOut(shown.unsupported, 'quote is not in the transcript.', 'quotes are not in the transcript.')}
      {leftOut(shown.flagged, 'line is marked as wrong.', 'line is marked as wrong.')}
    </div>}

    {rating && <Rating result={rating} />}
    <Part id="summary" title="Summary" status={summary.status} className="feedback-summary">
      {summary.status === 'READY' && <><p className="feedback-lead">{summary.text}</p>
        <Scores scores={summary.scores}> {summary.evaluators === 1 ? `One AI judge (${summary.judge}) gave these. Another could score differently.` : `${summary.evaluators} AI judges (${summary.judge}) gave these.`}</Scores>
        {summary.scores.length < summaryScores && <p className="small muted">{summary.scores.length === 0 ? 'There are no scores' : 'Some scores are missing'} because there was too little evidence.</p>}</>}
    </Part>
    <Part id="language" title="Language" status={language.status}>
      {language.status === 'READY' && <>
        <dl className="feedback-metrics">{metricRows.map(([name, label, words]) => {
          const value = language.metrics[name];
          return <div key={name}><dt>{label}</dt><dd>{value === null ? 'Not enough data' : words(value)}</dd></div>;
        })}</dl>
        {language.metrics.words !== null && <p className="small muted">Measured on {language.metrics.words} of your words.</p>}
        <Notes notes={shown.languageNotes} onJump={toLine} />
        <Scores scores={language.scores} />
      </>}
    </Part>
    <Part id="argument" title="Argument" status={argument.status}>
      <Points points={shown.points} nameOf={nameOf} onJump={toLine} />
      <Notes notes={shown.argumentNotes} onJump={toLine} />
    </Part>
    <Part id="evidence" title="Evidence" status={evidence.status}>
      {shown.claims.length === 0 ? <p>No claims were checked. That does not mean they are true.</p>
        : <><p>Only some claims are checked, and only against what was found. Read the source yourself before you use a claim.</p>
          {shown.claims.map(claim => <ClaimCard key={claim.id} claim={claim} who={nameOf(claim.quote)} onJump={toLine} />)}</>}
    </Part>
    <Part id="practice" title="Practice next" status={practice.status}>
      {shown.drills.length === 0 ? <p>No drills this time.</p> : <ol className="feedback-drills">{shown.drills.map(drill => <li key={drill.id}>
        <h3>{drill.title}</h3><p>{drill.task}</p>
        <button type="button" className="action action-text" onClick={() => go(document.getElementById(`note-${drill.note_id}`))}>See the note<span className="sr-only"> for {drill.title}</span></button>
      </li>)}</ol>}
    </Part>
    <Part id="transcript" title="Transcript" status="READY">
      {transcriptGaps[transcript.status] && <p className="small">{transcriptGaps[transcript.status]}</p>}
      <TranscriptLines roomId={roomId} transcript={transcript} onLine={line => { asked.current = false; setJump(undefined); setLine(line); load(); }}
        flagHint="Marking a line writes this report again without it, for both of you."
        back={jump && { lineId: jump.lineId, go: back }} />
    </Part>
    {history}
  </div>;
}

function speakerName(transcript: Transcript, quote: Quote, me?: string) {
  const id = transcript.lines.find(line => line.id === quote.line_id)?.user_id;
  return id === me ? 'You' : transcript.participants.find(person => person.user_id === id)?.display_name ?? 'Your partner';
}
