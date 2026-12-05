import { describe, expect, it } from 'vitest';
import { BOARDS, BOARD_BY_ID } from '../data/boards';
import { NEAR_KM, defaultFilters, fmtHours, footfall, kmBetween, matchesFilters, peakWindow, placeCounts, rank } from './explore';
import { inr } from './money';

describe('explore', () => {
  it('re-ranks by crowd without dropping boards', () => {
    const all = rank(BOARDS, defaultFilters);
    const it = rank(BOARDS, { ...defaultFilters, niches: ['IT_CORRIDOR'] });
    expect(it).toHaveLength(all.length);
    expect(it[0].context).toContain('IT_CORRIDOR');
  });
  it('filters by budget, format and dates', () => {
    expect(BOARDS.filter((b) => matchesFilters(b, { ...defaultFilters, maxRent: inr(50000) })).every((b) => b.rateCard.find((r) => r.periodDays === 30)!.rent <= inr(50000))).toBe(true);
    expect(BOARDS.filter((b) => matchesFilters(b, { ...defaultFilters, format: 'DIGITAL' })).every((b) => b.format === 'DIGITAL')).toBe(true);
    // DEMO-001 is booked from 14 Dec
    expect(matchesFilters(BOARD_BY_ID['DEMO-001'], { ...defaultFilters, start: '2026-12-20' })).toBe(false);
    expect(matchesFilters(BOARD_BY_ID['DEMO-001'], { ...defaultFilters, start: '2026-11-05' })).toBe(true);
  });
  it('shows estimates as a band and keeps the missing-data state', () => {
    const f = footfall({ status: 'ESTIMATE', daily: 41000, onFootShare: 0.5, hourly: [], weekdayAvg: 0, weekendAvg: 0, source: 's', asOf: '2026-09-30' });
    expect(f).toMatchObject({ kind: 'ESTIMATE', lo: 37000, hi: 45000 });
    expect(footfall({ status: 'NO_RELIABLE_DATA' }).kind).toBe('NONE');
  });
  it('keeps weekday and weekend averages consistent with the daily figure', () => {
    for (const b of BOARDS) {
      if (b.reach.status !== 'ESTIMATE') continue;
      const week = (5 * b.reach.weekdayAvg + 2 * b.reach.weekendAvg) / 7;
      expect(Math.abs(week - b.reach.daily) / b.reach.daily).toBeLessThan(0.01);
    }
  });
  it('finds and words the peak window', () => {
    const hourly = Array.from({ length: 24 }, (_, h) => (h >= 17 && h < 20 ? 10 : 1));
    expect(peakWindow(hourly)).toEqual({ from: 17, to: 20 });
    expect(fmtHours({ from: 17, to: 20 })).toBe('5 to 8 pm');
    expect(fmtHours({ from: 10, to: 13 })).toBe('10 am to 1 pm');
  });
  it('counts nearby places by category', () => {
    const c = placeCounts([
      { category: 'MALL', name: 'a', distanceM: 100 },
      { category: 'MALL', name: 'b', distanceM: 900 },
      { category: 'PARK', name: 'c', distanceM: 1200 },
    ]);
    expect(c).toEqual([{ category: 'MALL', count: 2 }]);
  });
  it('shows only boards near a searched place, nearest first', () => {
    const near = { lat: BOARDS[0].lat, lng: BOARDS[0].lng, label: 'Test place' };
    const out = rank(BOARDS, { ...defaultFilters, near });
    expect(out.length).toBeGreaterThan(0);
    expect(out.length).toBeLessThan(BOARDS.length);
    expect(out.every((b) => kmBetween(b, near) <= NEAR_KM)).toBe(true);
    const d = out.map((b) => kmBetween(b, near));
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(out[0].id).toBe(BOARDS[0].id);
  });
});
