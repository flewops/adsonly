import { describe, expect, it } from 'vitest';
import { createCampaign, createWorld, renameCampaign } from './engine';
import { LIVE_BOARDS } from './listing';
import { priceBreakdown, withSingleFee } from './pricing';
import { boardTotal, defaultBrief, fitToBudget, fitsBrief, planBoards, planTotal } from './plan';

const today = '2026-10-26';

describe('campaign plan', () => {
  const brief = defaultBrief(today);
  it('only offers boards that fit the brief and are free for the run', () => {
    const area = LIVE_BOARDS[0].locality;
    const { matches } = planBoards(LIVE_BOARDS, { ...brief, areas: [area], format: 'STATIC' }, today);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((b) => b.locality === area && b.format === 'STATIC' && b.certainty !== 'ENQUIRY_ONLY')).toBe(true);
    expect(matches.every((b) => fitsBrief(b, { ...brief, areas: [area] }))).toBe(true);
  });
  it('never fits more boards than the budget allows', () => {
    const { matches } = planBoards(LIVE_BOARDS, brief, today);
    const budget = planTotal(matches.slice(0, 3), brief);
    const kept = fitToBudget(matches, brief, budget);
    expect(kept.length).toBeGreaterThan(0);
    expect(planTotal(kept, brief)).toBeLessThanOrEqual(budget);
    expect(boardTotal(matches[0], brief)).toBeGreaterThan(0);
  });
  it('renames a campaign without touching the words in it', () => {
    const w0 = createWorld(Date.parse('2026-10-26T10:00:00+05:30'));
    const { world, id } = createCampaign(w0, { name: 'First', multi: true, drafts: [{ boardId: planBoards(LIVE_BOARDS, brief, today).matches[0].id, start: brief.start, periods: 1, periodDays: 30, services: {} }] });
    expect(world.campaigns[id].multi).toBe(true);
    expect(renameCampaign(world, id, '  Exam   season push  ').campaigns[id].name).toBe('Exam season push');
    expect(() => renameCampaign(world, id, '   ')).toThrow();
    expect(() => renameCampaign(world, id, 'x'.repeat(61))).toThrow();
  });
  it('shows the platform fee once for many boards, with the total unchanged', () => {
    const boards = planBoards(LIVE_BOARDS, brief, today).matches.slice(0, 3);
    const price = priceBreakdown(boards.map((b, i) => ({ id: 'p' + i, boardId: b.id, periods: 1, periodDays: 30, services: {} })));
    const lines = withSingleFee(price.lines);
    const fees = lines.filter((l) => l.kind === 'PLATFORM_FEE');
    expect(fees).toHaveLength(1);
    expect(fees[0].amount).toBe(price.lines.filter((l) => l.kind === 'PLATFORM_FEE').reduce((a, l) => a + l.amount, 0));
    expect(lines.reduce((a, l) => a + l.amount, 0)).toBe(price.total);
    expect(lines[lines.length - 1].kind).toBe('GST');
  });
});
