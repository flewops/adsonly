import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { AvailabilityCalendar } from '../components/board/AvailabilityCalendar';
import { BoardPhoto } from '../components/BoardPhoto';
import { CrowdPicker } from '../components/explore/CrowdRail';
import { Icon } from '../components/Icon';
import { sizeText } from '../components/labels';
import { MapLoading } from '../components/map/MapChrome';
import { Segmented } from '../components/ui/Segmented';
import { monthlyRent, NICHE_LABEL, NICHES } from '../data/boards';
import { addDays, fmtDate, isoOf } from '../domain/dates';
import { activeFilterCount, cpm, dailyReach, matchesNiche, rank, type Filters } from '../domain/explore';
import { LIVE_BOARDS } from '../domain/listing';
import { formatMoney, inr } from '../domain/money';
import { earliestGoLive } from '../domain/timeline';
import { parseFilters, writeFilters } from '../domain/urlState';
import { recalledScroll, rememberFind, rememberScroll } from '../pages/findMemory';
import { toggleShortlist, useShortlist } from '../sim/shortlist';
import { useNow } from '../sim/store';
import { HeaderActions } from './MobileShell';
import { afterSheet, Sheet } from './Sheet';
import { haptic } from './useMobile';

const BoardMap = lazy(() => import('../components/map/BoardMap').then((m) => ({ default: m.BoardMap })));

type Sort = 'match' | 'price' | 'reach' | 'cpm';
type Panel = 'search' | 'dates' | 'budget' | 'filters' | 'sort' | undefined;

