import { useSyncExternalStore } from 'react';
import type { Format, Lit } from '../domain/types';

/** A board the owner has sent in. Kept in this browser until there is a backend; it waits for review before going live. */
export interface Submitted {
  id: string;
  name: string;
  format: Format;
  lit: Lit;
  w: number;
  h: number;
  locality: string;
  facing: string;
  rent30: number;
  rent7?: number;
  licence: string;
  validTo: string;
  submittedAt: number;
}

const KEY = 'adsonly.owner.submitted';
const load = (): Submitted[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
let list = load();
const subs = new Set<() => void>();
export const useSubmitted = (): Submitted[] =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => list,
  );
export function submitBoard(s: Submitted) {
  list = [...list, s];
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* kept in memory only */
  }
  subs.forEach((f) => f());
}
