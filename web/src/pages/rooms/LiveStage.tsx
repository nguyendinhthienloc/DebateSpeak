import { Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../../auth/session';
import { StageBar } from '../../components/Headers';
import { endRoom, getMediaToken, RoomApiError } from '../../rooms/api';
import { captionHoldMs, nextCaptions, type Captions } from '../../rooms/captions';
import { countdownLeft, nextOffset, phaseAt, secondsLeft, serverOffsetMs, timedPhases, turnTime } from '../../rooms/clock';
import { emptyReport, type Participant, type ReportState, type RoomSnapshot } from '../../rooms/contracts';
import { connectionText, createDebateAudio, type Connection, type DebateAudio } from '../../rooms/debateAudio';
import { initialSpotlight, nextSpotlight } from '../../rooms/spotlight';
import { useExtension } from '../../rooms/useExtension';
import { pointSeconds, usePoint } from '../../rooms/usePoint';
import { useTypedTurns } from '../../rooms/useTypedTurns';
import { AudienceLine } from './AudienceLine';
import { AudioPanel, PartnerVolume } from './AudioPanel';
import { SideTag } from './InviteView';
import { MicLevel, PartnerLevel } from './LevelMark';
import { NoMicNotice } from './NoMicNotice';
import { ReportForm } from './ReportForm';
import { Spotlight, StageClock } from './StageParts';
import { TypePanel } from './TypePanel';
import './stage.css';

const partnerWaitMs = 60_000;

/** The 15 seconds of an accepted point, draining. Seconds are read on focus, never announced one by one. */
function PointBar({ left }: { left: number }) {
  return <span className="point-bar" role="progressbar" aria-label="Point time left" aria-valuemin={0} aria-valuemax={pointSeconds}
    aria-valuenow={left} aria-valuetext={`${left} seconds left`}><span style={{ width: `${(left / pointSeconds) * 100}%` }} /></span>;
}

/**
 * The live debate on the Ink stage. Audio connects once the shared countdown reaches zero and
 * disconnects when the stage unmounts (Back, the debate ending, or leaving the page).
 */
export function LiveStage({ room, onChange, onRefresh, rejoined, deviceId, report, onReport }: {
  room: RoomSnapshot; onChange: (room: RoomSnapshot) => void; onRefresh: () => void; rejoined: boolean; deviceId?: string;
  report: ReportState; onReport: (next: ReportState) => void;
}) {
  const { session } = useSession();
  const me = room.participants.find(person => person.user_id === session?.user.id);
  const partner = room.participants.find(person => person !== me);
  const partnerId = partner?.user_id;
  const publishMic = me?.input !== 'TYPE';
  const bothType = room.participants.length === 2 && room.participants.every(person => person.input === 'TYPE');

  const [offset, setOffset] = useState(() => serverOffsetMs(room, Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const [muted, setMuted] = useState(rejoined);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [audioFailed, setAudioFailed] = useState(false);
  const [micStopped, setMicStopped] = useState(false);
  // No input device left at all, and whether the debater dismissed the notice for this stop.
  const [noInputs, setNoInputs] = useState(false);
  const [noMicDismissed, setNoMicDismissed] = useState(false);
  const [typeFocus, setTypeFocus] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [partnerPresent, setPartnerPresent] = useState<boolean>();
  const [partnerMuted, setPartnerMuted] = useState(false);
  // Typing works without the call, so a typing partner who was never in it is not lost.
  const inCall = useRef(partner?.input !== 'TYPE');
  const [blocked, setBlocked] = useState(false);
  const [spot, setSpot] = useState(initialSpotlight);
  const [showCaptions, setShowCaptions] = useState(false);
  const [captions, setCaptions] = useState<Captions>({});
  const [confirming, setConfirming] = useState<'end' | 'concede'>();
  const [endFailed, setEndFailed] = useState<'end' | 'concede'>();
  const [ending, setEnding] = useState(false);
  const [panelOpen, setPanelOpen] = useState(!publishMic);
  const audio = useRef<DebateAudio>();
  // The same instance as `audio`, from creation, so audio settings can list devices before the token arrives.
  const [settingsAudio, setSettingsAudio] = useState<DebateAudio>();
  const [audioOpen, setAudioOpen] = useState(false);
  const [volume, setVolume] = useState(100);
  const [draft, setDraft] = useState('');
  // Kept for the next connection: Try again starts a new one.
  const volumeNow = useRef(volume);
  volumeNow.current = volume;
  const mic = useRef(deviceId);
  const gear = useRef<HTMLButtonElement>(null);
  const speakers = useRef<string[]>([]);
  const endButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const askedToEnd = useRef(false);
  const mutedNow = useRef(muted);
  mutedNow.current = muted;

  const serverNow = now + offset;
  const countdown = countdownLeft(room, serverNow);
  const started = countdown === 0;
  const left = secondsLeft(room, serverNow);
  const timed = room.format === 'TIMED_TURNS';
  const turn = timed && started ? phaseAt(room.duration_seconds - left) : undefined;
  // Timed turns mute the off-turn mic in this browser only (FR-61). At 00:00 the last turn's mute holds until the server ends the room.
  const floor = timed && started ? phaseAt(Math.min(room.duration_seconds - left, room.duration_seconds - 1))?.phase.side : undefined;
  const offTurn = Boolean(floor && me?.side && floor !== me.side);
  // Points of information exist only in Opening and Rebuttal (FR-62).
  const pointTurn = turn && (turn.phase.label === 'Opening' || turn.phase.label === 'Rebuttal') ? turn.index : undefined;
  const point = usePoint({ turn: pointTurn, holding: !offTurn, now,
    send: (action, index) => audio.current?.sendPoint(action, index) ?? Promise.reject(new Error('Not connected')) });
  const receivePoint = point.receive;
  // A point is 15 seconds of speech or one typed turn: this is the turn whose point was typed.
  const [typedPoint, setTypedPoint] = useState<number>();
  const pointTyped = typedPoint !== undefined && typedPoint === pointTurn;
  const turnMuted = offTurn && point.mineLeft === 0;
  const typingLocked = offTurn && (point.mineLeft === 0 || pointTyped);
  const turnMutedNow = useRef(turnMuted);
  const more = useExtension({ room, meId: me?.user_id, partnerName: partner?.display_name, serverNow, onChange });
  const canAskTime = !timed && started && left > 15 && more.unused && partner && partnerPresent !== false;

  const typed = useTypedTurns(room.id, {
    meId: me?.user_id,
    announce: seq => { audio.current?.announceTurn(seq).catch(() => { /* the partner's next poll finds the turn */ }); },
    onArrive: turn => {
      setSpot(state => nextSpotlight(state, { type: 'typed', id: turn.user_id, text: turn.text }, Date.now()));
      // Whoever types is still here, even when their call is gone.
      if (turn.user_id === partnerId) setPartnerPresent(present => present === false ? undefined : present);
    },
  });
  const refreshTurns = typed.refresh;

  useEffect(() => {
    const fresh = serverOffsetMs(room, Date.now());
    setOffset(last => nextOffset(last, fresh));
  }, [room]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  // Re-apply the latest speakers so a held name changes once its hold time is over.
  useEffect(() => {
    const timer = window.setInterval(() => setSpot(state => nextSpotlight(state, { type: 'speakers', ids: speakers.current }, Date.now())), 400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!started) return;
    const instance = createDebateAudio();
    instance.setPartnerVolume(volumeNow.current / 100);
    setSettingsAudio(instance);
    const controller = new AbortController();
    let connected = false;
    const unsubscribe = instance.subscribe(event => {
      if (event.type === 'speakers') {
        speakers.current = event.ids;
        setSpot(state => nextSpotlight(state, event, Date.now()));
      } else if (event.type === 'connection') setConnection(event.quality);
      else if (event.type === 'partner') {
        if (event.present) inCall.current = true;
        else if (!inCall.current) return;
        setPartnerPresent(event.present);
        setPartnerMuted(event.muted);
        if (event.present === false) onRefresh();
      }
      else if (event.type === 'playback-blocked') setBlocked(true);
      else if (event.type === 'turn') refreshTurns();
      else if (event.type === 'point') receivePoint(event.action, event.turn);
      else if (event.type === 'caption') setCaptions(state => nextCaptions(state, event, Date.now()));
      // Someone going away is often the debate ending, so ask at once.
      else if (event.type === 'dropped') { setAudioFailed(true); onRefresh(); }
      // The button shows what is true: a stopped mic reads Unmute, and Unmute retries it.
      else if (event.type === 'mic') {
        setMicStopped(event.state === 'stopped');
        setMuted(event.state === 'stopped');
        setNoMicDismissed(false);
      }
    });
    setAudioFailed(false);
    setConnection('connecting');
    getMediaToken(room.id, controller.signal)
      .then(({ token, url }) => {
        if (controller.signal.aborted) return;
        connected = true;
        audio.current = instance;
        return instance.connect({ url, token, publishMic, startMuted: mutedNow.current || turnMutedNow.current, deviceId: mic.current, partnerId }).then(() => { if (!controller.signal.aborted) setConnection('good'); });
      })
      .catch(() => { if (!controller.signal.aborted) setAudioFailed(true); });
    return () => {
      controller.abort();
      unsubscribe();
      audio.current = undefined;
      setSettingsAudio(undefined);
      if (connected) {
        if (publishMic) mic.current = instance.activeDevice('audioinput') ?? mic.current;
        void instance.disconnect();
      }
    };
  }, [started, room.id, publishMic, attempt, refreshTurns, receivePoint, partnerId, onRefresh]);

  // The turn mute never touches your own choice: someone who muted themselves stays muted when it lifts.
  useEffect(() => {
    if (turnMutedNow.current === turnMuted) return;
    turnMutedNow.current = turnMuted;
    if (publishMic && !mutedNow.current) audio.current?.setMuted(turnMuted).catch(() => { setMicStopped(true); setMuted(true); });
  }, [turnMuted, publishMic]);

  // A partner who drops gets 60 seconds to come back before the debate ends for both.
  useEffect(() => {
    if (partnerPresent !== false) return;
    let stopped = false;
    let timer = window.setTimeout(giveUp, partnerWaitMs);
    function giveUp() {
      endRoom(room.id, 'DISCONNECT', new AbortController().signal).then(onChange, () => { if (!stopped) timer = window.setTimeout(giveUp, 5000); });
    }
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [partnerPresent, room.id, onChange]);

  useEffect(() => {
    if (confirming) { askedToEnd.current = true; confirmButton.current?.focus(); }
    else if (askedToEnd.current) { askedToEnd.current = false; endButton.current?.focus(); }
  }, [confirming]);

  // While the mic is stopped, keep checking whether any microphone is left.
  useEffect(() => {
    if (!micStopped || !settingsAudio || !publishMic) { setNoInputs(false); return; }
    let current = true;
    const check = () => {
      settingsAudio.listDevices('audioinput').then(list => { if (current) setNoInputs(list.length === 0); }, () => {});
    };
    check();
    navigator.mediaDevices?.addEventListener?.('devicechange', check);
    return () => { current = false; navigator.mediaDevices?.removeEventListener?.('devicechange', check); };
  }, [micStopped, settingsAudio, publishMic]);
  const noMic = micStopped && noInputs && !noMicDismissed;

  function typeInstead() {
    setNoMicDismissed(true);
    setPanelOpen(true);
    setTypeFocus(true);
  }

  const closeAudio = useCallback((refocus: boolean) => {
    setAudioOpen(false);
    if (refocus) gear.current?.focus();
  }, []);

  function closeReport() {
    onReport(undefined);
    gear.current?.focus();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    // Off-turn this only chooses what happens when the turn mute lifts; the mic stays closed either way.
    if (turnMuted) return;
    audio.current?.setMuted(next).catch(() => { setMicStopped(true); setMuted(true); });
  }

  async function sendTyped(text: string) {
    const saved = await typed.send(text);
    if (saved && offTurn) setTypedPoint(pointTurn);
    return saved;
  }

  function end(how: 'end' | 'concede') {
    if (ending) return;
    setEnding(true);
    setEndFailed(undefined);
    endRoom(room.id, how === 'end' ? 'MANUAL' : 'CONCEDED', new AbortController().signal)
      .then(onChange, failure => {
        setConfirming(undefined);
        // Refused because it is already over: show that instead of an error.
        if (failure instanceof RoomApiError && failure.status === 409) onRefresh();
        else setEndFailed(how);
      })
      .finally(() => setEnding(false));
  }

  const holderOf = (side: Participant['side']) => {
    if (!side) return 'Both';
    const holder = room.participants.find(person => person.side === side);
    return holder === me ? 'You' : holder?.display_name ?? side;
  };
  const idleText = !turn?.phase.side ? 'The floor is open' : offTurn ? `${holderOf(turn.phase.side)} has the floor` : 'You have the floor';
  // Phase changes are announced to screen readers; the turn line already shows them on screen.
  const phaseNews = turn ? `${turn.phase.label}: ${holderOf(turn.phase.side)}` : '';
  // "mic on" is only said about a mic that is really connected.
  const micState = !publishMic || audioFailed || connection === 'connecting' ? '' : muted ? ' · you are muted' : ' · mic on';
  function turnNewsNow() {
    if (!turn || left === 0) return '';
    const opensNext = timedPhases[turn.index + 1] && timedPhases[turn.index + 1].side !== turn.phase.side;
    if (turn.phase.side === null) return micState && `${turn.phase.label}${micState}`;
    if (!offTurn) return turn.turnLeft <= 5 ? 'Your turn ends in 5 seconds' : `Your turn${micState}`;
    if (point.mineLeft > 0) return publishMic ? `Your point${micState}` : pointTyped ? 'Point sent' : 'Your point · send one typed turn';
    if (point.mine === 'offered') return `Waiting for ${partner?.display_name ?? 'your partner'}`;
    if (point.mine === 'declined' && turn.turnLeft > 5) return 'Not taken';
    if (opensNext && turn.turnLeft <= 5 && micState && !muted) return 'Your mic opens in 5 seconds';
    return micState && `Muted · ${holderOf(turn.phase.side)}'s turn`;
  }
  const canOffer = offTurn && turn !== undefined && pointTurn !== undefined && !point.mine && partnerPresent === true && !audioFailed
    && turn.phase.seconds - turn.turnLeft >= 10 && turn.turnLeft > 10;
  const askText = point.asked && partner ? `${partner.display_name} offers a point` : '';
  const moreText = more.asked && partner ? `${partner.display_name} asks for 2 more minutes` : '';
  const minuteNews = left > 0 && left <= 60 ? '1 minute left' : '';
  // A typed debate has no audio to report on; a dropped link shows one state, never "connected" beside "not connected".
  const dockText = bothType ? 'Typed debate · no audio' : !started ? 'Audio opens at the start'
    : audioFailed ? 'Audio not connected' : connectionText[connection];
  // The level mark appears only for a mic that is really live: never muted, dropped, stopped or typed.
  const myMicLive = publishMic && started && !muted && !turnMuted && !micStopped && !audioFailed;
  const partnerMicLive = partner?.input !== 'TYPE' && partnerPresent === true && !partnerMuted && !audioFailed;
  const markFor = (person: Participant, large = true) => {
    if (person === me) return myMicLive ? <MicLevel track={settingsAudio?.micTrack()} large={large} /> : null;
    return partnerMicLive && settingsAudio ? <PartnerLevel audio={settingsAudio} announce={false} large={large} /> : null;
  };
  const partnerText = partnerPresent === false ? 'Lost connection' : partner?.input === 'TYPE' ? 'Typing'
    : partnerPresent === undefined ? 'Connecting…' : partnerMuted ? 'Muted' : 'Live';

  const captionOf = (id: string) => {
    const caption = showCaptions && room.captions ? captions[id] : undefined;
    return caption && now - caption.at < captionHoldMs ? caption : undefined;
  };
  const notTranscribing = room.captions === 'UNAVAILABLE';

  return <div className={`stage${panelOpen ? ' stage-with-panel' : ''}`}>
   <div className="stage-col">
    <StageBar className="stage-head">
      <p className="stage-chip">{bothType ? 'Live · Typed debate · Saved to transcript' : notTranscribing ? 'Live · Not transcribing · Audio not saved' : room.captions === 'ON' ? 'Live · Transcribing · Audio not saved' : 'Live · Audio not saved'}</p>
    </StageBar>
    <StageClock room={room} left={left} />
    {turn && <p className="turn-line" data-testid="turn-line">{turn.phase.label} · {holderOf(turn.phase.side)} · {turnTime(turn.turnLeft)}</p>}
    <p className="sr-only" role="status">{phaseNews}</p>
    <p className="sr-only" role="status">{askText || moreText}</p>
    <p className="stage-status" role="status">{more.news || minuteNews}</p>
    {timed && <p className="stage-status turn-status" role="status">{turnNewsNow()}</p>}
    <h1 className="stage-motion">{room.motion}</h1>
    <AudienceLine room={room} onChange={onChange} />

    <div className="stage-floor">
      {started
        ? <Spotlight spot={spot} room={room} me={me} idle={idleText} markFor={markFor} captionOf={captionOf} />
        : <div className="stage-countdown" data-testid="countdown"><p className="spot-label">Starting in</p><p className="countdown-number">{countdown}</p></div>}
    </div>

    <div className="stage-notes">
      {partnerPresent === false && partner && <p className="stage-alert" role="status">{partner.display_name} lost connection. Waiting up to 60 seconds.</p>}
      {rejoined && muted && publishMic && <p className="stage-note">You're muted after rejoining.</p>}
      {blocked && <button type="button" className="action action-primary" onClick={() => { void audio.current?.resumePlayback(); setBlocked(false); }}>Turn on sound</button>}
      {noMic && <NoMicNotice onType={typeInstead} onDismiss={() => setNoMicDismissed(true)} />}
      {micStopped && !noMic && <p className="stage-alert" role="alert">Your microphone stopped. <button type="button" className="stage-link"
        onClick={() => setAudioOpen(true)}>Open audio settings</button></p>}
      {audioFailed && !bothType && <p className="stage-alert" role="alert">Audio is not connected. <button type="button" className="stage-link" onClick={() => setAttempt(value => value + 1)}>Try again</button></p>}
      {endFailed && <p className="stage-alert" role="alert">{endFailed === 'end' ? 'The debate could not be ended. Try again.'
        : 'Conceding did not work. The debate is still on, and you can still end it.'}</p>}
      {notTranscribing && <p className="stage-note" role="status">Transcription stopped. The debate goes on.</p>}
      {more.error && <p className="stage-alert" role="alert">{more.error}</p>}
    </div>

    {partner && <div className="partner-chip" data-testid="partner-chip">
      <span className="partner-name">{partner.display_name}</span>
      {partner.side && <SideTag side={partner.side} />}
      <span className="partner-state">{partnerText}</span>
      {partnerMicLive && settingsAudio && <PartnerLevel audio={settingsAudio} />}
      {point.partnerLeft > 0 && <PointBar left={point.partnerLeft} />}
    </div>}

    {askText && <div className="point-card" role="group" aria-label={askText}>
      <p>{askText}</p>
      <div className="point-actions">
        <button type="button" className="action action-primary" onClick={point.accept}>Accept</button>
        <button type="button" className="action action-secondary" onClick={point.decline}>Decline</button>
      </div>
    </div>}

    {moreText && <div className="point-card" role="group" aria-label={moreText}>
      <p>{moreText}</p>
      <div className="point-actions">
        <button type="button" className="action action-primary" onClick={() => more.act('ACCEPT')}>Accept</button>
        <button type="button" className="action action-secondary" onClick={() => more.act('DECLINE')}>Not now</button>
      </div>
    </div>}

    <div className="stage-dock">
      <p className="dock-connection">{dockText}</p>
      {(canOffer || point.mine === 'offered') && <button type="button" className="action stage-quiet point-offer"
        aria-disabled={!canOffer} onClick={point.offer}>{canOffer ? 'Offer a point' : 'Point offered'}</button>}
      {point.mineLeft > 0 && <PointBar left={point.mineLeft} />}
      {confirming === 'end' ? <div className="dock-actions" role="group" aria-labelledby="end-question">
          <p id="end-question" className="dock-question">End for both of you?</p>
          <button ref={confirmButton} type="button" className="action stage-primary" onClick={() => end('end')}>{ending ? 'Ending…' : 'End for both of you'}</button>
          {started && partner && <button type="button" className="action stage-quiet" onClick={() => setConfirming('concede')}>Concede the motion</button>}
          {canAskTime && <button type="button" className="action stage-quiet"
            onClick={() => { setConfirming(undefined); more.act('REQUEST'); }}>Ask for 2 more minutes</button>}
          <button type="button" className="action stage-quiet" onClick={() => setConfirming(undefined)}>Keep debating</button>
        </div>
        : confirming === 'concede' ? <div key="concede" className="dock-actions" role="group" aria-labelledby="concede-question">
          <p id="concede-question" className="dock-question">You accept {partner?.display_name}&apos;s side of the motion. The debate ends for both of you.</p>
          {/* Conceding cannot be undone, so the second click of a double click does not count. */}
          <button type="button" className="action stage-primary" onClick={event => { if (event.detail < 2) end('concede'); }}>{ending ? 'Ending…' : 'Concede the motion'}</button>
          <button ref={confirmButton} type="button" className="action stage-quiet" onClick={() => setConfirming(undefined)}>Keep debating</button>
        </div>
        : <div className="dock-actions">
          <button type="button" className="action stage-quiet stage-type" aria-expanded={panelOpen} aria-controls="type-panel"
            onClick={() => setPanelOpen(open => !open)}>Type</button>
          {publishMic && <button type="button" className="action stage-quiet" disabled={!started} aria-pressed={turnMuted ? muted : undefined} onClick={toggleMute}>
            {turnMuted ? 'Stay muted' : muted ? 'Unmute' : 'Mute'}{myMicLive && <MicLevel track={settingsAudio?.micTrack()} />}</button>}
          <button ref={gear} type="button" className="action stage-quiet stage-gear" aria-label="Audio settings" aria-expanded={audioOpen}
            aria-controls="audio-panel" disabled={!started} onClick={() => setAudioOpen(open => !open)}><Settings size={20} aria-hidden="true" /></button>
          <button ref={endButton} type="button" className="action stage-quiet" onClick={() => setConfirming('end')}>End debate</button>
        </div>}
      {audioOpen && settingsAudio && <AudioPanel audio={settingsAudio} publishMic={publishMic} stopped={micStopped}
        muted={muted} turnMuted={turnMuted} onToggleMute={toggleMute} anchor={gear} onClose={closeAudio}>
        {partner && <PartnerVolume label={`${partner.display_name}'s volume`} value={volume}
          onChange={next => { setVolume(next); settingsAudio.setPartnerVolume(next / 100); }} />}
        {room.captions && <label className="report-also"><input type="checkbox" checked={showCaptions} onChange={event => setShowCaptions(event.target.checked)} />Show captions</label>}
        {room.can_report && partner && <button type="button" className="action action-text report-open"
          onClick={() => { closeAudio(false); if (!report || report === 'sent') onReport(emptyReport); }}>Report a problem</button>}
      </AudioPanel>}
      {/* Unlike audio settings, a click outside does not close this: it would throw away what was written. */}
      {report && !audioOpen && <div className="audio-panel report-panel" onKeyDown={event => { if (event.key === 'Escape') closeReport(); }}>
        <ReportForm roomId={room.id} report={report} onChange={onReport} onClose={closeReport}
          onEnd={() => { onReport(undefined); setConfirming('end'); }} onSentAndEnd={() => end('end')} />
      </div>}
    </div>
   </div>
    {panelOpen && <TypePanel turns={typed.turns} participants={room.participants} meId={me?.user_id} text={draft} onText={setDraft} send={sendTyped}
      sending={typed.sending} locked={typingLocked ? "You can send when it's your turn" : undefined} error={typed.error} onClose={() => { setPanelOpen(false); setTypeFocus(false); }} autoFocus={typeFocus} />}
  </div>;
}
