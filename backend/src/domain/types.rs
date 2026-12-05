//! Shared shapes. JSON is camelCase with SCREAMING_SNAKE enums, so it matches the web and phone apps' types.
use super::dates::IsoDate;
use super::money::Money;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Format { Static, Digital }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Lit { Front, Back, Non }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Certainty { BookableNow, OwnerConfirms, EnquiryOnly }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LicenceState { Checked, Unchecked, Expired }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum NicheTag { ItCorridor, Colleges, Retail, Hospitals, Highway, Residential }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SizeFt { pub w: f64, pub h: f64 }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Photo {
    #[serde(default)]
    pub tone: i32,
    pub taken_on: IsoDate,
    /// Object-storage key of an uploaded photo, when there is one (seed boards have drawn scenes only).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RateEntry { pub period_days: i64, pub rent: Money }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceRates {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub printing_per_sq_ft: Option<Money>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mounting_per_sq_ft: Option<Money>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub removal_per_sq_ft: Option<Money>,
    #[serde(default)]
    pub provider_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Licence {
    pub state: LicenceState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub number: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub issuer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub valid_to: Option<IsoDate>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checked_on: Option<IsoDate>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReachInfo {
    NoReliableData,
    #[serde(rename_all = "camelCase")]
    OwnerDeclared { value: i64, source: String, as_of: IsoDate },
    #[serde(rename_all = "camelCase")]
    Estimate { daily: i64, on_foot_share: f64, hourly: Vec<i64>, weekday_avg: i64, weekend_avg: i64, source: String, as_of: IsoDate, #[serde(default, skip_serializing_if = "Option::is_none")] basis: Option<String> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteInfo {
    pub facing: String,
    pub road_type: String,
    pub speed_kmh: f64,
    pub viewing_distance_m: f64,
    pub lighting: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CreativeSpec {
    #[serde(rename_all = "camelCase")]
    Static { print_mm: SizeFt, bleed_mm: f64, file: String, material: String },
    #[serde(rename_all = "camelCase")]
    Digital { resolution: SizeFt, slot_sec: f64, loop_sec: f64, file: String },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum BlockKind { Booked, Held }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockedRange {
    pub start: IsoDate,
    /// Exclusive.
    pub end: IsoDate,
    pub kind: BlockKind,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Place { pub category: String, pub name: String, #[serde(rename = "distanceM")] pub distance_m: f64 }

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Area { pub population: i64, #[serde(default)] pub places: Vec<Place> }

/// A billboard listing. The row in `boards` keeps this whole document plus a few indexed columns.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    pub id: String,
    /// The owner's user id. Seed boards have none until an admin links one.
    #[serde(default)]
    pub owner_id: Option<String>,
    /// The owner's company, read from their account when the board is loaded. Searchable.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner_company: Option<String>,
    pub name: String,
    pub format: Format,
    pub lit: Lit,
    pub locality: String,
    pub city: String,
    pub lat: f64,
    pub lng: f64,
    pub size_ft: SizeFt,
    #[serde(default)]
    pub photos: Vec<Photo>,
    pub rate_card: Vec<RateEntry>,
    #[serde(default)]
    pub included: Vec<String>,
    #[serde(default)]
    pub excluded: Vec<String>,
    #[serde(default)]
    pub service_rates: ServiceRates,
    pub certainty: Certainty,
    #[serde(default)]
    pub certainty_confirmed_at: IsoDate,
    pub licence: Licence,
    pub reach: ReachInfo,
    #[serde(default)]
    pub context: Vec<NicheTag>,
    #[serde(default)]
    pub area: Area,
    pub site: SiteInfo,
    pub creative: CreativeSpec,
    /// Not stored in the document: worked out from seed blocks, owner blocks and live placements when a board is loaded.
    #[serde(default)]
    pub blocked_ranges: Vec<BlockedRange>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesignPackage { pub id: String, pub name: String, pub detail: String, pub price: Money, pub provider: String }

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ServiceSel {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub design: Option<String>,
    #[serde(default)]
    pub printing: bool,
    #[serde(default)]
    pub mounting: bool,
    #[serde(default)]
    pub removal: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PlacementState {
    Draft, Reserved, EnquirySent, QuoteReceived, AwaitingOwner, Declined, ChangeProposed, Expired,
    Confirmed, CreativePending, InstallScheduled, AwaitingStartProof, Live, AwaitingEndProof,
    InReview, Disputed, Completed, Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CampaignStatus { Draft, Enquiry, AwaitingOwner, NeedsAttention, Confirmed, Live, InReview, Disputed, Completed, Cancelled }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaymentState { None, Authorised, CapturedHeld, Settled, AuthReleased, RefundPending, Refunded }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PaymentRecord {
    pub campaign_id: String,
    pub amount: Money,
    pub state: PaymentState,
    /// The payment provider's reference (a Stripe PaymentIntent id), when there is one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_ref: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub authorised_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured_at: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LadderStepKind { WhatsappSent, Reminder, Call, HumanTask, Expired }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OwnerReply { Confirm, CantDo, CallMe }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum StepState { Done, Skipped }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LadderStep { pub kind: LadderStepKind, pub at: i64, pub state: StepState }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LadderRun {
    pub id: String,
    pub placement_id: String,
    pub started_at: i64,
    pub deadline_at: i64,
    pub steps: Vec<LadderStep>,
    pub delivered: bool,
    pub read: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivered_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub read_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner_reply: Option<OwnerReply>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub replied_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alternate_dates: Option<IsoDate>,
    pub human_task_open: bool,
    pub stopped: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum EvidenceState { NotSubmitted, Submitted, UnderReview, Verified, Rejected, Missing }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CheckId { Framed, Licence, Timestamp, Location }

/// One check on a proof photo. `automatic` ones are decided by the system from the photo's own metadata;
/// the rest wait for a person, so `pass` is empty until they decide. Nothing here claims a photo was "verified by analysis".
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub id: CheckId,
    pub label: String,
    pub pass: Option<bool>,
    pub automatic: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum EvidenceKind { Start, End }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EvidenceItem {
    pub id: String,
    pub placement_id: String,
    pub kind: EvidenceKind,
    pub state: EvidenceState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captured_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lat: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lng: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub submitted_at: Option<i64>,
    /// When it moves to UNDER_REVIEW.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub review_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub verified_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub checks: Option<Vec<CheckResult>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rejection_reason: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reviewed_by: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Recipient { Owner, Printer, Installer, Designer }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PayoutState { Pending, Released, HeldDispute, Refunded }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayoutRecord {
    pub recipient: Recipient,
    pub label: String,
    pub amount: Money,
    pub state: PayoutState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub released_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Payouts { pub first: PayoutRecord, pub r#final: PayoutRecord, pub services: Vec<PayoutRecord> }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DisputeReason { NotLive, LateInstall, RemovedEarly, WrongLocation, WrongCreative, SharedFace, Other }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DisputeState { Open, OwnerResponded, Resolved }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Resolution { ReleaseToOwner, PartialRefund, RefundFinalHalf }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Dispute {
    pub id: String,
    pub placement_id: String,
    pub reason: DisputeReason,
    pub description: String,
    pub raised_at: i64,
    pub state: DisputeState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owner_note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolution: Option<Resolution>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refund_pct: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refunded: Option<Money>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeclineKind { CantDo, Expired }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Decline {
    pub kind: DeclineKind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alternate_dates: Option<IsoDate>,
}

/// The advertiser's file for a board. `changes` is what the owner asked to be fixed.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artwork {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub submitted_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub approved_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub file_key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub changes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Placement {
    pub id: String,
    pub campaign_id: String,
    pub board_id: String,
    pub start: IsoDate,
    pub periods: i64,
    pub period_days: i64,
    pub services: ServiceSel,
    pub state: PlacementState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reserved_until: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ladder: Option<LadderRun>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub decline: Option<Decline>,
    #[serde(default)]
    pub offered_again: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artwork: Option<Artwork>,
    #[serde(default)]
    pub evidence: Vec<EvidenceItem>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_grace_until: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end_grace_until: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub review_ends_at: Option<i64>,
    pub payouts: Payouts,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dispute: Option<Dispute>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Campaign {
    pub id: String,
    pub advertiser_id: String,
    pub name: String,
    pub placements: Vec<Placement>,
    pub payment: PaymentRecord,
    pub created_at: i64,
    /// Planned across several boards at once (Run a campaign).
    #[serde(default)]
    pub multi: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEvent {
    pub at: i64,
    pub actor: String,
    pub entity: String,
    pub action: String,
    pub meta: serde_json::Value,
}
