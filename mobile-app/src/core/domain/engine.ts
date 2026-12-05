import {
  ARTWORK_REVIEW_HOURS,
  AUTH_VALIDITY_HOURS,
  CONFIRMATION_DEADLINE_HOURS,
  END_PROOF_GRACE_H,
  ENQUIRY_REPLY_HOURS,
  EVIDENCE_REVIEW_MINUTES,
  GO_LIVE_HOUR,
  LADDER,
  MESSAGE_DELIVERED_MINUTES,
  REVIEW_WINDOW_HOURS,
  SLOT_RESERVATION_MINUTES,
  START_PROOF_GRACE_H,
} from '../config/product';
import { ADVERTISER, BOARD_BY_ID } from '../data/boards';
import { addDays, atHour, compareDates, HOUR, MINUTE } from './dates';
import { MAX_DAYS, minDays, priceBreakdown, splitRent, type DraftPlacement } from './pricing';
import type {
  AuditEvent,
  Board,
  Campaign,
  CampaignStatus,
  CheckResult,
  DisputeReason,
  EvidenceFixture,
  EvidenceItem,
  ISODate,
  OwnerReply,
  PayoutRecord,
  Placement,
  PlacementState,
  ServiceSel,
  World,
} from './types';

export class DomainError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------
export const createWorld = (now: number): World => ({ now, seq: 1000, campaigns: {}, order: [], audit: [] });

const nextId = (w: World, prefix: string) => `${prefix}-${++w.seq}`;

const log = (w: World, actor: string, entity: string, action: string, meta?: AuditEvent['meta']) => {
  w.audit.push({ id: `AUD-${w.audit.length + 1}`, at: w.now, actor, entity, action, meta });
};

const setState = (w: World, p: Placement, to: PlacementState, actor = 'system', meta?: AuditEvent['meta']) => {
  const from = p.state;
  p.state = to;
  log(w, actor, p.id, `placement.${to}`, { from, ...meta });
};

export const getPlacement = (w: World, pid: string): { c: Campaign; p: Placement } => {
  for (const c of Object.values(w.campaigns)) {
    const p = c.placements.find((x) => x.id === pid);
    if (p) return { c, p };
  }
  throw new DomainError('NOT_FOUND', `Placement ${pid} not found`);
};
const getCampaign = (w: World, cid: string): Campaign => {
  const c = w.campaigns[cid];
  if (!c) throw new DomainError('NOT_FOUND', `Campaign ${cid} not found`);
  return c;
};

export const goLiveAt = (p: Pick<Placement, 'start'>): number => atHour(p.start, GO_LIVE_HOUR);
export const endDate = (p: Pick<Placement, 'start' | 'periods' | 'periodDays'>): ISODate => addDays(p.start, p.periods * p.periodDays);
export const endAt = (p: Pick<Placement, 'start' | 'periods' | 'periodDays'>): number => atHour(endDate(p), GO_LIVE_HOUR);

export const currentEvidence = (p: Placement, kind: 'START' | 'END'): EvidenceItem | undefined =>
  [...p.evidence].reverse().find((e) => e.kind === kind);

const board = (p: Pick<Placement, 'boardId'>): Board => BOARD_BY_ID[p.boardId];
const toDraft = (p: Placement): DraftPlacement => ({ id: p.id, boardId: p.boardId, periods: p.periods, periodDays: p.periodDays, services: p.services });

/** A withdrawn board is not paid for, unless every board was withdrawn (then the campaign shows what it was). */
export const campaignPrice = (c: Campaign) => {
  const active = c.placements.filter((p) => p.state !== 'CANCELLED');
  return priceBreakdown((active.length ? active : c.placements).map(toDraft));
};

const FAILED: PlacementState[] = ['DECLINED', 'EXPIRED', 'CHANGE_PROPOSED'];
const CLOSED: PlacementState[] = ['DECLINED', 'EXPIRED', 'CHANGE_PROPOSED', 'CANCELLED', 'COMPLETED'];

export function campaignStatus(c: Campaign): CampaignStatus {
  const ps = c.placements;
  if (ps.length === 0 || ps.every((p) => p.state === 'CANCELLED')) return 'CANCELLED';
  if (ps.some((p) => FAILED.includes(p.state)) && c.payment.state !== 'CAPTURED_HELD') return 'NEEDS_ATTENTION';
  if (ps.some((p) => p.state === 'DISPUTED')) return 'DISPUTED';
  const live = ps.filter((p) => p.state !== 'CANCELLED');
  if (live.every((p) => p.state === 'COMPLETED')) return 'COMPLETED';
  const rank = (s: PlacementState): number => {
    if (['DRAFT', 'RESERVED'].includes(s)) return 0;
    if (['ENQUIRY_SENT', 'QUOTE_RECEIVED'].includes(s)) return 1;
    if (s === 'AWAITING_OWNER') return 2;
    if (['CONFIRMED', 'CREATIVE_PENDING', 'INSTALL_SCHEDULED', 'AWAITING_START_PROOF'].includes(s)) return 3;
    if (['LIVE', 'AWAITING_END_PROOF'].includes(s)) return 4;
    if (s === 'IN_REVIEW') return 5;
    return 6; // COMPLETED
  };
  const least = Math.min(...live.map((p) => rank(p.state)));
  return (['DRAFT', 'ENQUIRY', 'AWAITING_OWNER', 'CONFIRMED', 'LIVE', 'IN_REVIEW', 'COMPLETED'] as const)[least];
}

