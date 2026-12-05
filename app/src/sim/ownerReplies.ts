import { useSyncExternalStore } from 'react';

/** The owner's answers to requests, kept in this browser. The reply rate comes from these, never from a made-up figure. */
export interface Reply {
  id: string;
  answer: 'yes' | 'no';
  withinHours: boolean;
}
const KEY = 'adsonly.owner.replies';
const load = (): Record<string, Reply> => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
let replies = load();
const subs = new Set<() => void>();
export const useReplies = (): Record<string, Reply> =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => replies,
  );
export function reply(id: string, answer: 'yes' | 'no', hoursLeft: number) {
  replies = { ...replies, [id]: { id, answer, withinHours: hoursLeft > 0 } };
  try {
    localStorage.setItem(KEY, JSON.stringify(replies));
  } catch {
    /* kept in memory only */
  }
  subs.forEach((f) => f());
}
