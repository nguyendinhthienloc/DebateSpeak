import { useCallback, useEffect, useState } from 'react';
import { getFeedback, getTranscript, retryFeedback, RoomApiError } from './api';
import type { Transcript, TranscriptLine } from './contracts';
import type { Feedback } from './feedback';

/** The report and its transcript together: without the transcript no quote can be checked, so nothing is shown. */
export function useFeedback(roomId: string) {
  const [data, setData] = useState<{ feedback: Feedback; transcript: Transcript }>();
  const [error, setError] = useState<'denied' | 'failed'>();
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState<'pending' | 'failed'>();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getFeedback(roomId, controller.signal), getTranscript(roomId, controller.signal)]).then(([feedback, transcript]) => {
      if (controller.signal.aborted) return;
      setError(undefined);
      setData({ feedback, transcript });
    }, failure => {
      if (!controller.signal.aborted) setError(failure instanceof RoomApiError && [403, 404].includes(failure.status) ? 'denied' : 'failed');
    });
    return () => controller.abort();
  }, [roomId, attempt]);

  const load = useCallback(() => setAttempt(value => value + 1), []);
  const retry = useCallback(() => {
    setRetrying('pending');
    // The answer only says the work started. Reading the report again keeps the parts that are already there.
    retryFeedback(roomId, new AbortController().signal).then(() => { setRetrying(undefined); load(); }, () => setRetrying('failed'));
  }, [roomId, load]);
  const setLine = useCallback((line: TranscriptLine) => setData(current => current && { ...current, transcript: withLine(current.transcript, line) }), []);
  return { data, error, load, retry, retrying, setLine };
}

export const withLine = (transcript: Transcript, line: TranscriptLine): Transcript =>
  ({ ...transcript, lines: transcript.lines.map(item => (item.id === line.id ? line : item)) });
