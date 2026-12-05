import { describe, expect, it } from 'vitest';
import { campaignStatus } from '../domain/engine';
import { formatMoney } from '../domain/money';
import { campaignPrice } from '../domain/engine';
import { buildScenario, SCENARIOS, seedWorld, T0 } from './scenarios';

describe('scenarios', () => {
  it('every listed scenario builds', () => {
    for (const s of SCENARIOS) expect(() => buildScenario(s.id), s.id).not.toThrow();
  });
  it('T1 shows ₹79,532 in the hold scenarios', () => {
    for (const id of ['hold-review', 'ladder-s0', 'owner-confirms', 'proof-verified', 'payout-final']) {
      const sc = buildScenario(id);
      expect(formatMoney(campaignPrice(sc.world.campaigns[sc.cid!]).total), id).toBe('₹79,532');
    }
  });
  it('lands in the intended states', () => {
    const st = (id: string) => {
      const s = buildScenario(id);
      return campaignStatus(s.world.campaigns[s.cid!]);
    };
    expect(st('ladder-s2')).toBe('AWAITING_OWNER');
    expect(st('ladder-expired')).toBe('NEEDS_ATTENTION');
    expect(st('basket-one-failed')).toBe('NEEDS_ATTENTION');
    expect(st('owner-confirms')).toBe('CONFIRMED');
    expect(st('proof-verified')).toBe('LIVE');
    expect(st('review-window')).toBe('IN_REVIEW');
    expect(st('payout-final')).toBe('COMPLETED');
    expect(st('dispute-open')).toBe('DISPUTED');
  });
  it('seeds a finished and a live campaign at the demo date', () => {
    const w = seedWorld();
    expect(w.now).toBe(T0);
    expect(w.order).toHaveLength(2);
    expect(w.order.map((id) => campaignStatus(w.campaigns[id])).sort()).toEqual(['COMPLETED', 'LIVE']);
  });
});
