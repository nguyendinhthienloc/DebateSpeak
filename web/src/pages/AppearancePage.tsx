import { Check } from 'lucide-react';
import { accents, modes, setAppearance, useAppearance, type Appearance } from '../appearance';
import { AccountShell } from '../components/AccountNav';
import { PageHeading } from '../components/ui';
import './account.css';

const accentNames: Record<Appearance['accent'], string> = { blue: 'Blue', red: 'Red', yellow: 'Yellow', green: 'Green' };
const modeNames: Record<Appearance['mode'], string> = { system: 'Match my device', light: 'Light', dark: 'Dark' };

/** FR-65. A choice applies as soon as it is made, so there is nothing to save. */
export function AppearancePage({ onSignOut }: { onSignOut: () => void }) {
  const { accent, mode } = useAppearance();
  return <AccountShell current="/account/appearance" onSignOut={onSignOut}><div className="account-page account-form">
    <PageHeading title="Appearance">Changes apply at once and stay in this browser.</PageHeading>
    <fieldset className="field">
      <legend>Main colour</legend>
      <div className="choices accent-choices">
        {accents.map(item => <label className="choice" key={item}>
          <input type="radio" name="accent" checked={accent === item} onChange={() => setAppearance({ accent: item })} />
          <span><i className="swatch" data-accent={item} aria-hidden="true">{accent === item && <Check size={18} />}</i>{accentNames[item]}</span>
        </label>)}
      </div>
    </fieldset>
    <fieldset className="field">
      <legend>Light or dark</legend>
      <div className="choices mode-choices">
        {modes.map(item => <label className="choice" key={item}>
          <input type="radio" name="mode" checked={mode === item} onChange={() => setAppearance({ mode: item })} />
          <span>{mode === item && <Check className="choice-check" size={16} aria-hidden="true" />}<span>{modeNames[item]}</span></span>
        </label>)}
      </div>
    </fieldset>
  </div></AccountShell>;
}
