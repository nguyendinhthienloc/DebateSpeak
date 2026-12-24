import { useEffect, useRef, useState } from 'react';
import { lookupWatch, RoomApiError, watchRoom } from '../../rooms/api';
import { lengthLine, type WatchPreview } from '../../rooms/contracts';
import './rooms.css';

type State =
  | { kind: 'loading' }
  | { kind: 'preview'; preview: WatchPreview }
  | { kind: 'error'; title: string; detail: string };

const wrong: State = { kind: 'error', title: 'This listener link no longer works', detail: 'Ask the debaters for a new link.' };
const full: State = { kind: 'error', title: '5 people are already listening', detail: 'No more people can listen to this debate.' };
const closed = (debaters: string[]): State =>
  ({ kind: 'error', title: `${debaters.join(' and ') || 'The debaters'} have not agreed to listeners`, detail: 'Both debaters must agree before anyone can listen.' });

function failure(reason: unknown, debaters: string[] = []): State {
  const status = reason instanceof RoomApiError ? reason.status : 0;
  // A server without listeners does not know these paths.
  if ([404, 405, 501].includes(status)) return wrong;
  if (status === 409) return full;
  if (status === 403) return closed(debaters);
  return { kind: 'error', title: 'The link could not be opened', detail: 'Check your connection, then open the link again.' };
}

/** A listener link (FR-60), shown as a modal over Home. Closing it in any way returns to `#/home`. */
export function WatchDialog({ code }: { code: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [entering, setEntering] = useState(false);
  const enter = useRef<AbortController>();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    lookupWatch(code, controller.signal).then(preview => {
      if (preview.room_id) window.location.replace(`#/rooms/${preview.room_id}`);
      else setState(preview.state === 'FULL' ? full : preview.state === 'CLOSED' ? closed(preview.debaters) : { kind: 'preview', preview });
    }, reason => { if (!controller.signal.aborted) setState(failure(reason)); });
    return () => controller.abort();
  }, [code]);

  // Each state replaces the dialog's buttons, so give focus to the first action again.
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('button')?.focus();
  }, [state.kind]);

  useEffect(() => () => enter.current?.abort(), []);

  function listen(preview: WatchPreview) {
    if (entering) return;
    setEntering(true);
    const request = new AbortController();
    enter.current = request;
    watchRoom(code, request.signal).then(
      room => { window.location.replace(`#/rooms/${room.id}`); },
      reason => { if (!request.signal.aborted) { setEntering(false); setState(failure(reason, preview.debaters)); } });
  }

  const close = (label: string) => <button type="button" className="action action-secondary" onClick={() => dialog.current?.close()}>{label}</button>;
  return <dialog ref={dialog} className="join-dialog" aria-labelledby="watch-title" onClose={() => { window.location.hash = '/home'; }}>
    {state.kind === 'loading' && <>
      <h2 id="watch-title">Opening the link…</h2>
      <div className="action-bar">{close('Not now')}</div>
    </>}
    {state.kind === 'preview' && <>
      <h2 id="watch-title">Listen to {state.preview.debaters.join(' and ')}</h2>
      <div className="stack-8">
        <p className="label">Motion</p>
        <p className="join-motion">{state.preview.motion}</p>
      </div>
      <ul className="join-terms">
        <li>{lengthLine(state.preview)}</li>
        <li>You can listen and read. You cannot speak or type.</li>
        <li>Both debaters see your name.</li>
      </ul>
      <div className="action-bar">
        <button type="button" className="action action-primary" onClick={() => listen(state.preview)}>Listen</button>
        {close('Not now')}
      </div>
    </>}
    {state.kind === 'error' && <>
      <h2 id="watch-title">{state.title}</h2>
      <p>{state.detail}</p>
      <div className="action-bar">{close('Back to home')}</div>
    </>}
  </dialog>;
}
