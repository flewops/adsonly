export type Money = number; // integer paise

export type Format = 'STATIC' | 'DIGITAL';
export type Lit = 'FRONT' | 'BACK' | 'NON';
export type Certainty = 'BOOKABLE_NOW' | 'OWNER_CONFIRMS' | 'ENQUIRY_ONLY';
export type LicenceState = 'CHECKED' | 'UNCHECKED' | 'EXPIRED';
export type NicheTag = 'IT_CORRIDOR' | 'COLLEGES' | 'RETAIL' | 'HOSPITALS' | 'HIGHWAY' | 'RESIDENTIAL';
export type ISODate = string; // YYYY-MM-DD, IST calendar day

export interface Board {
  id: string;
  ownerId: string;
  /** With the API on: the owner's company, searchable. Present when the owner has an account to message. */
  ownerCompany?: string;
  name: string;
  format: Format;
  lit: Lit;
  locality: string;
  city: string;
  lat: number;
  lng: number;
  sizeFt: { w: number; h: number };
  photos: { tone: number; takenOn: ISODate; /** Storage key of a photo the owner uploaded; drawn scenes have none. */ url?: string }[];
  rateCard: { periodDays: number; rent: Money }[];
  included: string[];
  excluded: string[];
  serviceRates: { printingPerSqFt?: Money; mountingPerSqFt?: Money; removalPerSqFt?: Money; providerName: string };
  certainty: Certainty;
  certaintyConfirmedAt: ISODate;
  licence: { state: LicenceState; number?: string; issuer?: string; validTo?: ISODate; checkedOn?: ISODate };
  reach: ReachInfo;
  context: NicheTag[];
  area: { population: number; places: Place[] };
  site: SiteInfo;
  creative: CreativeSpec;
  blockedRanges: { start: ISODate; end: ISODate; kind: 'BOOKED' | 'HELD' }[]; // end exclusive
}

export interface SiteInfo {
  facing: string; // which traffic sees the face
  roadType: string;
  speedKmh: number;
  viewingDistanceM: number;
  lighting: string;
}

export type CreativeSpec =
  | { kind: 'STATIC'; printMm: { w: number; h: number }; bleedMm: number; file: string; material: string }
  | { kind: 'DIGITAL'; resolution: { w: number; h: number }; slotSec: number; loopSec: number; file: string };

export type PlaceCategory = 'MALL' | 'MARKET' | 'SCHOOL' | 'COLLEGE' | 'HOSPITAL' | 'OFFICE' | 'TRANSIT' | 'WORSHIP' | 'PARK';
export interface Place {
  category: PlaceCategory;
  name: string;
  distanceM: number;
}

export type ReachInfo =
  | { status: 'NO_RELIABLE_DATA' }
  | { status: 'OWNER_DECLARED'; value: number; source: string; asOf: ISODate }
  | { status: 'ESTIMATE'; daily: number; onFootShare: number; hourly: number[]; weekdayAvg: number; weekendAvg: number; source: string; asOf: ISODate; /** With the API on: what the figure was worked out from. */ basis?: string };

export interface DesignPackage {
  id: string;
  name: string;
  detail: string;
  price: Money;
  provider: string;
}

export interface ServiceSel {
  design?: string; // DesignPackage id
  printing?: boolean;
  mounting?: boolean;
  removal?: boolean;
}

export type PlacementState =
  | 'DRAFT'
  | 'RESERVED'
  | 'ENQUIRY_SENT'
  | 'QUOTE_RECEIVED'
  | 'AWAITING_OWNER'
  | 'DECLINED'
  | 'CHANGE_PROPOSED'
  | 'EXPIRED'
  | 'CONFIRMED'
  | 'CREATIVE_PENDING'
  | 'INSTALL_SCHEDULED'
  | 'AWAITING_START_PROOF'
  | 'LIVE'
  | 'AWAITING_END_PROOF'
  | 'IN_REVIEW'
  | 'DISPUTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type CampaignStatus =
  | 'DRAFT'
  | 'ENQUIRY'
  | 'AWAITING_OWNER'
  | 'NEEDS_ATTENTION'
  | 'CONFIRMED'
  | 'LIVE'
  | 'IN_REVIEW'
  | 'DISPUTED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentState =
  | 'NONE'
  | 'AUTHORISED'
  | 'CAPTURED_HELD'
  | 'SETTLED'
  | 'AUTH_RELEASED'
  | 'REFUND_PENDING'
  | 'REFUNDED';

