import { useCallback, useEffect, useRef, useState } from 'react';
import { getRoom, RoomApiError } from './api';
import { serverOffsetMs } from './clock';
import type { RoomSnapshot } from './contracts';

const pollEvery: Record<RoomSnapshot['status'], number | undefined> = { LOBBY: 2000, READY: 2000, LIVE: 5000, ENDED: undefined, CANCELLED: undefined };
export const fatal = (error?: RoomApiError) => error !== undefined && [401, 403, 404].includes(error.status);

/** An answer slower than this says too little about the server's clock. */
const slowMs = 1500;

/** Reads a room and keeps it fresh by polling. A failed poll keeps the last snapshot unless access is gone. */
export function useRoom(roomId: string) {
  const [room, setRoom] = useState<RoomSnapshot>();
  const [error, setError] = useState<RoomApiError>();
  const [tick, setTick] = useState(0);
  // The next poll waits for this one's answer. Starting it earlier would cancel every answer on a slow connection.
  const [asking, setAsking] = useState(true);
  const poll = useRef<AbortController>();
  const offset = useRef<number>();

  useEffect(() => {
    const controller = new AbortController();
    poll.current = controller;
    setAsking(true);
    const sentAt = Date.now();
    getRoom(roomId, controller.signal).then(
      next => {
        if (controller.signal.aborted) return;
        const now = Date.now();
        if (now - sentAt < slowMs) offset.current = serverOffsetMs(next, now);
        // A slow answer carries an old time, which would step the debate's clock back.
        else if (offset.current !== undefined) next = { ...next, server_now: new Date(now + offset.current).toISOString() };
        setRoom(next);
        setError(undefined);
        setAsking(false);
      },
      reason => {
        if (controller.signal.aborted) return;
        setError(reason instanceof RoomApiError ? reason : new RoomApiError(0));
        setAsking(false);
      });
    return () => controller.abort();
  }, [roomId, tick]);

  const status = room?.status;
  const waiting = room?.extension?.status === 'PENDING';
  const writing = room?.status === 'ENDED' && room.report_status === 'PROCESSING';
  useEffect(() => {
    // Someone is waiting for an answer about more time, so a live room is read more often.
    const delay = status === 'LIVE' && waiting ? 2000 : writing ? 10_000 : status ? pollEvery[status] : error ? 2000 : undefined;
    if (asking || delay === undefined || fatal(error)) return;
    const timer = window.setTimeout(() => setTick(value => value + 1), delay);
    return () => window.clearTimeout(timer);
  }, [status, waiting, writing, error, asking]);

  const refresh = useCallback(() => setTick(value => value + 1), []);
  // A poll already on its way is older than the answer being applied, so it must not undo it.
  const apply = useCallback((next: RoomSnapshot) => { poll.current?.abort(); setRoom(next); setError(undefined); setAsking(false); }, []);
  return { room, error, refresh, apply };
}
