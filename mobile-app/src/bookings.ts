import { useMemo } from 'react';
import { BOARD_BY_ID } from './core/data/boards';
import { fmtDate, fmtDateTime, fmtDuration } from './core/domain/dates';
import { endDate } from './core/domain/engine';
import type { Campaign, Placement, PlacementState } from './core/domain/types';
import { useWorld } from './store';

export type Tab = 'artwork' | 'approval' | 'live' | 'completed';
export const TAB_LABEL: Record<Tab, string> = { artwork: 'Needs artwork', approval: 'Awaiting approval', live: 'Live', completed: 'Completed' };
export const TAB_OF: Record<PlacementState, Tab> = {
  DRAFT: 'approval', RESERVED: 'approval', ENQUIRY_SENT: 'approval', QUOTE_RECEIVED: 'approval', AWAITING_OWNER: 'approval', DECLINED: 'approval', CHANGE_PROPOSED: 'approval', EXPIRED: 'approval',
  CONFIRMED: 'artwork', CREATIVE_PENDING: 'artwork',
  INSTALL_SCHEDULED: 'live', AWAITING_START_PROOF: 'live', LIVE: 'live', AWAITING_END_PROOF: 'live', IN_REVIEW: 'live', DISPUTED: 'live',
  COMPLETED: 'completed', CANCELLED: 'completed',
};

export interface Row {
  c: Campaign;
  p: Placement;
}
const NEEDS_YOU: PlacementState[] = ['DECLINED', 'EXPIRED', 'CHANGE_PROPOSED', 'QUOTE_RECEIVED', 'DRAFT', 'RESERVED', 'IN_REVIEW'];
export const needsYou = (r: Row): boolean => NEEDS_YOU.includes(r.p.state) || (r.p.state === 'CREATIVE_PENDING' && !r.p.artwork?.submittedAt);

export function useBookingRows(): Row[] {
  const world = useWorld();
  return useMemo(() => world.order.flatMap((id) => (world.campaigns[id] ? world.campaigns[id].placements.map((p) => ({ c: world.campaigns[id], p })) : [])), [world]);
}

/** One plain line: what is happening to this board and what is next. */
export function nextLine(c: Campaign, p: Placement, now: number): string {
  switch (p.state) {
    case 'DRAFT': return 'Not held yet. Review and hold to send it';
    case 'RESERVED': return p.reservedUntil ? `Slot kept for you until ${fmtDateTime(p.reservedUntil)}` : 'Slot kept for you for a few minutes';
    case 'ENQUIRY_SENT': return 'Waiting for the owner’s quote';
    case 'QUOTE_RECEIVED': return 'Quote received. Review and hold';
    case 'AWAITING_OWNER': return p.ladder ? `Owner confirms by ${fmtDateTime(p.ladder.deadlineAt)}` : 'Waiting for the owner';
    case 'DECLINED':
    case 'EXPIRED': return 'Choose another board or other dates';
    case 'CHANGE_PROPOSED': return p.decline?.alternateDates ? `Owner suggests ${fmtDate(p.decline.alternateDates)}` : 'The owner suggested other dates';
    case 'CONFIRMED':
    case 'INSTALL_SCHEDULED': return `Goes live ${fmtDate(p.start)}`;
    case 'CREATIVE_PENDING': return p.artwork?.changes ? `Owner asked for changes: ${p.artwork.changes}` : p.artwork?.submittedAt ? 'Artwork in review' : 'Upload your artwork';
    case 'AWAITING_START_PROOF': return 'Waiting for the start proof';
    case 'LIVE': return `Runs until ${fmtDate(endDate(p))}`;
    case 'AWAITING_END_PROOF': return 'Run ended. Waiting for the end proof';
    case 'IN_REVIEW': return p.reviewEndsAt ? `Confirm delivery within ${fmtDuration(p.reviewEndsAt - now)}` : 'Review the delivery report';
    case 'DISPUTED': return 'You raised an issue. The final payment is on hold';
    case 'COMPLETED': return 'All payments released';
    case 'CANCELLED': return c.payment.state === 'AUTH_RELEASED' || c.payment.state === 'NONE' ? 'Withdrawn. Nothing was charged' : 'Withdrawn';
  }
}

/** Where to go for a campaign: the hold page until money is held, then the campaign page. */
export const campaignHref = (c: Campaign): string => (c.placements.length > 0 && c.placements.every((p) => p.state === 'DRAFT' || p.state === 'RESERVED') && c.payment.state === 'NONE' ? `/checkout/${c.id}` : `/campaign/${c.id}`);
export const boardOf = (p: Placement) => BOARD_BY_ID[p.boardId];
