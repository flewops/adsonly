import { NICHE_LABEL } from '../data/boards';
import { fmtDate } from './dates';
import { dailyReach, matchesNiche, nicheScore } from './explore';
import { priceBreakdown, rentFor } from './pricing';
import { earliestGoLive } from './timeline';
import { draftProblem } from './urlState';
import type { Board, Certainty, Format, ISODate, Money, NicheTag } from './types';

/** What an advertiser asks for when planning a campaign across several boards. Everything but the dates is optional. */
export interface Brief {
  start: ISODate;
  /** One run for every board, in days. */
  days: number;
  niches: NicheTag[];
  /** Localities; empty means anywhere. */
  areas: string[];
  format?: Format;
  litOnly: boolean;
  /** People passing each day, at least. 0 means any. */
  minReach: number;
  /** The most to spend in total, with GST and fees. */
  budget?: Money;
}

export const RUN_LENGTHS = [7, 14, 30, 60, 90] as const;
export const REACH_STEPS = [0, 10000, 25000, 50000] as const;

/** The first day every kind of board can go live, so the default start works for the whole list. */
export const firstStart = (today: ISODate): ISODate => {
  const s = earliestGoLive(today, 'STATIC');
  const d = earliestGoLive(today, 'DIGITAL');
  return s > d ? s : d;
};

export const defaultBrief = (today: ISODate): Brief => ({ start: firstStart(today), days: 30, niches: [], areas: [], litOnly: false, minReach: 0 });

const ORDER: Record<Certainty, number> = { BOOKABLE_NOW: 0, OWNER_CONFIRMS: 1, ENQUIRY_ONLY: 2 };

/** Does the board fit what was asked, leaving the dates aside? */
export function fitsBrief(b: Board, br: Brief): boolean {
  if (br.areas.length > 0 && !br.areas.includes(b.locality)) return false;
  if (br.niches.length > 0 && !br.niches.some((n) => matchesNiche(b, n))) return false;
  if (br.format && b.format !== br.format) return false;
  if (br.litOnly && b.format !== 'DIGITAL' && b.lit === 'NON') return false;
  if (br.minReach > 0 && (dailyReach(b.reach) ?? 0) < br.minReach) return false;
  return true;
}

export interface Plan {
  /** Boards that fit and are free for the whole run, best match first. */
  matches: Board[];
  /** Boards that fit but are taken on these dates, or cannot go live that soon. */
  unavailable: number;
  /** Boards that fit but can only be asked about one at a time, so they cannot join a campaign. */
  enquiryOnly: number;
}

export function planBoards(all: Board[], br: Brief, today: ISODate): Plan {
  let unavailable = 0;
  let enquiryOnly = 0;
  const matches: Board[] = [];
  for (const b of all) {
    if (!fitsBrief(b, br)) continue;
    if (b.certainty === 'ENQUIRY_ONLY') {
      enquiryOnly++;
      continue;
    }
    if (draftProblem(b, { start: br.start, periodDays: br.days, periods: 1, services: {} }, today)) {
      unavailable++;
      continue;
    }
    matches.push(b);
  }
  matches.sort((x, y) => nicheScore(y, br.niches) - nicheScore(x, br.niches) || ORDER[x.certainty] - ORDER[y.certainty] || (dailyReach(y.reach) ?? 0) - (dailyReach(x.reach) ?? 0) || x.id.localeCompare(y.id));
  return { matches, unavailable, enquiryOnly };
}

const draftsFor = (boards: Board[], br: Pick<Brief, 'days'>) => boards.map((b, i) => ({ id: `p${i}`, boardId: b.id, periods: 1, periodDays: br.days, services: {} }));

/** What one board costs for the run, with GST and the platform fee. Always through the one pricing function. */
export const boardTotal = (b: Board, br: Pick<Brief, 'days'>): Money => priceBreakdown(draftsFor([b], br)).total;

/** The rent for the run, before the platform fee and GST. */
export const boardRent = (b: Board, br: Pick<Brief, 'days'>): Money => rentFor(b, br.days);

/** What the chosen boards cost together. */
export const planTotal = (boards: Board[], br: Pick<Brief, 'days'>): Money => (boards.length ? priceBreakdown(draftsFor(boards, br)).total : 0);

/** Walks the list in order and keeps adding boards while the total stays within the budget. */
export function fitToBudget(ordered: Board[], br: Pick<Brief, 'days'>, budget: Money): Board[] {
  const kept: Board[] = [];
  for (const b of ordered) if (planTotal([...kept, b], br) <= budget) kept.push(b);
  return kept;
}

/** A starting name the person can change: the crowd or area they asked for, and when it starts. */
export function suggestedName(br: Brief): string {
  const what = br.niches.length === 1 ? NICHE_LABEL[br.niches[0]] : br.areas.length === 1 ? br.areas[0] : br.niches.length > 1 ? `${NICHE_LABEL[br.niches[0]]} and more` : 'Chennai';
  return `${what} campaign · ${fmtDate(br.start)}`;
}

export const runLabel = (days: number): string => (days % 30 === 0 ? `${days / 30} ${days === 30 ? 'month' : 'months'}` : `${days} days`);
