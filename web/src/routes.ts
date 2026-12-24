import { useSyncExternalStore } from 'react';
import { normalizeInviteCode } from './inviteCode';

export const routes = [
  { path: '/welcome', label: 'Welcome' },
  { path: '/home', label: 'Home' },
  { path: '/sign-in', label: 'Sign in' },
  { path: '/register', label: 'Create account' },
  { path: '/account-created', label: 'Sign in after registration' },
  { path: '/forgot-password', label: 'Forgot password' },
  { path: '/reset-password', label: 'Reset password' },
  { path: '/verify-email', label: 'Verify email' },
  { path: '/rooms/new', label: 'Create room' },
  { path: '/topics', label: 'Motions' },
  { path: '/profile', label: 'Profile' },
  { path: '/profile/history', label: 'Debate history' },
  { path: '/account/appearance', label: 'Appearance' },
  { path: '/account/sessions', label: 'Active sessions' },
  { path: '/account/delete', label: 'Delete account' },
  { path: '/admin/users', label: 'Manage accounts' },
  { path: '/admin/reports', label: 'Reports' },
  { path: '/admin/topics', label: 'Manage motions' },
] as const;

export type RoutePath = typeof routes[number]['path'];

export type DynamicRoute = { kind: 'room'; roomId: string } | { kind: 'join' | 'watch'; code: string } | { kind: 'transcript'; roomId: string } | { kind: 'feedback'; roomId: string };

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/** Room pages (`/rooms/:id`), transcripts (`/transcripts/:id`), feedback reports (`/feedback/:id`), invite links (`/join/:code`) and listener links (`/watch/:code`). Anything else is a static route or not found. */
export function matchDynamicRoute(path: string): DynamicRoute | undefined {
  const [, first, second, extra] = path.split('/');
  if (extra !== undefined || !second) return undefined;
  if (first === 'rooms' && uuid.test(second)) return { kind: 'room', roomId: second.toLowerCase() };
  if (first === 'transcripts' && uuid.test(second)) return { kind: 'transcript', roomId: second.toLowerCase() };
  if (first === 'feedback' && uuid.test(second)) return { kind: 'feedback', roomId: second.toLowerCase() };
  if (first === 'join' || first === 'watch') {
    const code = normalizeInviteCode(second);
    return code ? { kind: first, code } : undefined;
  }
  return undefined;
}

// The path of an invite or listener link opened while signed out, kept in memory only so it never reaches storage.
let pendingInvite: string | undefined;

export function rememberInvite(path: string) {
  pendingInvite = path;
}

export function takeInvite(): string | undefined {
  const path = pendingInvite;
  pendingInvite = undefined;
  return path;
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function currentPath() {
  return window.location.hash.slice(1).replace(/\/+$/, '') || '/welcome';
}

export function useRoute() {
  return useSyncExternalStore(subscribe, currentPath);
}
