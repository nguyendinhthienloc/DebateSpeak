import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointAction } from './debateAudio';

export const pointSeconds = 15;
const answerMs = 10_000;
// The partner's own 10 s decline should arrive first; this covers a lost one.
const noAnswerMs = 12_000;

interface Point { turn: number; from: 'me' | 'partner'; status: 'offered' | 'open' | 'declined'; at: number }

/**
 * Points of information in timed turns (FR-62), between the two browsers only. `turn` is the running turn's index when
 * points are allowed in it (Opening and Rebuttal), and `holding` says whether it is ours. One offer per turn; a point
 * ends with its turn. Messages for any other turn are ignored.
 */
export function usePoint({ turn, holding, now, send }: {
  turn?: number; holding: boolean; now: number; send: (action: PointAction, turn: number) => Promise<void>;
}) {
  const [point, setPoint] = useState<Point>();
  const latest = useRef({ turn, holding, send });
  latest.current = { turn, holding, send };
  const current = point && point.turn === turn ? point : undefined;
  const age = current ? Math.max(0, now - current.at) : 0;
  const secondsLeft = current?.status === 'open' ? Math.max(0, Math.ceil(pointSeconds - age / 1000)) : 0;

  const receive = useCallback((action: PointAction, from: number) => {
    if (from !== latest.current.turn) return;
    if (action === 'offer') {
      if (latest.current.holding) setPoint(last => (last?.turn === from ? last : { turn: from, from: 'partner', status: 'offered', at: Date.now() }));
      return;
    }
    setPoint(last => (last?.turn === from && last.from === 'me' && last.status === 'offered'
      ? { ...last, status: action === 'accept' ? 'open' : 'declined', at: Date.now() } : last));
  }, []);

  function offer() {
    if (turn === undefined || holding || current) return;
    setPoint({ turn, from: 'me', status: 'offered', at: Date.now() });
    send('offer', turn).catch(() => setPoint(undefined));
  }

  const settle = useCallback((offered: Point, status: 'open' | 'declined') =>
    setPoint(last => (last === offered ? { ...last, status, at: Date.now() } : last)), []);

  function accept() {
    if (current?.status !== 'offered' || current.from !== 'partner') return;
    // Only a delivered accept opens the point, so both sides agree on it.
    send('accept', current.turn).then(() => settle(current, 'open'), () => {});
  }

  function decline() {
    if (current?.status !== 'offered' || current.from !== 'partner') return;
    settle(current, 'declined');
    send('decline', current.turn).catch(() => {});
  }

  // No answer within 10 seconds is a decline; after 12 the offerer stops waiting.
  useEffect(() => {
    if (point?.status !== 'offered') return;
    const timer = window.setTimeout(() => {
      settle(point, 'declined');
      if (point.from === 'partner') latest.current.send('decline', point.turn).catch(() => {});
    }, point.from === 'partner' ? answerMs : noAnswerMs);
    return () => window.clearTimeout(timer);
  }, [point, settle]);

  return {
    /** Our own offer in this turn. */
    mine: current?.from === 'me' ? current.status : undefined,
    /** The partner is waiting for our answer. */
    asked: current?.from === 'partner' && current.status === 'offered',
    /** Seconds left of an accepted point, ours or the partner's. */
    mineLeft: current?.from === 'me' ? secondsLeft : 0,
    partnerLeft: current?.from === 'partner' ? secondsLeft : 0,
    offer, accept, decline, receive,
  };
}
