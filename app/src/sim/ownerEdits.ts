import { useSyncExternalStore } from 'react';
import { BOARD_BY_ID, monthlyRent } from '../data/boards';
import { addDays } from '../domain/dates';
import { inr } from '../domain/money';
import type { Board, Lit } from '../domain/types';

/** What an owner has changed on a board. Kept in this browser until there is a backend, and applied to the board everyone sees. */
export interface Edit {
  name?: string;
  rent30?: number;
  rent7?: number;
  lit?: Lit;
  licence?: string;
  validTo?: string;
  /** Days the owner has taken off the market (maintenance, own use, a regular client). */
  blocked?: string[];
}
const KEY = 'adsonly.owner.edits';
const load = (): Record<string, Edit> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
let edits = load();
const original = new Map<string, Board['blockedRanges']>();

/** Writes the owner's changes onto the board, the same object every page reads. */
function apply(id: string, e: Edit) {
  const b = BOARD_BY_ID[id];
  if (!b) return;
  if (!original.has(id)) original.set(id, b.blockedRanges);
  if (e.name) b.name = e.name;
  if (e.lit) b.lit = e.lit;
  if (e.rent30) b.rateCard = b.rateCard.map((r) => (r.periodDays === 30 ? { ...r, rent: inr(e.rent30!) } : r));
  if (e.rent7) b.rateCard = b.rateCard.map((r) => (r.periodDays === 7 ? { ...r, rent: inr(e.rent7!) } : r));
  if (e.licence || e.validTo) b.licence = { ...b.licence, number: e.licence ?? b.licence.number, validTo: e.validTo ?? b.licence.validTo };
  b.blockedRanges = [...(original.get(id) ?? []), ...(e.blocked ?? []).map((d) => ({ start: d, end: addDays(d, 1), kind: 'HELD' as const }))];
}
for (const [id, e] of Object.entries(edits)) apply(id, e);
void monthlyRent;

const subs = new Set<() => void>();
export const useEdits = (): Record<string, Edit> =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => edits,
  );
function commit() {
  try {
    localStorage.setItem(KEY, JSON.stringify(edits));
  } catch {
    /* kept in memory only */
  }
  subs.forEach((f) => f());
}
export function saveEdit(id: string, e: Edit) {
  edits = { ...edits, [id]: { ...edits[id], ...e } };
  apply(id, edits[id]);
  commit();
}
/** Takes a day off the market, or puts it back. */
export function toggleBlock(id: string, day: string) {
  const cur = edits[id]?.blocked ?? [];
  saveEdit(id, { blocked: cur.includes(day) ? cur.filter((d) => d !== day) : [...cur, day].sort() });
}

/** Takes every free day from start to end (inclusive) off the market, or puts a run of days back. */
export function setBlocked(id: string, days: string[], on: boolean) {
  const cur = new Set(edits[id]?.blocked ?? []);
  for (const d of days) (on ? cur.add(d) : cur.delete(d));
  saveEdit(id, { blocked: [...cur].sort() });
}
