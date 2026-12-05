import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { Segmented } from '../components/ui/Segmented';
import { PRODUCT_NAME } from '../config/product';
import { needsYou, useAdvertiserNotifications, useBookings } from '../pages/dashboardData';
import { useAccount } from '../api/account';
import { useNotifications, type Note } from '../pages/ownerData';
import { useShortlist } from '../sim/shortlist';
import { setTheme, useTheme } from '../theme';
import { Sheet } from './Sheet';
import { haptic } from './useMobile';

interface UI {
  openAccount: () => void;
  openNotes: () => void;
  notes: number;
}
const Ctx = createContext<UI>({ openAccount: () => {}, openNotes: () => {}, notes: 0 });
export const useShell = (): UI => useContext(Ctx);

interface Tab {
  to: string;
  label: string;
  icon: IconName;
  match: (p: string) => boolean;
  badge?: number;
}

/** Screens that bring their own header and bottom bar, so the shell stays out of the way. */
const OWN_TOP = [/^\/find/, /^\/boards\//, /^\/campaigns\/new/, /^\/checkout\//];
const NO_TABS = [/^\/boards\//, /^\/campaigns\/new/, /^\/checkout\//, /^\/owner\/new/];
/** The first screen of each tab: moving between these fades, anything deeper slides. */
const ROOTS = ['/find', '/dashboard', '/dashboard/saved', '/dashboard/campaigns', '/owner', '/owner/boards', '/owner/proofs', '/owner/earnings'];

const adTabs = (todo: number): Tab[] => [
  { to: '/find', label: 'Explore', icon: 'search', match: (p) => p.startsWith('/find') || p.startsWith('/boards') },
  { to: '/dashboard/saved', label: 'Saved', icon: 'heart', match: (p) => p.startsWith('/dashboard/saved') },
  { to: '/dashboard/campaigns', label: 'Campaigns', icon: 'layers', match: (p) => p.startsWith('/dashboard/campaigns') || p.startsWith('/campaigns') },
  { to: '/dashboard', label: 'Bookings', icon: 'billboard', badge: todo, match: (p) => p === '/dashboard' || p.startsWith('/dashboard/bookings') || p.startsWith('/checkout') },
];
const ownTabs: Tab[] = [
  { to: '/owner', label: 'Overview', icon: 'home', match: (p) => p === '/owner' },
  { to: '/owner/boards', label: 'Boards', icon: 'billboard', match: (p) => p.startsWith('/owner/boards') || p.startsWith('/owner/new') },
  { to: '/owner/proofs', label: 'Photos', icon: 'camera', match: (p) => p.startsWith('/owner/proofs') },
  { to: '/owner/earnings', label: 'Earnings', icon: 'rupee', match: (p) => p.startsWith('/owner/earnings') },
];

/** The phone's frame: a slim top bar, the page that slides in, and a tab bar along the bottom. */
export function MobileShell() {
  const { pathname } = useLocation();
  const me = useAccount();
  const owner = pathname.startsWith('/owner') || (me.live && me.signedIn && me.isOwner);
  const ownTop = OWN_TOP.some((r) => r.test(pathname));
  const noTabs = NO_TABS.some((r) => r.test(pathname));
  const [account, setAccount] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const ownerNotes = useNotifications();
  const buyerNotes = useAdvertiserNotifications();
  const notes = owner ? ownerNotes : buyerNotes;
  const { rows } = useBookings();
  const todo = rows.filter(needsYou).length;
  const ui = useMemo<UI>(() => ({ openAccount: () => setAccount(true), openNotes: () => setNotesOpen(true), notes: notes.length }), [notes.length]);

  return (
    <Ctx.Provider value={ui}>
      <div className={`m-app ${noTabs ? 'no-tabs' : ''}`}>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {!ownTop && <TopBar owner={owner} />}
        <Transition>
          <Outlet />
        </Transition>
        {!noTabs && <TabBar tabs={owner ? ownTabs : adTabs(todo)} path={pathname} />}
      </div>
      <AccountSheet open={account} onClose={() => setAccount(false)} owner={owner} />
      <NotesSheet open={notesOpen} onClose={() => setNotesOpen(false)} notes={notes} />
    </Ctx.Provider>
  );
}

/** The round buttons at the right of every header: what is new, and you. */
export function HeaderActions({ glass }: { glass?: boolean }) {
  const { openAccount, openNotes, notes } = useShell();
  return (
    <div className="m-actions">
      <button type="button" className={`m-icon-btn ${glass ? 'is-glass' : ''}`} onClick={openNotes} aria-label={`Notifications, ${notes} new`}>
        <Icon name="bell" size={20} />
        {notes > 0 && <span className="m-dot tabular">{notes > 9 ? '9+' : notes}</span>}
      </button>
      <button type="button" className={`m-icon-btn ${glass ? 'is-glass' : ''}`} onClick={openAccount} aria-label="Your account">
        <Icon name="user" size={20} />
      </button>
    </div>
  );
}

function TopBar({ owner }: { owner: boolean }) {
  const [lifted, setLifted] = useState(false);
  useEffect(() => {
    const on = () => setLifted(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`m-top ${lifted ? 'is-lifted' : ''}`}>
      <Link to={owner ? '/owner' : '/find'} className="m-brand" translate="no" aria-label={`${PRODUCT_NAME}, home`}>
        <span className="px-brand-mark" aria-hidden="true" />
        <span>{PRODUCT_NAME}</span>
      </Link>
      <HeaderActions />
    </header>
  );
}

function TabBar({ tabs, path }: { tabs: Tab[]; path: string }) {
  return (
    <nav className="m-tabs" aria-label="Main">
      {tabs.map((t) => {
        const on = t.match(path);
        return (
          <NavLink key={t.to} to={t.to} end className={`m-tab ${on ? 'is-on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => !on && haptic(6)}>
            <span className="m-tab-ico">
              <Icon name={t.icon} size={22} strokeWidth={on ? 2 : 1.6} />
              {!!t.badge && <span className="m-dot is-tab tabular">{t.badge > 9 ? '9+' : t.badge}</span>}
            </span>
            <span className="m-tab-label">{t.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

/** A new screen slides in from the right, going back slides it from the left, and moving between tabs just fades. No exit animation: nothing waits to leave. */
function Transition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const last = useRef({ key: pathname, cls: '' });
  if (last.current.key !== pathname) {
    const from = last.current.key;
    last.current = { key: pathname, cls: ROOTS.includes(from) && ROOTS.includes(pathname) ? 'm-fade' : type === 'POP' ? 'm-back' : 'm-push' };
  }
  return (
    <div key={pathname} className={`m-page ${last.current.cls}`}>
      {children}
    </div>
  );
}

function AccountSheet({ open, onClose, owner }: { open: boolean; onClose: () => void; owner: boolean }) {
  const acct = useAccount();
  const [theme] = useTheme();
  const saved = useShortlist().length;
  return (
    <Sheet open={open} onClose={onClose} title="Your account">
      <div className="m-account">
        <div className="m-who">
          <span className="m-avatar" aria-hidden="true">
            <Icon name="user" size={26} />
          </span>
          <div>
            <b>{acct.live && acct.signedIn ? acct.me?.name : owner ? 'Board owner' : 'Advertiser'}</b>
            <small>{acct.live ? (acct.signedIn ? acct.me?.email : 'Not signed in') : 'Saved on this phone'}</small>
          </div>
        </div>
        {acct.live && acct.ready && (
          <section className="m-field">
            {acct.signedIn ? (
              <button type="button" className="btn-ghost" onClick={acct.signOut}>
                Sign out
              </button>
            ) : (
              <>
                <button type="button" className="btn-primary" onClick={acct.signIn}>
                  Sign in
                </button>{' '}
                <button type="button" className="btn-ghost" onClick={acct.signUp}>
                  Create an account
                </button>
              </>
            )}
          </section>
        )}
        <section className="m-field">
          <h3>Appearance</h3>
          <Segmented
            label="Appearance"
            value={theme}
            onChange={(t) => {
              haptic();
              setTheme(t);
            }}
            block
            options={[
              { value: 'light', label: 'Light', icon: 'sun' },
              { value: 'dark', label: 'Dark', icon: 'moon' },
            ]}
          />
        </section>
        {!owner && (
          <ul className="m-list">
            <li>
              <Link to="/dashboard/saved" replace onClick={onClose}>
                <Icon name="heart" size={20} />
                <span>Saved boards</span>
                {saved > 0 && <small className="tabular">{saved}</small>}
              </Link>
            </li>
            <li>
              <Link to="/dashboard/bookings" replace onClick={onClose}>
                <Icon name="list" size={20} />
                <span>All bookings</span>
              </Link>
            </li>
          </ul>
        )}
        <p className="m-foot">Payment is not live yet, so nothing here moves money.</p>
      </div>
    </Sheet>
  );
}

function NotesSheet({ open, onClose, notes }: { open: boolean; onClose: () => void; notes: Note[] }) {
  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      {notes.length === 0 ? (
        <div className="m-empty">
          <Icon name="bell" size={28} strokeWidth={1.4} />
          <p>Nothing new.</p>
        </div>
      ) : (
        <ul className="m-notes">
          {notes.map((n) => (
            <li key={n.id}>
              <Link to={n.to} replace onClick={onClose}>
                <span className="m-note-ico">
                  <Icon name={n.kind === 'request' ? 'calendar' : n.kind === 'proof' ? 'camera' : n.kind === 'todo' ? 'alert' : 'clock'} size={18} />
                </span>
                <span>
                  <b>{n.title}</b>
                  <small>{n.body}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
