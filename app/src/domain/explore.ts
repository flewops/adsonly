import { monthlyRent } from '../data/boards';
import { firstConflict } from './engine';
import type { Board, Certainty, Format, ISODate, Money, NicheTag, Place, PlaceCategory, ReachInfo } from './types';

export interface Filters {
  niches: NicheTag[];
  query: string;
  format?: Format;
  litOnly: boolean;
  bookableOnly: boolean;
  /** monthly rent ceiling in paise */
  maxRent?: Money;
  start?: ISODate;
  days: 7 | 30;
  /** A place the person searched for: boards within NEAR_KM of it are shown, nearest first. */
  near?: { lat: number; lng: number; label: string };
}

export const NEAR_KM = 3;
/** Straight-line distance in km. */
export const kmBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number =>
  Math.hypot((a.lat - b.lat) * 111.2, (a.lng - b.lng) * 111.2 * Math.cos((b.lat * Math.PI) / 180));

export const defaultFilters: Filters = { niches: [], query: '', litOnly: false, bookableOnly: false, days: 30 };

export const activeFilterCount = (f: Filters): number => [...f.niches, f.format, f.litOnly || undefined].filter(Boolean).length;

const CERTAINTY_ORDER: Record<Certainty, number> = { BOOKABLE_NOW: 0, OWNER_CONFIRMS: 1, ENQUIRY_ONLY: 2 };

/** Places that make a board relevant to each crowd. */
export const NICHE_PLACES: Record<NicheTag, PlaceCategory[]> = {
  IT_CORRIDOR: ['OFFICE'],
  COLLEGES: ['COLLEGE', 'SCHOOL'],
  RETAIL: ['MALL', 'MARKET'],
  HOSPITALS: ['HOSPITAL'],
  HIGHWAY: ['TRANSIT'],
  RESIDENTIAL: ['SCHOOL', 'PARK', 'WORSHIP'],
};

export const matchesNiche = (b: Board, niche: NicheTag): boolean => b.context.includes(niche);

export function matchesFilters(b: Board, f: Filters): boolean {
  const q = f.query.trim().toLowerCase();
  if (q && !`${b.locality} ${b.name} ${b.ownerCompany ?? ''}`.toLowerCase().includes(q)) return false;
  if (f.near && kmBetween(b, f.near) > NEAR_KM) return false;
  if (f.format && b.format !== f.format) return false;
  if (f.litOnly && (b.format === 'DIGITAL' || b.lit === 'NON')) return false;
  if (f.bookableOnly && b.certainty !== 'BOOKABLE_NOW') return false;
  if (f.maxRent !== undefined && monthlyRent(b) > f.maxRent) return false;
  if (f.start) {
    const days = b.rateCard.some((r) => r.periodDays === f.days) ? f.days : 30;
    if (firstConflict(b, f.start, days)) return false;
  }
  return true;
}

/** Nearby places that count for the chosen crowd, within the 1 km ring. */
export const nicheScore = (b: Board, niches: NicheTag[]): number =>
  niches.reduce((sum, niche) => sum + (matchesNiche(b, niche) ? 10 : 0) + b.area.places.filter((p) => NICHE_PLACES[niche].includes(p.category)).length, 0);

export function rank(boards: Board[], f: Filters): Board[] {
  return boards
    .filter((b) => matchesFilters(b, f))
    .map((b) => ({ b, score: nicheScore(b, f.niches) }))
    .sort((x, y) => (f.near ? kmBetween(x.b, f.near) - kmBetween(y.b, f.near) : 0) || y.score - x.score || CERTAINTY_ORDER[x.b.certainty] - CERTAINTY_ORDER[y.b.certainty] || x.b.id.localeCompare(y.b.id))
    .map((x) => x.b);
}

// --- audience wording ------------------------------------------------------------------------
export type Footfall =
  | { kind: 'ESTIMATE'; lo: number; hi: number; source: string; asOf: ISODate }
  | { kind: 'DECLARED'; value: number; source: string; asOf: ISODate }
  | { kind: 'NONE' };

/** A band, not a point: estimates are shown as ±10%, rounded to the nearest thousand. */
export function footfall(r: ReachInfo): Footfall {
  if (r.status === 'ESTIMATE') return { kind: 'ESTIMATE', lo: Math.round((r.daily * 0.9) / 1000) * 1000, hi: Math.round((r.daily * 1.1) / 1000) * 1000, source: r.source, asOf: r.asOf };
  if (r.status === 'OWNER_DECLARED') return { kind: 'DECLARED', value: r.value, source: r.source, asOf: r.asOf };
  return { kind: 'NONE' };
}

/** Busiest run of `span` consecutive hours, as [from, to) in 24h clock. */
export function peakWindow(hourly: number[], span = 3): { from: number; to: number } {
  let best = 0;
  let bestSum = -1;
  for (let h = 0; h + span <= 24; h++) {
    const sum = hourly.slice(h, h + span).reduce((a, c) => a + c, 0);
    if (sum > bestSum) {
      bestSum = sum;
      best = h;
    }
  }
  return { from: best, to: best + span };
}

const hour12 = (h: number): string => `${h % 12 === 0 ? 12 : h % 12}`;
const ampm = (h: number): string => (h % 24 < 12 ? 'am' : 'pm');
/** "5 to 8 pm", "11 am to 2 pm" */
export function fmtHours({ from, to }: { from: number; to: number }): string {
  return ampm(from) === ampm(to - 1) || to === 24 ? `${hour12(from)} to ${hour12(to)} ${ampm(to - 1)}` : `${hour12(from)} ${ampm(from)} to ${hour12(to)} ${ampm(to)}`;
}

export function placeCounts(places: Place[], radiusM = 1000): { category: PlaceCategory; count: number }[] {
  const m = new Map<PlaceCategory, number>();
  for (const p of places) if (p.distanceM <= radiusM) m.set(p.category, (m.get(p.category) ?? 0) + 1);
  return [...m].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}

export const fmtDistance = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

/** The closest other boards, nearest first, with the straight-line distance in km. */
export function nearestBoards(b: Board, boards: Board[], n = 3): { board: Board; km: number }[] {
  const km = (o: Board) => Math.hypot((o.lat - b.lat) * 111.2, (o.lng - b.lng) * 111.2 * Math.cos((b.lat * Math.PI) / 180));
  return boards
    .filter((o) => o.id !== b.id)
    .map((board) => ({ board, km: km(board) }))
    .sort((x, y) => x.km - y.km)
    .slice(0, n);
}

// --- listing facts shown on the map card (the fields a buyer compares: price, CPM, media, orientation, freshness) ---
/** Daily passers-by behind the audience figure, from an estimate or the owner's own number. */
export const dailyReach = (r: ReachInfo): number | undefined => (r.status === 'ESTIMATE' ? r.daily : r.status === 'OWNER_DECLARED' ? r.value : undefined);

/** Cost per thousand passers-by for 30 days, in paise. Derived from rent and the audience figure, so it is as soft as that figure. */
export function cpm(b: Board): Money | undefined {
  const d = dailyReach(b.reach);
  return d ? Math.round(monthlyRent(b) / ((d * 30) / 1000)) : undefined;
}

export const orientation = (b: Board): 'Landscape' | 'Portrait' | 'Square' => (b.sizeFt.w / b.sizeFt.h > 1.15 ? 'Landscape' : b.sizeFt.h / b.sizeFt.w > 1.15 ? 'Portrait' : 'Square');
