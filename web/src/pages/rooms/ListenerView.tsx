import { Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../../auth/session';
import { StageBar } from '../../components/Headers';
import { ActionLink, PageHeading } from '../../components/ui';
import { getMediaToken } from '../../rooms/api';
import { captionHoldMs, nextCaptions, type Captions } from '../../rooms/captions';
import { countdownLeft, nextOffset, phaseAt, secondsLeft, serverOffsetMs, turnTime } from '../../rooms/clock';
import { audienceOf, type RoomSnapshot } from '../../rooms/contracts';
import { connectionText, createDebateAudio, type Connection, type DebateAudio } from '../../rooms/debateAudio';
import { initialSpotlight, nextSpotlight } from '../../rooms/spotlight';
import { useTypedTurns } from '../../rooms/useTypedTurns';
import { AudioPanel, PartnerVolume } from './AudioPanel';
import { RoomNotice } from './RoomNotice';
import { Spotlight, StageClock } from './StageParts';
import { TurnLog } from './TypePanel';
import './stage.css';

const nothing = () => {};

/** A listener's whole visit to a room (FR-60). They have no seat, no microphone and no typing. */
export function ListenerView({ room, onStage }: { room: RoomSnapshot; onStage: (on: boolean) => void }) {
  const { session } = useSession();
  const [offset, setOffset] = useState(() => serverOffsetMs(room, Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const audience = audienceOf(room);

  useEffect(() => {
    const fresh = serverOffsetMs(room, Date.now());
    setOffset(last => nextOffset(last, fresh));
  }, [room]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const nameOf = (id: string) => room.participants.find(person => person.user_id === id)?.display_name ?? 'A debater';
  if (room.status === 'ENDED') return <RoomNotice title="The debate has ended">Its transcript and reports are only for the two debaters.</RoomNotice>;
  if (room.status === 'CANCELLED') {
    return room.end_reason === 'EXPIRED'
      ? <RoomNotice title="This room expired before the debate started">Ask the debaters for a new link if they open another room.</RoomNotice>
      : <RoomNotice title="This debate was cancelled">It did not start, and no audio was shared.</RoomNotice>;
  }
  if (!audience) return <RoomNotice title="This room is not available">It may no longer take listeners.</RoomNotice>;
  if (audience.stopped_by) return <RoomNotice title={`${nameOf(audience.stopped_by)} stopped sharing this debate`}>It goes on without listeners.</RoomNotice>;

  const countdown = countdownLeft(room, now + offset);
  const listed = audience.listeners.some(person => person.user_id === session?.user.id);
  if (room.status !== 'LIVE' && !listed) return <RoomNotice title="This debate no longer takes listeners">Ask the debaters for a new link.</RoomNotice>;
  if (room.status !== 'LIVE' || countdown > 0) {
    return <div className="stack-20">
      <PageHeading title="Waiting for the debate to start">{room.motion}</PageHeading>
      <p role="status">{room.status === 'LIVE' ? `Starting in ${countdown}` : 'This page opens the debate by itself. Your microphone stays off.'}</p>
      <div className="action-bar"><ActionLink to="/home" variant="secondary">Back to home</ActionLink></div>
    </div>;
  }
  if (!listed) {
    return <RoomNotice title={`${room.participants.map(person => person.display_name).join(' and ')} have not agreed to listeners`}>
      Nothing of this debate is shared with you.</RoomNotice>;
  }
  return <ListenerStage room={room} now={now} left={secondsLeft(room, now + offset)} onStage={onStage} />;
}

/** The live stage, read-only. It joins the call without a microphone and leaves it when it goes away. */
function ListenerStage({ room, now, left, onStage }: { room: RoomSnapshot; now: number; left: number; onStage: (on: boolean) => void }) {
  const bothType = room.participants.every(person => person.input === 'TYPE');
  const [connection, setConnection] = useState<Connection>('connecting');
  const [audioFailed, setAudioFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [spot, setSpot] = useState(initialSpotlight);
  const [showCaptions, setShowCaptions] = useState(false);
  const [captions, setCaptions] = useState<Captions>({});
  const [audio, setAudio] = useState<DebateAudio>();
  const [audioOpen, setAudioOpen] = useState(false);
  const [volume, setVolume] = useState(100);
  const volumeNow = useRef(volume);
  volumeNow.current = volume;
  const gear = useRef<HTMLButtonElement>(null);
  const speakers = useRef<string[]>([]);

  const turn = room.format === 'TIMED_TURNS' ? phaseAt(room.duration_seconds - left) : undefined;
  const holder = turn?.phase.side ? room.participants.find(person => person.side === turn.phase.side)?.display_name ?? turn.phase.side : undefined;

  const { turns, refresh: refreshTurns } = useTypedTurns(room.id, {
    announce: nothing,
    onArrive: typed => setSpot(state => nextSpotlight(state, { type: 'typed', id: typed.user_id, text: typed.text }, Date.now())),
  });

  useEffect(() => { onStage(true); return () => onStage(false); }, [onStage]);
  // Re-apply the latest speakers so a held name changes once its hold time is over.
  useEffect(() => {
    const timer = window.setInterval(() => setSpot(state => nextSpotlight(state, { type: 'speakers', ids: speakers.current }, Date.now())), 400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (bothType) return;
    const instance = createDebateAudio();
    instance.setPartnerVolume(volumeNow.current / 100);
    const controller = new AbortController();
    let connected = false;
    setAudio(instance);
    setAudioFailed(false);
    setConnection('connecting');
    const unsubscribe = instance.subscribe(event => {
      if (event.type === 'speakers') {
        speakers.current = event.ids;
        setSpot(state => nextSpotlight(state, event, Date.now()));
      } else if (event.type === 'connection') setConnection(event.quality);
      else if (event.type === 'playback-blocked') setBlocked(true);
      else if (event.type === 'turn') refreshTurns();
      else if (event.type === 'caption') setCaptions(state => nextCaptions(state, event, Date.now()));
      else if (event.type === 'dropped') setAudioFailed(true);
    });
    getMediaToken(room.id, controller.signal)
      .then(({ token, url }) => {
        if (controller.signal.aborted) return;
        connected = true;
        return instance.connect({ url, token, publishMic: false, startMuted: true }).then(() => { if (!controller.signal.aborted) setConnection('good'); });
      })
      .catch(() => { if (!controller.signal.aborted) setAudioFailed(true); });
    return () => {
      controller.abort();
      unsubscribe();
      setAudio(undefined);
      if (connected) void instance.disconnect();
    };
  }, [bothType, room.id, attempt, refreshTurns]);

  const closeAudio = useCallback((refocus: boolean) => {
    setAudioOpen(false);
    if (refocus) gear.current?.focus();
  }, []);

  const captionOf = (id: string) => {
    const caption = showCaptions && room.captions ? captions[id] : undefined;
    return caption && now - caption.at < captionHoldMs ? caption : undefined;
  };

  // Every typed turn stays readable: the spotlight shows only the newest, and only for a moment.
  const reading = bothType || turns.length > 0;
  return <div className={`stage${reading ? ' stage-with-panel stage-reading' : ''}`}><div className="stage-col">
    <StageBar className="stage-head"><p className="stage-chip">{bothType ? 'Live · Typed debate' : 'Live'}</p></StageBar>
    <StageClock room={room} left={left} />
    {turn && <p className="turn-line" data-testid="turn-line">{turn.phase.label} · {holder ?? 'Both'} · {turnTime(turn.turnLeft)}</p>}
    <h1 className="stage-motion">{room.motion}</h1>
    <div className="stage-floor">
      <Spotlight spot={spot} room={room} idle={holder ? `${holder} has the floor` : 'The floor is open'} markFor={() => null} captionOf={captionOf} />
    </div>
    <div className="stage-notes">
      {blocked && <button type="button" className="action action-primary" onClick={() => { void audio?.resumePlayback(); setBlocked(false); }}>Turn on sound</button>}
      {audioFailed && <p className="stage-alert" role="alert">Audio is not connected. <button type="button" className="stage-link"
        onClick={() => setAttempt(value => value + 1)}>Try again</button></p>}
    </div>
    <div className="stage-dock">
      <p className="listening-line">{bothType ? 'Reading · you cannot type' : 'Listening · you cannot speak'}</p>
      {!bothType && <>
        <p className="dock-connection">{audioFailed ? 'Audio not connected' : connectionText[connection]}</p>
        <button ref={gear} type="button" className="action stage-quiet stage-gear" aria-label="Audio settings" aria-expanded={audioOpen}
          aria-controls="audio-panel" onClick={() => setAudioOpen(open => !open)}><Settings size={20} aria-hidden="true" /></button>
      </>}
      {audioOpen && audio && <AudioPanel audio={audio} publishMic={false} stopped={false} muted turnMuted={false} onToggleMute={nothing} anchor={gear} onClose={closeAudio}>
        <PartnerVolume label="Volume" value={volume} onChange={next => { setVolume(next); audio.setPartnerVolume(next / 100); }} />
        {room.captions && <label className="report-also"><input type="checkbox" checked={showCaptions} onChange={event => setShowCaptions(event.target.checked)} />Show captions</label>}
      </AudioPanel>}
    </div>
  </div>
  {reading && <section className="type-panel" aria-labelledby="turns-heading">
    <h2 id="turns-heading">Typed turns</h2>
    <TurnLog turns={turns} participants={room.participants} />
  </section>}
  </div>;
}
