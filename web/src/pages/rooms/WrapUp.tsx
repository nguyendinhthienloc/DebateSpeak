import { StageBar } from '../../components/Headers';
import { ActionLink } from '../../components/ui';
import { debateLength } from '../../rooms/clock';
import { emptyReport, reportPage, type ReportState, type RoomSnapshot } from '../../rooms/contracts';
import { ReportForm } from './ReportForm';
import './stage.css';

function howItEnded(room: RoomSnapshot, userId?: string) {
  if (room.end_reason === 'TIMER') return 'The debate ended when time ran out.';
  if (room.end_reason === 'DISCONNECT') return 'The debate ended after the connection was lost.';
  if (room.end_reason === 'MODERATED') return 'A moderator ended the debate.';
  const by = room.participants.find(person => person.user_id === room.ended_by);
  // Conceding is a debate move, not a loss: no winner is named anywhere.
  if (room.end_reason === 'CONCEDED') {
    return by ? `${by.user_id === userId ? 'You' : by.display_name} conceded the motion.` : 'The debate ended when the motion was conceded.';
  }
  if (room.ended_by === userId) return 'You ended the debate.';
  return by ? `${by.display_name} ended the debate.` : 'The debate ended.';
}

const reportLines = {
  READY: 'Your feedback report is ready.', UNAVAILABLE: 'There is no feedback report for this debate.',
  PROCESSING: 'Your feedback report is being written. You can open it now, or later from Debate history.',
};

/** The end of a debate, still on the stage. Audio is already released: the live stage unmounts first. */
export function WrapUp({ room, userId, report, onReport }: {
  room: RoomSnapshot; userId?: string; report: ReportState; onReport: (next: ReportState) => void;
}) {
  const partner = room.participants.find(person => person.user_id !== userId);
  const duration = room.started_at && room.ended_at ? debateLength(room.started_at, room.ended_at) : undefined;
  const toReport = reportPage(room);
  return <div className="stage wrap">
    <StageBar className="stage-head" />
    <div className="wrap-body">
      <h1 className="wrap-title">Debate finished</h1>
      <p className="stage-motion">{room.motion}</p>
      <dl className="wrap-facts">
        <div><dt>How it ended</dt><dd>{howItEnded(room, userId)}</dd></div>
        {partner && <div><dt>Partner</dt><dd>You debated {partner.display_name}{partner.side ? ` (${partner.side === 'FOR' ? 'For' : 'Against'})` : ''}.</dd></div>}
        {duration && <div><dt>Length</dt><dd>{duration}</dd></div>}
      </dl>
      <p className="wrap-report">{toReport === 'retry' ? 'Your feedback report could not be made. You can ask for it again.' : room.report_status ? reportLines[room.report_status] : 'Feedback report: coming in a later release'}</p>
      <div className="dock-actions">
        {toReport && <a className="action stage-primary wrap-transcript" href={`#/feedback/${room.id}`}>{toReport === 'open' ? 'Open the report' : 'Check the report'}</a>}
        {room.has_transcript && <a className="action stage-quiet wrap-transcript" href={`#/transcripts/${room.id}`}>Read the transcript</a>}
        <ActionLink to="/home" variant={toReport ? 'secondary' : 'primary'} className={toReport ? 'stage-quiet' : 'stage-primary'}>Back to home</ActionLink>
        <ActionLink to="/rooms/new" variant="secondary" className="stage-quiet">Set up another room</ActionLink>
      </div>
      {report ? <div className="report-pane"><ReportForm roomId={room.id} report={report} onChange={onReport} onClose={() => onReport(undefined)} /></div>
        : room.can_report && <button type="button" className="stage-link report-link" onClick={() => onReport(emptyReport)}>Report a problem</button>}
    </div>
  </div>;
}
