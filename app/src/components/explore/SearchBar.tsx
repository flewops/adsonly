import { useEffect, useId, useRef, useState } from 'react';
import { fmtDate } from '../../domain/dates';
import { activeFilterCount, type Filters } from '../../domain/explore';
import { LIVE_BOARDS } from '../../domain/listing';
import { formatMoney, inr } from '../../domain/money';
import { PLACES_ON, placePosition, searchPlaces, type PlaceHit } from '../../api/places';
import { Icon } from '../Icon';
import { Dropdown } from '../ui/Dropdown';
import { Segmented } from '../ui/Segmented';
import { CrowdPicker } from './CrowdRail';

const LOCALITIES = [...new Set(LIVE_BOARDS.map((b) => b.locality))].sort();
/** Owners' companies, so a board can be found by who lists it. Read when used, because the boards load before the page opens. */
const companies = (): string[] => [...new Set(LIVE_BOARDS.map((b) => b.ownerCompany).filter((c): c is string => !!c))].sort();
const MAX_BUDGET = 150000;

/**
 * The search toolbar: one text field for the area or board, then separate dropdowns for dates, budget and filters.
 * Each choice is its own control, so what is set can be read at a glance and changed without opening anything else.
 */
export function SearchBar({ filters, onChange, today }: { filters: Filters; onChange: (f: Filters) => void; today: string }) {
  const uid = useId();
  const [suggest, setSuggest] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // What is typed is kept here and sent on once typing pauses, so fast typing never drops a letter while the list re-draws.
  const [text, setText] = useState(filters.query);
  const typedAt = useRef(0);
  const timer = useRef<number>(undefined);
  const latest = useRef(filters);
  latest.current = filters;
  useEffect(() => {
    // a change from outside (a chosen area, Clear, a link) replaces what is typed, but never while a key was just pressed
    if (Date.now() - typedAt.current > 600) setText(filters.query);
  }, [filters.query]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const type = (v: string) => {
    setText(v);
    typedAt.current = Date.now();
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onChange({ ...latest.current, query: v }), 180);
  };
  const choose = (v: string) => {
    window.clearTimeout(timer.current);
    typedAt.current = 0;
    setText(v);
    onChange({ ...latest.current, query: v });
  };
  const budget = filters.maxRent === undefined ? undefined : filters.maxRent / 100;
  const n = activeFilterCount(filters);
  const q = text.trim().toLowerCase();
  const [hits, setHits] = useState<PlaceHit[]>([]);
  useEffect(() => {
    if (!PLACES_ON || text.trim().length < 3) return setHits([]);
    const ctl = new AbortController();
    const t = window.setTimeout(() => void searchPlaces(`${text} Chennai`, ctl.signal).then(setHits), 300);
    return () => {
      window.clearTimeout(t);
      ctl.abort();
    };
  }, [text]);
  const goNear = async (h: PlaceHit) => {
    const at = await placePosition(h.id);
    setSuggest(false);
    if (!at) return;
    window.clearTimeout(timer.current);
    typedAt.current = 0;
    setText('');
    onChange({ ...latest.current, query: '', near: { ...at, label: h.title } });
  };
  const firms = q ? companies().filter((c) => c.toLowerCase().includes(q)).slice(0, 4) : [];
  const matches = q ? LOCALITIES.filter((l) => l.toLowerCase().includes(q)) : LOCALITIES;

  useEffect(() => {
    if (!suggest) return;
    const down = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setSuggest(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setSuggest(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [suggest]);

  return (
    <div className="sb" role="search">
      <div className="sb-find" ref={wrap}>
        <label className="sb-input">
          <Icon name="search" size={18} />
          <input
            name="where"
            type="search"
            autoComplete="off"
            spellCheck={false}
            value={text}
            onFocus={() => setSuggest(true)}
            onChange={(e) => {
              type(e.target.value);
              setSuggest(true);
            }}
            placeholder="Search an area or a board…"
            aria-label="Search by area or board name"
            role="combobox"
            aria-autocomplete="list"
            aria-controls={`${uid}-areas`}
            aria-expanded={suggest}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSuggest(true);
                window.setTimeout(() => wrap.current?.querySelector<HTMLButtonElement>('.sb-suggest button')?.focus(), 0);
              }
              if (e.key === 'Tab') setSuggest(false);
            }}
          />
          {text && (
            <button type="button" className="sb-clear" onClick={() => choose('')} aria-label="Clear the search">
              <Icon name="x" size={14} />
            </button>
          )}
        </label>
        {filters.near && (
          <span className="sb-near">
            Near {filters.near.label}
            <button type="button" onClick={() => set({ near: undefined })} aria-label="Clear the place">
              <Icon name="x" size={12} />
            </button>
          </span>
        )}
        {suggest && (
          <div
            className="dd-pop is-left sb-suggest"
            id={`${uid}-areas`}
            onKeyDown={(e) => {
              const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
              const i = items.indexOf(document.activeElement as HTMLButtonElement);
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
              }
              if (e.key === 'Escape') {
                setSuggest(false);
                wrap.current?.querySelector('input')?.focus();
              }
            }}
          >
            {hits.length > 0 && (
              <>
                <p className="dd-title">Places</p>
                <ul className="dd-list" aria-label="Places">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button type="button" tabIndex={-1} onClick={() => void goNear(h)}>
                        <span className="dd-lead">
                          <Icon name="pin" size={16} />
                          <span>
                            {h.title}
                            <small className="muted block">{h.detail}</small>
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {firms.length > 0 && (
              <>
                <p className="dd-title">Companies</p>
                <ul className="dd-list" aria-label="Companies">
                  {firms.map((c) => (
                    <li key={c}>
                      <button type="button" tabIndex={-1} onClick={() => { choose(c); setSuggest(false); }}>
                        <span className="dd-lead">
                          <Icon name="billboard" size={16} />
                          {c}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="dd-title">Areas</p>
            <ul className="dd-list" aria-label="Areas">
              {matches.length === 0 && <li className="dd-empty">No area matches. Clear the search to see every board.</li>}
              {matches.slice(0, 7).map((l) => (
                <li key={l}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      choose(l);
                      setSuggest(false);
                    }}
                  >
                    <span className="dd-lead">
                      <Icon name="pin" size={16} />
                      {l}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <Dropdown icon="calendar" label="Dates" value={filters.start ? `${fmtDate(filters.start)} · ${filters.days} days` : 'Any'} active={!!filters.start}>
        {() => (
          <div className="dd-form">
            <label className="dd-field">
              <span>Go-live date</span>
              <input type="date" name="go-live" autoComplete="off" min={today} value={filters.start ?? ''} onChange={(e) => set({ start: e.target.value || undefined })} />
            </label>
            <Segmented variant="chips" hideLabel={false} label="Duration" value={String(filters.days) as '7' | '30'} onChange={(v) => set({ days: Number(v) as 7 | 30 })} options={[{ value: '30', label: '30 days' }, { value: '7', label: '7 days' }]} />
            <p className="dd-note">Seven-day runs are offered on digital screens. Static boards run in 30-day blocks.</p>
            {filters.start && (
              <button type="button" className="link" onClick={() => set({ start: undefined })}>
                Any dates
              </button>
            )}
          </div>
        )}
      </Dropdown>

      <Dropdown icon="rupee" label="Budget" value={budget === undefined ? 'Any' : `Up to ${formatMoney(inr(budget))}`} active={budget !== undefined}>
        {() => (
          <div className="dd-form">
            <label className="dd-field">
              <span>Rent for 30 days, up to</span>
              <output className="dd-big tabular">{budget === undefined || budget >= MAX_BUDGET ? 'Any budget' : formatMoney(inr(budget))}</output>
              <input
                type="range"
                min={20000}
                max={MAX_BUDGET}
                step={5000}
                value={budget ?? MAX_BUDGET}
                onChange={(e) => set({ maxRent: Number(e.target.value) >= MAX_BUDGET ? undefined : inr(Number(e.target.value)) })}
                style={{ '--pct': `${(((budget ?? MAX_BUDGET) - 20000) / (MAX_BUDGET - 20000)) * 100}%` } as React.CSSProperties}
                aria-label="Monthly rent ceiling in rupees"
              />
              <span className="range-ends t-cap muted" aria-hidden="true">
                <span>{formatMoney(inr(20000))}</span>
                <span>Any</span>
              </span>
            </label>
            <p className="dd-note">Rent only. The itemised total, with GST and the platform fee, comes before you hold anything.</p>
            {budget !== undefined && (
              <button type="button" className="link" onClick={() => set({ maxRent: undefined })}>
                Clear budget
              </button>
            )}
          </div>
        )}
      </Dropdown>

      <Dropdown icon="sliders" label="Filters" value={n ? `${n} on` : 'None'} active={n > 0} wide align="right">
        {() => (
          <div className="dd-form">
            <CrowdPicker value={filters.niches} onChange={(niches) => set({ niches })} />
            <Segmented variant="chips" hideLabel={false} label="Format" value={(filters.format ?? 'ANY') as 'ANY' | 'STATIC' | 'DIGITAL'} onChange={(v) => set({ format: v === 'ANY' ? undefined : v, ...(v === 'DIGITAL' ? { litOnly: false } : {}) })} options={[{ value: 'ANY', label: 'Any' }, { value: 'STATIC', label: 'Static' }, { value: 'DIGITAL', label: 'Digital' }]} />
            <label className={`switch-row ${filters.format === 'DIGITAL' ? 'is-disabled' : ''}`}>
              <span>
                Lit boards only
                <span className="t-foot muted block">{filters.format === 'DIGITAL' ? 'Digital screens are always lit' : 'Front-lit or back-lit static boards'}</span>
              </span>
              <input type="checkbox" role="switch" checked={filters.litOnly && filters.format !== 'DIGITAL'} disabled={filters.format === 'DIGITAL'} onChange={(e) => set({ litOnly: e.target.checked })} />
            </label>
            {n > 0 && (
              <button type="button" className="link" onClick={() => set({ niches: [], format: undefined, litOnly: false, bookableOnly: false })}>
                Clear filters
              </button>
            )}
          </div>
        )}
      </Dropdown>
    </div>
  );
}
