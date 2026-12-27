import { useCallback, useEffect, useRef, useState } from 'react';
import { listTurns, RoomApiError, sendTurn } from './api';
import type { TypedTurn } from './contracts';

const pollEveryMs = 5000;

/**
 * Typed debate turns for a room. Loads every turn on mount, then asks for newer ones 5 s after each answer and whenever
 * `refresh()` is called (the partner's "turn" audio message). Duplicates are dropped by `seq`.
 * `onArrive` hears about turns that arrive after the first load, including your own sent turns.
 */
export function useTypedTurns(roomId: string, options: { meId?: string; announce(seq: number): void; onArrive(turn: TypedTurn): void }) {
  const [turns, setTurns] = useState<TypedTurn[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [tick, setTick] = useState(0);
  const known = useRef<TypedTurn[]>([]);
  const loaded = useRef(false);
  // The last turn the server listed. A turn you sent does not count: the partner may have sent one just before it.
  const listed = useRef(0);
  const callbacks = useRef(options);
  callbacks.current = options;

  const merge = useCallback((incoming: TypedTurn[], initial: boolean) => {
    const fresh = incoming.filter(turn => !known.current.some(seen => seen.seq === turn.seq));
    if (fresh.length === 0) return;
    known.current = [...known.current, ...fresh].sort((a, b) => a.seq - b.seq);
    setTurns(known.current);
    if (!initial) fresh.forEach(turn => callbacks.current.onArrive(turn));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initial = !loaded.current;
    let timer: number | undefined;
    listTurns(roomId, listed.current, controller.signal)
      .then(list => {
        if (controller.signal.aborted) return;
        loaded.current = true;
        listed.current = Math.max(listed.current, ...list.map(turn => turn.seq));
        merge(list, initial);
      }, () => {})
      .finally(() => { if (!controller.signal.aborted) timer = window.setTimeout(() => setTick(value => value + 1), pollEveryMs); });
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [roomId, tick, merge]);

  const refresh = useCallback(() => setTick(value => value + 1), []);

  /** Sends a turn. Resolves true when it was saved; on failure the caller keeps the words. */
  const send = useCallback(async (text: string) => {
    setSending(true);
    setError(undefined);
    try {
      const turn = await sendTurn(roomId, text, new AbortController().signal);
      merge([turn], false);
      callbacks.current.announce(turn.seq);
      return true;
    } catch (failure) {
      // The answer was lost, but the turn may be saved: look before asking for it to be sent twice.
      if (failure instanceof RoomApiError && failure.status === 0) {
        const since = await listTurns(roomId, listed.current, new AbortController().signal).catch(() => []);
        const saved = since.find(turn => turn.user_id === callbacks.current.meId && turn.text === text && !known.current.some(seen => seen.seq === turn.seq));
        if (saved) {
          merge([saved], false);
          callbacks.current.announce(saved.seq);
          return true;
        }
      }
      setError('Your turn was not sent. Try again.');
      return false;
    } finally {
      setSending(false);
    }
  }, [roomId, merge]);

  return { turns, send, sending, error, refresh };
}