// ---------------------------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------------------------
export type DayStatus = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'PAST';

export function dayStatus(b: Board, day: ISODate, today: ISODate): DayStatus {
  if (compareDates(day, today) < 0) return 'PAST';
  for (const r of b.blockedRanges) {
    if (compareDates(day, r.start) >= 0 && compareDates(day, r.end) < 0) return r.kind === 'BOOKED' ? 'BOOKED' : 'HELD';
  }
  return 'AVAILABLE';
}

/** First blocked day inside [start, start + days), if any. */
export function firstConflict(b: Board, start: ISODate, days: number): { day: ISODate; kind: 'HELD' | 'BOOKED' } | null {
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    const s = dayStatus(b, day, '0000-01-01');
    if (s === 'HELD' || s === 'BOOKED') return { day, kind: s };
  }
  return null;
}

/** Earliest start on or after `from` where the whole period is free. */
export function nextFreeStart(b: Board, from: ISODate, days: number): ISODate {
  let s = from;
  for (let i = 0; i < 400; i++) {
    const c = firstConflict(b, s, days);
    if (!c) return s;
    const blocker = b.blockedRanges.find((r) => compareDates(c.day, r.start) >= 0 && compareDates(c.day, r.end) < 0)!;
    s = blocker.end;
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------------------------
const mkPayout = (recipient: PayoutRecord['recipient'], label: string, amount: number): PayoutRecord => ({ recipient, label, amount, state: 'PENDING' });

/** Recompute payout amounts from the single pricing function; released records keep their state. */
function syncPayouts(c: Campaign) {
  const price = campaignPrice(c);
  for (const p of c.placements) {
    const pp = price.perPlacement[p.id];
    if (!pp) continue; // withdrawn board
    const { first, final } = splitRent(pp.rent);
    if (p.payouts.first.state === 'PENDING') p.payouts.first.amount = first;
    if (p.payouts.final.state === 'PENDING') p.payouts.final.amount = final;
    const wanted: PayoutRecord[] = [];
    for (const l of pp.lines) {
      if (l.kind === 'DESIGN') wanted.push(mkPayout('DESIGNER', 'Design', l.amount));
      if (l.kind === 'PRINTING') wanted.push(mkPayout('PRINTER', 'Printing', l.amount));
      if (l.kind === 'INSTALLATION') wanted.push(mkPayout('INSTALLER', 'Installation', l.amount));
      if (l.kind === 'REMOVAL') wanted.push(mkPayout('INSTALLER', 'Removal', l.amount));
    }
    p.payouts.services = wanted.map((n) => {
      const old = p.payouts.services.find((o) => o.label === n.label);
      return old && old.state !== 'PENDING' ? old : n;
    });
  }
}

const release = (w: World, p: Placement, rec: PayoutRecord, at = w.now) => {
  if (rec.state !== 'PENDING') return;
  rec.state = 'RELEASED';
  rec.releasedAt = at;
  log(w, 'system', p.id, 'payout.released', { label: rec.label, amount: rec.amount });
};
const releaseService = (w: World, p: Placement, label: string) => {
  const rec = p.payouts.services.find((s) => s.label === label);
  if (rec) release(w, p, rec);
};

// ---------------------------------------------------------------------------------------------
// Creating things
// ---------------------------------------------------------------------------------------------
export interface DraftInput {
  boardId: string;
  start: ISODate;
  periods: number;
  periodDays: number;
  services: ServiceSel;
}

function newPlacement(w: World, cid: string, d: DraftInput): Placement {
  return {
    id: nextId(w, 'PL'),
    campaignId: cid,
    boardId: d.boardId,
    start: d.start,
    periods: d.periods,
    periodDays: d.periodDays,
    services: { ...d.services },
    state: 'DRAFT',
    evidence: [],
    payouts: { first: mkPayout('OWNER', 'First half of rent', 0), final: mkPayout('OWNER', 'Final half of rent', 0), services: [] },
  };
}

const validateDraft = (d: DraftInput) => {
  const b = BOARD_BY_ID[d.boardId];
  if (!b) throw new DomainError('NOT_FOUND', 'Unknown board');
  if (!Number.isInteger(d.periodDays) || d.periodDays < minDays(b) || d.periodDays * d.periods > MAX_DAYS) throw new DomainError('BAD_PERIOD', `Choose between ${minDays(b)} and ${MAX_DAYS} days`);
  const conflict = firstConflict(b, d.start, d.periodDays * d.periods);
  if (conflict) throw new DomainError('UNAVAILABLE', `This board is ${conflict.kind === 'HELD' ? 'held' : 'booked'} on ${conflict.day}`);
};

const mutate = <A extends unknown[]>(fn: (w: World, ...a: A) => void) => (world: World, ...a: A): World => {
  const w = structuredClone(world);
  fn(w, ...a);
  tick(w);
  return w;
};

export function createCampaign(world: World, input: { name: string; drafts: DraftInput[]; multi?: boolean }): { world: World; id: string } {
  const w = structuredClone(world);
  input.drafts.forEach(validateDraft);
  const id = nextId(w, 'CMP');
  const c: Campaign = {
    id,
    advertiserId: ADVERTISER.id,
    name: input.name,
    placements: [],
    payment: { campaignId: id, amount: 0, state: 'NONE' },
    createdAt: w.now,
    ...(input.multi ? { multi: true } : {}),
  };
  w.campaigns[id] = c;
  w.order.unshift(id);
  for (const d of input.drafts) c.placements.push(newPlacement(w, id, d));
  syncPayouts(c);
  c.payment.amount = campaignPrice(c).total;
  log(w, 'advertiser', id, 'campaign.created', { boards: input.drafts.length });
  tick(w);
  return { world: w, id };
}

export const CAMPAIGN_NAME_MAX = 60;

/** The advertiser's own name for a campaign. Any campaign can be renamed, at any stage. */
export const renameCampaign = mutate((w, cid: string, name: string) => {
  const next = name.trim().replace(/\s+/g, ' ');
  if (!next) throw new DomainError('BAD_NAME', 'Give the campaign a name');
  if (next.length > CAMPAIGN_NAME_MAX) throw new DomainError('BAD_NAME', `Keep the name to ${CAMPAIGN_NAME_MAX} characters or fewer`);
  getCampaign(w, cid).name = next;
  log(w, 'advertiser', cid, 'campaign.renamed');
});

export function addPlacement(world: World, cid: string, d: DraftInput): { world: World; id: string } {
  const w = structuredClone(world);
  validateDraft(d);
  const c = getCampaign(w, cid);
  if (c.payment.state !== 'NONE') throw new DomainError('LOCKED', 'This campaign has already been authorised');
  const p = newPlacement(w, cid, d);
  c.placements.push(p);
  syncPayouts(c);
  c.payment.amount = campaignPrice(c).total;
  log(w, 'advertiser', p.id, 'placement.added', { board: d.boardId });
  return { world: w, id: p.id };
}

export const updateDraft = mutate((w, pid: string, d: DraftInput) => {
  const { c, p } = getPlacement(w, pid);
  if (!['DRAFT', 'RESERVED'].includes(p.state) || c.payment.state !== 'NONE') throw new DomainError('LOCKED', 'This placement can no longer be edited');
  validateDraft(d);
  Object.assign(p, { boardId: d.boardId, start: d.start, periods: d.periods, periodDays: d.periodDays, services: { ...d.services } });
  p.state = 'DRAFT';
  p.reservedUntil = undefined;
  syncPayouts(c);
  c.payment.amount = campaignPrice(c).total;
  log(w, 'advertiser', p.id, 'placement.edited');
});

export const removeDraftPlacement = mutate((w, pid: string) => {
  const { c, p } = getPlacement(w, pid);
  if (c.payment.state !== 'NONE') throw new DomainError('LOCKED', 'Use drop board once a hold exists');
  c.placements = c.placements.filter((x) => x.id !== p.id);
  if (c.placements.length === 0) {
    delete w.campaigns[c.id];
    w.order = w.order.filter((x) => x !== c.id);
  } else {
    syncPayouts(c);
    c.payment.amount = campaignPrice(c).total;
  }
  log(w, 'advertiser', pid, 'placement.removed');
});

// ---------------------------------------------------------------------------------------------
// Booking: reserve → authorise → owner ladder
// ---------------------------------------------------------------------------------------------
export const reserveSlot = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  const b = board(p);
  if (b.certainty !== 'BOOKABLE_NOW') throw new DomainError('NOT_BOOKABLE', 'Only bookable-now boards can be reserved');
  if (p.state === 'RESERVED') return;
  if (p.state !== 'DRAFT') throw new DomainError('BAD_STATE', 'Cannot reserve from this state');
  validateDraft(p);
  p.reservedUntil = w.now + SLOT_RESERVATION_MINUTES * MINUTE;
  setState(w, p, 'RESERVED', 'advertiser', { until: p.reservedUntil });
});

