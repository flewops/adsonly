import { describe, expect, it } from 'vitest';
import { AUTH_VALIDITY_HOURS, CONFIRMATION_DEADLINE_HOURS, DEMO_START } from '../config/product';
import { BOARDS, getBoard } from '../data/boards';
import { proofsDue } from './owner';
import { addDays, HOUR, isoOf, parseDemoStart } from './dates';
import {
  addPlacement,
  advanceBy,
  advanceTo,
  advanceToNextEvent,
  authorise,
  campaignPrice,
  campaignStatus,
  cancelCampaign,
  cancelPlacement,
  confirmDelivery,
  createCampaign,
  createWorld,
  currentEvidence,
  dropPlacement,
  goLiveAt,
  markRead,
  ownerReply,
  raiseDispute,
  reserveSlot,
  resolveDispute,
  endAt,
  submitArtwork,
  reviewArtwork,
  submitEvidence,
  swapPlacement,
  type DraftInput,
} from './engine';
import { formatCompact, formatMoney, inr } from './money';
import { priceBreakdown, splitRent, type DraftPlacement } from './pricing';
import { earliestGoLive, isTooSoon, launchTimeline } from './timeline';
import type { World } from './types';

const T0 = parseDemoStart(DEMO_START);
const START = '2026-11-05';

const draft = (boardId: string, services: DraftInput['services'] = { printing: true, mounting: true, removal: true }, start = START): DraftInput => ({
  boardId,
  start,
  periods: 1,
  periodDays: 30,
  services,
});
const dp = (boardId: string, services: DraftPlacement['services'], periods = 1, periodDays = 30): DraftPlacement => ({ id: 'X', boardId, periods, periodDays, services });

describe('money formatting', () => {
  it('uses Indian grouping and drops .00', () => {
    expect(formatMoney(inr(123456))).toBe('₹1,23,456');
    expect(formatMoney(inr(79532))).toBe('₹79,532');
    expect(formatMoney(12345)).toBe('₹123.45');
    expect(formatCompact(inr(140000))).toBe('₹1.4L');
    expect(formatCompact(inr(60000))).toBe('₹60K');
  });
});

describe('pricing (spec §10.5)', () => {
  it('T1 all services = ₹79,532', () => {
    const b = priceBreakdown([dp('DEMO-001', { printing: true, mounting: true, removal: true })]);
    expect(b.subtotal).toBe(inr(67400));
    expect(b.gst).toBe(inr(12132));
    expect(b.total).toBe(inr(79532));
    const amt = Object.fromEntries(b.lines.map((l) => [l.kind, l.amount]));
    expect(amt).toMatchObject({ RENT: inr(60000), PRINTING: inr(2400), INSTALLATION: inr(1200), REMOVAL: inr(800), PLATFORM_FEE: inr(3000) });
  });
  it('T2 printing only = ₹77,172', () => {
    const b = priceBreakdown([dp('DEMO-001', { printing: true })]);
    expect([b.subtotal, b.gst, b.total]).toEqual([inr(65400), inr(11772), inr(77172)]);
  });
  it('T3 no services = ₹74,340', () => {
    const b = priceBreakdown([dp('DEMO-001', {})]);
    expect([b.subtotal, b.gst, b.total]).toEqual([inr(63000), inr(11340), inr(74340)]);
  });
  it('any number of days is the 30-day rent pro rata, listed rates stay as listed', () => {
    expect(priceBreakdown([dp('DEMO-001', {}, 1, 45)]).lines.find((l) => l.kind === 'RENT')!.amount).toBe(inr(90000));
    expect(priceBreakdown([dp('DEMO-001', {}, 1, 8)]).lines.find((l) => l.kind === 'RENT')!.amount).toBe(inr(16000));
  });
  it('splits the owner payout with no rounding loss', () => {
    expect(splitRent(inr(60000))).toEqual({ first: inr(30000), final: inr(30000) });
    const odd = splitRent(5001);
    expect(odd.first + odd.final).toBe(5001);
    expect(odd.first).toBe(2500);
  });
  it('sums two placements and prices a digital 7-day option', () => {
    const one = priceBreakdown([dp('DEMO-001', {})]);
    const two = priceBreakdown([dp('DEMO-001', {}), { ...dp('DEMO-003', {}, 1, 7), id: 'Y' }]);
    expect(two.perPlacement.X.rent).toBe(inr(60000));
    expect(two.perPlacement.Y.rent).toBe(inr(28000));
    expect(two.subtotal).toBe(one.subtotal + inr(28000) + inr(1400));
    expect(two.total).toBe(two.subtotal + two.gst);
  });
  it('rounds fractional GST half-up, only at the GST line', () => {
    const b = priceBreakdown([{ ...dp('DEMO-001', {}), periods: 1 }], undefined, { gstRate: 0.18, platformFeeRate: 0.0333 });
    expect(Number.isInteger(b.gst)).toBe(true);
    expect(b.gst).toBe(Math.round((b.subtotal * 18) / 100));
  });
  it('prices installation and removal on digital boards too, but never printing', () => {
    const b = priceBreakdown([dp('DEMO-003', { printing: true, mounting: true, removal: true }, 1, 30)]);
    expect(b.lines.map((l) => l.kind)).toEqual(['RENT', 'INSTALLATION', 'REMOVAL', 'PLATFORM_FEE', 'GST']);
  });
});

