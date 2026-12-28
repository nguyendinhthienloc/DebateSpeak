import { useEffect, useState } from 'react';
import { ActionLink, PageHeading } from '../components/ui';
import { getTranscript, RoomApiError } from '../rooms/api';
import type { Transcript } from '../rooms/contracts';
import { transcriptFile, transcriptGaps } from '../rooms/transcriptFile';
import { withLine } from '../rooms/useFeedback';
import { TranscriptLines } from './TranscriptLines';

/** UC-05-02. Nothing is merged, cleaned up or filled in: the lines are shown as they were saved. */
export function TranscriptPage({ roomId }: { roomId: string }) {
  const [transcript, setTranscript] = useState<Transcript>();
  const [error, setError] = useState<'denied' | 'failed'>();
  const [attempt, setAttempt] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    getTranscript(roomId, controller.signal).then(setTranscript, failure => {
      if (!controller.signal.aborted) setError(failure instanceof RoomApiError && [403, 404].includes(failure.status) ? 'denied' : 'failed');
    });
    return () => controller.abort();
  }, [roomId, attempt]);

  function download(kind: 'text' | 'markdown') {
    if (!transcript) return;
    setSaveFailed(false);
    try {
      const file = transcriptFile(transcript, kind);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([file.content], { type: `${file.type};charset=utf-8` }));
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    } catch {
      setSaveFailed(true);
    }
  }

  const retry = () => setAttempt(value => value + 1);
  const back = <ActionLink to="/profile/history" variant="text" className="transcript-back">Debate history</ActionLink>;
  if (error === 'denied') return <div className="transcript"><PageHeading title="Transcript">This transcript is not available.</PageHeading>{back}</div>;

  return <div className="transcript">
    <PageHeading title="Transcript">{transcript?.motion}</PageHeading>
    {error && <div className="stack-12" role="alert"><p>The transcript could not be loaded.</p>
      <button type="button" className="action action-secondary short-action" onClick={retry}>Try again</button></div>}
    {!transcript && !error && <p className="small muted" role="status">Loading the transcript…</p>}
    {transcript && <>
      {transcript.lines.some(line => line.source === 'SPOKEN') && <p className="small muted">Spoken lines are written by a computer from each person&apos;s own microphone. They can be wrong.</p>}
      {transcriptGaps[transcript.status] && <div className="transcript-gap"><p role="status">{transcriptGaps[transcript.status]}</p>
        {transcript.status === 'PROCESSING' && <button type="button" className="action action-secondary" onClick={retry}>Check again</button>}</div>}
      {transcript.lines.length === 0 ? <p>Nothing was transcribed.</p> : <>
        <TranscriptLines roomId={roomId} transcript={transcript} onLine={line => setTranscript(current => current && withLine(current, line))} />
        <section className="transcript-save" aria-label="Download">
          <p className="small">The file has both people&apos;s words in it. Share it with care.</p>
          <div className="action-bar">
            <button type="button" className="action action-secondary" onClick={() => download('text')}>Download text</button>
            <button type="button" className="action action-secondary" onClick={() => download('markdown')}>Download Markdown</button>
          </div>
          {saveFailed && <p className="small field-error" role="alert">The file could not be made. Try again.</p>}
        </section>
      </>}
    </>}
    {back}
  </div>;
}
