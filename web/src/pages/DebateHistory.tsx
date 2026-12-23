import { useEffect, useRef, type ReactNode } from 'react';
import { ActionLink } from '../components/ui';
import { debateLength } from '../rooms/clock';
import type { DebateRow } from '../rooms/contracts';
import { enoughReports, measureLines, recurringShown } from '../rooms/progress';
import { useDebates } from '../rooms/useDebates';
import { useProgress } from '../rooms/useProgress';
import './history.css';

// Facts only: no winner, score or streak (DESIGN.md, No winners).
const endings: Record<DebateRow['end_reason'], string> = {
  TIMER: 'Time ran out', MANUAL: 'Ended early', DISCONNECT: 'Connection lost', CONCEDED: 'Conceded', MODERATED: 'Ended by a moderator',
};
const reports: Record<DebateRow['report_status'], string> = {
  READY: 'Report ready', PROCESSING: 'Report in progress', UNAVAILABLE: 'Report not available',
};
const later = 'Your past debates will appear here in a later release.';
const formatDate = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });

function Row({ row }: { row: DebateRow }) {
  const hasReport = row.report_status === 'READY' || row.report_status === 'PROCESSING';
  return <li className="history-row" tabIndex={-1}>
    <p className="history-motion">{row.motion}</p>
    <p className="small muted">You argued {row.side === 'FOR' ? 'For' : 'Against'}{row.partner_name && `, with ${row.partner_name}`}</p>
    <p className="small muted"><time dateTime={row.ended_at}>{formatDate(row.ended_at)}</time> · {debateLength(row.started_at, row.ended_at)} · {endings[row.end_reason]}</p>
    {(row.has_transcript || hasReport) && <p className="history-links small">
      {hasReport && <a className="history-link" href={`#/feedback/${row.room_id}`}>Open report<span className="sr-only"> of {row.motion}</span></a>}
      {row.has_transcript && <a className="history-link" href={`#/transcripts/${row.room_id}`}>Read transcript<span className="sr-only"> of {row.motion}</span></a>}
    </p>}
    <p className="history-report">{reports[row.report_status]}</p>
  </li>;
}

/** Loading, failed and empty, shared by Home and Profile. */
function Placeholder({ state, retry, children }: { state: ReturnType<typeof useDebates>['state']; retry: () => void; children?: ReactNode }) {
  if (state === 'loading') return <p className="small muted" role="status">Loading your debates…</p>;
  if (state === 'failed') {
    return <div><p className="small" role="status">Your debates could not be loaded.</p>
      <button type="button" className="action action-text history-retry" onClick={retry}>Try again</button></div>;
  }
  return <div className="history-empty"><p>No debates yet. Your first one will appear here.</p>{children}</div>;
}

/** Home: the latest three. */
export function RecentDebates() {
  const { debates, state, retry } = useDebates();
  return <section className="home-section home-history" aria-labelledby="history-heading">
    <div className="history-head">
      <h2 id="history-heading">Recent debates</h2>
      {debates.length > 0 && <ActionLink to="/profile/history" variant="text">See all</ActionLink>}
    </div>
    {state === 'unsupported' ? <p className="muted">{later}</p>
      : debates.length > 0 ? <ul className="history-list">{debates.slice(0, 3).map(row => <Row key={row.room_id} row={row} />)}</ul>
      : <Placeholder state={state} retry={retry} />}
  </section>;
}

/** FR-51: the last reports side by side, as sentences. Hidden while loading and when the backend has none. */
function YourProgress() {
  const { progress, state, retry } = useProgress();
  if (state === 'loading' || state === 'unsupported') return null;
  const count = progress?.reports.length ?? 0;
  const lines = progress ? measureLines(progress) : [];
  const again = progress ? recurringShown(progress) : [];
  const dates = new Map(progress?.reports.map(report => [report.room_id, report.ended_at]));
  return <section className="progress" aria-labelledby="progress-heading">
    <h2 id="progress-heading">Your progress</h2>
    {state === 'failed' ? <div><p className="small" role="status">Your progress could not be loaded.</p>
      <button type="button" className="action action-text history-retry" onClick={retry}>Try again</button></div>
      : count < enoughReports ? <p className="muted">Trends appear after {enoughReports} debates with a feedback report. You have {count} so far.</p>
      : <>
        <p className="small muted">Across your last {count} debates with a feedback report.</p>
        {lines.length > 0 && <ul className="progress-lines" aria-label="Speaking, from your oldest to your newest report">
          {lines.map(line => <li key={line}>{line}</li>)}</ul>}
        {again.length > 0 && <>
          <h3 id="progress-again">Comes up again</h3>
          <ul className="progress-again" aria-labelledby="progress-again">{again.map(item => <li key={item.kind}>
            <p>{item.label}</p>
            <p className="small">In {new Set(item.room_ids).size} of your last {count} debates: {item.room_ids.map((id, index) => <span key={id}>
              {index > 0 && ', '}<a href={`#/feedback/${id}`}><span className="sr-only">Report from </span>{formatDate(dates.get(id) ?? '')}</a></span>)}</p>
          </li>)}</ul>
        </>}
        <p className="small muted">These compare your own debates only. The motion, your partner and nerves all move these numbers,
          and a few debates is a small sample. They are not a level or a grade.</p>
      </>}
  </section>;
}

/** The Debate history page: every finished debate. Moves to its heading once the list has settled. */
export function ProfileHistory() {
  const { debates, state, retry, hasMore, more, showMore } = useDebates();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = useRef(0);

  useEffect(() => {
    // Never take the focus from someone who is already using the page.
    const idle = [null, document.body, document.getElementById('main')].includes(document.activeElement as HTMLElement | null);
    if (state === 'loading' || !idle) return;
    heading.current?.focus();
    heading.current?.scrollIntoView();
  }, [state]);

  // Show more can disappear under the focus, so focus moves to the first new row.
  useEffect(() => {
    if (shown.current > 0 && debates.length > shown.current) (list.current?.children[shown.current] as HTMLElement | undefined)?.focus();
    shown.current = debates.length;
  }, [debates]);

  return <section className="profile-history" aria-labelledby="profile-history-heading">
    <h1 id="profile-history-heading" ref={heading} tabIndex={-1}>Debate history</h1>
    {debates.length > 0 && <YourProgress />}
    {state === 'unsupported' ? <p className="muted">{later}</p>
    : debates.length > 0 ? <>
      <ul className="history-list" ref={list}>{debates.map(row => <Row key={row.room_id} row={row} />)}</ul>
      {more === 'failed' && <p className="small" role="status">More debates could not be loaded.</p>}
      {hasMore && <button type="button" className="action action-secondary history-more" aria-disabled={more === 'loading'} onClick={showMore}>
        {more === 'loading' ? 'Loading…' : 'Show more'}</button>}
    </> : <Placeholder state={state} retry={retry}><ActionLink to="/rooms/new">Set up room</ActionLink></Placeholder>}
  </section>;
}
