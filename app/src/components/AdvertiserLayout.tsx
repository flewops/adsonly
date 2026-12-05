import { Link, NavLink, Outlet } from 'react-router-dom';
import { Icon, type IconName } from './Icon';

const ITEMS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/dashboard', label: 'Overview', icon: 'home', end: true },
  { to: '/dashboard/campaigns', label: 'Campaigns', icon: 'layers' },
  { to: '/dashboard/bookings', label: 'My bookings', icon: 'billboard' },
  { to: '/dashboard/saved', label: 'Saved boards', icon: 'heart' },
  { to: '/messages', label: 'Messages', icon: 'message' },
];

/** The advertiser's area, built like the owner's: a side menu that stays put, and the page beside it. */
export function AdvertiserLayout() {
  return (
    <div className="ol">
      <nav className="ol-nav" aria-label="Dashboard">
        <Link className="btn-primary ol-add" to="/find">
          <Icon name="search" size={18} />
          Find boards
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