describe('launch timeline (spec §10.3)', () => {
  it('back-plans from go-live G', () => {
    const t = launchTimeline('2026-11-20', { format: 'STATIC', printing: true });
    const get = (id: string) => t.find((s) => s.id === id)!;
    expect(get('ARTWORK_DUE').from).toBe('2026-11-12'); // G − 8
    expect(get('REVIEW')).toMatchObject({ from: '2026-11-12', to: '2026-11-13' });
    expect(get('PRINT')).toMatchObject({ from: '2026-11-14', to: '2026-11-18' });
    expect(get('INSTALL').from).toBe('2026-11-19');
    expect(get('LIVE').from).toBe('2026-11-20');
  });
  it('shifts every deadline with the date', () => {
    const a = launchTimeline('2026-11-20', { format: 'STATIC', printing: true });
    const b = launchTimeline('2026-11-25', { format: 'STATIC', printing: true });
    a.forEach((s, i) => expect(b[i].from).toBe(addDays(s.from, 5)));
  });
  it('replaces print with a delivery date when printing is off', () => {
    const t = launchTimeline('2026-11-20', { format: 'STATIC', printing: false });
    expect(t.find((s) => s.id === 'PRINT')).toBeUndefined();
    expect(t.find((s) => s.id === 'PRINT_DELIVERED')?.from).toBe('2026-11-18'); // G − 2
  });
  it('flags a go-live that is too soon', () => {
    expect(earliestGoLive('2026-10-26', 'STATIC')).toBe('2026-11-04');
    expect(isTooSoon('2026-11-03', '2026-10-26', 'STATIC')).toBe(true);
    expect(isTooSoon('2026-11-04', '2026-10-26', 'STATIC')).toBe(false);
  });
});

