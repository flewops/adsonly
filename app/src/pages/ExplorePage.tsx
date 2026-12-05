import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { FOOTFALL_SOURCE } from '../components/Area';
import { BoardCard } from '../components/explore/BoardCard';
import { SearchBar } from '../components/explore/SearchBar';
import { Select } from '../components/ui/Dropdown';
import { Segmented } from '../components/ui/Segmented';
import { Icon } from '../components/Icon';
import { MapLoading } from '../components/map/MapChrome';
import { monthlyRent, NICHE_LABEL } from '../data/boards';
import { LIVE_BOARDS } from '../domain/listing';
import { isoOf } from '../domain/dates';
import { cpm, dailyReach, matchesNiche, rank, type Filters, defaultFilters } from '../domain/explore';
import { parseFilters, writeFilters } from '../domain/urlState';
import { toggleShortlist, useShortlist } from '../sim/shortlist';
import { useNow } from '../sim/store';
import { recalledScroll, rememberFind, rememberScroll } from './findMemory';

// The map library is large; the rest of the app does not wait for it.
const BoardMap = lazy(() => import('../components/map/BoardMap').then((m) => ({ default: m.BoardMap })));

type Sort = 'match' | 'price' | 'reach' | 'cpm';

/** Only the dates travel with you to a board page; the rest of the search stays here. */
const carry = (p: URLSearchParams): string => {
  const n = new URLSearchParams();
  for (const k of ['start', 'days']) if (p.get(k)) n.set(k, p.get(k)!);
  const s = n.toString();
  return s ? `?${s}` : '';
};

