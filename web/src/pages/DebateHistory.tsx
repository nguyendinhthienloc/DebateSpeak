import { useEffect, useRef, type ReactNode } from 'react';
import { ActionLink } from '../components/ui';
import { debateLength } from '../rooms/clock';
import type { DebateRow } from '../rooms/contracts';
import { useDebates } from '../rooms/useDebates';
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
    {state === 'unsupported' ? <p className="muted">{later}</p>
    : debates.length > 0 ? <>
      <ul className="history-list" ref={list}>{debates.map(row => <Row key={row.room_id} row={row} />)}</ul>
      {more === 'failed' && <p className="small" role="status">More debates could not be loaded.</p>}
      {hasMore && <button type="button" className="action action-secondary history-more" aria-disabled={more === 'loading'} onClick={showMore}>
        {more === 'loading' ? 'Loading…' : 'Show more'}</button>}
    </> : <Placeholder state={state} retry={retry}><ActionLink to="/rooms/new">Set up room</ActionLink></Placeholder>}
  </section>;
}