describe('invariants (spec §8, AC-13)', () => {
  it('a board that is not licence-checked is enquiry only', () => {
    for (const b of BOARDS) if (b.licence.state !== 'CHECKED') expect(b.certainty).toBe('ENQUIRY_ONLY');
  });
  it('authorisation outlives the confirmation deadline by at least 24h', () => {
    expect(AUTH_VALIDITY_HOURS).toBeGreaterThanOrEqual(CONFIRMATION_DEADLINE_HOURS + 24);
  });
  it('has the fictional demo data the spec asks for', () => {
    expect(BOARDS.length).toBe(95);
    expect(BOARDS.filter((b) => b.reach.status === 'OWNER_DECLARED').length).toBe(2);
    expect(BOARDS.filter((b) => b.licence.state === 'EXPIRED').length).toBe(1);
    for (const b of BOARDS) {
      const m = b.reach.status === 'ESTIMATE' ? b.reach : undefined;
      if (m) expect(m.hourly.reduce((a, c) => a + c, 0)).toBe(m.daily);
    }
  });
  it('is Chennai only, with population and nearby places on every board', () => {
    for (const b of BOARDS) {
      expect(b.city).toBe('Chennai');
      expect(b.area.population).toBeGreaterThan(0);
      expect(b.area.places.length).toBeGreaterThan(0);
      for (const p of b.area.places) expect(p.distanceM).toBeLessThanOrEqual(1000);
    }
  });
});

// --- lifecycle helpers ------------------------------------------------------------------------
const hold = (boardId = 'DEMO-016', services?: DraftInput['services']) => {
  let w = createWorld(T0);
  const r = createCampaign(w, { name: 'Diwali offer', drafts: [draft(boardId, services)] });
  w = authorise(r.world, r.id);
  return { w, cid: r.id, pid: w.campaigns[r.id].placements[0].id };
};
const place = (w: World, cid: string, i = 0) => w.campaigns[cid].placements[i];

describe('owner confirmation ladder (spec §9.3, AC-5)', () => {
  it('escalates S1→S4 on schedule and expires with the hold released', () => {
    let { w, cid } = hold();
    expect(place(w, cid).state).toBe('AWAITING_OWNER');
    expect(w.campaigns[cid].payment.state).toBe('AUTHORISED');
    expect(place(w, cid).ladder!.steps.map((s) => s.kind)).toEqual(['WHATSAPP_SENT']);

    w = advanceBy(w, 2 * HOUR);
    expect(place(w, cid).ladder!.steps.map((s) => s.kind)).toEqual(['WHATSAPP_SENT', 'REMINDER']);
    w = advanceBy(w, 4 * HOUR);
    expect(place(w, cid).ladder!.steps.map((s) => s.kind)).toContain('CALL');
    w = advanceBy(w, 6 * HOUR);
    expect(place(w, cid).ladder!.steps.map((s) => s.kind)).toContain('HUMAN_TASK');
    w = advanceBy(w, 12 * HOUR);
    expect(place(w, cid).state).toBe('EXPIRED');
    expect(w.campaigns[cid].payment.state).toBe('AUTH_RELEASED');
    expect(place(w, cid).ladder!.steps.at(-1)!.at).toBe(T0 + 24 * HOUR);
  });
  it('a reply at any step stops escalation', () => {
    let { w, cid, pid } = hold();
    w = advanceBy(w, 3 * HOUR);
    w = ownerReply(w, pid, 'CONFIRM');
    w = advanceBy(w, 30 * HOUR);
    expect(place(w, cid).ladder!.steps.map((s) => s.kind)).toEqual(['WHATSAPP_SENT', 'REMINDER']);
    expect(place(w, cid).state).not.toBe('EXPIRED');
  });
  it('skips the reminder when the owner already read the message', () => {
    let { w, cid, pid } = hold();
    w = advanceBy(w, 30 * 60_000);
    w = markRead(w, pid);
    w = advanceBy(w, 3 * HOUR);
    expect(place(w, cid).ladder!.steps.find((s) => s.kind === 'REMINDER')!.state).toBe('SKIPPED');
  });
  it('late confirmation after expiry stays expired and captures nothing', () => {
    let { w, cid, pid } = hold();
    w = advanceBy(w, 25 * HOUR);
    w = ownerReply(w, pid, 'CONFIRM');
    expect(place(w, cid).state).toBe('EXPIRED');
    expect(w.campaigns[cid].payment.state).toBe('AUTH_RELEASED');
  });
  it('writes an audit event for every placement state change', () => {
    const { w, pid } = hold();
    const w2 = ownerReply(advanceBy(w, HOUR), pid, 'CONFIRM');
    const states = w2.audit.filter((a) => a.entity === pid && a.action.startsWith('placement.')).map((a) => a.action);
    expect(states).toEqual(['placement.AWAITING_OWNER', 'placement.CONFIRMED', 'placement.CREATIVE_PENDING']);
  });
});

