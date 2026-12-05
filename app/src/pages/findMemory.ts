const KEY = 'adsonly.find';
const SCROLL = 'adsonly.find.scroll';

/** Remember the Explore query and list scroll, so "Back to results" returns exactly where you were. */
export const rememberFind = (search: string) => {
  try {
    sessionStorage.setItem(KEY, search);
  } catch {
    /* optional convenience */
  }
};
export const findHref = (): string => {
  try {
    return `/find${sessionStorage.getItem(KEY) ?? ''}`;
  } catch {
    return '/find';
  }
};
export const rememberScroll = (y: number) => {
  try {
    sessionStorage.setItem(SCROLL, String(Math.round(y)));
  } catch {
    /* optional convenience */
  }
};
export const recalledScroll = (): number => {
  try {
    return Number(sessionStorage.getItem(SCROLL)) || 0;
  } catch {
    return 0;
  }
};
