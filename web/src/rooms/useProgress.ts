import { useCallback, useEffect, useState } from 'react';
import { getProgress, RoomApiError } from './api';
import type { Progress } from './progress';

/** The learner's progress over their last reports (FR-51). `unsupported`: the backend has none yet (404). */
export function useProgress() {
  const [progress, setProgress] = useState<Progress>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'unsupported'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getProgress(controller.signal).then(value => {
      setProgress(value);
      setState('ready');
    }, error => {
      if (!controller.signal.aborted) setState(error instanceof RoomApiError && error.status === 404 ? 'unsupported' : 'failed');
    });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { progress, state, retry };
}
