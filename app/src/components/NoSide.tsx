import { logout } from '../api/auth';

/**
 * Keycloak asks "What brings you to Adsonly?" before it hands out a sign-in, so every token has a side. This card is only for a
 * sign-in that began before that step existed: signing in again runs it.
 */
export function NoSide() {
  return (
    <div className="bp">
      <main className="bp-in vp-page" id="main">
        <div className="wz-card gate">
          <h1 className="vp-title">One more step</h1>
          <p className="muted">Sign out and sign in again to choose whether you advertise or list adspace.</p>
          <div className="gate-actions">
            <button type="button" className="btn-primary" onClick={() => void logout()}>
              Sign out
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
