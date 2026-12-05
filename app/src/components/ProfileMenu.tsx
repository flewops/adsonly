import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../api/account';
import { useShortlist } from '../sim/shortlist';
import { useWorld } from '../sim/store';
import { setTheme, useTheme } from '../theme';
import { Icon } from './Icon';
import { Segmented } from './ui/Segmented';

/**
 * The profile: one round avatar in the header that opens a panel with the account, where your campaigns live,
 * and the appearance switch. Things people look for in a product's account menu, in one place.
 */
export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [theme] = useTheme();
  const world = useWorld();
  const campaigns = world.order.filter((cid) => world.campaigns[cid]).length;
  const saved = useShortlist().length;
  const acct = useAccount();

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div className="pm" ref={root}>
      <button ref={btn} type="button" className={`pm-btn ${open ? 'is-open' : ''}`} aria-label="Your profile" aria-expanded={open} aria-haspopup="dialog" aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <Icon name="user" size={18} />
      </button>
      {open && (
        <div id={id} className="dd-pop is-right pm-pop" role="dialog" aria-label="Profile">
          <div className="pm-head">
            <span className="pm-avatar" aria-hidden="true">
              <Icon name="user" size={22} />
            </span>
            <div>
              <b>{acct.live ? (acct.signedIn ? acct.me?.name ?? 'Your account' : 'Not signed in') : 'Your account'}</b>
              <small>{acct.live ? (acct.signedIn ? `${acct.isOwner ? 'Board owner' : 'Advertiser'}${acct.me?.companyName ? ` · ${acct.me.companyName}` : ''}` : 'Sign in to book and save boards') : 'Advertiser · saved on this device'}</small>
            </div>
          </div>
          {acct.live && !acct.signedIn && acct.ready && (
            <div className="pm-sec">
              <button type="button" className="btn-primary btn-sm" onClick={acct.signIn}>
                Sign in
              </button>{' '}
              <button type="button" className="btn-ghost btn-sm" onClick={acct.signUp}>
                Create an account
              </button>
            </div>
          )}
          <ul className="dd-list" aria-label="Account">
            {acct.live && acct.signedIn && acct.isOwner ? (
              <>
                <li>
                  <Link to="/owner" onClick={() => setOpen(false)}>
                    <span className="dd-lead">
                      <Icon name="billboard" size={18} />
                      Owner overview
                    </span>
                  </Link>
                </li>
                <li>
                  <Link to="/messages" onClick={() => setOpen(false)}>
                    <span className="dd-lead">
                      <Icon name="message" size={18} />
                      Messages
                    </span>
                  </Link>
                </li>
              </>
            ) : (
              <>
                <li>
                  <Link to="/dashboard" onClick={() => setOpen(false)}>
                    <span className="dd-lead">
                      <Icon name="user" size={18} />
                      Profile
                    </span>
                    {campaigns > 0 && <span className="pm-count tabular">{campaigns}</span>}
                  </Link>
                </li>
                <li>
                  <Link to="/dashboard/saved" onClick={() => setOpen(false)}>
                    <span className="dd-lead">
                      <Icon name="heart" size={18} />
                      Saved boards
                    </span>
                    {saved > 0 && <span className="pm-count tabular">{saved}</span>}
                  </Link>
                </li>
                {acct.live && acct.signedIn && (
                  <li>
                    <Link to="/messages" onClick={() => setOpen(false)}>
                      <span className="dd-lead">
                        <Icon name="message" size={18} />
                        Messages
                      </span>
                    </Link>
                  </li>
                )}
                <li>
                  <Link to="/find" onClick={() => setOpen(false)}>
                    <span className="dd-lead">
                      <Icon name="map" size={18} />
                      Find boards
                    </span>
                  </Link>
                </li>
              </>
            )}
          </ul>
          <div className="pm-sec">
            <p className="dd-title">Appearance</p>
            <Segmented label="Appearance" value={theme} onChange={setTheme} block options={[{ value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }]} />
          </div>
          {acct.live && acct.signedIn && (
            <div className="pm-sec">
              {acct.manageUrl && (
                <a className="btn-ghost btn-sm" href={acct.manageUrl}>
                  Password and sign-in
                </a>
              )}{' '}
              <button type="button" className="btn-ghost btn-sm" onClick={acct.signOut}>
                Sign out
              </button>
            </div>
          )}
          <p className="pm-foot">Payment is not live yet, so nothing here moves money.</p>
        </div>
      )}
    </div>
  );
}