export const sendEnquiry = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'DRAFT') throw new DomainError('BAD_STATE', 'Cannot send an enquiry from this state');
  p.quoteAt = w.now + ENQUIRY_REPLY_HOURS * HOUR;
  setState(w, p, 'ENQUIRY_SENT', 'advertiser');
});

function startLadder(w: World, p: Placement) {
  p.ladder = {
    id: `LAD-${p.id}`,
    placementId: p.id,
    startedAt: w.now,
    deadlineAt: w.now + CONFIRMATION_DEADLINE_HOURS * HOUR,
    steps: [{ kind: 'WHATSAPP_SENT', at: w.now, state: 'DONE' }],
    delivered: false,
    read: false,
    humanTaskOpen: false,
    stopped: false,
  };
  p.decline = undefined;
  log(w, 'system', p.id, 'ladder.whatsapp_sent');
}

/** Authorise (not charge) the full payable amount. Bookable boards confirm at once; the rest start the owner ladder. */
export const authorise = mutate((w, cid: string, opts?: { fail?: boolean }) => {
  const c = getCampaign(w, cid);
  if (opts?.fail) throw new DomainError('AUTH_FAILED', 'The authorisation did not go through. Your selections are saved.');
  const pending = c.placements.filter((p) => ['DRAFT', 'RESERVED', 'QUOTE_RECEIVED'].includes(p.state));
  if (pending.length === 0) throw new DomainError('BAD_STATE', 'Nothing to authorise');
  for (const p of pending) {
    const b = board(p);
    if (b.certainty === 'BOOKABLE_NOW' && p.state !== 'RESERVED') throw new DomainError('RESERVATION_EXPIRED', 'The 10-minute reservation ended. Reserve the slot again.');
    if (b.certainty === 'ENQUIRY_ONLY' && p.state === 'DRAFT') throw new DomainError('ENQUIRY_ONLY', 'This board is enquiry only. Send an enquiry first.');
  }
  syncPayouts(c);
  c.payment = { campaignId: c.id, amount: campaignPrice(c).total, state: 'AUTHORISED', authorisedAt: w.now, expiresAt: w.now + AUTH_VALIDITY_HOURS * HOUR };
  log(w, 'advertiser', c.id, 'payment.authorised', { amount: c.payment.amount });
  for (const p of pending) {
    if (p.state === 'RESERVED') {
      p.reservedUntil = undefined;
      setState(w, p, 'CONFIRMED', 'system', { auto: true });
    } else {
      setState(w, p, 'AWAITING_OWNER', 'advertiser');
      startLadder(w, p);
    }
  }
});

