import type { ReactNode } from 'react';
import type { Caption } from '../../rooms/captions';
import { formatClock, timedPhases } from '../../rooms/clock';
import type { Participant, RoomSnapshot } from '../../rooms/contracts';
import type { SpotlightState } from '../../rooms/spotlight';
import { SideTag } from './InviteView';

/* What the debaters' stage and the listeners' stage share. */

/** Who has the floor, at stage size. */
export function Spotlight({ spot, room, me, idle, markFor, captionOf }: {
  spot: SpotlightState; room: RoomSnapshot; me?: Participant; idle: string; markFor: (person: Participant) => ReactNode;
  captionOf: (id: string) => Caption | undefined;
}) {
  const people = spot.ids.map(id => room.participants.find(person => person.user_id === id)).filter((person): person is Participant => Boolean(person));
  if (spot.mode === 'idle' || people.length === 0) {
    return <div className="spotlight"><p className="spot-open">{idle}</p></div>;
  }
  return <div className={`spotlight${spot.mode === 'both' ? ' spotlight-both' : ''}`}>
    {people.map(person => { const caption = spot.mode === 'typed' ? undefined : captionOf(person.user_id); return <div className="spot-person" key={person.user_id}>
      <p className="spot-label">
        {person.side && <SideTag side={person.side} />}
        <span>{spot.mode === 'quiet' ? 'Quiet' : spot.mode === 'typed' ? 'Typed' : 'Speaking'}</span>
        {person === me && <span className="spot-you">You</span>}
        {(spot.mode === 'speaking' || spot.mode === 'both') && markFor(person)}
      </p>
      <p className="spot-name" data-testid="spotlight-name">{person.display_name}</p>
      {spot.mode === 'typed' && <p className="spot-text" data-testid="spotlight-text">{spot.text}</p>}
      {/* Never a live region: a screen reader must not talk over the debate. */}
      {caption && <p className="spot-caption" data-testid="spotlight-caption" data-final={caption.final}><span>{caption.text}</span></p>}
    </div>; })}
  </div>;
}

/** Time left as a bar with exact digits. */
export function StageClock({ room, left }: { room: RoomSnapshot; left: number }) {
  let start = 0;
  return <div className="stage-clock">
    <div className="clock-bar" role="progressbar" aria-label="Time left" aria-valuemin={0} aria-valuemax={room.duration_seconds}
      aria-valuenow={left} aria-valuetext={`${formatClock(left)} left`}>
      <span className="clock-fill" style={{ width: `${(left / room.duration_seconds) * 100}%` }} />
      {room.format === 'TIMED_TURNS' && timedPhases.slice(0, -1).map((phase, index) => {
        start += phase.seconds;
        return <span key={index} className="clock-tick" style={{ left: `${(start / room.duration_seconds) * 100}%` }} />;
      })}
    </div>
    <span className="clock-digits" data-testid="clock-digits">{formatClock(left)}</span>
  </div>;
}
