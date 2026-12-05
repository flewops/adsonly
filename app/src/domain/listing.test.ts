import { describe, expect, it } from 'vitest';
import { BOARDS } from '../data/boards';
import { listingGaps, LIVE_BOARDS } from './listing';

describe('listing gate', () => {
  it('lists only complete boards, and every held-back board has a named gap', () => {
    expect(LIVE_BOARDS.length).toBeGreaterThan(0);
    expect(LIVE_BOARDS.every((b) => listingGaps(b).length === 0)).toBe(true);
    for (const b of BOARDS.filter((x) => !LIVE_BOARDS.includes(x))) expect(listingGaps(b).length).toBeGreaterThan(0);
  });
  it('names what is missing', () => {
    const b = { ...LIVE_BOARDS[0], licence: { state: 'UNCHECKED' as const }, included: [] };
    expect(listingGaps(b)).toEqual(['what the rent includes', 'the licence number', 'the licence validity']);
  });
});