export const markRead = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  const L = p.ladder;
  if (!L || L.read) return;
  L.delivered = true;
  L.deliveredAt ??= L.startedAt + MESSAGE_DELIVERED_MINUTES * MINUTE;
  L.read = true;
  L.readAt = w.now;
  log(w, 'owner', p.id, 'ladder.read');
});

export const ownerReply = mutate((w, pid: string, reply: OwnerReply, alternateStart?: ISODate) => {
  const { p } = getPlacement(w, pid);
  const L = p.ladder;
  if (p.state === 'EXPIRED') {
    log(w, 'owner', p.id, 'ladder.late_reply_ignored', { reply });
    return;
  }
  if (p.state !== 'AWAITING_OWNER' || !L) throw new DomainError('BAD_STATE', 'This request is no longer waiting for the owner');
  L.read = true;
  L.readAt ??= w.now;
  L.delivered = true;
  L.ownerReply = reply;
  L.repliedAt = w.now;
  if (reply === 'CONFIRM') {
    L.stopped = true;
    setState(w, p, 'CONFIRMED', 'owner');
  } else if (reply === 'CANT_DO') {
    L.stopped = true;
    L.alternateDates = alternateStart;
    p.decline = { kind: 'CANT_DO', alternateDates: alternateStart };
    setState(w, p, alternateStart ? 'CHANGE_PROPOSED' : 'DECLINED', 'owner', alternateStart ? { alternate: alternateStart } : undefined);
  } else {
    // CALL_ME: a person follows up straight away; the ladder keeps running.
    L.humanTaskOpen = true;
    if (!L.steps.some((s) => s.kind === 'HUMAN_TASK')) L.steps.push({ kind: 'HUMAN_TASK', at: w.now, state: 'DONE' });
    log(w, 'owner', p.id, 'ladder.call_me');
  }
});

/** A late "yes" never captures money: it only tells the advertiser the owner can still do it. */
export const offerAgain = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'EXPIRED') throw new DomainError('BAD_STATE', 'Only expired requests can be offered again');
  p.offeredAgain = true;
  log(w, 'owner', p.id, 'placement.offered_again');
});

// ---------------------------------------------------------------------------------------------
// Basket: drop, swap, accept proposed dates, cancel
// ---------------------------------------------------------------------------------------------
function reauthorise(w: World, c: Campaign) {
  syncPayouts(c);
  const total = campaignPrice(c).total;
  if (c.payment.state === 'AUTHORISED') {
    c.payment = { ...c.payment, amount: total, authorisedAt: w.now, expiresAt: w.now + AUTH_VALIDITY_HOURS * HOUR };
    log(w, 'advertiser', c.id, 'payment.reauthorised', { amount: total });
  } else if (c.payment.state === 'AUTH_RELEASED') {
    c.payment = { campaignId: c.id, amount: total, state: 'AUTHORISED', authorisedAt: w.now, expiresAt: w.now + AUTH_VALIDITY_HOURS * HOUR };
    log(w, 'advertiser', c.id, 'payment.authorised', { amount: total });
  } else {
    c.payment.amount = total;
  }
}

export const dropPlacement = mutate((w, cid: string, pid: string) => {
  const c = getCampaign(w, cid);
  const p = c.placements.find((x) => x.id === pid);
  if (!p || !FAILED.includes(p.state)) throw new DomainError('BAD_STATE', 'Only a board that could not be confirmed can be dropped');
  c.placements = c.placements.filter((x) => x.id !== pid);
  log(w, 'advertiser', pid, 'placement.dropped');
  if (c.placements.length === 0) {
    cancelMut(w, c);
    return;
  }
  reauthorise(w, c);
});

