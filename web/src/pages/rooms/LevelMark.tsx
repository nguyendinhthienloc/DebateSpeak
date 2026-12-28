import { useEffect, useState, type CSSProperties } from 'react';
import type { DebateAudio } from '../../rooms/debateAudio';
import { useTrackLevel } from '../../rooms/useTrackLevel';

// LiveKit's audioLevel for a remote speaker; the mic meter's RMS threshold is separate (useTrackLevel).
const partnerSpeech = 0.05;
const barShape = [0.6, 1, 0.6];

/**
 * Three bars that follow a real audio level (DESIGN.md speaking level mark). Silence is three flat dots, so nothing
 * jumps. With `announce`, a screen reader finds the word "Speaking" while it is loud; under reduced motion the bars
 * hide and that word shows instead.
 */
function Bars({ level, speaking, announce, large }: { level: number; speaking: boolean; announce: boolean; large?: boolean }) {
  return <span className={`level-mark${large ? ' level-mark-lg' : ''}`} data-testid="level-mark" aria-hidden={announce ? undefined : true}>
    {barShape.map((shape, index) => <span key={index} className="level-bar" aria-hidden="true"
      style={{ '--level': Math.min(1, level * shape) } as CSSProperties} />)}
    {speaking && <span className="level-word">Speaking</span>}
  </span>;
}

/** Your own published mic, read from its track. */
export function MicLevel({ track, large }: { track?: MediaStreamTrack; large?: boolean }) {
  const { level, heard } = useTrackLevel(track);
  return <Bars level={Math.min(1, level / 0.25)} speaking={heard} announce={false} large={large} />;
}

/** The partner, from LiveKit's level for them, read ten times a second. */
export function PartnerLevel({ audio, announce = true, large }: { audio: DebateAudio; announce?: boolean; large?: boolean }) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setLevel(audio.partnerLevel()), 100);
    return () => window.clearInterval(timer);
  }, [audio]);
  return <Bars level={Math.min(1, level / 0.3)} speaking={level > partnerSpeech} announce={announce} large={large} />;
}
