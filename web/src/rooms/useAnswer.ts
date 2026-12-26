import { useEffect, useRef, useState } from 'react';
import type { RoomSnapshot } from './contracts';

/** One yes or no to the server. `asked` is the answer on its way; without one, the page shows what the server says. */
export function useAnswer(send: (answer: boolean, signal: AbortSignal) => Promise<RoomSnapshot>, onChange: (room: RoomSnapshot) => void) {
  const [asked, setAsked] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);

  function answer(next: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setAsked(next);
    setFailed(false);
    send(next, controller.signal).then(onChange, () => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { request.current = undefined; if (!controller.signal.aborted) setAsked(undefined); });
  }
  return { asked, failed, answer };
}
