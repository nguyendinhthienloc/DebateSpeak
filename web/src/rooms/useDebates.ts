import { useCallback, useEffect, useRef, useState } from 'react';
import { listDebates, RoomApiError } from './api';
import type { DebateRow } from './contracts';

/** The signed-in person's finished debates, newest first, a page at a time (FR-50). */
export function useDebates() {
  const [debates, setDebates] = useState<DebateRow[]>([]);
  const [next, setNext] = useState<number | null>(null);
  // `unsupported`: the backend has no history yet (404), which is not a failure to retry.
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'unsupported'>('loading');
  const [more, setMore] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef<AbortController>();

  useEffect(() => {
    const controller = new AbortController();
    mounted.current = controller;
    setState('loading');
    listDebates(1, controller.signal).then(page => {
      setDebates(page.debates);
      setNext(page.next_page);
      setState('ready');
    }, error => {
      if (!controller.signal.aborted) setState(error instanceof RoomApiError && error.status === 404 ? 'unsupported' : 'failed');
    });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt(value => value + 1), []);

  function showMore() {
    const controller = mounted.current;
    if (next === null || more === 'loading' || !controller) return;
    setMore('loading');
    listDebates(next, controller.signal).then(page => {
      // A debate that finished since the last page moves the older ones down, so a row can come twice.
      setDebates(shown => [...shown, ...page.debates.filter(row => !shown.some(other => other.room_id === row.room_id))]);
      setNext(page.next_page);
      setMore('idle');
    }, () => { if (!controller.signal.aborted) setMore('failed'); });
  }

  return { debates, state, retry, hasMore: next !== null, more, showMore };
}