export const swapPlacement = mutate((w, cid: string, pid: string, newBoardId: string) => {
  const c = getCampaign(w, cid);
  const old = c.placements.find((x) => x.id === pid);
  const nb = BOARD_BY_ID[newBoardId];
  if (!old || !FAILED.includes(old.state)) throw new DomainError('BAD_STATE', 'Only a board that could not be confirmed can be replaced');
  if (!nb || nb.certainty === 'ENQUIRY_ONLY') throw new DomainError('BAD_BOARD', 'That board cannot be confirmed instantly');
  const periodDays: number = nb.rateCard.some((r) => r.periodDays === old.periodDays) ? old.periodDays : 30;
  const services: ServiceSel = { ...old.services };
  if (nb.format === 'DIGITAL') {
    services.printing = false;
  }
  const fresh = newPlacement(w, cid, { boardId: nb.id, start: old.start, periods: old.periods, periodDays, services });
  validateDraft(fresh);
  c.placements = c.placements.map((x) => (x.id === pid ? fresh : x));
  log(w, 'advertiser', fresh.id, 'placement.swapped_in', { replaces: pid });
  reauthorise(w, c);
  if (nb.certainty === 'BOOKABLE_NOW') {
    setState(w, fresh, 'CONFIRMED', 'system', { auto: true });
  } else {
    setState(w, fresh, 'AWAITING_OWNER', 'advertiser');
    startLadder(w, fresh);
  }
});

export const acceptProposedDates = mutate((w, cid: string, pid: string) => {
  const c = getCampaign(w, cid);
  const p = c.placements.find((x) => x.id === pid);
  if (!p || p.state !== 'CHANGE_PROPOSED' || !p.decline?.alternateDates) throw new DomainError('BAD_STATE', 'No proposed dates to accept');
  p.start = p.decline.alternateDates;
  reauthorise(w, c);
  setState(w, p, 'AWAITING_OWNER', 'advertiser', { start: p.start });
  startLadder(w, p);
});

function cancelMut(w: World, c: Campaign) {
  for (const p of c.placements) {
    if (['LIVE', 'AWAITING_END_PROOF', 'IN_REVIEW', 'DISPUTED', 'COMPLETED', 'CANCELLED'].includes(p.state)) {
      if (p.state !== 'CANCELLED') throw new DomainError('TOO_LATE', 'A campaign cannot be cancelled once a board is live');
      continue;
    }
    setState(w, p, 'CANCELLED', 'advertiser');
    if (p.ladder) p.ladder.stopped = true;
  }
  if (c.payment.state === 'AUTHORISED') {
    c.payment.state = 'AUTH_RELEASED';
    log(w, 'system', c.id, 'payment.auth_released', { reason: 'cancelled' });
  } else if (c.payment.state === 'CAPTURED_HELD') {
    c.payment.state = 'REFUNDED';
    log(w, 'system', c.id, 'payment.refunded', { reason: 'cancelled before live' });
  }
}
/** Requests the owner has not accepted yet. Until then the advertiser can withdraw them with nothing owed. */
export const UNACCEPTED: PlacementState[] = ['DRAFT', 'RESERVED', 'ENQUIRY_SENT', 'QUOTE_RECEIVED', 'AWAITING_OWNER'];

export const cancelPlacement = mutate((w, cid: string, pid: string) => {
  const c = getCampaign(w, cid);
  const p = c.placements.find((x) => x.id === pid);
  if (!p) throw new DomainError('NOT_FOUND', 'That board is not in this campaign');
  if (!UNACCEPTED.includes(p.state)) throw new DomainError('TOO_LATE', 'The owner has already accepted this booking, so it can no longer be withdrawn here');
  const others = c.placements.filter((x) => x.id !== p.id && x.state !== 'CANCELLED');
  if (others.length === 0) {
    cancelMut(w, c);
    return;
  }
  setState(w, p, 'CANCELLED', 'advertiser');
  p.reservedUntil = undefined;
  if (p.ladder) p.ladder.stopped = true;
  reauthorise(w, c);
});
export const cancelCampaign = mutate((w, cid: string) => cancelMut(w, getCampaign(w, cid)));

// ---------------------------------------------------------------------------------------------
// After confirmation: artwork, proof, review, disputes
// ---------------------------------------------------------------------------------------------
export const submitArtwork = mutate((w, pid: string, fileName?: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'CREATIVE_PENDING') throw new DomainError('BAD_STATE', 'Artwork is not expected yet');
  p.artwork = { submittedAt: w.now, ...(fileName ? { fileName } : {}) };
  log(w, 'advertiser', p.id, 'artwork.submitted');
});

/** The board owner looks at the artwork sent for their board: approve it, or say what to change and the advertiser sends it again. */
export const reviewArtwork = mutate((w, pid: string, decision: 'APPROVE' | 'CHANGES', note?: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'CREATIVE_PENDING' || p.artwork?.submittedAt === undefined || p.artwork.approvedAt) throw new DomainError('BAD_STATE', 'There is no artwork waiting for review');
  if (decision === 'APPROVE') {
    p.artwork.approvedAt = w.now;
    setState(w, p, 'INSTALL_SCHEDULED', 'owner');
    releaseService(w, p, 'Design');
    return;
  }
  const changes = (note ?? '').trim();
  if (!changes) throw new DomainError('BAD_NOTE', 'Say what needs to change');
  p.artwork = { changes };
  log(w, 'owner', p.id, 'artwork.changes_asked');
});

