import { useSession } from '../../auth/session';
import { setAudienceConsent } from '../../rooms/api';
import { audienceOf, bothAgreed, type RoomSnapshot } from '../../rooms/contracts';
import { useAnswer } from '../../rooms/useAnswer';

/**
 * Who is listening, and the one press that stops it for the rest of the debate. Nothing shows when only one debater
 * agreed, so neither learns the other's answer.
 */
export function AudienceLine({ room, onChange }: { room: RoomSnapshot; onChange: (room: RoomSnapshot) => void }) {
  const { session } = useSession();
  const audience = audienceOf(room);
  const { asked, failed, answer } = useAnswer((consent, signal) => setAudienceConsent(room.id, consent, signal), onChange);
  if (!audience) return null;

  if (audience.stopped_by) {
    const by = room.participants.find(person => person.user_id === audience.stopped_by);
    return <p className="audience-line">Listeners stopped by {audience.stopped_by === session?.user.id ? 'you' : by?.display_name ?? 'your partner'}</p>;
  }
  if (!audience.allowed || !bothAgreed(audience, room)) return null;

  const names = audience.listeners.map(person => person.display_name ?? 'a listener');
  return <>
    <div className="audience-line">
      <p>{names.length === 0 ? 'Listeners allowed · nobody yet' : `${names.length} listening: ${names.join(', ')}`}</p>
      <button type="button" className="stage-link" aria-disabled={asked !== undefined || undefined} onClick={() => answer(false)}>Stop listeners</button>
    </div>
    {failed && <p className="stage-alert" role="alert">Listeners could not be stopped. Try again.</p>}
  </>;
}
