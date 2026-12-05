import { DEMO_START } from '../config/product';
import { HOUR, parseDemoStart } from '../domain/dates';
import {
  advanceBy,
  advanceTo,
  authorise,
  confirmDelivery,
  createCampaign,
  createWorld,
  endAt,
  goLiveAt,
  ownerReply,
  raiseDispute,
  reserveSlot,
  submitArtwork,
  submitEvidence,
  type DraftInput,
} from '../domain/engine';
import type { World } from '../domain/types';

export const T0 = parseDemoStart(DEMO_START);
export const START = '2026-11-05'; // first comfortable go-live after the demo date (earliest is 4 Nov)

const ALL: DraftInput['services'] = { printing: true, mounting: true, removal: true };
const draft = (boardId: string, services: DraftInput['services'] = ALL, start = START, periodDays = 30): DraftInput => ({ boardId, start, periods: 1, periodDays, services });

export interface Scenario {
  world: World;
  /** the campaign the screens should show */
  cid?: string;
  /** a placement in that campaign worth showing */
  pid?: string;
  ui?: { niche?: string; boardId?: string; start?: string; services?: DraftInput['services']; filters?: boolean };
}

export interface ScenarioInfo {
  id: string;
  label: string;
  hint: string;
  screens: string[];
}

const make = (w: World, name: string, drafts: DraftInput[]) => {
  const r = createCampaign(w, { name, drafts });
  return { w: r.world, cid: r.id };
};
const pids = (w: World, cid: string) => w.campaigns[cid].placements.map((p) => p.id);

/** T1 on the owner-confirms hero board: ₹79,532 with every service. */
const hold = () => {
  const m = make(createWorld(T0), 'Diwali window offer', [draft('DEMO-016')]);
  const w = authorise(m.w, m.cid);
  return { w, cid: m.cid, pid: pids(w, m.cid)[0] };
};

const confirmed = () => {
  let { w, cid, pid } = hold();
  w = ownerReply(advanceBy(w, HOUR), pid, 'CONFIRM');
  return { w, cid, pid };
};
const atStartProof = () => {
  let { w, cid, pid } = confirmed();
  w = submitArtwork(w, pid);
  w = advanceBy(w, 3 * HOUR);
  w = advanceTo(w, goLiveAt(w.campaigns[cid].placements[0]) + HOUR);
  return { w, cid, pid };
};
const live = () => {
  let { w, cid, pid } = atStartProof();
  w = advanceBy(submitEvidence(w, pid, 'START', 'GOOD'), HOUR);
  return { w, cid, pid };
};
const inReview = (single = true) => {
  if (single) {
    let { w, cid, pid } = live();
    w = advanceTo(w, endAt(w.campaigns[cid].placements[0]) + HOUR);
    w = advanceBy(submitEvidence(w, pid, 'END', 'GOOD'), HOUR);
    return { w, cid, pid, ids: [pid] };
  }
  const m = make(createWorld(T0), 'City push', [draft('DEMO-016'), draft('DEMO-012', { design: 'DSG-2', mounting: true }), draft('DEMO-018')]);
  let w = authorise(m.w, m.cid);
  const ids = pids(w, m.cid);
  w = advanceBy(w, HOUR);
  for (const id of ids) w = ownerReply(w, id, 'CONFIRM');
  for (const id of ids) w = submitArtwork(w, id);
  w = advanceBy(w, 3 * HOUR);
  w = advanceTo(w, goLiveAt(w.campaigns[m.cid].placements[0]) + HOUR);
  for (const id of ids) w = submitEvidence(w, id, 'START', 'GOOD');
  w = advanceBy(w, HOUR);
  w = advanceTo(w, endAt(w.campaigns[m.cid].placements[0]) + HOUR);
  for (const id of ids) w = submitEvidence(w, id, 'END', 'GOOD');
  w = advanceBy(w, HOUR);
  return { w, cid: m.cid, pid: ids[0], ids };
};

type Builder = () => Scenario;