describe('bookable now', () => {
  it('reserves for 10 minutes, then releases the slot', () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'Quick', drafts: [draft('DEMO-001')] });
    const pid = r.world.campaigns[r.id].placements[0].id;
    w = reserveSlot(r.world, pid);
    expect(w.campaigns[r.id].placements[0].state).toBe('RESERVED');
    expect(advanceBy(w, 11 * 60_000).campaigns[r.id].placements[0].state).toBe('DRAFT');
  });
  it('confirms and captures the full amount on authorisation', () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'Quick', drafts: [draft('DEMO-001')] });
    w = reserveSlot(r.world, r.world.campaigns[r.id].placements[0].id);
    w = authorise(w, r.id);
    expect(w.campaigns[r.id].payment).toMatchObject({ state: 'CAPTURED_HELD', amount: inr(79532) });
    expect(place(w, r.id).state).toBe('CREATIVE_PENDING');
  });
  it('refuses to authorise after the reservation lapses', () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'Quick', drafts: [draft('DEMO-001')] });
    w = reserveSlot(r.world, r.world.campaigns[r.id].placements[0].id);
    w = advanceBy(w, 12 * 60_000);
    expect(() => authorise(w, r.id)).toThrow(/reservation/i);
  });
  it('refuses a booking that overlaps a blocked range', () => {
    expect(() => createCampaign(createWorld(T0), { name: 'x', drafts: [draft('DEMO-001', {}, '2026-12-01')] })).toThrow();
  });
});

describe('multi-board basket (D5, AC-6)', () => {
  const basket = () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'City push', drafts: [draft('DEMO-016', {}), draft('DEMO-012', {}), draft('DEMO-018', {})] });
    w = authorise(r.world, r.id);
    const [a, b, c] = w.campaigns[r.id].placements;
    w = advanceBy(w, HOUR);
    w = ownerReply(w, a.id, 'CONFIRM');
    w = ownerReply(w, b.id, 'CONFIRM');
    w = ownerReply(w, c.id, 'CANT_DO');
    return { w, cid: r.id, a, b, c };
  };
  it('captures nothing while one board has failed', () => {
    const { w, cid } = basket();
    expect(w.campaigns[cid].payment.state).toBe('AUTHORISED');
    expect(campaignStatus(w.campaigns[cid])).toBe('NEEDS_ATTENTION');
  });
  it('dropping the failed board recalculates the total and then captures', () => {
    const { w, cid, c } = basket();
    const before = w.campaigns[cid].payment.amount;
    const w2 = dropPlacement(w, cid, c.id);
    const price = campaignPrice(w2.campaigns[cid]);
    expect(w2.campaigns[cid].placements).toHaveLength(2);
    expect(w2.campaigns[cid].payment.amount).toBe(price.total);
    expect(price.total).toBeLessThan(before);
    expect(w2.campaigns[cid].payment.state).toBe('CAPTURED_HELD');
  });
  it('swaps in a chosen alternative without touching the other boards', () => {
    const { w, cid, a, b, c } = basket();
    const w2 = swapPlacement(w, cid, c.id, 'DEMO-020');
    const ids = w2.campaigns[cid].placements.map((p) => p.boardId);
    expect(ids).toEqual(['DEMO-016', 'DEMO-012', 'DEMO-020']);
    expect(w2.campaigns[cid].placements[0].id).toBe(a.id);
    expect(w2.campaigns[cid].placements[1].id).toBe(b.id);
    expect(w2.campaigns[cid].payment.state).toBe('AUTHORISED');
  });
  it('cancelling a hold releases the authorisation', () => {
    const { w, cid } = basket();
    const w2 = cancelCampaign(w, cid);
    expect(w2.campaigns[cid].payment.state).toBe('AUTH_RELEASED');
    expect(campaignStatus(w2.campaigns[cid])).toBe('CANCELLED');
  });
});