const CHECKS: Record<EvidenceFixture, { pass: Record<CheckResult['id'], boolean>; reason?: string }> = {
  GOOD: { pass: { FRAMED: true, LICENCE: true, TIMESTAMP: true, LOCATION: true } },
  BLURRY: { pass: { FRAMED: false, LICENCE: true, TIMESTAMP: true, LOCATION: true }, reason: "The board isn't fully in the frame. Retake with all four edges visible." },
  NO_LICENCE: { pass: { FRAMED: true, LICENCE: false, TIMESTAMP: true, LOCATION: false }, reason: "The licence number isn't legible. Move closer to the plate and retake." },
};
const CHECK_LABELS: Record<CheckResult['id'], string> = {
  FRAMED: 'Full board in frame',
  LICENCE: 'Licence number legible',
  TIMESTAMP: 'Timestamp present',
  LOCATION: 'Location present',
};
export const checksFor = (fixture: EvidenceFixture): CheckResult[] =>
  (Object.keys(CHECK_LABELS) as CheckResult['id'][]).map((id) => ({ id, label: CHECK_LABELS[id], pass: CHECKS[fixture].pass[id] }));

export const submitEvidence = mutate((w, pid: string, kind: 'START' | 'END', fixture: EvidenceFixture) => {
  const { p } = getPlacement(w, pid);
  const expected: PlacementState = kind === 'START' ? 'AWAITING_START_PROOF' : 'AWAITING_END_PROOF';
  if (p.state !== expected) throw new DomainError('BAD_STATE', 'Proof is not expected right now');
  const cur = currentEvidence(p, kind);
  if (cur && ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED'].includes(cur.state)) throw new DomainError('BAD_STATE', 'Proof is already submitted');
  p.evidence.push({
    id: nextId(w, 'EV'),
    placementId: p.id,
    kind,
    state: 'SUBMITTED',
    fixture,
    submittedAt: w.now,
    reviewAt: w.now + MINUTE,
    decideAt: w.now + EVIDENCE_REVIEW_MINUTES * MINUTE,
  });
  log(w, 'owner', p.id, `evidence.${kind.toLowerCase()}_submitted`, { fixture });
});

export const confirmDelivery = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'IN_REVIEW') throw new DomainError('BAD_STATE', 'Delivery can only be confirmed during the review window');
  setState(w, p, 'COMPLETED', 'advertiser', { confirmed: true });
  release(w, p, p.payouts.final);
});

export const raiseDispute = mutate((w, pid: string, reason: DisputeReason, description: string) => {
  const { p } = getPlacement(w, pid);
  if (p.state !== 'IN_REVIEW' || (p.reviewEndsAt !== undefined && w.now >= p.reviewEndsAt)) throw new DomainError('WINDOW_CLOSED', 'The review window for this board has closed');
  p.dispute = { id: nextId(w, 'DSP'), placementId: p.id, reason, description, raisedAt: w.now, state: 'OPEN' };
  setState(w, p, 'DISPUTED', 'advertiser', { reason });
  if (p.payouts.final.state === 'PENDING') p.payouts.final.state = 'HELD_DISPUTE'; // only this board's final half
});

export const ownerRespondDispute = mutate((w, pid: string) => {
  const { p } = getPlacement(w, pid);
  if (!p.dispute || p.dispute.state !== 'OPEN') throw new DomainError('BAD_STATE', 'No open dispute');
  p.dispute.state = 'OWNER_RESPONDED';
  log(w, 'owner', p.id, 'dispute.owner_responded');
});

export const resolveDispute = mutate((w, pid: string, resolution: 'RELEASE_TO_OWNER' | 'PARTIAL_REFUND' | 'REFUND_FINAL_HALF', refundPct: number = 0) => {
  const { p } = getPlacement(w, pid);
  const d = p.dispute;
  if (!d || p.state !== 'DISPUTED' || d.state === 'RESOLVED') throw new DomainError('BAD_STATE', 'No open dispute to resolve');
  const fin = p.payouts.final;
  const full = fin.amount;
  d.state = 'RESOLVED';
  d.resolution = resolution;
  d.refundPct = resolution === 'PARTIAL_REFUND' ? refundPct : resolution === 'REFUND_FINAL_HALF' ? 100 : 0;
  d.refunded = Math.floor((full * d.refundPct) / 100);
  if (resolution === 'REFUND_FINAL_HALF') {
    fin.state = 'REFUNDED';
  } else {
    fin.amount = full - d.refunded;
    fin.state = 'PENDING';
    release(w, p, fin);
  }
  setState(w, p, 'COMPLETED', 'admin', { resolution });
});

