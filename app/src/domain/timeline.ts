import { CONFIRMATION_DEADLINE_DAYS, LEAD, LEAD_DIGITAL } from '../config/product';
import { addDays, diffDays } from './dates';
import type { Format, ISODate } from './types';

export interface TimelineStep {
  id: 'ARTWORK_DUE' | 'REVIEW' | 'PRINT' | 'PRINT_DELIVERED' | 'INSTALL' | 'SCHEDULE' | 'LIVE';
  label: string;
  from: ISODate;
  to: ISODate; // inclusive
}

/** Days between "artwork due" and "live". Static: 2 review + 5 print + 1 install = 8. */
export const leadDays = (format: Format): number =>
  format === 'DIGITAL' ? LEAD_DIGITAL.artworkReviewDays + LEAD_DIGITAL.scheduleDays : LEAD.artworkReviewDays + LEAD.printDays + LEAD.installDays;

export const earliestGoLive = (today: ISODate, format: Format): ISODate => addDays(today, CONFIRMATION_DEADLINE_DAYS + leadDays(format));
export const isTooSoon = (goLive: ISODate, today: ISODate, format: Format): boolean => diffDays(goLive, earliestGoLive(today, format)) < 0;

/** Back-plans every deadline from the go-live date G. */
export function launchTimeline(goLive: ISODate, opts: { format: Format; printing: boolean }): TimelineStep[] {
  const G = goLive;
  if (opts.format === 'DIGITAL') {
    const due = addDays(G, -leadDays('DIGITAL'));
    return [
      { id: 'ARTWORK_DUE', label: 'Artwork due', from: due, to: due },
      { id: 'REVIEW', label: 'Artwork review', from: due, to: addDays(due, LEAD_DIGITAL.artworkReviewDays - 1) },
      { id: 'SCHEDULE', label: 'Scheduled on screen', from: addDays(G, -1), to: addDays(G, -1) },
      { id: 'LIVE', label: 'Live', from: G, to: G },
    ];
  }
  const due = addDays(G, -(LEAD.artworkReviewDays + LEAD.printDays + LEAD.installDays));
  const reviewEnd = addDays(due, LEAD.artworkReviewDays - 1);
  const printStart = addDays(reviewEnd, 1);
  const printEnd = addDays(printStart, LEAD.printDays - 1);
  const printStep: TimelineStep = opts.printing
    ? { id: 'PRINT', label: 'Printing', from: printStart, to: printEnd }
    : { id: 'PRINT_DELIVERED', label: 'Your printed material reaches the owner', from: printEnd, to: printEnd };
  return [
    { id: 'ARTWORK_DUE', label: 'Artwork due', from: due, to: due },
    { id: 'REVIEW', label: 'Artwork review', from: due, to: reviewEnd },
    printStep,
    { id: 'INSTALL', label: 'Installation', from: addDays(G, -1), to: addDays(G, -1) },
    { id: 'LIVE', label: 'Live', from: G, to: G },
  ];
}

export const artworkDue = (goLive: ISODate, format: Format): ISODate => addDays(goLive, -leadDays(format));
