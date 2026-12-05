import { useSyncExternalStore } from 'react';

/** The product switches to its phone layout at this width, the same number the stylesheet uses. */
export const MOBILE_QUERY = '(max-width: 720px)';

const subscribe = (fn: () => void) => {
  const m = window.matchMedia(MOBILE_QUERY);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};

export const useIsMobile = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(MOBILE_QUERY).matches, () => false);

/** A light tap under the finger, where the phone offers one. Never the only signal. */
export const haptic = (ms = 8): void => {
  try {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(ms);
  } catch {
    /* no vibration on this device */
  }
};
