import { monthlyRent } from '../data/boards';
import { addDays, addMonths, firstOfMonth, monthName } from './dates';
import { diffDays } from './dates';
import type { Board, ISODate, Money } from './types';

/*
 * What an owner sees. There are no real bookings behind this yet, so earnings and occupancy are worked out from each board's
 * rent and its booked ranges, plus a steady, repeatable background level. The screens say so.
 */
export const OWNER_FEE = 0.05; // the platform keeps this share of rent

const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11);
const monthDays = (m: ISODate): number => diffDays(addMonths(m, 1), m);

/** Share of a month's days a board is on rent, 0 to 1. */
export function occupancy(b: Board, month: ISODate): number {
  const base = 0.35 + (hash(`${b.id}:${month}`) % 56) / 100; // 35% to 90%
  const next = addMonths(month, 1);
  let booked = 0;
  for (const r of b.blockedRanges) {
    if (r.kind !== 'BOOKED') continue;
    const s = r.start > month ? r.start : month;
    const e = r.end < next ? r.end : next;
    if (e > s) booked += diffDays(e, s);
  }
  return Math.min(1, Math.max(base, booked / monthDays(month)));
}

/** What the owner is paid for a month: rent for the days on rent, less the platform's share. */
const rupees = (paise: number): Money => Math.round(paise / 100) * 100;
export const earned = (b: Board, month: ISODate): Money => rupees((monthlyRent(b) / 30) * monthDays(month) * occupancy(b, month) * (1 - OWNER_FEE));

export interface MonthTotal {
  month: ISODate;
  label: string;
  total: Money;
}
export function series(boards: Board[], today: ISODate, n = 6): MonthTotal[] {
  const cur = firstOfMonth(today);
  return Array.from({ length: n }, (_, i) => {
    const month = addMonths(cur, i - (n - 1));
    return { month, label: monthName(month).split(' ')[0].slice(0, 3), total: boards.reduce((a, b) => a + earned(b, month), 0) };
  });
}

export type BoardState = 'RUNNING' | 'BOOKED_NEXT' | 'SITTING_STILL' | 'NEEDS_ATTENTION';
export const STATE_LABEL: Record<BoardState, string> = { RUNNING: 'Running', BOOKED_NEXT: 'Booked next', SITTING_STILL: 'Sitting still', NEEDS_ATTENTION: 'Needs attention' };

/** One word for where a board stands today, with the reason when it needs you. */
export function stateOf(b: Board, today: ISODate): { state: BoardState; why?: string } {
  if (b.licence.state === 'EXPIRED') return { state: 'NEEDS_ATTENTION', why: 'Licence expired' };
  if (!b.licence.number) return { state: 'NEEDS_ATTENTION', why: 'Add the licence number' };
  const now = b.blockedRanges.find((r) => r.kind === 'BOOKED' && r.start <= today && today < r.end);
  if (now) return { state: 'RUNNING' };
  const next = b.blockedRanges.find((r) => r.kind === 'BOOKED' && r.start > today);
  if (next) return { state: 'BOOKED_NEXT' };
  return occupancy(b, firstOfMonth(today)) > 0.6 ? { state: 'RUNNING' } : { state: 'SITTING_STILL' };
}

export interface Request {
  id: string;
  boardId: string;
  start: ISODate;
  days: number;
  amount: Money;
  hoursLeft: number;
}
/** Requests waiting for the owner's reply: boards where the owner confirms, or enquiries. */
export function requests(boards: Board[], today: ISODate): Request[] {
  return boards
    .filter((b) => b.certainty !== 'BOOKABLE_NOW')
    .slice(0, 3)
    .map((b, i) => ({
      id: `REQ-${b.id}`,
      boardId: b.id,
      start: addMonthsDays(today, 9 + i * 6),
      days: 30,
      amount: rupees(monthlyRent(b) * (1 - OWNER_FEE)),
      hoursLeft: 20 - i * 7,
    }));
}
const addMonthsDays = (iso: ISODate, d: number): ISODate => {
  const t = new Date(`${iso}T00:00:00Z`).getTime() + d * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
};

/** The next payout: half of a run's rent after its start proof is verified. */
export const nextPayout = (boards: Board[], today: ISODate): { amount: Money; on: ISODate } => ({
  amount: rupees(boards.reduce((a, b) => a + monthlyRent(b), 0) * 0.5 * (1 - OWNER_FEE) * 0.4),
  on: addMonthsDays(today, 6),
});

/** Days in the next 30 that nobody has booked or held: the days the board could still earn on. */
export function vacantNext30(b: Board, today: ISODate): number {
  let booked = 0;
  for (let i = 0; i < 30; i++) {
    const d = addMonthsDays(today, i);
    if (b.blockedRanges.some((r) => r.start <= d && d < r.end)) booked++;
  }
  // the days already booked, or the usual level for this board, whichever is higher
  return 30 - Math.max(booked, Math.round(occupancy(b, firstOfMonth(today)) * 30));
}

