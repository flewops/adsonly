import { useSyncExternalStore } from 'react';

const KEY = 'adsonly.shortlist';
export const MAX_COMPARE = 4;

const load = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

let ids = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Set by the live boot: called with the board and whether it is now saved, to keep the server's copy in step. */
let onToggle: ((id: string, saved: boolean) => void) | undefined;
export const setShortlistSync = (fn: typeof onToggle) => {
  onToggle = fn;
};
/** Replaces the list with the account's saved boards. */
export function hydrateShortlist(next: string[]) {
  ids = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* kept in memory only */
  }
  listeners.forEach((l) => l());
}

export function toggleShortlist(id: string) {
  ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  onToggle?.(id, ids.includes(id));
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* kept in memory only */
  }
  listeners.forEach((l) => l());
}

export const clearShortlist = () => {
  ids = [];
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
};

export const useShortlist = (): string[] => useSyncExternalStore(subscribe, () => ids);
