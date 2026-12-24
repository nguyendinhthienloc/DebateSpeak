import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { ActionLink, Choices, Field, Note, PageHeading, StepIndicator } from '../components/ui';
import type { FormEvent } from 'react';
import { AuthApiError, getProfile, login, register, updateProfile } from '../auth/api';
import { cefrLevels, type CefrLevel, type ProfileResponse, type ProfileUpdate, type TokenResponse, type UserResponse } from '../auth/contracts';
import { updateSessionUser, useSession } from '../auth/session';
import { useAuthForm } from '../auth/useAuthForm';
import { validateCredentials, validateProfile, validateRegistration } from '../auth/validation';
import { Podium } from '../components/AuthStage';
import { ProfileHistory } from './DebateHistory';
import { LevelGuide } from './LevelGuide';
import { AccountShell } from '../components/AccountNav';
import { ratingOf, suggestedLevel } from '../rooms/rating';
import './account.css';

const levels = cefrLevels;
const registerSteps = ['Account', 'Your name', 'English level'] as const;
// Each step's heading is the step's own question.
const registerTitles = ['Create your account', 'What should we call you?', 'How do you speak English today?'] as const;
// The API requires a level; registering without one starts at B1, and the step says so.
const defaultLevel: CefrLevel = 'B1';