const SORTS: { value: Sort; label: string }[] = [
  { value: 'match', label: 'Best match' },
  { value: 'price', label: 'Price, low to high' },
  { value: 'reach', label: 'Most people passing' },
  { value: 'cpm', label: 'Lowest cost per 1,000 people' },
];
const LOCALITIES = [...new Set(LIVE_BOARDS.map((b) => b.locality))].sort();
const PER_AREA = LIVE_BOARDS.reduce<Record<string, number>>((m, b) => ({ ...m, [b.locality]: (m[b.locality] ?? 0) + 1 }), {});
const MAX_BUDGET = 150000;
const compact = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Explore on a phone: a search pill and quick chips on top, boards as big photographs, and a map that opens from one button. */
export function MExplore() {
  const now = useNow();
  const today = isoOf(now);
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const f = useMemo(() => parseFilters(params), [params]);
  const set = (patch: Partial<Filters>) => setParams((p) => writeFilters(p, { ...parseFilters(p), ...patch }), { replace: true, preventScrollReset: true });
  const view: 'list' | 'map' = params.get('view') === 'map' ? 'map' : 'list';
  const setView = (v: 'list' | 'map') => {
    haptic();
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === 'map') n.set('view', 'map');
        else n.delete('view');
        return n;
      },
      { replace: true, preventScrollReset: true },
    );
  };
  const [panel, setPanel] = useState<Panel>();
  const [sort, setSort] = useState<Sort>('match');
  const [picked, setPicked] = useState<string>();
  // the date, budget and filter sheets edit a copy. The address changes when "Show boards" is pressed, after the sheet has closed.
  const [draft, setDraft] = useState<Filters>(f);
  const editDraft = (patch: Partial<Filters>) => setDraft((d) => ({ ...d, ...patch }));
  const draftCount = useMemo(() => rank(LIVE_BOARDS, draft).length, [draft]);
  const apply = () => {
    const next = draft;
    setPanel(undefined);
    afterSheet(() => setParams((p) => writeFilters(p, next), { replace: true, preventScrollReset: true }));
  };
  const openPanel = (p: Panel) => {
    if (p === 'dates' || p === 'budget' || p === 'filters') setDraft(f);
    setPanel(p);
  };
  const saved = useShortlist();
  const head = useRef<HTMLElement>(null);
  const [lifted, setLifted] = useState(false);
  const [headH, setHeadH] = useState(0);
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeadH(el.offsetHeight));
    ro.observe(el);
    setHeadH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  useEffect(() => rememberFind(location.search), [location.search]);
  useEffect(() => {
    if (navType === 'POP' || (location.state as { restore?: boolean } | null)?.restore) window.scrollTo({ top: recalledScroll(), left: 0, behavior: 'instant' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setLifted(window.scrollY > 4);
        if (view === 'list') rememberScroll(window.scrollY);
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
    };
  }, [view]);

  const ranked = useMemo(() => rank(LIVE_BOARDS, f), [f]);
  const nicheIds = useMemo(() => new Set(ranked.filter((b) => f.niches.some((n) => matchesNiche(b, n))).map((b) => b.id)), [ranked, f.niches]);
  const list = useMemo(() => {
    const rows = [...ranked];
    if (sort === 'price') rows.sort((a, c) => monthlyRent(a) - monthlyRent(c));
    if (sort === 'reach') rows.sort((a, c) => (dailyReach(c.reach) ?? 0) - (dailyReach(a.reach) ?? 0));
    if (sort === 'cpm') rows.sort((a, c) => (cpm(a) ?? Infinity) - (cpm(c) ?? Infinity));
    return rows;
  }, [ranked, sort]);
  const savedIds = useMemo(() => new Set(saved), [saved]);
  const budget = f.maxRent === undefined ? undefined : f.maxRent / 100;
  const nFilters = activeFilterCount(f);
  const runCampaign = () => {
    const keep = new URLSearchParams();
    for (const k of ['niche', 'fmt', 'lit', 'start', 'days']) if (params.get(k)) keep.set(k, params.get(k)!);
    const q = keep.toString();
    navigate(q ? `/campaigns/new?${q}` : '/campaigns/new');
  };
  const pickedBoard = picked ? list.find((b) => b.id === picked) : undefined;

  const toggleNiche = (n: (typeof NICHES)[number]) => {
    haptic(6);
    set({ niches: f.niches.includes(n) ? f.niches.filter((x) => x !== n) : [...f.niches, n] });
  };

  return (
    <main className={`mx ${view === 'map' ? 'is-map' : ''}`} id="main">
      <h1 className="sr-only">Explore billboards</h1>
      <header ref={head} className={`mx-head ${lifted || view === 'map' ? 'is-lifted' : ''}`}>
        <div className="mx-row">
          <button type="button" className="mx-search" onClick={() => openPanel('search')} aria-label="Search an area or a board">
            <Icon name="search" size={18} />
            <span className={f.query ? 'has-text' : ''}>{f.query || 'Search an area or a board'}</span>
          </button>
          <HeaderActions />
        </div>
        <div className="mx-chips" role="group" aria-label="Quick filters">
          <button type="button" className={`mx-chip ${nFilters ? 'is-on' : ''}`} onClick={() => openPanel('filters')}>
            <Icon name="sliders" size={16} />
            Filters{nFilters > 0 && <b className="tabular">{nFilters}</b>}
          </button>
          <button type="button" className={`mx-chip ${f.start ? 'is-on' : ''}`} onClick={() => openPanel('dates')}>
            <Icon name="calendar" size={16} />
            {f.start ? `${fmtDate(f.start)} · ${f.days} days` : 'Dates'}
          </button>
          <button type="button" className={`mx-chip ${budget !== undefined ? 'is-on' : ''}`} onClick={() => openPanel('budget')}>
            <Icon name="rupee" size={16} />
            {budget !== undefined ? `Up to ${formatMoney(inr(budget))}` : 'Budget'}
          </button>
          {NICHES.map((n) => (
            <button key={n} type="button" className={`mx-chip ${f.niches.includes(n) ? 'is-on' : ''}`} aria-pressed={f.niches.includes(n)} onClick={() => toggleNiche(n)}>
              {NICHE_LABEL[n]}
            </button>
          ))}
        </div>
      </header>

      {view === 'list' ? (
        <section className="mx-list" aria-label="Boards">
          <div className="mx-meta">
            <p className="tabular" aria-live="polite">
              <b>{plural(list.length, 'board')}</b>
              {f.niches.length > 0 && <span> near {f.niches.map((n) => NICHE_LABEL[n].toLowerCase()).join(', ')}</span>}
            </p>
            <button type="button" className="mx-link" onClick={() => openPanel('sort')}>
              {SORTS.find((s) => s.value === sort)!.label}
              <Icon name="chevron-down" size={16} />
            </button>
          </div>
          <button type="button" className="mx-promo" onClick={runCampaign}>
            <span className="mx-promo-ico">
              <Icon name="layers" size={20} />
            </span>
            <span>
              <b>Run a campaign</b>
              <small>Book several boards at once</small>
            </span>
            <Icon name="chevron-right" size={18} />
          </button>
          {list.length === 0 ? (
            <div className="m-empty is-big">
              <Icon name="pin" size={32} strokeWidth={1.4} />
              <h2>No boards here.</h2>
              <p>Even billboards need a neighbourhood. Clear a filter or search a wider area.</p>
              <button type="button" className="btn-primary" onClick={() => setParams({}, { replace: true })}>
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="mx-cards">
              {list.map((b, i) => (
                <li key={b.id} className="mx-card" style={{ '--i': Math.min(i, 6) } as React.CSSProperties}>
                  <Link to={`/boards/${b.id}${carry(params)}`} className="mx-photo" aria-label={`${b.name}, ${formatMoney(monthlyRent(b))} for 30 days`}>
                    <BoardPhoto board={b} caption={false} eager={i < 2} />
                    <span className="mx-tags">
                      <span>
                        <Icon name="frame" size={13} />
                        {sizeText(b)}
                      </span>
                      <span>
                        <Icon name={b.format === 'DIGITAL' ? 'screen' : 'billboard'} size={13} />
                        {b.format === 'DIGITAL' ? 'Digital' : 'Static'}
                      </span>
                    </span>
                  </Link>
                  <Heart on={savedIds.has(b.id)} name={b.name} onToggle={() => toggleShortlist(b.id)} />
                  <div className="mx-body">
                    <p className="mx-name">{b.name}</p>
                    <p className="mx-sub">
                      {b.locality}
                      {dailyReach(b.reach) ? ` · ${compact(dailyReach(b.reach)!)} pass daily` : ''}
                    </p>
                    <p className="mx-price tabular">
                      {formatMoney(monthlyRent(b))}
                      <span> / 30 days</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="mx-map" aria-label="Map" style={{ top: headH }}>
          <Suspense fallback={<MapLoading />}>
            <BoardMap boards={list} crowd={f.niches.length > 0} nicheIds={nicheIds} savedIds={savedIds} selectedId={picked} highlightId={picked} onSelect={(id) => { haptic(6); setPicked(id); }} onHover={() => {}} />
          </Suspense>
          {pickedBoard && (
            <div className="mx-peek" key={pickedBoard.id}>
              <Link to={`/boards/${pickedBoard.id}${carry(params)}`} className="mx-peek-card" onClick={() => haptic(6)}>
                <span className="mx-peek-photo">
                  <BoardPhoto board={pickedBoard} caption={false} eager />
                </span>
                <span className="mx-peek-text">
                  <b>{pickedBoard.name}</b>
                  <small>
                    {pickedBoard.locality} · {sizeText(pickedBoard)}
                  </small>
                  <span className="tabular">
                    {formatMoney(monthlyRent(pickedBoard))}
                    <i> / 30 days</i>
                  </span>
                </span>
                <Icon name="chevron-right" size={18} />
              </Link>
              <button type="button" className="m-icon-btn is-glass mx-peek-x" onClick={() => setPicked(undefined)} aria-label="Close">
                <Icon name="x" size={18} />
              </button>
            </div>
          )}
        </section>
      )}

      <button type="button" className={`mx-fab ${view === 'map' && pickedBoard ? 'is-up' : ''}`} onClick={() => setView(view === 'list' ? 'map' : 'list')}>
        <Icon name={view === 'list' ? 'map' : 'list'} size={18} />
        {view === 'list' ? 'Map' : 'List'}
      </button>

      <SearchSheet open={panel === 'search'} onClose={() => setPanel(undefined)} value={f.query} onPick={(q) => { setPanel(undefined); afterSheet(() => set({ query: q })); }} />
      <DatesSheet open={panel === 'dates'} onClose={() => setPanel(undefined)} onApply={apply} f={draft} set={editDraft} today={today} count={draftCount} />
      <BudgetSheet open={panel === 'budget'} onClose={() => setPanel(undefined)} onApply={apply} budget={draft.maxRent === undefined ? undefined : draft.maxRent / 100} set={editDraft} count={draftCount} />
      <FilterSheet open={panel === 'filters'} onClose={() => setPanel(undefined)} onApply={apply} f={draft} set={editDraft} count={draftCount} />
      <Sheet open={panel === 'sort'} onClose={() => setPanel(undefined)} title="Sort by">
        <ul className="m-options" role="radiogroup" aria-label="Sort by">
          {SORTS.map((s) => (
            <li key={s.value}>
              <button
                type="button"
                role="radio"
                aria-checked={sort === s.value}
                onClick={() => {
                  haptic(6);
                  setSort(s.value);
                  setPanel(undefined);
                }}
              >
                {s.label}
                {sort === s.value && <Icon name="check" size={18} strokeWidth={2.2} />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </main>
  );
}

/** Only the dates travel with you to a board page; the rest of the search stays here. */
const carry = (p: URLSearchParams): string => {
  const n = new URLSearchParams();
  for (const k of ['start', 'days']) if (p.get(k)) n.set(k, p.get(k)!);
  const s = n.toString();
  return s ? `?${s}` : '';
};

export function Heart({ on, name, onToggle, glass = false }: { on: boolean; name: string; onToggle: () => void; glass?: boolean }) {
  return (
    <button
      type="button"
      className={`mx-heart ${on ? 'is-on' : ''} ${glass ? 'is-glass' : ''}`}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from saved` : `Save ${name}`}
      onClick={() => {
        haptic(on ? 6 : 12);
        onToggle();
      }}
    >
      <Icon name="heart" size={20} strokeWidth={1.8} />
    </button>
  );
}

function SearchSheet({ open, onClose, value, onPick }: { open: boolean; onClose: () => void; value: string; onPick: (q: string) => void }) {
  const [q, setQ] = useState(value);
  useEffect(() => {
    if (open) setQ(value);
  }, [open, value]);
  const needle = q.trim().toLowerCase();
  const areas = LOCALITIES.filter((l) => !needle || l.toLowerCase().includes(needle)).slice(0, 8);
  const boards = needle ? LIVE_BOARDS.filter((b) => b.name.toLowerCase().includes(needle)).slice(0, 4) : [];
  return (
    <Sheet open={open} onClose={onClose} title="Search" size="tall">
      <form
        className="mx-field"
        onSubmit={(e) => {
          e.preventDefault();
          onPick(q.trim());
        }}
      >
        <Icon name="search" size={18} />
        <input type="search" name="q" autoFocus autoComplete="off" spellCheck={false} enterKeyHint="search" placeholder="An area or a board…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search an area or a board" />
      </form>
      <h3 className="mx-h3">{needle ? 'Areas' : 'Popular areas'}</h3>
      <ul className="m-options is-icons">
        {areas.length === 0 && <li className="m-none">No area matches “{q}”.</li>}
        {areas.map((l) => (
          <li key={l}>
            <button type="button" onClick={() => onPick(l)}>
              <span>
                <Icon name="pin" size={18} />
                {l}
              </span>
              <small className="tabular">{plural(PER_AREA[l], 'board')}</small>
            </button>
          </li>
        ))}
      </ul>
      {boards.length > 0 && (
        <>
          <h3 className="mx-h3">Boards</h3>
          <ul className="m-options is-icons">
            {boards.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => onPick(b.name)}>
                  <span>
                    <Icon name="billboard" size={18} />
                    {b.name}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {value && (
        <button type="button" className="mx-clear" onClick={() => onPick('')}>
          Clear search
        </button>
      )}
    </Sheet>
  );
}

function DatesSheet({ open, onClose, onApply, f, set, today, count }: { open: boolean; onClose: () => void; onApply: () => void; f: Filters; set: (p: Partial<Filters>) => void; today: string; count: number }) {
  const earliest = earliestGoLive(today, 'STATIC');
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Dates"
      size="tall"
      footer={
        <>
          <button type="button" className="btn-ghost is-text" onClick={() => set({ start: undefined })}>
            Any dates
          </button>
          <button type="button" className="btn-primary" onClick={onApply}>
            Show {plural(count, 'board')}
          </button>
        </>
      }
    >
      <p className="mx-lead">Pick the first day. Only boards free for the whole run stay in the list.</p>
      <AvailabilityCalendar today={today} earliest={earliest} start={f.start ?? earliest} days={f.days} bare={!f.start} showRun={false} months={1} hideSoonKey onPick={(d) => set({ start: d })} />
      <div className="mx-gap" />
      <Segmented variant="chips" hideLabel={false} label="For how long" value={String(f.days)} onChange={(v) => set({ days: Number(v) as 7 | 30 })} options={[{ value: '30', label: '30 days' }, { value: '7', label: '7 days' }]} />
      {f.start && (
        <p className="mx-lead tabular">
          {fmtDate(f.start)} to {fmtDate(addDays(f.start, f.days - 1))}
        </p>
      )}
    </Sheet>
  );
}

function BudgetSheet({ open, onClose, onApply, budget, set, count }: { open: boolean; onClose: () => void; onApply: () => void; budget: number | undefined; set: (p: Partial<Filters>) => void; count: number }) {
  const v = budget ?? MAX_BUDGET;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Budget"
      footer={
        <>
          <button type="button" className="btn-ghost is-text" onClick={() => set({ maxRent: undefined })}>
            Any budget
          </button>
          <button type="button" className="btn-primary" onClick={onApply}>
            Show {plural(count, 'board')}
          </button>
        </>
      }
    >
      <label className="dd-field">
        <span>Rent for 30 days, up to</span>
        <output className="mx-big tabular">{budget === undefined || budget >= MAX_BUDGET ? 'Any budget' : formatMoney(inr(budget))}</output>
        <input
          type="range"
          min={20000}
          max={MAX_BUDGET}
          step={5000}
          value={v}
          onChange={(e) => set({ maxRent: Number(e.target.value) >= MAX_BUDGET ? undefined : inr(Number(e.target.value)) })}
          style={{ '--pct': `${((v - 20000) / (MAX_BUDGET - 20000)) * 100}%` } as React.CSSProperties}
          aria-label="Monthly rent ceiling in rupees"
        />
        <span className="range-ends t-cap muted" aria-hidden="true">
          <span>{formatMoney(inr(20000))}</span>
          <span>Any</span>
        </span>
      </label>
      <p className="mx-lead">Rent only. The itemised total, with GST and the platform fee, comes before you hold anything.</p>
    </Sheet>
  );
}

function FilterSheet({ open, onClose, onApply, f, set, count }: { open: boolean; onClose: () => void; onApply: () => void; f: Filters; set: (p: Partial<Filters>) => void; count: number }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      size="tall"
      footer={
        <>
          <button type="button" className="btn-ghost is-text" onClick={() => set({ niches: [], format: undefined, litOnly: false })}>
            Clear all
          </button>
          <button type="button" className="btn-primary" onClick={onApply}>
            Show {plural(count, 'board')}
          </button>
        </>
      }
    >
      <div className="mx-stack">
        <CrowdPicker value={f.niches} onChange={(niches) => set({ niches })} />
        <Segmented variant="chips" hideLabel={false} label="Format" value={f.format ?? 'ANY'} onChange={(v) => set({ format: v === 'ANY' ? undefined : (v as 'STATIC' | 'DIGITAL'), ...(v === 'DIGITAL' ? { litOnly: false } : {}) })} options={[{ value: 'ANY', label: 'Any' }, { value: 'STATIC', label: 'Static' }, { value: 'DIGITAL', label: 'Digital' }]} />
        <label className={`switch-row ${f.format === 'DIGITAL' ? 'is-disabled' : ''}`}>
          <span>
            Lit boards only
            <span className="t-foot muted block">{f.format === 'DIGITAL' ? 'Digital screens are always lit' : 'Front-lit or back-lit static boards'}</span>
          </span>
          <input type="checkbox" role="switch" checked={f.litOnly && f.format !== 'DIGITAL'} disabled={f.format === 'DIGITAL'} onChange={(e) => set({ litOnly: e.target.checked })} />
        </label>
      </div>
    </Sheet>
  );
}
