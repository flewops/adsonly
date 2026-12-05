import { Link, Outlet, useLocation } from 'react-router-dom';
import { PRODUCT_NAME } from '../config/product';
import { useTheme } from '../theme';
import { Icon } from './Icon';
import { AdvertiserBell, OwnerBell } from './OwnerBell';
import { ProfileMenu } from './ProfileMenu';

/** The theme switch: a quiet round button. */
export function ThemeToggle() {
  const [theme, toggle] = useTheme();
  return (
    <button className="px-icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  );
}


/** One header for the whole product: the name, two places to go, the theme. */
export function AppShell() {
  const path = useLocation().pathname;
  const owner = path.startsWith('/owner');
  const dash = path.startsWith('/dashboard'); // the advertiser's area, built like the owner's: the side menu carries the links
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="px-head">
        <Link to={owner ? '/owner' : dash ? '/dashboard' : '/find'} className="px-brand" translate="no" aria-label={`${PRODUCT_NAME}, home`}>
          <span className="px-brand-mark" aria-hidden="true" />
          <span className="px-brand-name">{PRODUCT_NAME}</span>
        </Link>
        <div className="px-end">
          {owner ? <OwnerBell /> : <AdvertiserBell />}
          <ProfileMenu />
        </div>
      </header>
      <Outlet />
    </>
  );
}
