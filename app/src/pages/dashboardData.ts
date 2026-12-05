import { useState } from 'react';
import { BOARD_BY_ID } from '../data/boards';
import { fmtDate, fmtDateTime, fmtDuration } from '../domain/dates';
import { useActions } from '../api/actions';
import { endDate } from '../domain/engine';
import type { Campaign, Placement, PlacementState } from '../domain/types';
import { useProofs } from '../sim/ownerProofs';
import { useStoreState } from '../sim/store';
import type { Note } from './ownerData';

/** The four groups of a booking: waiting on the advertiser's artwork, waiting on the owner's approval, running, and finished. */
export type Tab = 'artwork' | 'approval' | 'live' | 'completed';
export type View = 'all' | Tab;
export const TAB_LABEL: Record<Tab, string> = { artwork: 'Needs artwork', approval: 'Awaiting approval', live: 'Live', completed: 'Completed' };

/** Where a booked board sits on the dashboard. */
export const TAB_OF: Record<PlacementState, Tab> = {
  DRAFT: 'approval',
  RESERVED: 'approval',
  ENQUIRY_SENT: 'approval',
  QUOTE_RECEIVED: 'approval',
  AWAITING_OWNER: 'approval',
  DECLINED: 'approval',
  CHANGE_PROPOSED: 'approval',
  EXPIRED: 'approval',
  CONFIRMED: 'artwork',
  CREATIVE_PENDING: 'artwork',
  INSTALL_SCHEDULED: 'live',
  AWAITING_START_PROOF: 'live',
  LIVE: 'live',
  AWAITING_END_PROOF: 'live',
  IN_REVIEW: 'live',
  DISPUTED: 'live',
  COMPLETED: 'completed',
  CANCELLED: 'completed',
};

export interface Row {
  c: Campaign;
  p: Placement;
}

/** The states where the advertiser has to do something. */
const NEEDS_YOU: PlacementState[] = ['DECLINED', 'EXPIRED', 'CHANGE_PROPOSED', 'QUOTE_RECEIVED', 'DRAFT', 'RESERVED', 'IN_REVIEW'];
export const needsYou = (r: Row): boolean => NEEDS_YOU.includes(r.p.state) || (r.p.state === 'CREATIVE_PENDING' && !r.p.artwork?.submittedAt);
/** Requests that wait on an owner's yes. */
export const waitingOnOwner = (r: Row): boolean => r.p.state === 'AWAITING_OWNER' || r.p.state === 'ENQUIRY_SENT';

/** One plain line: what is happening to this board and what is next. */
export function nextLine(c: Campaign, p: Placement, now: number): string {
  switch (p.state) {
    case 'DRAFT':
      return 'Not held yet. Review and hold to send it';
    case 'RESERVED':
      return p.reservedUntil ? `Slot kept for you until ${fmtDateTime(p.reservedUntil)}` : 'Slot kept for you for a few minutes';
    case 'ENQUIRY_SENT':
      return 'Waiting for the owner’s quote';
    case 'QUOTE_RECEIVED':
      return 'Quote received. Review and hold';
    case 'AWAITING_OWNER':
      return p.ladder ? `Owner confirms by ${fmtDateTime(p.ladder.deadlineAt)}` : 'Waiting for the owner';
    case 'DECLINED':
    case 'EXPIRED':
      return 'Choose another board or other dates';
    case 'CHANGE_PROPOSED':
      return p.decline?.alternateDates ? `Owner suggests ${fmtDate(p.decline.alternateDates)}` : 'The owner suggested other dates';
    case 'CONFIRMED':
    case 'INSTALL_SCHEDULED':
      return `Goes live ${fmtDate(p.start)}`;
    case 'CREATIVE_PENDING':
      return p.artwork?.submittedAt ? 'Artwork in review' : 'Upload your artwork';
    case 'AWAITING_START_PROOF':
      return 'Waiting for the start proof';
    case 'LIVE':
      return `Runs until ${fmtDate(endDate(p))}`;
    case 'AWAITING_END_PROOF':
      return 'Run ended. Waiting for the end proof';
    case 'IN_REVIEW':
      return p.reviewEndsAt ? `Confirm delivery within ${fmtDuration(p.reviewEndsAt - now)}` : 'Review the delivery report';
    case 'DISPUTED':
      return 'You raised an issue. The final payment is on hold';
    case 'COMPLETED':
      return 'All payments released';
    case 'CANCELLED':
      return c.payment.state === 'AUTH_RELEASED' || c.payment.state === 'NONE' ? 'Withdrawn. Nothing was charged' : 'Withdrawn';
  }
}

/** Where to go to act on a row: the hold page until money is held, then the campaign page. */
export const hrefOf = (c: Campaign, p: Placement): string => ((p.state === 'DRAFT' || p.state === 'RESERVED') && c.payment.state === 'NONE' ? `/checkout/${c.id}` : `/campaigns/${c.id}`);

/** Every booked board, with the campaign it belongs to. */
export function useBookings() {
  const { world } = useStoreState();
  const rows: Row[] = world.order.flatMap((id) => (world.campaigns[id] ? world.campaigns[id].placements.map((p) => ({ c: world.campaigns[id], p })) : []));
  const by = (t: Tab) => rows.filter((r) => TAB_OF[r.p.state] === t);
  const counts: Record<Tab, number> = { artwork: by('artwork').length, approval: by('approval').length, live: by('live').length, completed: by('completed').length };
  return { world, rows, by, counts };
}

/** What the advertiser should know: boards that need them, photos the owners sent, and requests still waiting on an owner. */
export function useAdvertiserNotifications(): Note[] {
  const { world, rows } = useBookings();
  const proofs = Object.values(useProofs());
  const todo: Note[] = rows.filter(needsYou).map((r) => ({ id: r.p.id, kind: 'todo', title: BOARD_BY_ID[r.p.boardId].name, body: nextLine(r.c, r.p, world.now), to: hrefOf(r.c, r.p) }));
  const photos: Note[] = proofs
    .filter((p) => rows.some((r) => r.p.boardId === p.boardId && r.p.state !== 'CANCELLED'))
    .map((p) => {
      const r = rows.find((x) => x.p.boardId === p.boardId)!;
      return { id: p.id, kind: 'proof', title: `${BOARD_BY_ID[p.boardId].name} is set up`, body: 'The owner sent a photo of it.', to: `/campaigns/${r.c.id}` } satisfies Note;
    });
  const waiting: Note[] = rows.filter((r) => waitingOnOwner(r) && !needsYou(r)).map((r) => ({ id: r.p.id, kind: 'review', title: BOARD_BY_ID[r.p.boardId].name, body: nextLine(r.c, r.p, world.now), to: '/dashboard/bookings?tab=approval' }));
  return [...photos, ...todo, ...waiting];
}

/** Withdrawing a request the owner has not accepted: which one is being asked about, and what to tell the person after. */
export function useWithdraw() {
  const actions = useActions();
  const [asking, setAsking] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const withdraw = async (r: Row) => {
    const res = await actions.cancelPlacement(r.c.id, r.p.id);
    setAsking(undefined);
    if (!res.ok) {
      setError(res.error);
      setNotice(undefined);
      return;
    }
    setError(undefined);
    setNotice(`${BOARD_BY_ID[r.p.boardId].name} was withdrawn. ${r.c.payment.state === 'NONE' ? 'Nothing was charged.' : 'Your hold on it is released.'}`);
  };
  return { asking, setAsking, notice, error, withdraw };
}