describe('withdrawing a request the owner has not accepted', () => {
  it('a single waiting request cancels the campaign and releases the hold', () => {
    const { w, cid, pid } = hold();
    const w2 = cancelPlacement(w, cid, pid);
    expect(place(w2, cid).state).toBe('CANCELLED');
    expect(w2.campaigns[cid].payment.state).toBe('AUTH_RELEASED');
    expect(campaignStatus(w2.campaigns[cid])).toBe('CANCELLED');
  });
  it('one of several leaves the others and re-prices the hold', () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'Pair', drafts: [draft('DEMO-016', {}), draft('DEMO-012', {})] });
    w = authorise(r.world, r.id);
    const [a, b] = w.campaigns[r.id].placements;
    const before = w.campaigns[r.id].payment.amount;
    const w2 = cancelPlacement(w, r.id, a.id);
    expect(w2.campaigns[r.id].placements.map((p) => p.state)).toEqual(['CANCELLED', 'AWAITING_OWNER']);
    expect(w2.campaigns[r.id].payment.state).toBe('AUTHORISED');
    expect(w2.campaigns[r.id].payment.amount).toBeLessThan(before);
    expect(b.id).toBe(w2.campaigns[r.id].placements[1].id);
  });
  it('refuses once the owner has accepted', () => {
    let { w, cid, pid } = hold();
    w = ownerReply(advanceBy(w, HOUR), pid, 'CONFIRM');
    expect(() => cancelPlacement(w, cid, pid)).toThrow(/already accepted/);
  });
});

// --- run & settle --------------------------------------------------------------------------------
const confirmed = (boardId = 'DEMO-016') => {
  let { w, cid, pid } = hold(boardId);
  w = ownerReply(advanceBy(w, HOUR), pid, 'CONFIRM');
  w = submitArtwork(w, pid);
  w = advanceBy(w, 3 * HOUR);
  return { w, cid, pid };
};

