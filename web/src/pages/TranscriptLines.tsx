import { useState, type ReactNode } from 'react';
import { useSession } from '../auth/session';
import { flagLine } from '../rooms/api';
import { formatClock } from '../rooms/clock';
import type { Transcript, TranscriptLine } from '../rooms/contracts';
import { sideName } from '../rooms/transcriptFile';
import { SideTag } from './rooms/InviteView';
import './rooms/rooms.css';
import './transcript.css';

/** The words, with the ones the recogniser was unsure about marked by more than colour. */
function Words({ line }: { line: TranscriptLine }) {
  // The server counts whole characters; an emoji is two units of a JavaScript string.
  const characters = [...line.text];
  const words = (from: number, to?: number) => characters.slice(from, to).join('');
  const parts: ReactNode[] = [];
  let at = 0;
  for (const [start, end] of line.unclear ?? []) {
    if (start < at || end <= start) continue;
    parts.push(words(at, start), <span key={start} className="unclear">{words(start, end)}<span className="sr-only"> (unclear)</span></span>);
    at = end;
  }
  return <p className="transcript-words">{parts}{words(at)}</p>;
}

/** Only for the speaker's own spoken lines: nobody can take back the other person's words, and typed words are exact. */
function Flag({ roomId, line, hint, onLine }: { roomId: string; line: TranscriptLine; hint?: string; onLine: (line: TranscriptLine) => void }) {
  const [state, setState] = useState<'idle' | 'pending' | 'failed'>('idle');
  function change() {
    if (state === 'pending') return;
    setState('pending');
    flagLine(roomId, line.id, !line.flagged, new AbortController().signal).then(next => { setState('idle'); onLine(next); }, () => setState('failed'));
  }
  return <div className="transcript-flag">
    {line.flagged && <p className="small">Marked as wrong. Notes about this line are hidden.</p>}
    <button type="button" className="action action-text" aria-disabled={state === 'pending'} onClick={change}>
      {line.flagged ? 'Undo' : 'Not what I said'}<span className="sr-only">: {line.text}</span></button>
    {hint && !line.flagged && <p className="small muted">{hint}</p>}
    {state === 'failed' && <p className="small field-error" role="alert">That was not saved. Try again.</p>}
  </div>;
}

/** Nothing is merged, cleaned up or filled in: the lines are shown as they were saved. `back` belongs to the line it names. */
export function TranscriptLines({ roomId, transcript, onLine, flagHint, back }: {
  roomId: string; transcript: Transcript; onLine: (line: TranscriptLine) => void; flagHint?: string; back?: { lineId: string; go: () => void };
}) {
  const { session } = useSession();
  return <ol className="transcript-lines" aria-label="Transcript">
    {transcript.lines.map(line => {
      const person = transcript.participants.find(item => item.user_id === line.user_id);
      const mine = line.user_id === session?.user.id;
      return <li key={line.id} id={`line-${line.id}`} tabIndex={-1} className={line.flagged ? 'flagged' : undefined}>
        <p className="transcript-who"><span className="label">{mine ? 'You' : person?.display_name ?? 'Your partner'}</span>
          {sideName(person?.side) && person?.side && <SideTag side={person.side} />}
          <span className="small muted">{formatClock(line.at_ms / 1000)}{line.source === 'TYPED' && ' · Typed'}</span></p>
        <div className="transcript-said">
          <Words line={line} />
          {mine && line.source === 'SPOKEN' && line.flagged !== undefined && <Flag roomId={roomId} line={line} hint={flagHint} onLine={onLine} />}
          {back?.lineId === line.id && <button type="button" className="action action-secondary" onClick={back.go}>Back to the note</button>}
        </div>
      </li>;
    })}
  </ol>;
}
