import { useEffect, useRef, useState } from 'react';
import { extendRoom, type ExtensionAction } from './api';
import type { RoomSnapshot } from './contracts';

const newsMs = 6000;

/**
 * Two more minutes in free flow (FR-63): one request per debate, added only if the partner accepts.
 * The server owns the clock and the answer; only the card's closing follows our own (corrected) clock.
 */
export function useExtension({ room, meId, partnerName, serverNow, onChange }: {
  room: RoomSnapshot; meId?: string; partnerName?: string; serverNow: number; onChange: (room: RoomSnapshot) => void;
}) {
  const extension = room.extension;
  const status = extension?.status;
  const mine = extension?.requested_by === meId;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<ExtensionAction>();
  const [result, setResult] = useState('');
  const seen = useRef(status);

  // Only a change seen on this page is news; a reload does not repeat it.
  useEffect(() => {
    if (seen.current === status) return;
    seen.current = status;
    setResult(status === 'ACCEPTED' ? '2 minutes added' : status === 'DECLINED' && mine ? 'No extra time this time' : '');
    const timer = window.setTimeout(() => setResult(''), newsMs);
    return () => window.clearTimeout(timer);
  }, [status, mine]);

  function act(action: ExtensionAction) {
    setBusy(true);
    setFailed(undefined);
    extendRoom(room.id, action, new AbortController().signal).then(
      next => { onChange(next); setBusy(false); },
      // A lost Not now needs nothing more: the card stays closed and the request expires.
      () => { if (action !== 'DECLINE') { setFailed(action); setBusy(false); } });
  }

  return {
    /** The server supports it and nobody has asked yet. */
    unused: extension === null && !busy,
    /** The partner is waiting for our answer. */
    asked: status === 'PENDING' && !mine && !busy && extension !== null && extension !== undefined && serverNow < Date.parse(extension.expires_at),
    news: status === 'PENDING' && mine ? `Asked ${partnerName} for 2 more minutes` : result,
    error: failed === 'REQUEST' && !extension ? 'Asking for more time did not work.'
      : failed === 'ACCEPT' && status === 'PENDING' ? 'The 2 minutes were not added.' : '',
    act,
  };
}
