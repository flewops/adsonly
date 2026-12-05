import { BOARDS } from '../data/boards';
import type { Board } from './types';

/**
 * The completeness gate: what a listing must carry before it can go live. Returns what is missing,
 * in plain words; an empty list means it can be published. A reach figure may say "no reliable data",
 * but the field must be stated.
 */
export function listingGaps(b: Board): string[] {
  const gaps: string[] = [];
  if (!(b.sizeFt.w > 0 && b.sizeFt.h > 0)) gaps.push('size');
  if (!b.photos.length || !b.photos[0].takenOn) gaps.push('a dated photo');
  if (!b.rateCard.some((r) => r.periodDays === 30 && r.rent > 0)) gaps.push('a 30-day rate');
  if (!b.included.length) gaps.push('what the rent includes');
  if (!b.licence.number) gaps.push('the licence number');
  if (!b.licence.validTo) gaps.push('the licence validity');
  if (!b.certaintyConfirmedAt) gaps.push('when availability was last checked');
  return gaps;
}

/** The boards people can find and book: only listings that pass the gate. */
export const LIVE_BOARDS: Board[] = BOARDS.filter((b) => listingGaps(b).length === 0);

/** Recomputes the list after the boards were replaced. */
export const refreshLiveBoards = () => LIVE_BOARDS.splice(0, LIVE_BOARDS.length, ...BOARDS.filter((b) => listingGaps(b).length === 0));
