// Every number here is a placeholder, not a fact. Confirm GST and fees with a CA before any real use.
export const PRODUCT_NAME = 'Adsonly';

export const GST_RATE = 0.18;
export const PLATFORM_FEE_RATE = 0.05; // of rent
export const SLOT_RESERVATION_MINUTES = 10;
export const CONFIRMATION_DEADLINE_HOURS = 24;
export const CONFIRMATION_DEADLINE_DAYS = 1;
export const AUTH_VALIDITY_HOURS = 72; // must be >= deadline + 24
export const LADDER = { reminderAfterH: 2, callAfterH: 6, humanTaskAfterH: 12 };
export const REVIEW_WINDOW_HOURS = 48;
export const START_PROOF_GRACE_H = 24;
export const END_PROOF_GRACE_H = 24;
export const LEAD = { artworkReviewDays: 2, printDays: 5, installDays: 1 };
// Digital boards need no print or install; one day to schedule the playlist.
export const LEAD_DIGITAL = { artworkReviewDays: 2, scheduleDays: 1 };

// Simulation timings (demo clock).
export const ENQUIRY_REPLY_HOURS = 6;
export const ARTWORK_REVIEW_HOURS = 2;
export const EVIDENCE_REVIEW_MINUTES = 30;
export const MESSAGE_DELIVERED_MINUTES = 1;
export const GO_LIVE_HOUR = 9; // IST

export const DEMO_START = '2026-10-26T10:00:00+05:30';
export const MAX_FULL_PINS = 12;
export const SCHEMA_VERSION = 1;

export interface PricingConfig {
  gstRate: number;
  platformFeeRate: number;
}
export const DEFAULT_PRICING: PricingConfig = { gstRate: GST_RATE, platformFeeRate: PLATFORM_FEE_RATE };

// What the advertiser is promised if delivery goes wrong. Placeholder wording until legal and operations confirm it.
export const DELIVERY_REMEDY: { when: string; what: string }[] = [
  { when: 'Installed late', what: 'Your run is extended by the days lost, or those days are refunded.' },
  { when: 'Taken down early', what: 'The days not shown are refunded, or re-run on another board of the same kind, your choice.' },
  { when: 'Not shown, or not as promised', what: 'Raise an issue after the end proof. Only that board’s final half of the rent stays held until it is settled.' },
];
