import { useEffect, useLayoutEffect, useRef, type ReactElement } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { MobileShell } from './mobile/MobileShell';
import { MExplore } from './mobile/MExplore';
import { MBoard } from './mobile/MBoard';
import { useIsMobile } from './mobile/useMobile';
import { PRODUCT_NAME } from './config/product';
import { BoardPage } from './pages/BoardPage';
import { BookPage } from './pages/BookPage';
import { CampaignPage } from './pages/CampaignPage';
import { AdvertiserLayout } from './components/AdvertiserLayout';
import { DashboardBookings } from './pages/DashboardBookings';
import { DashboardCampaigns } from './pages/DashboardCampaigns';
import { PlanPage } from './pages/PlanPage';
import { DashboardPage } from './pages/DashboardPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { DemoPage } from './pages/DemoPage';
import { ExplorePage } from './pages/ExplorePage';
import { OwnerLayout } from './components/OwnerLayout';
import { OwnerBoardDetail } from './pages/OwnerBoardDetail';
import { OwnerBoards } from './pages/OwnerBoards';
import { OwnerEarnings } from './pages/OwnerEarnings';
import { OwnerDashboard } from './pages/OwnerDashboard';
import { OwnerNewBoard } from './pages/OwnerNewBoard';
import { OwnerProofs } from './pages/OwnerProofs';
import { NoSide } from './components/NoSide';
import { VerifyPhone } from './components/VerifyPhone';
import { MessagesPage } from './pages/Messages';
import { useAccount } from './api/account';
import { RequireSignIn } from './components/RequireSignIn';
import { LIVE } from './api/config';
import { LiveOwnerBoardDetail, LiveOwnerBoards, LiveOwnerEarnings, LiveOwnerOverview, LiveOwnerProofs } from './pages/LiveOwner';
import { SavedPage } from './pages/SavedPage';
import { SystemPage } from './pages/SystemPage';

function NotBuilt() {
  return (
    <main className="demo" id="main">
      <h1 className="t-title1">{PRODUCT_NAME}</h1>
      <p className="muted">That page does not exist.</p>
      <Link className="demo-btn" to="/find">
        Back to the map
      </Link>
    </main>
  );
}

/** A new page opens at the top; Back keeps the browser's own scroll position. Changing only the query (dates, filters, steps) never moves the page. */
function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const last = useRef(pathname);
  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (type !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); // not smooth: a new page opens at the top, it does not scroll there
  }, [pathname, type]);
  return null;
}

/** WCAG 2.4.2: every page has its own title. Board and booking pages set theirs with the board name. */
const TITLES: [string, string][] = [
  ['/find', 'Find boards'],
  ['/dashboard/bookings', 'My bookings'],
  ['/dashboard/saved', 'Saved boards'],
  ['/dashboard', 'Overview'],
  ['/owner/new', 'Add a board'],
  ['/owner/boards', 'Board'],
  ['/owner/earnings', 'Earnings'],
  ['/owner/proofs', 'Proof photos'],
  ['/owner', 'Owner overview'],
  ['/checkout', 'Review and hold'],
  ['/campaigns', 'Campaign'],
  ['/system', 'Design system'],
];
function RouteTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/boards/')) return;
    const hit = TITLES.find(([prefix]) => pathname.startsWith(prefix));
    document.title = hit ? `${hit[1]} · ${PRODUCT_NAME}` : `${PRODUCT_NAME} — Money follows proof`;
  }, [pathname]);
  return null;
}

/** One address, two frames: the web header on a wide screen, the phone shell with its tab bar on a narrow one. */
function Shell() {
  return useIsMobile() ? <MobileShell /> : <AppShell />;
}

/** A screen drawn twice: the web layout, and one made for a phone. */
function Responsive({ web, phone }: { web: ReactElement; phone: ReactElement }) {
  return useIsMobile() ? phone : web;
}

/** Owners have no marketplace: someone who lists boards sees only the owner side. */
function AdvertiserOnly() {
  const a = useAccount();
  if (a.live && a.signedIn && a.isOwner) return <Navigate to="/owner" replace />;
  return <Outlet />;
}

/** The front door: owners go to their overview, everyone else to the boards. */
function Home() {
  const a = useAccount();
  return <Navigate to={a.live && a.signedIn && a.isOwner ? '/owner' : '/find'} replace />;
}

export function App() {
  const a = useAccount();
  // Keycloak's own onboarding step gives every sign-in a side; this only catches a sign-in that began before it.
  if (a.live && a.signedIn && a.needsOnboarding) return <NoSide />;
  if (a.live && a.signedIn && a.needsPhone && a.me) return <VerifyPhone me={a.me} />;
  return (
    <>
      <ScrollToTop />
      <RouteTitle />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route element={<Shell />}>
          <Route element={<AdvertiserOnly />}>
          <Route path="/find" element={<Responsive web={<ExplorePage />} phone={<MExplore />} />} />
          <Route path="/boards/:id" element={<Responsive web={<BoardPage />} phone={<MBoard />} />} />
          <Route path="/boards/:id/book" element={<BookPage />} />
          <Route path="/checkout/:cid" element={<RequireSignIn><CheckoutPage /></RequireSignIn>} />
          </Route>
          <Route path="/owner" element={<RequireSignIn role="owner"><OwnerLayout /></RequireSignIn>}>
            <Route index element={LIVE ? <LiveOwnerOverview /> : <OwnerDashboard />} />
            <Route path="boards" element={LIVE ? <LiveOwnerBoards /> : <OwnerBoards />} />
            <Route path="boards/:id" element={LIVE ? <LiveOwnerBoardDetail /> : <OwnerBoardDetail />} />
            <Route path="proofs" element={LIVE ? <LiveOwnerProofs /> : <OwnerProofs />} />
            <Route path="earnings" element={LIVE ? <LiveOwnerEarnings /> : <OwnerEarnings />} />
          </Route>
          <Route path="/owner/new" element={<RequireSignIn role="owner"><OwnerNewBoard /></RequireSignIn>} />
          <Route path="/messages" element={<RequireSignIn><MessagesPage /></RequireSignIn>} />
          <Route path="/messages/:id" element={<RequireSignIn><MessagesPage /></RequireSignIn>} />
          <Route element={<AdvertiserOnly />}>
          <Route path="/saved" element={<Navigate to="/dashboard/saved" replace />} />
          <Route path="/dashboard" element={<RequireSignIn><AdvertiserLayout /></RequireSignIn>}>
            <Route index element={<DashboardPage />} />
            <Route path="campaigns" element={<DashboardCampaigns />} />
            <Route path="bookings" element={<DashboardBookings />} />
            <Route path="saved" element={<SavedPage />} />
          </Route>
          <Route path="/campaigns" element={<Navigate to="/dashboard/campaigns" replace />} />
          <Route path="/campaigns/new" element={<PlanPage />} />
          <Route path="/campaigns/:cid" element={<RequireSignIn><CampaignPage /></RequireSignIn>} />
          </Route>
          <Route path="/system" element={<SystemPage />} />
        </Route>
        <Route path="/demo" element={<DemoPage />} />
        <Route path="*" element={<NotBuilt />} />
      </Routes>
    </>
  );
}