// ---------------------------------------------------------------------------------------------
// Time: tick applies everything due at w.now; advanceTo walks event by event.
// ---------------------------------------------------------------------------------------------
function tickPlacement(w: World, c: Campaign, p: Placement): boolean {
  const before = JSON.stringify(p) + JSON.stringify(c.payment);
  const now = w.now;

  switch (p.state) {
    case 'RESERVED':
      if (p.reservedUntil !== undefined && now >= p.reservedUntil) {
        p.reservedUntil = undefined;
        setState(w, p, 'DRAFT', 'system', { reason: 'reservation_expired' });
      }
      break;
    case 'ENQUIRY_SENT':
      if (p.quoteAt !== undefined && now >= p.quoteAt) setState(w, p, 'QUOTE_RECEIVED', 'owner');
      break;
    case 'AWAITING_OWNER':
      tickLadder(w, c, p);
      break;
    case 'CREATIVE_PENDING': {
      const a = p.artwork;
      if (a?.submittedAt !== undefined && !a.approvedAt && now >= a.submittedAt + ARTWORK_REVIEW_HOURS * HOUR) {
        a.approvedAt = a.submittedAt + ARTWORK_REVIEW_HOURS * HOUR;
        setState(w, p, 'INSTALL_SCHEDULED', 'system');
        releaseService(w, p, 'Design');
      }
      break;
    }
    case 'INSTALL_SCHEDULED':
      if (now >= goLiveAt(p)) {
        p.startGraceUntil = goLiveAt(p) + START_PROOF_GRACE_H * HOUR;
        setState(w, p, 'AWAITING_START_PROOF', 'system');
      }
      break;
    case 'AWAITING_START_PROOF':
      tickEvidence(w, p, 'START');
      break;
    case 'LIVE':
      if (now >= endAt(p)) {
        p.endGraceUntil = endAt(p) + END_PROOF_GRACE_H * HOUR;
        setState(w, p, 'AWAITING_END_PROOF', 'system');
      }
      break;
    case 'AWAITING_END_PROOF':
      tickEvidence(w, p, 'END');
      break;
    case 'IN_REVIEW':
      if (p.reviewEndsAt !== undefined && now >= p.reviewEndsAt) {
        setState(w, p, 'COMPLETED', 'system', { window_elapsed: true });
        release(w, p, p.payouts.final, p.reviewEndsAt);
      }
      break;
    default:
  }
  return before !== JSON.stringify(p) + JSON.stringify(c.payment);
}

function tickLadder(w: World, c: Campaign, p: Placement) {
  const L = p.ladder;
  if (!L) return;
  const now = w.now;
  if (!L.delivered && now >= L.startedAt + MESSAGE_DELIVERED_MINUTES * MINUTE) {
    L.delivered = true;
    L.deliveredAt = L.startedAt + MESSAGE_DELIVERED_MINUTES * MINUTE;
  }
  if (L.stopped) return;
  const has = (k: string) => L.steps.some((s) => s.kind === k);
  const at = (h: number) => L.startedAt + h * HOUR;

  if (!has('REMINDER') && now >= at(LADDER.reminderAfterH)) {
    const t = at(LADDER.reminderAfterH);
    const seen = L.read && (L.readAt ?? Infinity) <= t;
    L.steps.push({ kind: 'REMINDER', at: t, state: seen ? 'SKIPPED' : 'DONE' });
    log(w, 'system', p.id, seen ? 'ladder.reminder_skipped' : 'ladder.reminder_sent');
  }
  if (!has('CALL') && now >= at(LADDER.callAfterH)) {
    L.steps.push({ kind: 'CALL', at: at(LADDER.callAfterH), state: 'DONE' });
    log(w, 'system', p.id, 'ladder.call_started');
  }
  if (!has('HUMAN_TASK') && now >= at(LADDER.humanTaskAfterH)) {
    L.steps.push({ kind: 'HUMAN_TASK', at: at(LADDER.humanTaskAfterH), state: 'DONE' });
    L.humanTaskOpen = true;
    log(w, 'system', p.id, 'ladder.human_task');
  }
  if (!has('EXPIRED') && now >= L.deadlineAt) {
    L.steps.push({ kind: 'EXPIRED', at: L.deadlineAt, state: 'DONE' });
    L.stopped = true;
    p.decline = { kind: 'EXPIRED' };
    setState(w, p, 'EXPIRED', 'system', { reason: 'no_reply' });
    if (c.placements.every((q) => CLOSED.includes(q.state)) && c.payment.state === 'AUTHORISED') {
      c.payment.state = 'AUTH_RELEASED';
      log(w, 'system', c.id, 'payment.auth_released', { reason: 'expired' });
    }
  }
}

function tickEvidence(w: World, p: Placement, kind: 'START' | 'END') {
  const now = w.now;
  const ev = currentEvidence(p, kind);
  if (ev && ev.state === 'SUBMITTED' && ev.reviewAt !== undefined && now >= ev.reviewAt) ev.state = 'UNDER_REVIEW';
  if (ev && ['SUBMITTED', 'UNDER_REVIEW'].includes(ev.state) && ev.decideAt !== undefined && now >= ev.decideAt) {
    const fx = ev.fixture ?? 'GOOD';
    ev.checks = checksFor(fx);
    const ok = ev.checks.every((c) => c.pass);
    if (ok) {
      ev.state = 'VERIFIED';
      ev.verifiedAt = ev.decideAt;
      log(w, 'system', p.id, `evidence.${kind.toLowerCase()}_verified`);
      if (kind === 'START') {
        setState(w, p, 'LIVE', 'system');
        release(w, p, p.payouts.first, ev.decideAt);
        releaseService(w, p, 'Printing');
        releaseService(w, p, 'Installation');
      } else {
        p.reviewEndsAt = ev.decideAt + REVIEW_WINDOW_HOURS * HOUR;
        setState(w, p, 'IN_REVIEW', 'system');
        releaseService(w, p, 'Removal');
      }
    } else {
      ev.state = 'REJECTED';
      ev.rejectionReason = CHECKS[fx].reason;
      log(w, 'system', p.id, `evidence.${kind.toLowerCase()}_rejected`);
    }
  }
  // Grace elapsed with nothing usable: flag it, keep the payout pending.
  const grace = kind === 'START' ? p.startGraceUntil : p.endGraceUntil;
  const latest = currentEvidence(p, kind);
  const usable = latest && ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED'].includes(latest.state);
  if (grace !== undefined && now >= grace && !usable && latest?.state !== 'MISSING') {
    p.evidence.push({ id: nextId(w, 'EV'), placementId: p.id, kind, state: 'MISSING' });
    log(w, 'system', p.id, `evidence.${kind.toLowerCase()}_missing`);
  }
}

