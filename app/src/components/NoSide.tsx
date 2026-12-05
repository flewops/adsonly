import { logout } from '../api/auth';

/**
 * Keycloak asks "What brings you to Adsonly?" and "Confirm your mobile number" before it hands out a sign-in, so every token has a side
 * and a confirmed number. This card is only for a sign-in that began before those steps existed: signing in again runs them.
 */
export function NoSide() {
  return (
    <div className="bp">
      <main className="bp-in vp-page" id="main">
        <div className="wz-card gate">
          <h1 className="vp-title">One more step</h1>
          <p className="muted">Sign out and sign in again to finish setting up your account: whether you advertise or list adspace, and your mobile number.</p>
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
