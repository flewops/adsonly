import type { ReactNode } from 'react';
import { useAccount } from '../api/account';

/**
 * With the API on, pages that belong to an account ask for sign-in first, and the owner pages for the owner side.
 * Without it (the built-in simulation) everything is open, as before.
 */
export function RequireSignIn({ role, children }: { role?: 'owner'; children: ReactNode }) {
  const a = useAccount();
  if (!a.live) return <>{children}</>;
  if (!a.ready) return null;
  if (!a.signedIn)
    return (
      <div className="bp">
        <main className="bp-in vp-page" id="main">
          <section className="wz-card gate">
            <h1>Sign in to continue</h1>
            <p className="muted">Your campaigns, saved boards and boards live in your account.</p>
            <div className="gate-actions">
              <button type="button" className="btn-primary" onClick={a.signIn}>
                Sign in
              </button>
              <button type="button" className="btn-ghost" onClick={a.signUp}>
                Create an account
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  if (role === 'owner' && !a.isOwner)
    return (
      <div className="bp">
        <main className="bp-in vp-page" id="main">
          <section className="wz-card gate">
            <h1>This area is for board owners</h1>
            <p className="muted">Your account was set up to book boards, so listing boards is not part of it.</p>
            <div className="gate-actions">
              <a className="btn-primary" href="/find">
                Find boards
              </a>
            </div>
          </section>
        </main>
      </div>
    );
  return <>{children}</>;
}
