import type { IconName } from './ui';
import { currentEvidence, endDate, goLiveAt, campaignStatus } from './core/domain/engine';
import { fmtDate, fmtDateDow, fmtDateTime, fmtDuration, fmtRange, isoOf } from './core/domain/dates';
import type { Board, Campaign, DisputeReason, EvidenceState, Placement, PlacementState } from './core/domain/types';

export type Tone = 'neutral' | 'ink' | 'money' | 'warn' | 'danger' | 'info';

export const PLACEMENT_LABEL: Record<PlacementState, { label: string; tone: Tone; icon: IconName }> = {
  DRAFT: { label: 'Draft', tone: 'neutral', icon: 'list' },
  RESERVED: { label: 'Slot reserved', tone: 'neutral', icon: 'clock' },
  ENQUIRY_SENT: { label: 'Enquiry sent', tone: 'neutral', icon: 'message' },
  QUOTE_RECEIVED: { label: 'Quote received', tone: 'info', icon: 'message' },
  AWAITING_OWNER: { label: 'Waiting for owner', tone: 'neutral', icon: 'clock' },
  DECLINED: { label: "Owner can't do these dates", tone: 'warn', icon: 'alert' },
  CHANGE_PROPOSED: { label: 'New dates proposed', tone: 'warn', icon: 'calendar' },
  EXPIRED: { label: 'Request expired', tone: 'warn', icon: 'alert' },
  CONFIRMED: { label: 'Confirmed', tone: 'money', icon: 'check' },
  CREATIVE_PENDING: { label: 'Artwork due', tone: 'neutral', icon: 'image' },
  INSTALL_SCHEDULED: { label: 'Install scheduled', tone: 'neutral', icon: 'calendar' },
  AWAITING_START_PROOF: { label: 'Start proof due', tone: 'neutral', icon: 'camera' },
  LIVE: { label: 'Live', tone: 'ink', icon: 'eye' },
  AWAITING_END_PROOF: { label: 'End proof due', tone: 'neutral', icon: 'camera' },
  IN_REVIEW: { label: 'In review', tone: 'info', icon: 'clock' },
  DISPUTED: { label: 'Issue raised', tone: 'danger', icon: 'flag' },
  COMPLETED: { label: 'Completed', tone: 'money', icon: 'check' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral', icon: 'x' },
};

export const EVIDENCE_LABEL: Record<EvidenceState, { label: string; tone: Tone; icon: IconName }> = {
  NOT_SUBMITTED: { label: 'Not submitted', tone: 'neutral', icon: 'camera' },
  SUBMITTED: { label: 'Submitted', tone: 'neutral', icon: 'upload' },
  UNDER_REVIEW: { label: 'Under review', tone: 'info', icon: 'clock' },
  VERIFIED: { label: 'Verified', tone: 'ink', icon: 'check' },
  REJECTED: { label: 'Rejected', tone: 'danger', icon: 'x' },
  MISSING: { label: 'Missing', tone: 'warn', icon: 'alert' },
};

export const DISPUTE_REASONS: Record<DisputeReason, string> = {
  NOT_LIVE: 'The board was not live',
  LATE_INSTALL: 'Installed late',
  REMOVED_EARLY: 'Removed early',
  WRONG_LOCATION: 'Wrong location',
  WRONG_CREATIVE: 'Wrong creative',
  SHARED_FACE: 'Shared with another advertiser',
  OTHER: 'Something else',
};

export function campaignLabel(c: Campaign): { label: string; tone: Tone; icon: IconName } {
  const s = campaignStatus(c);
  switch (s) {
    case 'DRAFT':
      return { label: 'Draft', tone: 'neutral', icon: 'list' };
    case 'ENQUIRY':
      return PLACEMENT_LABEL[c.placements[0].state];
    case 'AWAITING_OWNER':
      return { label: 'Waiting for owner', tone: 'neutral', icon: 'clock' };
    case 'NEEDS_ATTENTION': {
      const all = c.placements.every((p) => ['EXPIRED', 'DECLINED', 'CHANGE_PROPOSED', 'CANCELLED'].includes(p.state));
      return all && c.placements.every((p) => p.state === 'EXPIRED')
        ? { label: 'Request expired', tone: 'warn', icon: 'alert' }
        : { label: 'Needs attention', tone: 'warn', icon: 'alert' };
    }
    case 'CONFIRMED':
      return { label: 'Confirmed', tone: 'money', icon: 'check' };
    case 'LIVE':
      return { label: 'Live', tone: 'ink', icon: 'eye' };
    case 'IN_REVIEW':
      return { label: 'In review', tone: 'info', icon: 'clock' };
    case 'DISPUTED':
      return { label: 'Issue raised', tone: 'danger', icon: 'flag' };
    case 'COMPLETED':
      return { label: 'Completed', tone: 'money', icon: 'check' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'neutral', icon: 'x' };
  }
}

/** One plain line saying what happens next. */
export function nextAction(c: Campaign, now: number): string {
  const s = campaignStatus(c);
  const p = c.placements.find((x) => !['COMPLETED', 'CANCELLED'].includes(x.state)) ?? c.placements[0];
  const many = c.placements.length > 1;
  switch (s) {
    case 'DRAFT':
      return 'Review and hold to continue';
    case 'ENQUIRY':
      return p.state === 'QUOTE_RECEIVED' ? 'Quote received. Review and hold' : 'Waiting for the owner’s quote';
    case 'AWAITING_OWNER': {
      const waiting = c.placements.filter((x) => x.state === 'AWAITING_OWNER');
      const by = Math.min(...waiting.map((x) => x.ladder?.deadlineAt ?? Infinity));
      return `Owner confirms by ${fmtDateTime(by)}`;
    }
    case 'NEEDS_ATTENTION':
      return many ? 'One board needs a decision' : 'Choose another board';
    case 'CONFIRMED':
      if (p.state === 'CREATIVE_PENDING') return p.artwork?.submittedAt ? 'Artwork in review' : 'Upload your artwork';
      if (p.state === 'INSTALL_SCHEDULED') return `Goes live ${fmtDateDow(p.start)}`;
      if (p.state === 'AWAITING_START_PROOF') return 'Waiting for the start proof';
      return 'Confirmed, money held';
    case 'LIVE':
      return `Runs until ${fmtDate(endDate(p))}`;
    case 'IN_REVIEW':
      return p.reviewEndsAt ? `Confirm delivery within ${fmtDuration(p.reviewEndsAt - now)}` : 'Review the delivery report';
    case 'DISPUTED':
      return 'One board’s final payment is on hold';
    case 'COMPLETED':
      return 'All payments released';
    case 'CANCELLED':
      return 'Hold released';
  }
}

export const placementDates = (p: Pick<Placement, 'start' | 'periods' | 'periodDays'>): string => fmtRange(p.start, endDate(p));

/** Whole days between a photo and today. */
export const photoAgeDays = (takenOn: string, now: number): number => {
  const [y, m, d] = takenOn.split('-').map(Number);
  const [y2, m2, d2] = isoOf(now).split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y, m - 1, d)) / 86_400_000);
};
export const OLD_PHOTO_DAYS = 90;

export const boardTitle = (b: Board): string => `${b.locality}, ${b.city}`;
export const sizeText = (b: Board): string => `${b.sizeFt.w} × ${b.sizeFt.h} ft`;
export const litText = (b: Board): string => (b.format === 'DIGITAL' ? 'Self-lit' : b.lit === 'FRONT' ? 'Front-lit' : b.lit === 'BACK' ? 'Back-lit' : 'Not lit');
export const goLiveText = (p: Placement): string => fmtDateTime(goLiveAt(p));

export { currentEvidence };