const BUILDERS: Record<string, Builder> = {
  'find-default': () => ({ world: createWorld(T0) }),
  'find-niche-it': () => ({ world: createWorld(T0), ui: { niche: 'IT_CORRIDOR' } }),
  'book-printing-toggle': () => ({ world: createWorld(T0), ui: { boardId: 'DEMO-016', start: START, services: { printing: true } } }),
  'book-too-soon': () => ({ world: createWorld(T0), ui: { boardId: 'DEMO-016', start: '2026-10-30', services: { printing: true } } }),
  'hold-review': () => {
    const m = make(createWorld(T0), 'Diwali window offer', [draft('DEMO-016')]);
    return { world: m.w, cid: m.cid, pid: pids(m.w, m.cid)[0] };
  },
  'ladder-s0': () => {
    const { w, cid, pid } = hold();
    return { world: w, cid, pid };
  },
  'ladder-s1': () => {
    const { w, cid, pid } = hold();
    return { world: advanceBy(w, 2 * HOUR + 5 * 60_000), cid, pid };
  },
  'ladder-s2': () => {
    const { w, cid, pid } = hold();
    return { world: advanceBy(w, 6 * HOUR + 5 * 60_000), cid, pid };
  },
  'ladder-s3': () => {
    const { w, cid, pid } = hold();
    return { world: advanceBy(w, 12 * HOUR + 5 * 60_000), cid, pid };
  },
  'ladder-expired': () => {
    const { w, cid, pid } = hold();
    return { world: advanceBy(w, 24 * HOUR + 5 * 60_000), cid, pid };
  },
  'basket-one-failed': () => {
    const m = make(createWorld(T0), 'City push', [draft('DEMO-016', {}), draft('DEMO-012', {}), draft('DEMO-018', {})]);
    let w = authorise(m.w, m.cid);
    const ids = pids(w, m.cid);
    w = advanceBy(w, HOUR);
    w = ownerReply(w, ids[0], 'CONFIRM');
    w = ownerReply(w, ids[1], 'CONFIRM');
    w = ownerReply(w, ids[2], 'CANT_DO');
    return { world: w, cid: m.cid, pid: ids[2] };
  },
  'owner-confirms': () => {
    const { w, cid, pid } = confirmed();
    return { world: w, cid, pid };
  },
  'proof-capture': () => {
    const { w, cid, pid } = atStartProof();
    return { world: w, cid, pid };
  },
  'proof-rejected': () => {
    let { w, cid, pid } = atStartProof();
    w = advanceBy(submitEvidence(w, pid, 'START', 'BLURRY'), HOUR);
    return { world: w, cid, pid };
  },
  'proof-verified': () => {
    const { w, cid, pid } = live();
    return { world: w, cid, pid };
  },
  'report-gap': () => {
    const { w, cid, pid } = inReview();
    return { world: w, cid, pid };
  },
  'review-window': () => {
    const { w, cid, pid } = inReview();
    return { world: advanceBy(w, 6 * HOUR), cid, pid };
  },
  'dispute-open': () => {
    const { w, cid, ids } = inReview(false);
    return { world: raiseDispute(advanceBy(w, 4 * HOUR), ids[0], 'NOT_LIVE', 'The screen was dark for the first week of the campaign.'), cid, pid: ids[0] };
  },
  'payout-first': () => {
    const { w, cid, pid } = live();
    return { world: w, cid, pid };
  },
  'payout-final': () => {
    const { w, cid, pid } = inReview();
    return { world: confirmDelivery(advanceBy(w, 20 * HOUR), pid), cid, pid };
  },
};