export function ExplorePage() {
  const now = useNow();
  const location = useLocation();
  const navType = useNavigationType();
  const [params, setParams] = useSearchParams();
  const f = useMemo(() => parseFilters(params), [params]);
  const niches = f.niches;
  const crowd = niches.length > 0;
  const setFilters = (next: Filters) => setParams((p) => writeFilters(p, next), { replace: true });

  const [inView, setInView] = useState<Set<string>>(() => new Set(LIVE_BOARDS.map((b) => b.id)));
  const navigate = useNavigate();
  const [hoverId, setHoverId] = useState<string>(); // a chip under the pointer on the map: shows its card
  const [listHover, setListHover] = useState<string>(); // a card under the pointer in the list: only lights its chip
  const [sort, setSort] = useState<Sort>('match');
  const saved = useShortlist();
  const savedIds = useMemo(() => new Set(saved), [saved]);

  // Return to the same results and the same place in the list.
  useEffect(() => rememberFind(location.search), [location.search]);
  useEffect(() => {
    if (navType === 'POP' || (location.state as { restore?: boolean } | null)?.restore) window.scrollTo({ top: recalledScroll(), left: 0, behavior: 'instant' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // once the page scrolls, the search moves up into the header, as on Airbnb
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    const on = () => {
      const d = window.scrollY > 72;
      setDocked(d);
      document.documentElement.toggleAttribute('data-dock', d && window.innerWidth > 960); // the header reads this: the name hides, the logo stays
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      document.documentElement.removeAttribute('data-dock');
    };
  }, []);
  // the list scrolls with the page, so its scroll bar is the browser's, at the right edge of the window
  useEffect(() => {
    if (new URLSearchParams(location.search).get('view') === 'map') return;
    const on = () => rememberScroll(window.scrollY);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [location.search]);

  const ranked = useMemo(() => rank(LIVE_BOARDS, f), [f]);
  const nicheIds = useMemo(() => new Set(ranked.filter((b) => niches.some((n) => matchesNiche(b, n))).map((b) => b.id)), [ranked, niches]);
  const view: 'list' | 'map' = params.get('view') === 'map' ? 'map' : 'list';
  const setView = (v: 'list' | 'map') =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === 'map') n.set('view', 'map');
        else n.delete('view');
        return n;
      },
      { replace: true, preventScrollReset: true },
    );
  const list = useMemo(() => (view === 'map' ? ranked.filter((b) => inView.has(b.id)) : ranked), [ranked, inView, view]);
  const matching = crowd ? list.filter((b) => nicheIds.has(b.id)) : list;
  const others = crowd ? list.filter((b) => !nicheIds.has(b.id)) : [];

  // pressing a chip opens the board
  const open = (id: string) => navigate(hrefFor(id));
  const onBounds = useCallback((ids: Set<string>) => setInView(ids), []);
  // Run a campaign opens the planner with the crowd, format and dates already chosen on the map.
  const runCampaign = () => {
    const keep = new URLSearchParams();
    for (const k of ['niche', 'fmt', 'lit', 'start', 'days']) if (params.get(k)) keep.set(k, params.get(k)!);
    const q = keep.toString();
    navigate(q ? `/campaigns/new?${q}` : '/campaigns/new');
  };
  const hrefFor = (id: string) => `/boards/${id}${carry(params)}`;

  const card = (b: (typeof LIVE_BOARDS)[number]) => (
    <BoardCard key={b.id} board={b} saved={saved.includes(b.id)} href={hrefFor(b.id)} onSave={() => toggleShortlist(b.id)} onHover={setListHover} />
  );

  const sorted = useMemo(() => {
    const by = (rows: typeof matching) => (sort === 'price' ? [...rows].sort((a, c) => monthlyRent(a) - monthlyRent(c)) : sort === 'cpm' ? [...rows].sort((a, c) => (cpm(a) ?? Infinity) - (cpm(c) ?? Infinity)) : sort === 'reach' ? [...rows].sort((a, c) => (dailyReach(c.reach) ?? 0) - (dailyReach(a.reach) ?? 0)) : rows);
    return { matching: by(matching), others: by(others) };
  }, [matching, others, sort]);

  return (
    <main className={`px-explore ${view === 'list' ? 'is-list' : ''}`} id="main">
      <div className="px-bar-slot">
      <div className={`px-bar ${docked ? 'is-docked' : 'is-home'}`}>
        <div className="px-search">
          <SearchBar filters={f} onChange={setFilters} today={isoOf(now)} />
        </div>
        <div className="px-actions">
          <Link className="px-btn ghost" to="/dashboard/saved">
            <Icon name="heart" size={16} />
            Saved{!!saved.length && <span className="px-count tabular">{saved.length}</span>}
          </Link>
          <button className="px-btn" onClick={runCampaign}>
            Run a campaign
          </button>
        </div>
      </div>
      </div>

      <div className="px-view">
        <header className="px-list-head">
          <div>
            <h1 className="px-list-title">{crowd ? `Near ${niches.map((n) => NICHE_LABEL[n].toLowerCase()).join(', ')}` : 'Explore billboards'}</h1>
            <p className="px-list-count tabular" aria-live="polite">
              {list.length} {list.length === 1 ? 'board' : 'boards'}
              {view === 'map' ? ' in view' : ''}
            </p>
          </div>
          <div className="px-tools">
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: 'List', icon: 'list' },
                { value: 'map', label: 'Map', icon: 'map' },
              ]}
            />
            {(
              <Select
                label="Sort"
                value={sort}
                align="right"
                onChange={setSort}
                options={[
                  { value: 'match', label: 'Best match' },
                  { value: 'price', label: 'Price, low to high' },
                  { value: 'reach', label: 'Most people passing' },
                  { value: 'cpm', label: 'Lowest cost per 1,000 people' },
                ]}
              />
            )}
          </div>
        </header>

        {view === 'list' ? (
          <section className="px-list" aria-label="Boards">
          <div className="px-scroll">
            {list.length === 0 ? (
              <div className="empty">
                <Icon name="pin" size={28} strokeWidth={1.4} />
                <h2 className="t-title3">No boards here.</h2>
                <p className="muted">Even billboards need a neighbourhood. Zoom out the map or clear a filter.</p>
                <div className="empty-actions">
                  <button className="px-btn" onClick={() => setFilters(defaultFilters)}>
                    Clear filters
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="px-cards">{sorted.matching.map(card)}</div>
                {sorted.others.length > 0 && (
                  <>
                    <h2 className="px-more">More boards in this area</h2>
                    <div className="px-cards">{sorted.others.map(card)}</div>
                  </>
                )}
              </>
            )}
            <p className="px-source">
              {crowd && 'Ranked by places nearby, not audience measurement. '}
              {FOOTFALL_SOURCE}.
            </p>
          </div>
          </section>
        ) : (
        <section className={`px-map ${hoverId || listHover ? 'has-hover' : ''}`} aria-label="Map">
          <Suspense fallback={<div className="map"><MapLoading /></div>}>
            <BoardMap boards={ranked} crowd={crowd} nicheIds={nicheIds} savedIds={savedIds} hoverId={hoverId} highlightId={listHover} onSelect={open} onHover={setHoverId} onBounds={onBounds} />
          </Suspense>
        </section>
        )}
      </div>

    </main>
  );
}