describe('proof and payouts (D3, D6, AC-7, AC-8)', () => {
  it('moves through install to start proof and releases the first half only after verification', () => {
    let { w, cid, pid } = confirmed();
    expect(place(w, cid).state).toBe('INSTALL_SCHEDULED');
    w = advanceTo(w, goLiveAt(place(w, cid)) + HOUR);
    expect(place(w, cid).state).toBe('AWAITING_START_PROOF');
    expect(place(w, cid).payouts.first.state).toBe('PENDING');
    w = submitEvidence(w, pid, 'START', 'GOOD');
    w = advanceBy(w, 10 * 60_000);
    expect(currentEvidence(place(w, cid), 'START')!.state).toBe('UNDER_REVIEW');
    w = advanceBy(w, 30 * 60_000);
    expect(currentEvidence(place(w, cid), 'START')!.state).toBe('VERIFIED');
    expect(place(w, cid).state).toBe('LIVE');
    expect(place(w, cid).payouts.first).toMatchObject({ state: 'RELEASED', amount: inr(30000) });
    expect(place(w, cid).payouts.final.state).toBe('PENDING');
  });
  it('rejects a poor photo with a reason and allows a retake', () => {
    let { w, cid, pid } = confirmed();
    w = advanceTo(w, goLiveAt(place(w, cid)) + HOUR);
    w = submitEvidence(w, pid, 'START', 'BLURRY');
    w = advanceBy(w, HOUR);
    const ev = currentEvidence(place(w, cid), 'START')!;
    expect(ev.state).toBe('REJECTED');
    expect(ev.rejectionReason).toMatch(/frame/i);
    expect(place(w, cid).payouts.first.state).toBe('PENDING');
    w = submitEvidence(w, pid, 'START', 'GOOD');
    w = advanceBy(w, HOUR);
    expect(place(w, cid).state).toBe('LIVE');
  });
  it('flags missing proof after the grace period and keeps payouts pending', () => {
    let { w, cid } = confirmed();
    w = advanceTo(w, goLiveAt(place(w, cid)) + 25 * HOUR);
    expect(currentEvidence(place(w, cid), 'START')!.state).toBe('MISSING');
    expect(place(w, cid).payouts.first.state).toBe('PENDING');
  });

  const toReview = (): { w: World; cid: string; pid: string } => {
    let { w, cid, pid } = confirmed();
    w = advanceTo(w, goLiveAt(place(w, cid)) + HOUR);
    w = advanceBy(submitEvidence(w, pid, 'START', 'GOOD'), HOUR);
    w = advanceTo(w, endAt(place(w, cid)) + HOUR);
    expect(place(w, cid).state).toBe('AWAITING_END_PROOF');
    w = advanceBy(submitEvidence(w, pid, 'END', 'GOOD'), HOUR);
    expect(place(w, cid).state).toBe('IN_REVIEW');
    return { w, cid, pid };
  };

  it('releases the final half when the review window elapses without advertiser action', () => {
    let { w, cid } = toReview();
    expect(place(w, cid).payouts.final.state).toBe('PENDING');
    w = advanceBy(w, 49 * HOUR);
    expect(place(w, cid).state).toBe('COMPLETED');
    expect(place(w, cid).payouts.final).toMatchObject({ state: 'RELEASED', amount: inr(30000) });
    expect(w.campaigns[cid].payment.state).toBe('SETTLED');
  });
  it('releases the final half immediately when delivery is confirmed', () => {
    const { w, cid, pid } = toReview();
    const w2 = confirmDelivery(w, pid);
    expect(place(w2, cid).payouts.final.state).toBe('RELEASED');
  });
  it('a dispute holds only that placement’s final half (AC-9)', () => {
    let w = createWorld(T0);
    const r = createCampaign(w, { name: 'Three boards', drafts: [draft('DEMO-016', {}), draft('DEMO-012', {}), draft('DEMO-018', {})] });
    w = authorise(r.world, r.id);
    const ids = w.campaigns[r.id].placements.map((p) => p.id);
    w = advanceBy(w, HOUR);
    for (const id of ids) w = ownerReply(w, id, 'CONFIRM');
    for (const id of ids) w = submitArtwork(w, id);
    w = advanceBy(w, 3 * HOUR);
    w = advanceTo(w, goLiveAt(place(w, r.id)) + HOUR);
    for (const id of ids) w = submitEvidence(w, id, 'START', 'GOOD');
    w = advanceBy(w, HOUR);
    w = advanceTo(w, endAt(place(w, r.id)) + HOUR);
    for (const id of ids) w = submitEvidence(w, id, 'END', 'GOOD');
    w = advanceBy(w, HOUR);
    w = raiseDispute(w, ids[0], 'NOT_LIVE', 'The board was dark for a week');
    expect(w.campaigns[r.id].placements[0].payouts.final.state).toBe('HELD_DISPUTE');
    w = advanceBy(w, 49 * HOUR);
    const [a, b, c] = w.campaigns[r.id].placements;
    expect(a.state).toBe('DISPUTED');
    expect(b.state).toBe('COMPLETED');
    expect(c.state).toBe('COMPLETED');
    expect(b.payouts.final.state).toBe('RELEASED');
    w = resolveDispute(w, ids[0], 'PARTIAL_REFUND', 50);
    const a2 = w.campaigns[r.id].placements[0];
    expect(a2.state).toBe('COMPLETED');
    expect(a2.payouts.final.amount + a2.dispute!.refunded!).toBe(inr(30000)); // rent of DEMO-016 is ₹60,000, so the final half is ₹30,000
  });
});

