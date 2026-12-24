import { useEffect, useId, useRef, useState } from 'react';
import { useSession } from '../../auth/session';
import { setAudience, setAudienceConsent } from '../../rooms/api';
import { audienceOf, type RoomSnapshot } from '../../rooms/contracts';

type Props = { room: RoomSnapshot; onChange: (room: RoomSnapshot) => void };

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

const notSent = <p className="small field-error" role="alert">That did not go through. Try again.</p>;

/** The creator's switch and listener link (FR-60), kept apart from the seat invite. */
export function ListenerAccess({ room, onChange }: Props) {
  const { session } = useSession();
  const hint = useId();
  const [copied, setCopied] = useState('');
  const audience = audienceOf(room);
  const { asked, failed, answer } = useAnswer((allowed, signal) => setAudience(room.id, allowed, signal), onChange);
  if (!audience || !room.participants.some(person => person.is_creator && person.user_id === session?.user.id)) return null;

  const on = asked ?? audience.allowed;
  const code = audience.allowed ? audience.code : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#/watch/${code}`);
      setCopied('Listener link copied');
    } catch {
      setCopied('Copy is unavailable. Select the code above to copy it.');
    }
  }

  return <section className="listener-access" aria-label="Listeners">
    <button type="button" role="switch" className="switch" aria-checked={on} aria-describedby={hint} aria-disabled={asked !== undefined || undefined}
      onClick={() => { setCopied(''); answer(!on); }}><span className="switch-track" aria-hidden="true" />Allow listeners</button>
    <p id={hint} className="small muted">Up to {audience.cap} people can listen. They cannot speak or type.</p>
    {failed && notSent}
    {code && <div className="listener-link">
      <p className="listener-code">{code.slice(0, 4)} {code.slice(4)}</p>
      <button type="button" className="action action-secondary" onClick={() => { void copy(); }}>Copy listener link</button>
      <p className="small invite-copied" role="status">{copied}</p>
    </div>}
  </section>;
}

/** Each debater's own answer. It is not needed for Ready, and the partner's answer is never shown. */
export function ListenerConsent({ room, onChange }: Props) {
  const { session } = useSession();
  const hint = useId();
  const audience = audienceOf(room);
  const { asked, failed, answer } = useAnswer((consent, signal) => setAudienceConsent(room.id, consent, signal), onChange);
  if (!audience?.allowed) return null;
  const given = audience.consent[session?.user.id ?? ''] === true;

  return <div className="listener-consent">
    <label className="agree-check">
      <input type="checkbox" checked={asked ?? given} aria-describedby={hint} aria-disabled={asked !== undefined || undefined} onChange={event => answer(event.target.checked)} />
      <span>Let listeners hear this debate</span>
    </label>
    <p id={hint} className="small muted">They hear both of you and see typed turns. You can stop it at any time.</p>
    {failed && notSent}
  </div>;
}
