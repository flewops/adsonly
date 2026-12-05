import { earliestGoLive } from './timeline';
import { firstConflict, nextFreeStart } from './engine';
import { defaultFilters, type Filters } from './explore';
import { inr } from './money';
import { MAX_DAYS, MIN_DAYS, minDays } from './pricing';
import type { Board, Format, ISODate, NicheTag, ServiceSel } from './types';

/*
 * Everything a person has chosen lives in the URL, so Back, reload, a shared link and Cmd/Ctrl-click
 * all land where they left off. Explore state and the booking draft share one query string.
 */
const NICHES: NicheTag[] = ['IT_CORRIDOR', 'COLLEGES', 'RETAIL', 'HOSPITALS', 'HIGHWAY', 'RESIDENTIAL'];
const iso = /^\d{4}-\d{2}-\d{2}$/;

export function parseFilters(p: URLSearchParams): Filters {
  const niches = (p.get('niche') ?? '').split(',').filter((n): n is NicheTag => NICHES.includes(n as NicheTag));
  const fmt = p.get('fmt');
  const max = Number(p.get('max'));
  const start = p.get('start');
  const nlat = Number(p.get('nlat'));
  const nlng = Number(p.get('nlng'));
  const near = p.get('nlat') && p.get('nlng') && Number.isFinite(nlat) && Number.isFinite(nlng) ? { lat: nlat, lng: nlng, label: (p.get('near') ?? 'your place').slice(0, 80) } : undefined;
  return {
    ...defaultFilters,
    niches,
    query: p.get('q') ?? '',
    format: fmt === 'STATIC' || fmt === 'DIGITAL' ? (fmt as Format) : undefined,
    litOnly: p.get('lit') === '1',
    bookableOnly: p.get('bookable') === '1',
    maxRent: max > 0 ? inr(max) : undefined,
    start: start && iso.test(start) ? start : undefined,
    days: p.get('days') === '7' ? 7 : 30,
    near,
  };
}

/** Write filters back into a query string, leaving unrelated keys (like the booking draft) alone. */
export function writeFilters(prev: URLSearchParams, f: Filters): URLSearchParams {
  const n = new URLSearchParams(prev);
  const set = (k: string, v?: string) => (v ? n.set(k, v) : n.delete(k));
  set('niche', f.niches.join(',') || undefined);
  set('q', f.query.trim() || undefined);
  set('fmt', f.format);
  set('lit', f.litOnly ? '1' : undefined);
  set('bookable', f.bookableOnly ? '1' : undefined);
  set('max', f.maxRent ? String(Math.round(f.maxRent / 100)) : undefined);
  set('start', f.start);
  set('days', f.start && f.days === 7 ? '7' : undefined);
  set('nlat', f.near ? f.near.lat.toFixed(5) : undefined);
  set('nlng', f.near ? f.near.lng.toFixed(5) : undefined);
  set('near', f.near?.label);
  return n;
}

// --- booking draft -----------------------------------------------------------------------------
export interface BookingDraft {
  start: ISODate;
  periodDays: number;
  periods: number;
  services: ServiceSel;
}

export { MAX_DAYS };

/** The draft in the URL, made valid for this board; falls back to the first start that works. */
export function parseDraft(p: URLSearchParams, b: Board, today: ISODate): BookingDraft {
  // the run is one number of days; an older link with n periods of days is the same run
  const asked = Math.round(Number(p.get('days')) || 30) * Math.max(1, Math.round(Number(p.get('n')) || 1));
  const wantDays = Math.min(Math.max(asked, minDays(b)), MAX_DAYS);
  const requested = p.get('start');
  const earliest = earliestGoLive(today, b.format);
  const start = requested && iso.test(requested) ? requested : nextFreeStart(b, earliest, MIN_DAYS); // the go-live day: the first day a run can start
  const digital = b.format === 'DIGITAL';
  const design = p.get('design') ?? undefined;
  return {
    start,
    periodDays: wantDays,
    periods: 1,
    services: {
      design: design && /^DSG-\d$/.test(design) ? design : undefined,
      printing: !digital && p.get('print') === '1',
      mounting: p.get('mount') === '1',
      removal: p.get('remove') === '1',
    },
  };
}

export function writeDraft(prev: URLSearchParams, d: BookingDraft, b: Board): URLSearchParams {
  const n = new URLSearchParams(prev);
  const set = (k: string, v?: string) => (v ? n.set(k, v) : n.delete(k));
  set('start', d.start);
  set('days', draftDays(d) !== 30 ? String(draftDays(d)) : undefined);
  n.delete('n');
  set('design', d.services.design);
  set('print', d.services.printing ? '1' : undefined);
  set('mount', d.services.mounting ? '1' : undefined);
  set('remove', d.services.removal ? '1' : undefined);
  void b;
  return n;
}

export const draftDays = (d: Pick<BookingDraft, 'periodDays' | 'periods'>): number => d.periodDays * d.periods;

/** Why the chosen start cannot be used, if it cannot. */
export function draftProblem(b: Board, d: BookingDraft, today: ISODate): { kind: 'TOO_SOON'; earliest: ISODate } | { kind: 'CONFLICT'; day: ISODate; next: ISODate } | undefined {
  const earliest = earliestGoLive(today, b.format);
  if (d.start < earliest) return { kind: 'TOO_SOON', earliest };
  const c = firstConflict(b, d.start, draftDays(d));
  if (c) return { kind: 'CONFLICT', day: c.day, next: nextFreeStart(b, earliest > d.start ? earliest : d.start, draftDays(d)) };
  return undefined;
}

export const NICHE_LIST = NICHES;
