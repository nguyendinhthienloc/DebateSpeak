import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AccountShell } from '../components/AccountNav';
import { Choices, Field, Note, PageHeading } from '../components/ui';
import { AuthApiError, createTopic, listAdminTopics, updateTopic } from '../auth/api';
import { cefrLevels, type AdminTopic, type CefrLevel, type FieldErrors } from '../auth/contracts';
import { useSession } from '../auth/session';
import { useAuthForm } from '../auth/useAuthForm';
import { FormError } from './AccountPages';
import './account.css';

/** UC-02-02. Retiring is a state, never a delete: finished debates keep their motion. */
export function AdminTopicsPage({ onSignOut }: { onSignOut: () => void }) {
  const { session } = useSession();
  const admin = session?.user.role === 'ADMIN';
  const [topics, setTopics] = useState<AdminTopic[]>();
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState<AdminTopic | 'new'>();
  const [retiring, setRetiring] = useState<string>();
  const [done, setDone] = useState('');
  const change = useAuthForm();

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    setLoadError('');
    listAdminTopics(controller.signal).then(setTopics, error => {
      if (!controller.signal.aborted) setLoadError(error instanceof AuthApiError ? error.message : 'Could not load the motions.');
    });
    return () => controller.abort();
  }, [admin, reload]);

  function back(message = '') {
    setEditing(undefined);
    setRetiring(undefined);
    setDone(message);
    setReload(value => value + 1);
    document.getElementById('main')?.focus();
  }

  function offer(topic: AdminTopic, is_active: boolean) {
    void change.run(async signal => {
      try {
        return await updateTopic(topic.id, { is_active, version: topic.version }, signal);
      } catch (error) {
        // Someone else changed it: the list here is old, so load it again.
        if (error instanceof AuthApiError && error.status === 409) { setRetiring(undefined); setReload(value => value + 1); throw new AuthApiError('Someone else changed this motion first. The list is up to date now. Try again.'); }
        throw error;
      }
    }, () => back(is_active ? 'Motion is on offer again.' : 'Motion retired.'));
  }

  const sorted = topics && [...topics].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.motion.localeCompare(b.motion));
  return <AccountShell current="/admin/topics" onSignOut={onSignOut}><div className="account-page account-form">
    <PageHeading title="Manage motions" />
    {!admin ? <p className="muted">Only administrators can manage motions.</p>
      : editing ? <TopicForm key={editing === 'new' ? 'new' : editing.id} topic={editing === 'new' ? undefined : editing}
        categories={[...new Set((topics ?? []).map(topic => topic.category))].sort()} onBack={back} />
      : <>
        {done && <div role="status"><Note title="Saved" tone="success">{done}</Note></div>}
        {loadError && <div className="note note-error" role="alert"><p className="small field-error">{loadError}</p>
          <button type="button" className="action action-text" onClick={() => setReload(reload + 1)}>Try again</button></div>}
        <FormError message={change.message} />
        {!topics && !loadError && <p role="status" className="small muted">Loading motions…</p>}
        {sorted && !loadError && <>
          <button type="button" className="action action-primary" onClick={() => { setDone(''); setEditing('new'); }}>Add a motion</button>
          <ul className="session-list">{sorted.map(topic => <li key={topic.id} className="session-item topic-item">
            <p className="label">{topic.motion}{!topic.is_active && <span className="account-status session-current">Retired</span>}</p>
            <p className="small muted">{topic.category} · {topic.cefr_level}</p>
            {retiring === topic.id ? <div className="session-confirm">
              <p className="small" role="status">Retire this motion? Nobody can start a new room with it. Finished debates keep it.</p>
              {/* The second click of a double click on Retire does not confirm. */}
              <button key="confirm" type="button" className="action action-primary" disabled={change.pending} onClick={event => { if (event.detail < 2) offer(topic, false); }}>Confirm</button>
              <button type="button" className="action action-text" onClick={() => setRetiring(undefined)}>Cancel</button>
            </div> : <div className="session-confirm">
              <button key="edit" type="button" className="action action-secondary" onClick={() => { setDone(''); setEditing(topic); }}>Edit<span className="sr-only"> {topic.motion}</span></button>
              {topic.is_active
                ? <button type="button" className="action action-text" onClick={() => setRetiring(topic.id)}>Retire<span className="sr-only"> {topic.motion}</span></button>
                : <button type="button" className="action action-text" disabled={change.pending} onClick={() => offer(topic, true)}>Bring back<span className="sr-only"> {topic.motion}</span></button>}
            </div>}
          </li>)}</ul>
        </>}
      </>}
  </div></AccountShell>;
}

