import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AccountNav } from '../components/AccountNav';
import { Note, PageHeading } from '../components/ui';
import { AuthApiError, getReport, listReports, resolveReport } from '../auth/api';
import type { Report, ReportAction, ReportRow } from '../auth/contracts';
import { useSession } from '../auth/session';
import { useAuthForm } from '../auth/useAuthForm';
import { reportReasons } from '../rooms/contracts';
import { FormError } from './AccountPages';
import './account.css';

const formatTime = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const saved: Record<ReportAction, string> = { DISMISS: 'Report dismissed.', END_DEBATE: 'Debate ended.', SUSPEND: 'Account suspended.' };

/** UC-03-09. The server is the only authority on role; opening one report is what loads its note and transcript lines. */
export function AdminReportsPage({ onSignOut }: { onSignOut: () => void }) {
  const { session } = useSession();
  const admin = session?.user.role === 'ADMIN';
  const [rows, setRows] = useState<ReportRow[]>();
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [report, setReport] = useState<Report>();
  const [done, setDone] = useState('');
  const detail = useAuthForm();

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    setLoadError('');
    listReports(controller.signal).then(setRows, error => {
      if (!controller.signal.aborted) setLoadError(error instanceof AuthApiError ? error.message : 'Could not load the reports.');
    });
    return () => controller.abort();
  }, [admin, reload]);

  function back(message = '') {
    setReport(undefined);
    setDone(message);
    setRows(undefined);
    setReload(value => value + 1);
    document.getElementById('main')?.focus();
  }

  return <div className="account-page profile-page account-form">
    <PageHeading title="Reports" />
    {!admin ? <p className="muted">Only administrators can review reports.</p>
      : report ? <ReportCard key={report.id} report={report} onBack={back} />
      : <>
        {done && <div role="status"><Note title="Saved" tone="success">{done}</Note></div>}
        {loadError && <div className="note note-error" role="alert"><p className="small field-error">{loadError}</p>
          <button type="button" className="action action-text" onClick={() => setReload(reload + 1)}>Try again</button></div>}
        <FormError message={detail.message} />
        {!rows && !loadError && <p role="status" className="small muted">Loading reports…</p>}
        {rows && !loadError && (rows.length === 0 ? <p>No reports are waiting.</p> : <ul className="session-list">
          {rows.map(row => <li key={row.id} className="session-item">
            <p className="label">Report about {row.reported_name}{row.room_live && <span className="account-status session-current">Live now</span>}</p>
            <p className="small muted">{reportReasons[row.reason]} · {formatTime(row.created_at)}</p>
            <p className="small">{row.motion}</p>
            <button type="button" className="action action-secondary" disabled={detail.pending}
              onClick={() => { setDone(''); void detail.run(signal => getReport(row.id, signal), setReport); }}>
              Review<span className="sr-only"> Report about {row.reported_name}</span></button>
          </li>)}
        </ul>)}
      </>}
    <AccountNav current="/admin/reports" onSignOut={onSignOut} />
  </div>;
}

function ReportCard({ report, onBack }: { report: Report; onBack: (message?: string) => void }) {
  const [action, setAction] = useState<ReportAction | ''>('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const { form, pending, errors, message, validate, run } = useAuthForm();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const name = report.reported_name;

  function save() {
    if (!action) return;
    void run(signal => resolveReport(report.id, action, reason.trim(), signal), () => onBack(saved[action]));
    setConfirming(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (confirming) return;
    const text = reason.trim();
    if (!validate({ ...(action ? {} : { action: 'Choose an outcome.' }), ...(text && [...text].length <= 500 ? {} : { reason: 'Give a reason of up to 500 characters.' }) })) return;
    if (action === 'DISMISS') save(); else setConfirming(true);
  }

  return <section className="admin-user report-card" aria-labelledby="report-heading" aria-busy={pending}>
    <button type="button" className="action action-text" onClick={() => onBack()}>Back to reports</button>
    <h2 id="report-heading" ref={heading} tabIndex={-1}>Report about {name}</h2>
    <p className="small">{reportReasons[report.reason]}{report.room_live && <span className="account-status session-current">Live now</span>}</p>
    <p className="small muted">Sent by {report.reporter_name} · {formatTime(report.created_at)}</p>
    <p className="small muted">Motion: {report.motion}</p>
    <h3>Note</h3>
    {report.note ? <p className="report-quote">{report.note}</p> : <p className="small muted">No note was added.</p>}
    <h3>Last lines before the report</h3>
    {report.context.length === 0 ? <p className="small muted">There is no transcript to show. Audio is never saved.</p>
      : <ul className="report-lines">{report.context.map((line, index) => <li key={index}><strong>{line.name}:</strong> {line.text}</li>)}</ul>}
    {report.own_debate ? <p className="small">You took part in this debate. Another administrator must decide.</p>
      : <form ref={form} className="account-fields" noValidate onSubmit={submit}>
        <FormError message={message} />
        <div className="field">
          <label htmlFor="report-action">Outcome</label>
          <select id="report-action" value={action} aria-invalid={errors.action ? true : undefined} aria-describedby={errors.action ? 'report-action-error' : undefined}
            onChange={event => { setAction(event.target.value as ReportAction | ''); setConfirming(false); }}>
            <option value="">Choose…</option>
            <option value="DISMISS">Dismiss the report</option>
            {report.room_live && <option value="END_DEBATE">End the debate</option>}
            <option value="SUSPEND">Suspend {name}</option>
          </select>
          {errors.action && <p id="report-action-error" className="small field-error">{errors.action}</p>}
        </div>
        <div className="field">
          <label htmlFor="report-reason">Reason for this decision</label>
          <textarea id="report-reason" rows={3} value={reason} onChange={event => setReason(event.target.value)}
            aria-invalid={errors.reason ? true : undefined} aria-describedby={`report-reason-hint${errors.reason ? ' report-reason-error' : ''}`} />
          <p id="report-reason-hint" className="small muted">Recorded for audit. Neither person sees it.</p>
          {errors.reason && <p id="report-reason-error" className="small field-error">{errors.reason}</p>}
        </div>
        {confirming ? <>
          <p className="small" role="status">{action === 'SUSPEND'
            ? `Suspend ${name}? They are signed out on every device and cannot sign in until reactivated. The debate ends if it is still on.`
            : 'End this debate for both people? They read only that a moderator ended it.'}</p>
          {/* The second click of a double click on Save decision does not confirm. */}
          <button key="confirm" type="button" className="action action-primary" onClick={event => { if (event.detail < 2) save(); }}>Confirm</button>
          <button type="button" className="action action-text" onClick={() => setConfirming(false)}>Cancel</button>
        </> : <button key="save" type="submit" className="action action-primary" disabled={pending}>{pending ? 'Saving…' : 'Save decision'}</button>}
      </form>}
  </section>;
}
