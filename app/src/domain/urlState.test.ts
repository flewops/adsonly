import { describe, expect, it } from 'vitest';
import { BOARD_BY_ID } from '../data/boards';
import { defaultFilters } from './explore';
import { inr } from './money';
import { draftProblem, parseDraft, parseFilters, writeDraft, writeFilters } from './urlState';

const today = '2026-10-26';

describe('url state', () => {
  it('round-trips filters and leaves other keys alone', () => {
    const f = { ...defaultFilters, niches: ['COLLEGES' as const, 'RETAIL' as const], query: 'Adyar', format: 'STATIC' as const, litOnly: true, maxRent: inr(60000), start: '2026-11-10', days: 7 as const };
    const q = writeFilters(new URLSearchParams('print=1'), f);
    expect(q.get('print')).toBe('1');
    expect(parseFilters(q)).toEqual(f);
  });
  it('ignores junk in the query string', () => {
    const f = parseFilters(new URLSearchParams('niche=NOPE&fmt=X&max=-3&start=tomorrow'));
    expect(f).toEqual(defaultFilters);
  });
  it('starts a draft at the first free date on or after the earliest go-live', () => {
    const b = BOARD_BY_ID['DEMO-001'];
    expect(parseDraft(new URLSearchParams(), b, today).start).toBe('2026-11-04');
    expect(parseDraft(new URLSearchParams('start=2026-12-02&days=45'), b, today)).toMatchObject({ start: '2026-12-02', periodDays: 45, periods: 1 });
    expect(parseDraft(new URLSearchParams('start=2026-12-02&n=2'), b, today)).toMatchObject({ periodDays: 60 }); // an older link keeps its length
  });
  it('drops printing a digital board cannot have, keeps installation, and clamps the length', () => {
    const d = parseDraft(new URLSearchParams('print=1&mount=1&days=999'), BOARD_BY_ID['DEMO-003'], today);
    expect(d.services).toMatchObject({ printing: false, mounting: true });
    expect(d.periodDays).toBe(180);
  });
  it('any length from 7 days up is allowed on every board, shorter is raised to 7', () => {
    expect(parseDraft(new URLSearchParams('days=9'), BOARD_BY_ID['DEMO-001'], today).periodDays).toBe(9);
    expect(parseDraft(new URLSearchParams('days=3'), BOARD_BY_ID['DEMO-001'], today).periodDays).toBe(7);
  });
  it('flags too-soon and overlapping starts', () => {
    const b = BOARD_BY_ID['DEMO-001'];
    expect(draftProblem(b, { start: '2026-10-30', periodDays: 30, periods: 1, services: {} }, today)).toEqual({ kind: 'TOO_SOON', earliest: '2026-11-04' });
    expect(draftProblem(b, { start: '2026-12-01', periodDays: 30, periods: 1, services: {} }, today)?.kind).toBe('CONFLICT');
    expect(draftProblem(b, { start: '2026-11-05', periodDays: 30, periods: 1, services: {} }, today)).toBeUndefined();
  });
  it('writes a draft that parses back', () => {
    const b = BOARD_BY_ID['DEMO-001'];
    const d = { start: '2026-11-08', periodDays: 45, periods: 1, services: { printing: true, design: 'DSG-2' } };
    const back = parseDraft(writeDraft(new URLSearchParams(), { ...d, services: { ...d.services, mounting: false, removal: false } }, b), b, today);
    expect(back).toMatchObject({ start: '2026-11-08', periodDays: 45, services: { printing: true, design: 'DSG-2' } });
  });
  it('keeps a searched place in the link, and ignores a broken one', () => {
    const f = { ...defaultFilters, near: { lat: 13.0006, lng: 80.2665, label: 'Besant Nagar' } };
    const back = parseFilters(writeFilters(new URLSearchParams(), f));
    expect(back.near).toEqual({ lat: 13.0006, lng: 80.2665, label: 'Besant Nagar' });
    expect(parseFilters(new URLSearchParams('nlat=abc&nlng=80.2')).near).toBeUndefined();
    expect(parseFilters(new URLSearchParams('nlat=13.0')).near).toBeUndefined();
  });
});