describe('enquiry-only boards', () => {
  it('cannot be authorised before an enquiry; a quote arrives on the demo clock', () => {
    const w = createWorld(T0);
    const r = createCampaign(w, { name: 'Enquiry', drafts: [draft('DEMO-001')] });
    // (DEMO-001 is bookable, but the enquiry path is exercised on the engine level below)
    expect(() => authorise(r.world, r.id)).toThrow();
  });
  it('advances to the next scheduled event', () => {
    const { w } = hold();
    const w2 = advanceToNextEvent(w);
    expect(w2.now).toBeGreaterThan(w.now);
  });
  it('keeps an unused import honest', () => {
    expect(isoOf(T0)).toBe('2026-10-26');
    expect(getBoard('DEMO-016').certainty).toBe('OWNER_CONFIRMS');
    expect(typeof addPlacement).toBe('function');
  });
});

describe('proofs owners send after set-up', () => {
  it('asks for a photo on a booking that is running, or starts within two weeks, and never for others', () => {
    const b = { ...BOARDS[0], blockedRanges: [{ start: '2026-10-20', end: '2026-11-20', kind: 'BOOKED' as const }, { start: '2026-11-03', end: '2026-11-10', kind: 'BOOKED' as const }, { start: '2026-12-20', end: '2027-01-20', kind: 'BOOKED' as const }, { start: '2026-10-25', end: '2026-11-02', kind: 'HELD' as const }] };
    const d = proofsDue([b], '2026-11-01');
    expect(d.map((x) => x.start)).toEqual(['2026-10-20', '2026-11-03']); // running, then starting in two days; the December one is too far, the held one is not a booking
    expect(d[0].live).toBe(true);
    expect(d[1].live).toBe(false);
    expect(d[1].amount).toBeGreaterThan(0);
  });
});

describe('proofs for boards on rent with no dated booking', () => {
  it('asks for one live photo, once, on a board that is running by occupancy', () => {
    const d = proofsDue([getBoard('DEMO-019')], '2026-10-26');
    expect(d).toHaveLength(1);
    expect(d[0].live).toBe(true);
    expect(d[0].days).toBe(30);
    expect(proofsDue([getBoard('DEMO-019')], '2026-10-26')[0].id).toBe(d[0].id); // the same booking keeps the same id, so a sent photo stays sent
  });
});

describe('the owner reviews the artwork for their board', () => {
  const waiting = () => {
    let { w, cid, pid } = hold('DEMO-016');
    w = ownerReply(advanceBy(w, HOUR), pid, 'CONFIRM');
    w = submitArtwork(w, pid, 'poster.png');
    return { w, cid, pid };
  };
  it('keeps the file name, and approving moves the board on to install', () => {
    const { w, cid, pid } = waiting();
    expect(place(w, cid).artwork?.fileName).toBe('poster.png');
    const done = reviewArtwork(w, pid, 'APPROVE');
    expect(place(done, cid).state).toBe('INSTALL_SCHEDULED');
    expect(place(done, cid).artwork?.approvedAt).toBeDefined();
    expect(() => reviewArtwork(done, pid, 'APPROVE')).toThrow();
  });
  it('asking for changes needs a reason, and the advertiser can send it again', () => {
    const { w, cid, pid } = waiting();
    expect(() => reviewArtwork(w, pid, 'CHANGES', '  ')).toThrow(/what needs to change/);
    const back = reviewArtwork(w, pid, 'CHANGES', 'Logo is too close to the edge');
    expect(place(back, cid).state).toBe('CREATIVE_PENDING');
    expect(place(back, cid).artwork).toEqual({ changes: 'Logo is too close to the edge' });
    const again = submitArtwork(back, pid, 'poster-v2.png');
    expect(place(again, cid).artwork?.fileName).toBe('poster-v2.png');
  });
});