function tickCampaign(w: World, c: Campaign): boolean {
  const before = JSON.stringify(c);
  for (const p of c.placements) tickPlacement(w, c, p);

  // Authorisation lapses: release the hold, close whatever is still open.
  if (c.payment.state === 'AUTHORISED' && c.payment.expiresAt !== undefined && w.now >= c.payment.expiresAt) {
    c.payment.state = 'AUTH_RELEASED';
    log(w, 'system', c.id, 'payment.auth_released', { reason: 'authorisation_expired' });
    for (const p of c.placements) {
      if (['AWAITING_OWNER', 'CONFIRMED', 'RESERVED'].includes(p.state)) {
        if (p.ladder) p.ladder.stopped = true;
        setState(w, p, p.state === 'CONFIRMED' ? 'CANCELLED' : 'EXPIRED', 'system', { reason: 'authorisation_expired' });
      }
    }
  }

  // D5: capture only when every placement is confirmed.
  if (c.payment.state === 'AUTHORISED') {
    const active = c.placements.filter((p) => p.state !== 'CANCELLED');
    if (active.length > 0 && active.every((p) => p.state === 'CONFIRMED')) {
      c.payment.state = 'CAPTURED_HELD';
      c.payment.capturedAt = w.now;
      log(w, 'system', c.id, 'payment.captured', { amount: c.payment.amount });
      for (const p of active) setState(w, p, 'CREATIVE_PENDING', 'system');
    }
  }

  if (c.payment.state === 'CAPTURED_HELD' && c.placements.length > 0 && c.placements.every((p) => ['COMPLETED', 'CANCELLED'].includes(p.state))) {
    c.payment.state = 'SETTLED';
    log(w, 'system', c.id, 'payment.settled');
  }
  return before !== JSON.stringify(c);
}

export function tick(w: World) {
  for (let i = 0; i < 12; i++) {
    let changed = false;
    for (const c of Object.values(w.campaigns)) changed = tickCampaign(w, c) || changed;
    if (!changed) break;
  }
}

/** The next instant (strictly after now) at which something will happen, if anything. */
export function nextDue(w: World): number | undefined {
  const times: number[] = [];
  const add = (t: number | undefined) => {
    if (t !== undefined && t > w.now) times.push(t);
  };
  for (const c of Object.values(w.campaigns)) {
    if (c.payment.state === 'AUTHORISED') add(c.payment.expiresAt);
    for (const p of c.placements) {
      switch (p.state) {
        case 'RESERVED':
          add(p.reservedUntil);
          break;
        case 'ENQUIRY_SENT':
          add(p.quoteAt);
          break;
        case 'AWAITING_OWNER': {
          const L = p.ladder;
          if (!L) break;
          if (!L.delivered) add(L.startedAt + MESSAGE_DELIVERED_MINUTES * MINUTE);
          if (!L.stopped) {
            add(L.startedAt + LADDER.reminderAfterH * HOUR);
            add(L.startedAt + LADDER.callAfterH * HOUR);
            add(L.startedAt + LADDER.humanTaskAfterH * HOUR);
            add(L.deadlineAt);
          }
          break;
        }
        case 'CREATIVE_PENDING':
          if (p.artwork?.submittedAt !== undefined && !p.artwork.approvedAt) add(p.artwork.submittedAt + ARTWORK_REVIEW_HOURS * HOUR);
          break;
        case 'INSTALL_SCHEDULED':
          add(goLiveAt(p));
          break;
        case 'AWAITING_START_PROOF':
        case 'AWAITING_END_PROOF': {
          const kind = p.state === 'AWAITING_START_PROOF' ? 'START' : 'END';
          add(kind === 'START' ? p.startGraceUntil : p.endGraceUntil);
          const ev = currentEvidence(p, kind);
          if (ev && ev.state === 'SUBMITTED') add(ev.reviewAt);
          if (ev && ['SUBMITTED', 'UNDER_REVIEW'].includes(ev.state)) add(ev.decideAt);
          break;
        }
        case 'LIVE':
          add(endAt(p));
          break;
        case 'IN_REVIEW':
          add(p.reviewEndsAt);
          break;
        default:
      }
    }
  }
  return times.length ? Math.min(...times) : undefined;
}

export function advanceTo(world: World, target: number): World {
  if (target < world.now) throw new DomainError('BAD_TIME', 'The demo clock cannot go backwards');
  const w = structuredClone(world);
  for (let guard = 0; guard < 5000; guard++) {
    const next = nextDue(w);
    if (next === undefined || next > target) break;
    w.now = next;
    tick(w);
  }
  w.now = target;
  tick(w);
  return w;
}

export const advanceBy = (world: World, ms: number): World => advanceTo(world, world.now + ms);

/** Jump to the next event; returns the same world if nothing is scheduled. */
export function advanceToNextEvent(world: World): World {
  const n = nextDue(world);
  return n === undefined ? world : advanceTo(world, n);
}
