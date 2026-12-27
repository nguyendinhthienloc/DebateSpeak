import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { ActionLink, Choices, PageHeading } from '../../components/ui';
import { getProfile } from '../../auth/api';
import { createRoom, RoomApiError } from '../../rooms/api';
import { defaultSetup, type RoomFormat, type RoomSetup, type Side, type Topic } from '../../rooms/contracts';
import { ratingOf } from '../../rooms/rating';
import { useTopics } from '../../rooms/useTopics';
import './rooms.css';

const narrowQuery = '(max-width: 959px)';
function subscribeNarrow(callback: () => void) {
  const list = window.matchMedia(narrowQuery);
  list.addEventListener('change', callback);
  return () => list.removeEventListener('change', callback);
}
const useNarrow = () => useSyncExternalStore(subscribeNarrow, () => window.matchMedia(narrowQuery).matches);

const lengths = ['5 min', '10 min', '15 min', '20 min'];
const formats: Record<string, RoomFormat> = { 'Free flow': 'FREE_FLOW', 'Timed turns': 'TIMED_TURNS' };
const sides: Record<string, Side | 'RANDOM'> = { For: 'FOR', Random: 'RANDOM', Against: 'AGAINST' };
const topicMeta = (topic: Topic) => `${topic.category} · ${topic.cefr_level}`;

function MotionList({ topics, value, onPick }: { topics: Topic[]; value?: string; onPick: (id: string) => void }) {
  return <fieldset className="motion-list">
    <legend className="sr-only">Motion</legend>
    {topics.map((topic, index) => <label key={topic.id} className="motion-option" style={{ '--i': index } as CSSProperties}>
      <input type="radio" name="motion" value={topic.id} checked={topic.id === value} onChange={() => onPick(topic.id)} />
      <span className="motion-option-text">{topic.motion}</span>
      <span className="motion-option-meta small">{topicMeta(topic)}{topic.id === value && <Check size={18} aria-hidden="true" />}</span>
    </label>)}
  </fieldset>;
}

/** Pick a motion and the room terms on one screen, then create the room and open it. */
export function CreateRoomPage({ setup, onSetup }: { setup: RoomSetup; onSetup: (next: RoomSetup) => void }) {
  const { topics, failed, retry } = useTopics();
  const narrow = useNarrow();
  const { topicId, length, format, side, kind } = setup;
  // A server with ratings sends the learner's own; without one, the choice is not offered.
  const [canRate, setCanRate] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  // `unconfirmed`: the answer was lost or unreadable, so the room may exist (use case §2.1). Never sent again by itself.
  const [error, setError] = useState<'failed' | 'unconfirmed'>();
  const toggle = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    const request = new AbortController();
    getProfile(request.signal).then(profile => setCanRate(ratingOf(profile) !== undefined), () => {});
    return () => request.abort();
  }, []);

  // A chosen motion that was retired meanwhile is never swapped for another one.
  const topic = topicId ? topics?.find(item => item.id === topicId) : topics?.[0];
  if (!topics?.length) {
    return <div className="stack-20">
      <PageHeading title="Create a room" />
      {failed || topics
        ? <div className="stack-12" role="alert">
          <p>{failed ? 'The motions could not be loaded.' : 'There are no motions to choose from yet, so a room cannot be created.'}</p>
          <div className="action-bar"><button type="button" className="action action-secondary short-action" onClick={retry}>Try again</button>
            <ActionLink to="/home" variant="text">Back to home</ActionLink></div>
        </div>
        : <p className="small muted" role="status">Loading motions…</p>}
    </div>;
  }
  function pick(id: string) {
    onSetup({ ...setup, topicId: id });
    setError(undefined);
    if (narrow) { setOpen(false); toggle.current?.focus(); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !topic) return;
    setPending(true);
    setError(undefined);
    const request = new AbortController();
    controller.current = request;
    createRoom({ topic_id: topic.id, format: formats[format], duration_minutes: parseInt(length, 10), side: sides[side],
      ...((canRate || kind === 'Rated') && { rated: kind === 'Rated' }) }, request.signal).then(
      room => { onSetup(defaultSetup); window.location.hash = `/rooms/${room.id}`; },
      failure => {
        if (request.signal.aborted) return;
        setPending(false);
        setError(failure instanceof RoomApiError && (failure.status === 0 || failure.code === 'unexpected_response') ? 'unconfirmed' : 'failed');
        // 422: most likely the motion was retired after this list was loaded.
        if (failure instanceof RoomApiError && failure.status === 422) { onSetup({ ...setup, topicId: topic.id }); retry(); }
      });
  }

  const list = <MotionList topics={topics} value={topic?.id} onPick={pick} />;
  const browse = <ActionLink to="/topics" variant="text" className="topics-link">Browse all motions</ActionLink>;
  return <div className="create">
    <form className="create-form" data-testid="create-form" noValidate onSubmit={submit}>
      <div className="create-motion">
        <p className="label">Motion</p>
        <h1>{topic?.motion ?? 'Choose a motion'}</h1>
        {topic ? <p className="small muted">{topicMeta(topic)}</p>
          : <p role="alert" className="small field-error">That motion is no longer available. Choose another one.</p>}
        {topic?.vocabulary?.length ? <p className="small">Useful words: {topic.vocabulary.join(', ')}</p> : null}
        {narrow && <button ref={toggle} type="button" className="action action-secondary short-action" aria-expanded={open}
          aria-controls="motion-pane" onClick={() => setOpen(value => !value)}>Choose another motion</button>}
      </div>
      {narrow && open && <div id="motion-pane" className="create-pane" data-testid="motion-pane">{list}{browse}</div>}
      {format === 'Timed turns'
        ? <div className="field"><p className="label">Length</p><p>About 7 minutes</p><p className="small muted">Timed turns have fixed phases.</p></div>
        : <Choices label="Length" options={lengths} value={length} onChange={next => onSetup({ ...setup, length: next })} />}
      <Choices label="Format" options={Object.keys(formats)} value={format} onChange={next => onSetup({ ...setup, format: next })} />
      <Choices label="Your side" options={Object.keys(sides)} value={side} onChange={next => onSetup({ ...setup, side: next })} />
      {canRate && <div className="create-kind">
        <Choices label="Practice or rated" options={['Practice', 'Rated']} value={kind} onChange={next => onSetup({ ...setup, kind: next })} />
        <p className="small muted">In a rated debate, the AI judges’ scores move your private ratings. No one wins or loses.</p>
      </div>}
      {error && topic && <p role="alert" className="small field-error">{error === 'unconfirmed'
        ? 'We could not confirm the room was created. If it was, it closes by itself in 30 minutes.'
        : 'The room could not be created. Try again.'}</p>}
      <div className="action-bar action-bar-sticky create-actions">
        <button type="submit" className="action action-primary">Create room</button>
        <ActionLink to="/home" variant="text">Back to home</ActionLink>
      </div>
    </form>
    {!narrow && <section className="create-pane" data-testid="motion-pane" aria-labelledby="motions-heading">
      <h2 id="motions-heading">Choose a motion</h2>
      {list}
      {browse}
    </section>}
  </div>;
}
