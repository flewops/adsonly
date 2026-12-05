import { Link, NavLink, Outlet } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

const ITEMS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/owner', label: 'Overview', icon: 'home', end: true },
  { to: '/owner/boards', label: 'My boards', icon: 'billboard' },
  { to: '/owner/proofs', label: 'Proof photos', icon: 'camera' },
  { to: '/owner/earnings', label: 'Earnings', icon: 'rupee' },
  { to: '/messages', label: 'Messages', icon: 'message' },
];

/** The owner area: a side menu that stays put, and the page beside it. */
export function OwnerLayout() {
  return (
    <div className="ol">
      <nav className="ol-nav" aria-label="Owner">
        <Link className="btn-primary ol-add" to="/owner/new">
          <Icon name="plus" size={18} />
          Add a board
        </Link>
        {ITEMS.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => (isActive ? 'is-on' : '')}>
            <Icon name={i.icon} size={18} />
            {i.label}
          </NavLink>
        ))}
      </nav>
      <div className="ol-page">
        <Outlet />
      </div>
    </div>
  );
}
