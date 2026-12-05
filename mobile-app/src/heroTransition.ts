/**
 * The photo of the card you pressed, remembered for the board page, so the page's photo can grow out of exactly that rectangle
 * (as in the booking video) instead of the page just appearing.
 */
export interface HeroFrom {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}
let pending: HeroFrom | undefined;
export const setHeroFrom = (f: HeroFrom): void => {
  pending = f;
};
/** Read once: a later visit to the same board by another way (a link, back) does not replay it. */
export const takeHeroFrom = (id: string): HeroFrom | undefined => {
  const f = pending?.id === id ? pending : undefined;
  pending = undefined;
  return f;
};