export const SCENARIOS: ScenarioInfo[] = [
  { id: 'find-default', label: 'Find', hint: 'Map and list across Chennai', screens: ['w01', 'm01'] },
  { id: 'find-niche-it', label: 'Find · IT corridor', hint: 'Niche chip selected', screens: ['w02', 'm02'] },
  { id: 'book-printing-toggle', label: 'Book · printing on', hint: 'Price and timeline respond', screens: ['w04'] },
  { id: 'book-too-soon', label: 'Book · too soon', hint: 'Go-live earlier than possible', screens: ['w04'] },
  { id: 'hold-review', label: 'Review and hold', hint: 'Draft campaign at checkout', screens: ['w05', 'm03'] },
  { id: 'ladder-s0', label: 'Ladder · message sent', hint: 'T+0', screens: ['w06', 'm04', 'm05'] },
  { id: 'ladder-s1', label: 'Ladder · reminder', hint: 'T+2h', screens: ['w06', 'm04'] },
  { id: 'ladder-s2', label: 'Ladder · automated call', hint: 'T+6h', screens: ['w06', 'm04', 'm06'] },
  { id: 'ladder-s3', label: 'Ladder · human follow-up', hint: 'T+12h', screens: ['w06', 'm04'] },
  { id: 'ladder-expired', label: 'Ladder · expired', hint: 'T+24h, hold released', screens: ['w06', 'm04', 'm07'] },
  { id: 'basket-one-failed', label: 'Basket · one board failed', hint: 'Alternatives side by side', screens: ['w07'] },
  { id: 'owner-confirms', label: 'Owner confirms', hint: 'Status flips, money held', screens: ['w06', 'm04', 'm07'] },
  { id: 'proof-capture', label: 'Proof · capture', hint: 'Go-live, start proof due', screens: ['m08'] },
  { id: 'proof-rejected', label: 'Proof · rejected', hint: 'Reason and retake', screens: ['m09', 'w08'] },
  { id: 'proof-verified', label: 'Proof · verified', hint: 'First half released', screens: ['m09', 'w08', 'w10'] },
  { id: 'report-gap', label: 'Delivery report', hint: 'Start and end proof, labelled gap', screens: ['w08', 'm11'] },
  { id: 'review-window', label: 'Review window', hint: 'Confirm or raise an issue', screens: ['w09', 'm11'] },
  { id: 'dispute-open', label: 'Dispute open', hint: 'One board holds, others proceed', screens: ['w09', 'w10'] },
  { id: 'payout-first', label: 'Payout · first half', hint: 'Owner clock', screens: ['m10', 'w10'] },
  { id: 'payout-final', label: 'Payout · final half', hint: 'Money journey complete', screens: ['m10', 'w10'] },
];

export const buildScenario = (id: string): Scenario => {
  const b = BUILDERS[id];
  if (!b) throw new Error(`Unknown scenario ${id}`);
  return b();
};

/**
 * What a first visit sees: a finished campaign and one that is live, so "My campaigns" and the
 * reports have something real to show. Fictional boards, fictional dates — all demo data.
 */
export function seedWorld(): World {
  let w = createWorld(parseDemoStart('2026-08-01T10:00:00+05:30'));

  // 1) A bookable-now board that has run its course.
  const a = createCampaign(w, { name: 'Onam sale', drafts: [draft('DEMO-013', { printing: true, mounting: true }, '2026-08-20')] });
  w = reserveSlot(a.world, a.world.campaigns[a.id].placements[0].id);
  w = authorise(w, a.id);
  const pa = w.campaigns[a.id].placements[0];
  w = submitArtwork(w, pa.id);
  w = advanceTo(w, goLiveAt(pa) + HOUR);
  w = advanceBy(submitEvidence(w, pa.id, 'START', 'GOOD'), HOUR);
  w = advanceTo(w, endAt(pa) + HOUR);
  w = advanceBy(submitEvidence(w, pa.id, 'END', 'GOOD'), HOUR);
  w = advanceBy(w, 49 * HOUR);

  // 2) An owner-confirms board that is live now.
  w = advanceTo(w, parseDemoStart('2026-09-24T10:00:00+05:30'));
  const b = createCampaign(w, { name: 'Neighbourhood launch', drafts: [draft('DEMO-006', { design: 'DSG-1', printing: true, mounting: true }, '2026-10-08')] });
  w = authorise(b.world, b.id);
  const pb = w.campaigns[b.id].placements[0];
  w = ownerReply(advanceBy(w, 3 * HOUR), pb.id, 'CONFIRM');
  w = submitArtwork(w, pb.id);
  w = advanceTo(w, goLiveAt(pb) + HOUR);
  w = advanceBy(submitEvidence(w, pb.id, 'START', 'GOOD'), HOUR);

  return advanceTo(w, T0);
}