export interface PaymentRecord {
  campaignId: string;
  amount: Money;
  state: PaymentState;
  authorisedAt?: number;
  expiresAt?: number;
  capturedAt?: number;
}

export type LadderStepKind = 'WHATSAPP_SENT' | 'REMINDER' | 'CALL' | 'HUMAN_TASK' | 'EXPIRED';
export type OwnerReply = 'CONFIRM' | 'CANT_DO' | 'CALL_ME';

export interface LadderStep {
  kind: LadderStepKind;
  at: number;
  state: 'DONE' | 'SKIPPED';
}

export interface LadderRun {
  id: string;
  placementId: string;
  startedAt: number;
  deadlineAt: number;
  steps: LadderStep[];
  delivered: boolean;
  read: boolean;
  deliveredAt?: number;
  readAt?: number;
  ownerReply?: OwnerReply;
  repliedAt?: number;
  alternateDates?: string;
  humanTaskOpen: boolean;
  stopped: boolean;
}

export type EvidenceState = 'NOT_SUBMITTED' | 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'MISSING';
export type EvidenceFixture = 'GOOD' | 'BLURRY' | 'NO_LICENCE';

export interface CheckResult {
  id: 'FRAMED' | 'LICENCE' | 'TIMESTAMP' | 'LOCATION';
  label: string;
  pass: boolean;
}

export interface EvidenceItem {
  id: string;
  placementId: string;
  kind: 'START' | 'END';
  state: EvidenceState;
  fixture?: EvidenceFixture;
  submittedAt?: number;
  reviewAt?: number; // becomes UNDER_REVIEW
  decideAt?: number; // verification result lands
  verifiedAt?: number;
  checks?: CheckResult[];
  rejectionReason?: string;
}

export interface PayoutRecord {
  recipient: 'OWNER' | 'PRINTER' | 'INSTALLER' | 'DESIGNER';
  label: string;
  amount: Money;
  state: 'PENDING' | 'RELEASED' | 'HELD_DISPUTE' | 'REFUNDED';
  releasedAt?: number;
}

export type DisputeReason =
  | 'NOT_LIVE'
  | 'LATE_INSTALL'
  | 'REMOVED_EARLY'
  | 'WRONG_LOCATION'
  | 'WRONG_CREATIVE'
  | 'SHARED_FACE'
  | 'OTHER';

export interface Dispute {
  id: string;
  placementId: string;
  reason: DisputeReason;
  description: string;
  raisedAt: number;
  state: 'OPEN' | 'OWNER_RESPONDED' | 'RESOLVED';
  resolution?: 'RELEASE_TO_OWNER' | 'PARTIAL_REFUND' | 'REFUND_FINAL_HALF';
  refundPct?: number;
  refunded?: Money;
}

export interface Placement {
  id: string;
  campaignId: string;
  boardId: string;
  start: ISODate;
  periods: number;
  periodDays: number;
  services: ServiceSel;
  state: PlacementState;
  reservedUntil?: number;
  quoteAt?: number;
  ladder?: LadderRun;
  decline?: { kind: 'CANT_DO' | 'EXPIRED'; alternateDates?: string };
  offeredAgain?: boolean;
  /** The advertiser's file for this board. `changes` is what the owner asked to be fixed; the advertiser sends it again. */
  artwork?: { submittedAt?: number; approvedAt?: number; fileName?: string; changes?: string };
  evidence: EvidenceItem[]; // latest per kind is the last one
  startGraceUntil?: number;
  endGraceUntil?: number;
  reviewEndsAt?: number;
  payouts: { first: PayoutRecord; final: PayoutRecord; services: PayoutRecord[] };
  dispute?: Dispute;
}

export interface Campaign {
  id: string;
  advertiserId: string;
  name: string;
  placements: Placement[];
  payment: PaymentRecord;
  createdAt: number;
  /** Planned across several boards at once (Run a campaign); these are listed on their own in the dashboard. */
  multi?: boolean;
}

export interface AuditEvent {
  id: string;
  at: number;
  actor: string;
  entity: string;
  action: string;
  meta?: Record<string, string | number | boolean>;
}

export interface World {
  now: number;
  seq: number;
  campaigns: Record<string, Campaign>;
  order: string[]; // campaign ids, newest first
  audit: AuditEvent[];
}
