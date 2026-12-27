import { useState, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { cefrLevels } from '../auth/contracts';
import { useSession } from '../auth/session';
import { ActionLink, Choices, Field, PageHeading } from '../components/ui';
import { useTopics } from '../rooms/useTopics';
import './home.css';
import './topics.css';

/** UC-02-01. `GET /topics` returns every motion on offer, so the filters run here. */
export function TopicsPage({ onPickTopic }: { onPickTopic: (topicId: string) => void }) {
  const { session } = useSession();
  const { topics, failed, retry } = useTopics();
  const [words, setWords] = useState('');
  const [level, setLevel] = useState('All');
  const [category, setCategory] = useState('');

  const wanted = words.trim().toLowerCase();
  const shown = topics?.filter(topic => (level === 'All' || topic.cefr_level === level) && (!category || topic.category === category)
    && `${topic.motion} ${topic.category}`.toLowerCase().includes(wanted));

  function clear() {
    setWords('');
    setLevel('All');
    setCategory('');
    document.getElementById('motion-search')?.focus();
  }

  return <div className="topics">
    <PageHeading title="Motions">Choose one to set up a room with it.</PageHeading>
    {!topics || !shown ? (failed
      ? <div className="stack-12" role="alert"><p>The motions could not be loaded.</p><button type="button" className="action action-secondary short-action" onClick={retry}>Try again</button></div>
      : <p className="small muted" role="status">Loading motions…</p>) : <>
      <div className="topics-filters">
        <Field id="motion-search" type="search" label="Search motions" value={words} onChange={event => setWords(event.target.value)} />
        <Choices label="Level" options={['All', ...cefrLevels]} value={level} onChange={setLevel} />
        <div className="field">
          <label htmlFor="motion-category">Category</label>
          <select id="motion-category" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {[...new Set(topics.map(topic => topic.category))].sort().map(name => <option key={name}>{name}</option>)}
          </select>
        </div>
      </div>
      <p className="small muted" role="status">{shown.length === 1 ? '1 motion' : `${shown.length} motions`}</p>
      {shown.length === 0 ? <div className="topics-empty"><p>No motions match.</p>
        <button type="button" className="action action-secondary" onClick={clear}>Clear filters</button></div>
        : <ul className="topics-grid">
          {shown.map((topic, index) => <li key={topic.id}>
            <button type="button" className="home-topic" style={{ '--i': Math.min(index, 8) } as CSSProperties} onClick={() => onPickTopic(topic.id)}>
              <span className="home-topic-motion">{topic.motion}</span>
              <span className="home-topic-meta small muted">{topic.category} · {topic.cefr_level}{topic.cefr_level === session?.user.cefr_level && ' · Your level'}<ArrowRight size={18} aria-hidden="true" /></span>
            </button>
          </li>)}
        </ul>}
    </>}
    <ActionLink to="/rooms/new" variant="text" className="topics-back">Back to room setup</ActionLink>
  </div>;
}