function TopicForm({ topic, categories, onBack }: { topic?: AdminTopic; categories: string[]; onBack: (message?: string) => void }) {
  const [motion, setMotion] = useState(topic?.motion ?? '');
  const [category, setCategory] = useState(topic?.category ?? '');
  const [level, setLevel] = useState<string>(topic?.cefr_level ?? '');
  const [words, setWords] = useState(topic?.vocabulary.join('\n') ?? '');
  const { form, pending, errors, message, validate, run } = useAuthForm();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const input = { motion: motion.trim(), category: category.trim(), cefr_level: level as CefrLevel, vocabulary: words.split('\n').map(word => word.trim()).filter(Boolean) };
    const wrong: FieldErrors = {};
    if (!input.motion || [...input.motion].length > 200) wrong.motion = 'Write a motion of up to 200 characters.';
    if (!input.category || [...input.category].length > 80) wrong.category = 'Give a category of up to 80 characters.';
    if (!level) wrong.cefr_level = 'Choose A2, B1, B2 or C1.';
    if (input.vocabulary.length > 10 || input.vocabulary.some(word => [...word].length > 60)) wrong.vocabulary = 'Use up to 10 lines of up to 60 characters.';
    if (!validate(wrong)) return;
    void run(signal => topic ? updateTopic(topic.id, { ...input, version: topic.version }, signal) : createTopic(input, signal),
      () => onBack(topic ? 'Motion saved.' : 'Motion added.'));
  }

  return <section className="admin-user report-card" aria-labelledby="topic-heading" aria-busy={pending}>
    <button type="button" className="action action-text" onClick={() => onBack()}>Back to motions</button>
    <h2 id="topic-heading" ref={heading} tabIndex={-1}>{topic ? 'Edit motion' : 'Add a motion'}</h2>
    <form ref={form} className="account-fields" noValidate onSubmit={submit}>
      <FormError message={message} />
      <div className="field">
        <label htmlFor="topic-motion">Motion</label>
        <textarea id="topic-motion" rows={2} value={motion} onChange={event => setMotion(event.target.value)}
          aria-invalid={errors.motion ? true : undefined} aria-describedby={errors.motion ? 'topic-motion-error' : undefined} />
        {errors.motion && <p id="topic-motion-error" className="small field-error">{errors.motion}</p>}
      </div>
      <Field id="topic-category" label="Category" list="topic-categories" autoComplete="off" value={category} onChange={event => setCategory(event.target.value)} error={errors.category} />
      <datalist id="topic-categories">{categories.map(name => <option key={name} value={name} />)}</datalist>
      <Choices label="Level" options={cefrLevels} value={level} onChange={setLevel} error={errors.cefr_level} />
      <div className="field">
        <label htmlFor="topic-words">Useful words (optional)</label>
        <textarea id="topic-words" rows={4} value={words} onChange={event => setWords(event.target.value)}
          aria-invalid={errors.vocabulary ? true : undefined} aria-describedby={`topic-words-hint${errors.vocabulary ? ' topic-words-error' : ''}`} />
        <p id="topic-words-hint" className="small muted">One per line. Learners see them when they choose this motion.</p>
        {errors.vocabulary && <p id="topic-words-error" className="small field-error">{errors.vocabulary}</p>}
      </div>
      <button type="submit" className="action action-primary" disabled={pending}>{pending ? 'Saving…' : 'Save motion'}</button>
    </form>
  </section>;
}
