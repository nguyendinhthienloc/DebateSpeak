import { useSyncExternalStore } from 'react';

/** Main colour and light or dark mode (FR-65). Kept in this browser only; the colours themselves are in index.css. */
export const accents = ['blue', 'red', 'yellow', 'green'] as const;
export const modes = ['system', 'light', 'dark'] as const;
export interface Appearance { accent: typeof accents[number]; mode: typeof modes[number] }

// index.html reads the same key before the app loads, so the first paint already has the right colours.
const key = 'debatespeak-appearance';
const deviceDark = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

/** Anything missing or unknown becomes the default. */
function parse(saved: string | null): Appearance {
  let value: Partial<Appearance> | null = null;
  try { value = JSON.parse(saved ?? 'null') as Partial<Appearance> | null; } catch { /* use the defaults */ }
  return {
    accent: accents.find(item => item === value?.accent) ?? 'blue',
    mode: modes.find(item => item === value?.mode) ?? 'system',
  };
}

function read() {
  try { return localStorage.getItem(key); } catch { return null; }
}

let appearance = parse(read());

function apply() {
  const root = document.documentElement;
  root.dataset.accent = appearance.accent;
  root.dataset.mode = appearance.mode === 'system' ? (deviceDark.matches ? 'dark' : 'light') : appearance.mode;
}

function change(next: Appearance) {
  appearance = next;
  apply();
  listeners.forEach(listener => listener());
}

export function setAppearance(next: Partial<Appearance>) {
  change({ ...appearance, ...next });
  // With storage blocked, the choice still holds until the page is closed.
  try { localStorage.setItem(key, JSON.stringify(appearance)); } catch { /* nothing to save to */ }
}

apply();
deviceDark.addEventListener('change', apply);
// Another tab changed it; `key` is null when that tab cleared everything.
window.addEventListener('storage', event => { if (event.key === key || event.key === null) change(parse(event.newValue)); });

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const useAppearance = () => useSyncExternalStore(subscribe, () => appearance);
