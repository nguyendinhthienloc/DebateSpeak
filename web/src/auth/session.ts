import { useSyncExternalStore } from 'react';
import type { TokenResponse, UserResponse } from './contracts';

interface Session {
  user: UserResponse;
  accessToken: string;
  expiresAt: number;
}

/** `restoring` is true until the startup `/auth/refresh` attempt settles; `unreachable` while that attempt waits for the server. */
let snapshot: { session: Session | null; expired: boolean; restoring: boolean; unreachable?: boolean } = { session: null, expired: false, restoring: true };
let expiryTimer: number | undefined;
let refresher: (() => Promise<TokenResponse>) | undefined;
let renewing: Promise<void> | undefined;
const listeners = new Set<() => void>();
const getSnapshot = () => snapshot;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(next: typeof snapshot) {
  snapshot = next;
  listeners.forEach(listener => listener());
}

export function clearSession(expired = false) {
  window.clearTimeout(expiryTimer);
  publish({ session: null, expired, restoring: false });
}

export function setSession(response: TokenResponse) {
  window.clearTimeout(expiryTimer);
  publish({
    session: { user: response.user, accessToken: response.access_token, expiresAt: Date.now() + response.expires_in * 1000 },
    expired: false, restoring: false,
  });
  // Renew a minute early, so requests in flight never carry an expired token.
  const renewIn = Math.max(response.expires_in / 2, response.expires_in - 60);
  expiryTimer = window.setTimeout(() => void renew(), renewIn * 1000);
}

/** How the app gets a new token from `/auth/refresh`. Without one, expiry signs the user out. */
export function setRefresher(next: (() => Promise<TokenResponse>) | undefined) {
  refresher = next;
}

export const retryMs = 5000;

/** No answer, or a server in trouble: the session itself may still be good. */
export function isTemporary(error: unknown) {
  const status = (error as { status?: number } | undefined)?.status;
  return status === undefined || status >= 500 || status === 408 || status === 429;
}

/** One refresh at a time: refresh tokens rotate, so a second call would replay a consumed token. */
function renew() {
  const before = snapshot.session;
  // Signed out, or signed in again, while the answer was on its way: it is about a session that is gone.
  const changed = () => snapshot.session?.accessToken !== before?.accessToken;
  renewing ??= (refresher ? refresher() : Promise.reject({ status: 401 }))
    .then(response => {
      if (changed()) return;
      // The cookie is shared by all tabs, so another tab may have signed in as someone else.
      if (response.user.id === before?.user.id) setSession(response);
      else clearSession(true);
    }, error => {
      if (changed()) return;
      if (!isTemporary(error)) { clearSession(true); return; }
      window.clearTimeout(expiryTimer);
      expiryTimer = window.setTimeout(() => void renew(), retryMs);
    })
    .finally(() => { renewing = undefined; });
  return renewing;
}

export function finishRestoring() {
  if (snapshot.restoring) publish({ ...snapshot, restoring: false, unreachable: false });
}

export function serverUnreachable() {
  if (snapshot.restoring) publish({ ...snapshot, unreachable: true });
}

export function hasSession() {
  return snapshot.session !== null;
}

/** Keep the header name and role in sync after a profile save. */
export function updateSessionUser(user: UserResponse) {
  if (snapshot.session) publish({ ...snapshot, session: { ...snapshot.session, user } });
}

/**
 * Memory only. Server-side JWT verification is still required.
 * An expired token (the computer slept past the renewal timer) is refreshed before it is returned.
 * Rejects when that needs a server that cannot be reached: an old token would only bring a 401, which signs out.
 */
export async function getAccessToken(): Promise<string | null> {
  const session = snapshot.session;
  if (session && session.expiresAt <= Date.now()) await renew();
  if (snapshot.session && snapshot.session.expiresAt <= Date.now()) throw new Error('The session could not be renewed');
  return snapshot.session?.accessToken ?? null;
}

export function useSession() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
