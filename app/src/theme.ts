import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'adsonly.theme';

const read = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function setTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* a remembered theme is a convenience only */
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute('media');
    m.setAttribute('content', t === 'dark' ? '#0e0f10' : '#f4f5f4');
  });
  listeners.forEach((l) => l());
}

export const useTheme = (): [Theme, () => void] => {
  const t = useSyncExternalStore(subscribe, read);
  return [t, () => setTheme(t === 'dark' ? 'light' : 'dark')];
};
