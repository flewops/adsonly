import { describe, expect, it } from 'vitest';
import { BOARDS } from '../data/boards';
import { demographics } from './demographics';

describe('demographics estimate', () => {
  it('always adds up to 100 and repeats for the same board', () => {
    for (const b of BOARDS) {
      const d = demographics(b);
      for (const set of [d.age, d.income, d.education]) expect(set.reduce((a, s) => a + s.pct, 0)).toBe(100);
      expect(demographics(b)).toEqual(d);
    }
  });
});