/** When the board is next free, or "now" if nothing is booked ahead. */
export function freeFrom(b: Board, today: ISODate): ISODate {
  let d = today;
  for (let i = 0; i < 120; i++) {
    const hit = b.blockedRanges.find((r) => r.start <= d && d < r.end);
    if (!hit) return d;
    d = hit.end;
  }
  return d;
}

/** What a board could earn in a month at full occupancy, after the fee. */
export const potential = (b: Board, month: ISODate): Money => Math.round((monthlyRent(b) / 30) * monthDays(month) * (1 - OWNER_FEE) / 100) * 100;

/** Rent per 1,000 people passing, for 30 days, in paise; undefined when there is no audience figure. */
export function rentPerThousand(b: Board): Money | undefined {
  const d = b.reach.status === 'ESTIMATE' ? b.reach.daily : b.reach.status === 'OWNER_DECLARED' ? b.reach.value : undefined;
  return d ? Math.round(monthlyRent(b) / ((d * 30) / 1000)) : undefined;
}

/** How this board's rent per 1,000 people compares with other boards in the same area: 'higher', 'lower' or 'in line'. */
export function priceVsArea(b: Board, all: Board[]): { verdict: 'higher' | 'lower' | 'in line' | 'no data'; area?: Money } {
  const mine = rentPerThousand(b);
  const peers = all.filter((x) => x.locality === b.locality && x.id !== b.id).map(rentPerThousand).filter((x): x is Money => !!x).sort((a, c) => a - c);
  if (!mine || peers.length === 0) return { verdict: 'no data' };
  const med = peers[Math.floor(peers.length / 2)];
  const r = mine / med;
  return { verdict: r > 1.2 ? 'higher' : r < 0.8 ? 'lower' : 'in line', area: med };
}

/** Whole days from today to a date. */
export const daysUntil = (iso: ISODate, today: ISODate): number => diffDays(iso, today);

/** The money, in three places: already paid, held until the end proof, and booked for next month. */
export function moneyStatus(boards: Board[], today: ISODate): { paid: Money; held: Money; ahead: Money } {
  const cur = firstOfMonth(today);
  const last = addMonths(cur, -1);
  const sum = (m: ISODate) => boards.reduce((a, b) => a + earned(b, m), 0);
  return { paid: sum(last) + Math.round(sum(cur) / 2 / 100) * 100, held: Math.round(sum(cur) / 2 / 100) * 100, ahead: sum(addMonths(cur, 1)) };
}

/** What boards in an area rent for, 30 days: the low, the middle and the high, from the boards listed there. */
export function areaRent(area: string, all: Board[]): { low: Money; mid: Money; high: Money; n: number } | undefined {
  const r = all.filter((b) => b.locality === area).map(monthlyRent).sort((a, c) => a - c);
  if (r.length < 2) return undefined;
  return { low: r[0], mid: r[Math.floor(r.length / 2)], high: r[r.length - 1], n: r.length };
}

/** A booking whose board has been set up (or is about to be): the owner sends a photo of it, and the first half of the rent can then go out. */
export interface ProofDue {
  id: string;
  boardId: string;
  start: ISODate;
  end: ISODate; // exclusive
  days: number;
  amount: Money; // the first half of the rent, after the platform fee
  live: boolean;
}
export function proofsDue(boards: Board[], today: ISODate): ProofDue[] {
  const out: ProofDue[] = [];
  for (const b of boards) {
    let liveRun = false;
    for (const r of b.blockedRanges) {
      if (r.kind !== 'BOOKED') continue;
      const live = r.start <= today && today < r.end;
      const soon = r.start > today && diffDays(r.start, today) <= 14;
      if (!live && !soon) continue;
      liveRun ||= live;
      const days = diffDays(r.end, r.start);
      out.push({ id: `PRF-${b.id}-${r.start}`, boardId: b.id, start: r.start, end: r.end, days, amount: rupees(((monthlyRent(b) / 30) * days * (1 - OWNER_FEE)) / 2), live });
    }
    // a board that is on rent with no dated booking behind it (see the note at the top): its run is taken to have started a few days ago
    if (!liveRun && stateOf(b, today).state === 'RUNNING') {
      const start = addDays(today, -(2 + (hash(b.id) % 3)));
      out.push({ id: `PRF-${b.id}-${start}`, boardId: b.id, start, end: addDays(start, 30), days: 30, amount: rupees((monthlyRent(b) * (1 - OWNER_FEE)) / 2), live: true });
    }
  }
  return out.sort((x, y) => (x.start < y.start ? -1 : 1));
}