export function PasswordField({ value, onChange, error, creating = false }: {
  value: string; onChange: (value: string) => void; error?: string; creating?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const id = creating ? 'register-password' : 'sign-in-password';
  return <Field id={id} name="password" label="Password" required
      type={showPassword ? 'text' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'}
      value={value} onChange={event => onChange(event.target.value)} error={error}
      placeholder={creating ? 'Create a password' : 'Enter your password'}
      hint={creating ? '12–128 characters. Spaces allowed.' : undefined}
      trailingAction={<button type="button" className="password-toggle" aria-controls={id}
      aria-label={showPassword ? 'Hide password' : 'Show password'}
      aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
      {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      <span>{showPassword ? 'Hide' : 'Show'}</span>
    </button>} />;
}

export function FormError({ message }: { message: string }) {
  return message ? <div className="note note-error" role="alert"><p className="small field-error">{message}</p></div> : null;
}

export function SignInPage({ registered, expired = false, notice, onSignedIn }: {
  registered?: UserResponse; expired?: boolean; notice?: string; onSignedIn: (response: TokenResponse) => void;
}) {
  const [email, setEmail] = useState(registered?.email ?? '');
  const [password, setPassword] = useState('');
  const { form, pending, errors, message, validate, run } = useAuthForm();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { email: email.trim(), password };
    setEmail(input.email);
    if (validate(validateCredentials(input))) void run(signal => login(input, signal), onSignedIn);
  }

  // A new account's lectern keeps the name and level the visitor just watched fill in.
  return <Podium name={registered ? `Welcome, ${registered.display_name}` : 'Welcome back'}
    detail={registered && `English level ${registered.cefr_level}`}>
    <form ref={form} className="auth-plate account-page account-form" noValidate onSubmit={submit} aria-busy={pending}>
      <PageHeading title="Sign in" />
      {registered && <div role="status"><Note title="Account created" tone="success">Sign in with your email and password.</Note></div>}
      {expired && <p role="status" className="small">Your session expired. Sign in again.</p>}
      {notice && <p role="status" className="small">{notice}</p>}
      <FormError message={message} />
      <div className="account-fields">
        <Field name="email" label="Email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false}
        value={email} onChange={event => setEmail(event.target.value)} error={errors.email} placeholder="learner@example.com" />
        <PasswordField value={password} onChange={setPassword} error={errors.password} />
      </div>
      <button className="action action-primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </Podium>;
}

export function RegisterPage({ onRegistered }: { onRegistered: (user: UserResponse) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [level, setLevel] = useState<CefrLevel>();
  const [guide, setGuide] = useState(false);
  const [chosen, setChosen] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<'forward' | 'back'>();
  const { form, pending, errors, message, validate, run } = useAuthForm();
  // A field error (local or from the server) always shows that field's step, in the same render,
  // so useAuthForm can focus the invalid input.
  const step = errors.email || errors.password ? 1 : errors.display_name ? 2 : chosen;

  function go(next: 1 | 2 | 3) {
    setDirection(next > step ? 'forward' : 'back');
    setChosen(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = displayName.trim();
    const input = { email: email.trim(), password, ...(name ? { display_name: name } : {}), cefr_level: level ?? defaultLevel };
    setEmail(input.email);
    if (step === 1) {
      if (validate(validateCredentials({ email: input.email, password }))) go(2);
      return;
    }
    if (step === 2) {
      const { display_name } = validateRegistration(input);
      if (validate(display_name ? { display_name } : {})) go(3);
      return;
    }
    if (validate(validateRegistration(input))) {
      void run(signal => register(input, signal), onRegistered);
    }
  }

  function back() {
    validate({});
    go(step === 3 ? 2 : 1);
  }

  return <Podium name={displayName.trim() || 'Your name'} detail={level ? `English level ${level}` : 'English level not set'}>
    <form ref={form} className="auth-plate account-page account-form register-form" noValidate onSubmit={submit} aria-busy={pending}>
      <PageHeading title={registerTitles[step - 1]} />
      <StepIndicator current={step} labels={registerSteps} focus={Object.keys(errors).length === 0} />
      <FormError message={message} />
      <div className="register-viewport"><div key={step} className="register-step account-fields" data-direction={direction}>
        {step === 1 && <>
          <Field name="email" label="Email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false}
          value={email} onChange={event => setEmail(event.target.value)} error={errors.email} placeholder="name@example.com" />
          <PasswordField creating value={password} onChange={setPassword} error={errors.password} />
        </>}
        {step === 2 && <Field name="display_name" label="Display name (optional)" autoComplete="nickname" placeholder="Your display name"
          value={displayName} onChange={event => setDisplayName(event.target.value)} error={errors.display_name}
          hint="Leave blank to appear as Learner." />}
        {step === 3 && <>
          <Choices label="Your English level (optional)" options={levels} value={level ?? ''} onChange={value => setLevel(value as CefrLevel)} error={errors.cefr_level} describe />
          <button type="button" className="level-unsure" onClick={() => setGuide(true)}>
            <span>I'm not sure <small>· up to 4 quick questions</small></span><ArrowRight size={20} aria-hidden="true" />
          </button>
          <p className="small muted">{level ? 'Self-assessed, not a certification. Change it anytime.' : `No level chosen? You'll start at ${defaultLevel}. Change it in Profile anytime.`}</p>
        </>}
      </div></div>
      {step === 1
        ? <button className="action action-primary" type="submit" disabled={pending}>Continue</button>
        : <div className="register-actions">
          <button className="action action-secondary" type="button" onClick={back} disabled={pending}>Back</button>
          <button className="action action-primary" type="submit" disabled={pending}>{step === 2 ? 'Continue' : pending ? 'Creating account…' : 'Create account'}</button>
        </div>}
    </form>
    {guide && <LevelGuide onDone={chosenLevel => { setGuide(false); if (chosenLevel) setLevel(chosenLevel); }} />}
  </Podium>;
}

export function ProfilePage({ atHistory, onSignOut }: { atHistory: boolean; onSignOut: () => void }) {
  const { session } = useSession();
  if (!session) return <SampleProfile />;
  return atHistory
    ? <AccountShell current="/profile/history" onSignOut={onSignOut}><div className="account-page account-form"><ProfileHistory /></div></AccountShell>
    : <SignedInProfile key={session.user.id} onSignOut={onSignOut} />;
}

function SampleProfile() {
  const [level, setLevel] = useState('B1');
  return <div className="account-page account-form">
    <PageHeading title="Your profile" />
    <div className="account-profile-notice"><span className="account-status">Sample profile</span><p className="small muted">Try the fields below. Your changes stay on this screen and are not saved.</p></div>
    <div className="account-fields">
      <Field label="Display name" defaultValue="Learner A" />
      <Choices label="English level" options={levels} value={level} onChange={setLevel} describe />
      <p className="small muted">Level is self-assessed. Email and role can't be changed here.</p>
    </div>
    <div className="account-save">
      <button type="button" className="action action-primary" disabled aria-describedby="profile-limit">Save changes</button>
      <p id="profile-limit" className="small muted">This sample is not connected to an account. Sign in to save your profile.</p>
    </div>
    <nav className="account-secondary" aria-label="Profile navigation">
      <ActionLink to="/forgot-password" variant="text">Change password</ActionLink>
      <ActionLink to="/sign-in" variant="text">Back to sign in</ActionLink>
    </nav>
  </div>;
}

/** The saved profile on a card; the form opens in the card and closes on Save changes or Cancel. */
function SignedInProfile({ onSignOut }: { onSignOut: () => void }) {
  const [profile, setProfile] = useState<ProfileResponse>();
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [goals, setGoals] = useState('');
  const [level, setLevel] = useState<CefrLevel>('B1');
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const edit = useRef<HTMLButtonElement>(null);
  // Focus follows the form only after the learner opened or closed it.
  const toggled = useRef(false);
  const { form, pending, errors, message, validate, run } = useAuthForm();
  const { session } = useSession();

  function fill(value: ProfileResponse) {
    setDisplayName(value.display_name);
    setNativeLanguage(value.native_language ?? '');
    setGoals(value.goals.join('\n'));
    setLevel(value.cefr_level);
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    getProfile(controller.signal).then(value => {
      setProfile(value);
      fill(value);
    }, error => {
      if (!controller.signal.aborted) setLoadError(error instanceof AuthApiError ? error.message : 'Could not load your profile.');
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!toggled.current) return;
    if (editing) form.current?.querySelector<HTMLElement>('input')?.focus();
    else edit.current?.focus();
  }, [editing, form]);

  function open() {
    setSaved(false);
    toggled.current = true;
    setEditing(true);
  }

  function cancel() {
    if (profile) fill(profile);
    validate({});
    setEditing(false);
  }

  function save(input: ProfileUpdate) {
    setSaved(false);
    void run(signal => updateProfile(input, signal), value => {
      setProfile(value);
      fill(value);
      // A profile response may omit role; keep the one from sign-in.
      updateSessionUser({ ...value, role: value.role ?? session?.user.role });
      setSaved(true);
      setEditing(false);
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = {
      display_name: displayName.trim(),
      native_language: nativeLanguage.trim(), // empty text clears it; the server ignores null
      goals: goals.split('\n').map(goal => goal.trim()).filter(Boolean),
      cefr_level: level,
    };
    if (validate(validateProfile(input))) save(input);
  }

  const rating = profile && ratingOf(profile);
  const suggested = profile && suggestedLevel(profile);

  return <AccountShell current="/profile" onSignOut={onSignOut}><div className="account-page account-form" aria-busy={pending || !profile}>
    <PageHeading title="Your profile" />
    {loadError && <div className="note note-error" role="alert"><p className="small field-error">{loadError}</p>
      <button type="button" className="action action-text" onClick={() => setReload(reload + 1)}>Try again</button></div>}
    {!profile && !loadError && <p role="status" className="small muted">Loading your profile…</p>}
    {profile && !editing && <>
      {saved && <div role="status"><Note title="Profile saved" tone="success">Your changes are saved.</Note></div>}
      <section className="profile-card" aria-label="Your details">
        <div className="profile-card-head">
          <div><p className="profile-name">{profile.display_name}</p><p className="small muted">{profile.email}</p></div>
          <p className="profile-level"><span className="sr-only">English level </span>{profile.cefr_level}{rating !== undefined && ` · Rating ${rating}`}</p>
        </div>
        <dl className="profile-facts">
          <div><dt>Native language</dt><dd>{profile.native_language || 'Not set'}</dd></div>
          <div><dt>Learning goals</dt><dd>{profile.goals.length
            ? <ul>{profile.goals.map((goal, index) => <li key={index}>{goal}</li>)}</ul> : 'None yet'}</dd></div>
        </dl>
        <p className="small muted">Level is self-assessed.{rating !== undefined && ' Only you can see your rating. It moves with the AI judges’ scores in rated debates and is not a certificate.'}</p>
        {suggested && <div className="profile-suggestion">
          <p>Your last rated debates reached the scores set for {suggested}. Your level is still your choice.</p>
          <button type="button" className="action action-secondary profile-edit" disabled={pending} onClick={() => save({ cefr_level: suggested, native_language: profile.native_language })}>Change my level to {suggested}</button>
          <FormError message={message} />
        </div>}
        <button ref={edit} type="button" className="action action-secondary profile-edit" onClick={open}>Edit profile</button>
      </section>
    </>}
    {profile && editing && <form ref={form} className="profile-card" aria-label="Edit profile" noValidate onSubmit={submit}>
      <FormError message={message} />
      <div className="account-fields">
        <Field name="display_name" label="Display name" autoComplete="nickname" value={displayName}
          onChange={event => setDisplayName(event.target.value)} error={errors.display_name} />
        <Field name="native_language" label="Native language (optional)" value={nativeLanguage}
          onChange={event => setNativeLanguage(event.target.value)} error={errors.native_language} placeholder="Vietnamese" />
        <Choices label="English level" options={levels} value={level} onChange={value => setLevel(value as CefrLevel)} error={errors.cefr_level} describe />
        <div className="field">
          <label htmlFor="profile-goals">Learning goals (optional)</label>
          <textarea id="profile-goals" name="goals" rows={4} value={goals} onChange={event => setGoals(event.target.value)}
            aria-invalid={errors.goals ? true : undefined} aria-describedby={`profile-goals-hint${errors.goals ? ' profile-goals-error' : ''}`}
            placeholder={'Reduce filler words\nImprove rebuttal structure'} />
          <p id="profile-goals-hint" className="small muted">One goal per line, up to 5.</p>
          {errors.goals && <p id="profile-goals-error" className="small field-error">{errors.goals}</p>}
        </div>
        <p className="small muted">Level is self-assessed. Email and role can't be changed here.</p>
      </div>
      <div className="profile-actions">
        <button type="button" className="action action-secondary" disabled={pending} onClick={cancel}>Cancel</button>
        <button type="submit" className="action action-primary" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>}
  </div></AccountShell>;
}
