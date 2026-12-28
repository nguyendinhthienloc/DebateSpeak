import { useEffect, useId, useRef, type FormEvent, type KeyboardEvent } from 'react';
import type { Participant, TypedTurn } from '../../rooms/contracts';

const maxLength = 500;

/** What was typed so far. Turns render as plain text only. */
export function TurnLog({ turns, participants, meId }: { turns: TypedTurn[]; participants: Participant[]; meId?: string }) {
  const nameOf = (id: string) => (id === meId ? 'You' : participants.find(person => person.user_id === id)?.display_name ?? 'Partner');
  const log = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);
  // Follow the newest turn, unless the reader scrolled up to an older one.
  useEffect(() => { if (atEnd.current && log.current) log.current.scrollTop = log.current.scrollHeight; }, [turns.length]);
  return <>
    <ol ref={log} className="type-log" role="log" aria-label="Typed turns"
      onScroll={event => { const list = event.currentTarget; atEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40; }}>
      {turns.map(turn => <li key={turn.seq}><span className="type-who">{nameOf(turn.user_id)}</span><span className="type-text">{turn.text}</span></li>)}
    </ol>
    {turns.length === 0 && <p className="small muted">No typed turns yet.</p>}
  </>;
}

/** Typed turns so far and a box to send one. The stage keeps `text`, so closing the panel loses nothing. */
export function TypePanel({ turns, participants, meId, text, onText, send, sending, locked, error, onClose, autoFocus = false }: {
  turns: TypedTurn[]; participants: Participant[]; meId?: string;
  text: string; onText: (change: (now: string) => string) => void; send: (text: string) => Promise<boolean>; sending: boolean; error?: string; onClose: () => void; autoFocus?: boolean;
  /** Why nothing can be sent right now. Drafting still works. */
  locked?: string;
}) {
  const field = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) box.current?.focus(); }, [autoFocus]);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || sending || locked) return;
    // Words typed while it was being sent are the start of the next turn.
    if (await send(value)) onText(now => (now.startsWith(text) ? now.slice(text.length).trimStart() : now));
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  return <section className="type-panel" id="type-panel" aria-labelledby="type-heading">
    <div className="type-head">
      <h2 id="type-heading">Typed turns</h2>
      <button type="button" className="type-close" onClick={onClose}>Close</button>
    </div>
    <TurnLog turns={turns} participants={participants} meId={meId} />
    <form className="type-form" onSubmit={submit}>
      <label htmlFor={field}>Type your turn</label>
      <textarea ref={box} id={field} rows={3} maxLength={maxLength} value={text} onChange={event => { const next = event.target.value; onText(() => next); }} onKeyDown={onKeyDown} />
      <div className="type-send">
        <span className="small muted">{maxLength - text.length} characters left</span>
        <button type="submit" className="action action-primary" disabled={sending || Boolean(locked) || !text.trim()}>Send</button>
      </div>
      {locked && <p className="small">{locked}</p>}
      {error && <p className="small field-error" role="alert">{error}</p>}
    </form>
  </section>;
}
