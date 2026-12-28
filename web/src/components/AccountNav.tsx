import type { ReactNode } from 'react';
import { ActionLink } from './ui';
import { useSession } from '../auth/session';

type AccountPath = '/profile' | '/profile/history' | '/account/appearance' | '/account/sessions' | '/account/delete' | '/admin/users' | '/admin/reports' | '/admin/topics';

/** The links shared by every signed-in account page. Delete account stands apart from the everyday ones. */
export function AccountNav({ current, onSignOut }: { current: AccountPath; onSignOut: () => void }) {
  const { session } = useSession();
  return <nav className="account-menu" aria-label="Account settings">
    <ActionLink to="/profile" variant="text" current={current === '/profile'}>Profile</ActionLink>
    <ActionLink to="/profile/history" variant="text" current={current === '/profile/history'}>Debate history</ActionLink>
    <ActionLink to="/account/appearance" variant="text" current={current === '/account/appearance'}>Appearance</ActionLink>
    <ActionLink to="/forgot-password" variant="text">Change password</ActionLink>
    <ActionLink to="/account/sessions" variant="text" current={current === '/account/sessions'}>Active sessions</ActionLink>
    {session?.user.role === 'ADMIN' && <ActionLink to="/admin/users" variant="text" current={current === '/admin/users'}>Manage accounts</ActionLink>}
    {session?.user.role === 'ADMIN' && <ActionLink to="/admin/reports" variant="text" current={current === '/admin/reports'}>Reports</ActionLink>}
    {session?.user.role === 'ADMIN' && <ActionLink to="/admin/topics" variant="text" current={current === '/admin/topics'}>Manage motions</ActionLink>}
    <button type="button" className="action action-text" onClick={onSignOut}>Sign out</button>
    <div className="account-danger">
      <ActionLink to="/account/delete" variant="text" current={current === '/account/delete'}>Delete account</ActionLink>
    </div>
  </nav>;
}

/** Every signed-in account page: the account menu first, then the page. */
export function AccountShell({ current, onSignOut, children }: { current: AccountPath; onSignOut: () => void; children: ReactNode }) {
  return <div className="account-shell">
    <AccountNav current={current} onSignOut={onSignOut} />
    {children}
  </div>;
}
