import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { reportRoom, RoomApiError } from '../../rooms/api';
import { reportReasons, type ReportDraft, type ReportState } from '../../rooms/contracts';

/** UC-03-08. `onEnd` is given while the debate is live: End debate must never be further away than this form. */
export function ReportForm({ roomId, report, onChange, onClose, onEnd, onSentAndEnd }: {
  roomId: string; report: ReportDraft | 'sent'; onChange: (next: ReportState) => void; onClose: () => void; onEnd?: () => void; onSentAndEnd?: () => void;
}) {
  const id = useId();
  const [alsoEnd, setAlsoEnd] = useState(false);
  const [pending, setPending] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const first = useRef<HTMLSelectElement>(null);
  const receipt = useRef<HTMLParagraphElement>(null);
  const open = useRef(true);
  const sent = report === 'sent';

  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  useEffect(() => { (sent ? receipt : first).current?.focus(); }, [sent]);

  if (sent) {
    return <div className="report-form">
      <p ref={receipt} tabIndex={-1} role="status">Report sent. A moderator will review it.</p>
      {onEnd && <button type="button" className="action action-secondary short-action" onClick={onClose}>Close</button>}
    </div>;
  }
  const { reason, note } = report;

  function send(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setMissing(!reason);
    if (!reason) { first.current?.focus(); return; }
    setPending(true);
    setError('');
    reportRoom(roomId, reason, note.trim(), new AbortController().signal).then(() => {
      onChange('sent');
      // Cancelled while sending: the report is in, but the debate is theirs to continue.
      if (alsoEnd && open.current) onSentAndEnd?.();
    }, failure => {
      setError(failure instanceof RoomApiError && failure.code === 'pending' ? 'You already sent a report about this debate. A moderator will review it.'
        : failure instanceof RoomApiError && failure.status === 429 ? 'Your report was not sent. Wait a moment, then try again.'
        : onEnd ? 'Your report was not sent. Try again, or end the debate first and report it afterwards.' : 'Your report was not sent. Try again.');
    }).finally(() => setPending(false));
  }

  return <form className="report-form" aria-labelledby={`${id}-title`} noValidate onSubmit={send} aria-busy={pending}>
    <h2 id={`${id}-title`}>Report a problem</h2>
    <p className="small muted">Only moderators see this. Your partner is not told.</p>
    <div className="field">
      <label htmlFor={`${id}-reason`}>What is the problem?</label>
      <select ref={first} id={`${id}-reason`} value={reason} aria-invalid={missing && !reason ? true : undefined} aria-describedby={missing && !reason ? `${id}-missing` : undefined}
        onChange={event => onChange({ reason: event.target.value as ReportDraft['reason'], note })}>
        <option value="">Choose…</option>
        {Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {missing && !reason && <p id={`${id}-missing`} className="small field-error">Choose a problem.</p>}
    </div>
    <div className="field">
      <label htmlFor={`${id}-note`}>What happened? (optional)</label>
      <textarea id={`${id}-note`} rows={3} maxLength={500} value={note} onChange={event => onChange({ reason, note: event.target.value })} />
    </div>
    {onEnd && <label className="report-also"><input type="checkbox" checked={alsoEnd} onChange={event => setAlsoEnd(event.target.checked)} />Also end the debate now</label>}
    {error && <p className="small field-error" role="alert">{error}</p>}
    <div className="report-actions">
      <button type="submit" className="action action-primary" aria-disabled={pending}>{pending ? 'Sending…' : 'Send report'}</button>
      <button type="button" className="action action-secondary" onClick={onClose}>Cancel</button>
      {onEnd && <button type="button" className="action action-secondary report-end" onClick={onEnd}>End debate</button>}
    </div>
  </form>;
}
