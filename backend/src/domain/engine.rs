//! The placement state machine. A direct port of the web app's simulated engine, with real inputs:
//! the clock is the server's, proof photos carry their own metadata, and every outside effect
//! (messages, card holds, payouts) comes back as an [`Effect`] instead of being faked.
use super::config::*;
use super::dates::{add_days, at_hour, compare, diff_days, iso_of, HOUR, MINUTE};
use super::listing::{licence_covers, listing_gaps};
use super::money::Money;
use super::pricing::{price_breakdown, split_rent, DraftPlacement, PriceBreakdown};
use super::types::*;
use std::cmp::Ordering;
use std::collections::HashMap;
use serde_json::{json, Value};

#[derive(Debug, Clone, thiserror::Error)]
#[error("{message}")]
pub struct DomainError {
    pub code: &'static str,
    pub message: String,
}
fn err<T>(code: &'static str, message: impl Into<String>) -> Result<T, DomainError> {
    Err(DomainError { code, message: message.into() })
}

/// Things the outside world must do once the change is saved.
#[derive(Debug, Clone, PartialEq)]
pub enum Effect {
    /// First message to the board owner asking them to confirm (WhatsApp first).
    OwnerRequest { placement_id: String },
    OwnerReminder { placement_id: String },
    OwnerCall { placement_id: String },
    OwnerHumanTask { placement_id: String },
    StateChanged { placement_id: String, from: PlacementState, to: PlacementState },
    CapturePayment { campaign_id: String, amount: Money },
    ReleaseAuthorisation { campaign_id: String },
    RefundPayment { campaign_id: String, amount: Money },
    Payout { placement_id: String, recipient: Recipient, label: String, amount: Money },
}

pub struct Ctx<'a> {
    pub now: i64,
    pub boards: &'a HashMap<String, Board>,
    pub packages: &'a [DesignPackage],
    pub audit: Vec<AuditEvent>,
    pub effects: Vec<Effect>,
}

impl<'a> Ctx<'a> {
    pub fn new(now: i64, boards: &'a HashMap<String, Board>, packages: &'a [DesignPackage]) -> Self {
        Ctx { now, boards, packages, audit: vec![], effects: vec![] }
    }
    fn log(&mut self, actor: &str, entity: &str, action: impl Into<String>, meta: Value) {
        self.audit.push(AuditEvent { at: self.now, actor: actor.into(), entity: entity.into(), action: action.into(), meta });
    }
    fn id(&self, prefix: &str) -> String {
        format!("{prefix}-{}", &uuid::Uuid::new_v4().simple().to_string()[..12])
    }
    fn board(&self, id: &str) -> Result<&'a Board, DomainError> {
        match self.boards.get(id) {
            Some(b) => Ok(b),
            None => err("NOT_FOUND", "Unknown board"),
        }
    }
}

#[derive(Debug, Clone)]
pub struct DraftInput {
    pub board_id: String,
    pub start: String,
    pub periods: i64,
    pub period_days: i64,
    pub services: ServiceSel,
}

/// Every change the people and the owner side can make to a campaign.
#[derive(Debug, Clone)]
pub enum Action {
    Rename { name: String },
    AddPlacement { draft: DraftInput },
    UpdateDraft { pid: String, draft: DraftInput },
    RemoveDraftPlacement { pid: String },
    ReserveSlot { pid: String },
    SendEnquiry { pid: String },
    /// The card hold exists (or, with no payment provider, is simulated). `provider_ref` is the provider's id for it.
    Authorise { provider_ref: Option<String> },
    MarkRead { pid: String },
    OwnerReply { pid: String, reply: OwnerReply, alternate_start: Option<String> },
    OfferAgain { pid: String },
    DropPlacement { pid: String },
    SwapPlacement { pid: String, new_board_id: String },
    AcceptProposedDates { pid: String },
    CancelPlacement { pid: String },
    CancelCampaign,
    SubmitArtwork { pid: String, file_name: Option<String>, file_key: Option<String> },
    ReviewArtwork { pid: String, approve: bool, note: Option<String> },
    SubmitEvidence { pid: String, kind: EvidenceKind, image_key: String, captured_at: Option<i64>, lat: Option<f64>, lng: Option<f64> },
    DecideEvidence { pid: String, evidence_id: String, approve: bool, reason: Option<String>, reviewer: String },
    ConfirmDelivery { pid: String },
    RaiseDispute { pid: String, reason: DisputeReason, description: String },
    OwnerRespondDispute { pid: String, note: Option<String> },
    ResolveDispute { pid: String, resolution: Resolution, refund_pct: i64 },
    Tick,
}

/// What an action left behind for the caller to act on.
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Done,
    /// The last board was removed from a draft: delete the campaign.
    CampaignEmpty,
    /// A new placement was added.
    Added(String),
}

// ------------------------------------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------------------------------------
pub fn go_live_at(p: &Placement) -> i64 { at_hour(&p.start, GO_LIVE_HOUR) }
pub fn end_date(p: &Placement) -> String { add_days(&p.start, p.periods * p.period_days) }
pub fn end_at(p: &Placement) -> i64 { at_hour(&end_date(p), GO_LIVE_HOUR) }

pub fn current_evidence(p: &Placement, kind: EvidenceKind) -> Option<&EvidenceItem> {
    p.evidence.iter().rev().find(|e| e.kind == kind)
}
fn current_evidence_mut(p: &mut Placement, kind: EvidenceKind) -> Option<&mut EvidenceItem> {
    p.evidence.iter_mut().rev().find(|e| e.kind == kind)
}

fn to_draft(p: &Placement) -> DraftPlacement {
    DraftPlacement { id: p.id.clone(), board_id: p.board_id.clone(), periods: p.periods, period_days: p.period_days, services: p.services.clone() }
}

/// A withdrawn board is not paid for, unless every board was withdrawn (then the campaign shows what it was).
pub fn campaign_price(ctx: &Ctx, c: &Campaign) -> Result<PriceBreakdown, DomainError> {
    let active: Vec<&Placement> = c.placements.iter().filter(|p| p.state != PlacementState::Cancelled).collect();
    let src: Vec<&Placement> = if active.is_empty() { c.placements.iter().collect() } else { active };
    let drafts: Vec<DraftPlacement> = src.into_iter().map(to_draft).collect();
    price_breakdown(&drafts, ctx.boards, ctx.packages).map_err(|m| DomainError { code: "PRICING", message: m })
}

use PlacementState as S;
const FAILED: [S; 3] = [S::Declined, S::Expired, S::ChangeProposed];
const CLOSED: [S; 5] = [S::Declined, S::Expired, S::ChangeProposed, S::Cancelled, S::Completed];
/// Requests the owner has not accepted yet. Until then the advertiser can withdraw them with nothing owed.
pub const UNACCEPTED: [S; 5] = [S::Draft, S::Reserved, S::EnquirySent, S::QuoteReceived, S::AwaitingOwner];

pub fn campaign_status(c: &Campaign) -> CampaignStatus {
    let ps = &c.placements;
    if ps.is_empty() || ps.iter().all(|p| p.state == S::Cancelled) { return CampaignStatus::Cancelled; }
    if ps.iter().any(|p| FAILED.contains(&p.state)) && c.payment.state != PaymentState::CapturedHeld { return CampaignStatus::NeedsAttention; }
    if ps.iter().any(|p| p.state == S::Disputed) { return CampaignStatus::Disputed; }
    let live: Vec<&Placement> = ps.iter().filter(|p| p.state != S::Cancelled).collect();
    if live.iter().all(|p| p.state == S::Completed) { return CampaignStatus::Completed; }
    let rank = |s: S| -> usize {
        match s {
            S::Draft | S::Reserved => 0,
            S::EnquirySent | S::QuoteReceived => 1,
            S::AwaitingOwner => 2,
            S::Confirmed | S::CreativePending | S::InstallScheduled | S::AwaitingStartProof => 3,
            S::Live | S::AwaitingEndProof => 4,
            S::InReview => 5,
            _ => 6,
        }
    };
    let least = live.iter().map(|p| rank(p.state)).min().unwrap_or(6);
    [CampaignStatus::Draft, CampaignStatus::Enquiry, CampaignStatus::AwaitingOwner, CampaignStatus::Confirmed, CampaignStatus::Live, CampaignStatus::InReview, CampaignStatus::Completed][least]
}

// ---- Availability ----------------------------------------------------------------------------
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DayStatus { Available, Held, Booked, Past }

pub fn day_status(b: &Board, day: &str, today: &str) -> DayStatus {
    if compare(day, today) == Ordering::Less { return DayStatus::Past; }
    for r in &b.blocked_ranges {
        if compare(day, &r.start) != Ordering::Less && compare(day, &r.end) == Ordering::Less {
            return match r.kind { BlockKind::Booked => DayStatus::Booked, BlockKind::Held => DayStatus::Held };
        }
    }
    DayStatus::Available
}

/// First blocked day inside `[start, start + days)`, if any.
pub fn first_conflict(b: &Board, start: &str, days: i64) -> Option<(String, BlockKind)> {
    for i in 0..days {
        let day = add_days(start, i);
        for r in &b.blocked_ranges {
            if compare(&day, &r.start) != Ordering::Less && compare(&day, &r.end) == Ordering::Less {
                return Some((day, r.kind));
            }
        }
    }
    None
}

/// Days between "artwork due" and "live", plus the confirmation day.
pub fn lead_days(format: Format) -> i64 {
    match format {
        Format::Digital => ARTWORK_REVIEW_DAYS + DIGITAL_SCHEDULE_DAYS,
        Format::Static => ARTWORK_REVIEW_DAYS + PRINT_DAYS + INSTALL_DAYS,
    }
}
pub fn earliest_go_live(today: &str, format: Format) -> String { add_days(today, CONFIRMATION_DEADLINE_DAYS + lead_days(format)) }

// ---- Payouts ---------------------------------------------------------------------------------
fn mk_payout(recipient: Recipient, label: &str, amount: Money) -> PayoutRecord {
    PayoutRecord { recipient, label: label.into(), amount, state: PayoutState::Pending, released_at: None }
}

/// Recompute payout amounts from the single pricing function; released records keep their state.
fn sync_payouts(ctx: &Ctx, c: &mut Campaign) -> Result<(), DomainError> {
    let price = campaign_price(ctx, c)?;
    for p in c.placements.iter_mut() {
        let Some(pp) = price.per_placement.get(&p.id) else { continue };
        let (first, fin) = split_rent(pp.rent);
        if p.payouts.first.state == PayoutState::Pending { p.payouts.first.amount = first; }
        if p.payouts.r#final.state == PayoutState::Pending { p.payouts.r#final.amount = fin; }
        let mut wanted: Vec<PayoutRecord> = vec![];
        for l in &pp.lines {
            use super::pricing::LineKind as K;
            match l.kind {
                K::Design => wanted.push(mk_payout(Recipient::Designer, "Design", l.amount)),
                K::Printing => wanted.push(mk_payout(Recipient::Printer, "Printing", l.amount)),
                K::Installation => wanted.push(mk_payout(Recipient::Installer, "Installation", l.amount)),
                K::Removal => wanted.push(mk_payout(Recipient::Installer, "Removal", l.amount)),
                _ => {}
            }
        }
        let old = std::mem::take(&mut p.payouts.services);
        p.payouts.services = wanted
            .into_iter()
            .map(|n| match old.iter().find(|o| o.label == n.label) {
                Some(o) if o.state != PayoutState::Pending => o.clone(),
                _ => n,
            })
            .collect();
    }
    Ok(())
}

fn release_record(ctx: &mut Ctx, pid: &str, rec: &mut PayoutRecord, at: i64) {
    if rec.state != PayoutState::Pending { return; }
    rec.state = PayoutState::Released;
    rec.released_at = Some(at);
    ctx.log("system", pid, "payout.released", json!({"label": rec.label, "amount": rec.amount}));
    ctx.effects.push(Effect::Payout { placement_id: pid.into(), recipient: rec.recipient, label: rec.label.clone(), amount: rec.amount });
}
fn release_service(ctx: &mut Ctx, p: &mut Placement, label: &str) {
    let pid = p.id.clone();
    let now = ctx.now;
    if let Some(rec) = p.payouts.services.iter_mut().find(|s| s.label == label) {
        release_record(ctx, &pid, rec, now);
    }
}
fn release_final(ctx: &mut Ctx, p: &mut Placement, at: i64) {
    let pid = p.id.clone();
    release_record(ctx, &pid, &mut p.payouts.r#final, at);
}
fn release_first(ctx: &mut Ctx, p: &mut Placement, at: i64) {
    let pid = p.id.clone();
    release_record(ctx, &pid, &mut p.payouts.first, at);
}

fn set_state(ctx: &mut Ctx, p: &mut Placement, to: S, actor: &str, meta: Value) {
    let from = p.state;
    p.state = to;
    let mut m = json!({"from": format!("{:?}", from)});
    if let (Some(mo), Some(extra)) = (m.as_object_mut(), meta.as_object()) { for (k, v) in extra { mo.insert(k.clone(), v.clone()); } }
    ctx.log(actor, &p.id, format!("placement.{:?}", to), m);
    ctx.effects.push(Effect::StateChanged { placement_id: p.id.clone(), from, to });
}

// ------------------------------------------------------------------------------------------------
// Drafts
// ------------------------------------------------------------------------------------------------
fn validate_draft(ctx: &Ctx, d: &DraftInput) -> Result<(), DomainError> {
    let b = ctx.board(&d.board_id)?;
    if !listing_gaps(b).is_empty() { return err("NOT_LISTED", "This board is not listed yet"); }
    if d.period_days < MIN_DAYS || d.periods < 1 || d.period_days * d.periods > MAX_DAYS {
        return err("BAD_PERIOD", format!("Choose between {MIN_DAYS} and {MAX_DAYS} days"));
    }
    if !super::dates::is_valid(&d.start) { return err("BAD_DATE", "Choose a valid start date"); }
    let today = iso_of(ctx.now);
    if diff_days(&d.start, &earliest_go_live(&today, b.format)) < 0 {
        return err("TOO_SOON", "That start is too soon to confirm, make and put up the artwork");
    }
    let days = d.period_days * d.periods;
    if !licence_covers(b, &add_days(&d.start, days)) { return err("LICENCE_ENDS", "The board's licence ends before this run does"); }
    if let Some((day, kind)) = first_conflict(b, &d.start, days) {
        return err("UNAVAILABLE", format!("This board is {} on {day}", if kind == BlockKind::Held { "held" } else { "booked" }));
    }
    Ok(())
}

fn new_placement(ctx: &Ctx, cid: &str, d: &DraftInput) -> Placement {
    Placement {
        id: ctx.id("PL"), campaign_id: cid.into(), board_id: d.board_id.clone(), start: d.start.clone(), periods: d.periods,
        period_days: d.period_days, services: d.services.clone(), state: S::Draft, reserved_until: None, quote_at: None, ladder: None,
        decline: None, offered_again: false, artwork: None, evidence: vec![], start_grace_until: None, end_grace_until: None,
        review_ends_at: None,
        payouts: Payouts { first: mk_payout(Recipient::Owner, "First half of rent", 0), r#final: mk_payout(Recipient::Owner, "Final half of rent", 0), services: vec![] },
        dispute: None,
    }
}

pub fn create_campaign(ctx: &mut Ctx, advertiser_id: &str, name: &str, drafts: &[DraftInput], multi: bool) -> Result<Campaign, DomainError> {
    if drafts.is_empty() { return err("NO_BOARDS", "Add at least one board"); }
    for d in drafts { validate_draft(ctx, d)?; }
    let name = clean_name(name)?;
    let id = ctx.id("CMP");
    let mut c = Campaign {
        id: id.clone(), advertiser_id: advertiser_id.into(), name, placements: vec![],
        payment: PaymentRecord { campaign_id: id.clone(), amount: 0, state: PaymentState::None, provider_ref: None, authorised_at: None, expires_at: None, captured_at: None },
        created_at: ctx.now, multi,
    };
    for d in drafts { let p = new_placement(ctx, &id, d); c.placements.push(p); }
    sync_payouts(ctx, &mut c)?;
    c.payment.amount = campaign_price(ctx, &c)?.total;
    ctx.log("advertiser", &id, "campaign.created", json!({"boards": drafts.len()}));
    tick(ctx, &mut c);
    Ok(c)
}

fn clean_name(name: &str) -> Result<String, DomainError> {
    let next = name.split_whitespace().collect::<Vec<_>>().join(" ");
    if next.is_empty() { return err("BAD_NAME", "Give the campaign a name"); }
    if next.chars().count() > CAMPAIGN_NAME_MAX { return err("BAD_NAME", format!("Keep the name to {CAMPAIGN_NAME_MAX} characters or fewer")); }
    Ok(next)
}

fn idx(c: &Campaign, pid: &str) -> Result<usize, DomainError> {
    match c.placements.iter().position(|p| p.id == pid) {
        Some(i) => Ok(i),
        None => err("NOT_FOUND", "That board is not in this campaign"),
    }
}

fn reprice(ctx: &Ctx, c: &mut Campaign) -> Result<(), DomainError> {
    sync_payouts(ctx, c)?;
    c.payment.amount = campaign_price(ctx, c)?.total;
    Ok(())
}

// ------------------------------------------------------------------------------------------------
// The one entry point
// ------------------------------------------------------------------------------------------------
pub fn apply(ctx: &mut Ctx, c: &mut Campaign, action: Action) -> Result<Outcome, DomainError> {
    let mut outcome = Outcome::Done;
    match action {
        Action::Rename { name } => {
            c.name = clean_name(&name)?;
            ctx.log("advertiser", &c.id.clone(), "campaign.renamed", json!({}));
        }
        Action::AddPlacement { draft } => {
            validate_draft(ctx, &draft)?;
            if c.payment.state != PaymentState::None { return err("LOCKED", "This campaign has already been authorised"); }
            let p = new_placement(ctx, &c.id, &draft);
            let id = p.id.clone();
            c.placements.push(p);
            reprice(ctx, c)?;
            ctx.log("advertiser", &id, "placement.added", json!({"board": draft.board_id}));
            outcome = Outcome::Added(id);
        }
        Action::UpdateDraft { pid, draft } => {
            let i = idx(c, &pid)?;
            if !matches!(c.placements[i].state, S::Draft | S::Reserved) || c.payment.state != PaymentState::None { return err("LOCKED", "This placement can no longer be edited"); }
            validate_draft(ctx, &draft)?;
            let p = &mut c.placements[i];
            p.board_id = draft.board_id; p.start = draft.start; p.periods = draft.periods; p.period_days = draft.period_days; p.services = draft.services;
            p.state = S::Draft; p.reserved_until = None;
            reprice(ctx, c)?;
            ctx.log("advertiser", &pid, "placement.edited", json!({}));
        }
        Action::RemoveDraftPlacement { pid } => {
            let i = idx(c, &pid)?;
            if c.payment.state != PaymentState::None { return err("LOCKED", "Use drop board once a hold exists"); }
            c.placements.remove(i);
            ctx.log("advertiser", &pid, "placement.removed", json!({}));
            if c.placements.is_empty() { return Ok(Outcome::CampaignEmpty); }
            reprice(ctx, c)?;
        }
        Action::ReserveSlot { pid } => {
            let i = idx(c, &pid)?;
            let b = ctx.board(&c.placements[i].board_id)?;
            if b.certainty != Certainty::BookableNow { return err("NOT_BOOKABLE", "Only bookable-now boards can be reserved"); }
            if c.placements[i].state == S::Reserved { return Ok(Outcome::Done); }
            if c.placements[i].state != S::Draft { return err("BAD_STATE", "Cannot reserve from this state"); }
            let d = DraftInput { board_id: c.placements[i].board_id.clone(), start: c.placements[i].start.clone(), periods: c.placements[i].periods, period_days: c.placements[i].period_days, services: c.placements[i].services.clone() };
            validate_draft(ctx, &d)?;
            let until = ctx.now + SLOT_RESERVATION_MINUTES * MINUTE;
            let mut p = c.placements.remove(i);
            p.reserved_until = Some(until);
            set_state(ctx, &mut p, S::Reserved, "advertiser", json!({"until": until}));
            c.placements.insert(i, p);
        }
        Action::SendEnquiry { pid } => {
            let i = idx(c, &pid)?;
            if c.placements[i].state != S::Draft { return err("BAD_STATE", "Cannot send an enquiry from this state"); }
            let mut p = c.placements.remove(i);
            p.quote_at = Some(ctx.now + ENQUIRY_REPLY_HOURS * HOUR);
            set_state(ctx, &mut p, S::EnquirySent, "advertiser", json!({}));
            c.placements.insert(i, p);
        }
        Action::Authorise { provider_ref } => authorise(ctx, c, provider_ref)?,
        Action::MarkRead { pid } => {
            let i = idx(c, &pid)?;
            let now = ctx.now;
            let p = &mut c.placements[i];
            if let Some(l) = p.ladder.as_mut() {
                if !l.read {
                    l.delivered = true;
                    l.delivered_at.get_or_insert(l.started_at + MESSAGE_DELIVERED_MINUTES * MINUTE);
                    l.read = true;
                    l.read_at = Some(now);
                    ctx.log("owner", &pid, "ladder.read", json!({}));
                }
            }
        }
        Action::OwnerReply { pid, reply, alternate_start } => owner_reply(ctx, c, &pid, reply, alternate_start)?,
        Action::OfferAgain { pid } => {
            let i = idx(c, &pid)?;
            if c.placements[i].state != S::Expired { return err("BAD_STATE", "Only expired requests can be offered again"); }
            c.placements[i].offered_again = true;
            ctx.log("owner", &pid, "placement.offered_again", json!({}));
        }
        Action::DropPlacement { pid } => {
            let i = idx(c, &pid)?;
            if !FAILED.contains(&c.placements[i].state) { return err("BAD_STATE", "Only a board that could not be confirmed can be dropped"); }
            c.placements.remove(i);
            ctx.log("advertiser", &pid, "placement.dropped", json!({}));
            if c.placements.is_empty() { cancel_all(ctx, c)?; } else { reauthorise(ctx, c)?; }
        }
        Action::SwapPlacement { pid, new_board_id } => {
            let i = idx(c, &pid)?;
            let old = c.placements[i].clone();
            if !FAILED.contains(&old.state) { return err("BAD_STATE", "Only a board that could not be confirmed can be replaced"); }
            let nb = match ctx.boards.get(&new_board_id) { Some(b) if b.certainty != Certainty::EnquiryOnly => b, _ => return err("BAD_BOARD", "That board cannot be confirmed instantly") };
            let period_days = if nb.rate_card.iter().any(|r| r.period_days == old.period_days) { old.period_days } else { 30 };
            let mut services = old.services.clone();
            if nb.format == Format::Digital { services.printing = false; }
            let d = DraftInput { board_id: nb.id.clone(), start: old.start.clone(), periods: old.periods, period_days, services };
            validate_draft(ctx, &d)?;
            let mut fresh = new_placement(ctx, &c.id, &d);
            ctx.log("advertiser", &fresh.id.clone(), "placement.swapped_in", json!({"replaces": pid}));
            c.placements[i] = fresh.clone();
            reauthorise(ctx, c)?;
            let mut p = c.placements.remove(i);
            if nb.certainty == Certainty::BookableNow {
                set_state(ctx, &mut p, S::Confirmed, "system", json!({"auto": true}));
            } else {
                set_state(ctx, &mut p, S::AwaitingOwner, "advertiser", json!({}));
                start_ladder(ctx, &mut p);
            }
            fresh = p;
            c.placements.insert(i, fresh);
        }
        Action::AcceptProposedDates { pid } => {
            let i = idx(c, &pid)?;
            let alt = match (&c.placements[i].state, c.placements[i].decline.as_ref().and_then(|d| d.alternate_dates.clone())) {
                (S::ChangeProposed, Some(a)) => a,
                _ => return err("BAD_STATE", "No proposed dates to accept"),
            };
            let d = DraftInput { board_id: c.placements[i].board_id.clone(), start: alt.clone(), periods: c.placements[i].periods, period_days: c.placements[i].period_days, services: c.placements[i].services.clone() };
            validate_draft(ctx, &d)?;
            c.placements[i].start = alt.clone();
            reauthorise(ctx, c)?;
            let mut p = c.placements.remove(i);
            set_state(ctx, &mut p, S::AwaitingOwner, "advertiser", json!({"start": alt}));
            start_ladder(ctx, &mut p);
            c.placements.insert(i, p);
        }
        Action::CancelPlacement { pid } => {
            let i = idx(c, &pid)?;
            if !UNACCEPTED.contains(&c.placements[i].state) { return err("TOO_LATE", "The owner has already accepted this booking, so it can no longer be withdrawn here"); }
            let others = c.placements.iter().filter(|x| x.id != pid && x.state != S::Cancelled).count();
            if others == 0 { cancel_all(ctx, c)?; } else {
                let mut p = c.placements.remove(i);
                set_state(ctx, &mut p, S::Cancelled, "advertiser", json!({}));
                p.reserved_until = None;
                if let Some(l) = p.ladder.as_mut() { l.stopped = true; }
                c.placements.insert(i, p);
                reauthorise(ctx, c)?;
            }
        }
        Action::CancelCampaign => cancel_all(ctx, c)?,
        Action::SubmitArtwork { pid, file_name, file_key } => {
            let i = idx(c, &pid)?;
            if c.placements[i].state != S::CreativePending { return err("BAD_STATE", "Artwork is not expected yet"); }
            c.placements[i].artwork = Some(Artwork { submitted_at: Some(ctx.now), file_name, file_key, ..Default::default() });
            ctx.log("advertiser", &pid, "artwork.submitted", json!({}));
        }
        Action::ReviewArtwork { pid, approve, note } => {
            let i = idx(c, &pid)?;
            let waiting = c.placements[i].state == S::CreativePending && c.placements[i].artwork.as_ref().map(|a| a.submitted_at.is_some() && a.approved_at.is_none()).unwrap_or(false);
            if !waiting { return err("BAD_STATE", "There is no artwork waiting for review"); }
            let mut p = c.placements.remove(i);
            let res = (|| {
                if approve {
                    if let Some(a) = p.artwork.as_mut() { a.approved_at = Some(ctx.now); }
                    set_state(ctx, &mut p, S::InstallScheduled, "owner", json!({}));
                    release_service(ctx, &mut p, "Design");
                    return Ok(());
                }
                let changes = note.unwrap_or_default().trim().to_string();
                if changes.is_empty() { return err("BAD_NOTE", "Say what needs to change"); }
                p.artwork = Some(Artwork { changes: Some(changes), ..Default::default() });
                ctx.log("owner", &pid, "artwork.changes_asked", json!({}));
                Ok(())
            })();
            c.placements.insert(i, p);
            res?;
        }
        Action::SubmitEvidence { pid, kind, image_key, captured_at, lat, lng } => submit_evidence(ctx, c, &pid, kind, image_key, captured_at, lat, lng)?,
        Action::DecideEvidence { pid, evidence_id, approve, reason, reviewer } => decide_evidence(ctx, c, &pid, &evidence_id, approve, reason, &reviewer)?,
        Action::ConfirmDelivery { pid } => {
            let i = idx(c, &pid)?;
            if c.placements[i].state != S::InReview { return err("BAD_STATE", "Delivery can only be confirmed during the review window"); }
            let mut p = c.placements.remove(i);
            set_state(ctx, &mut p, S::Completed, "advertiser", json!({"confirmed": true}));
            let now = ctx.now;
            release_final(ctx, &mut p, now);
            c.placements.insert(i, p);
        }
        Action::RaiseDispute { pid, reason, description } => {
            let i = idx(c, &pid)?;
            let closed = c.placements[i].review_ends_at.map(|t| ctx.now >= t).unwrap_or(false);
            if c.placements[i].state != S::InReview || closed { return err("WINDOW_CLOSED", "The review window for this board has closed"); }
            let id = ctx.id("DSP");
            let mut p = c.placements.remove(i);
            p.dispute = Some(Dispute { id, placement_id: pid.clone(), reason, description, raised_at: ctx.now, state: DisputeState::Open, owner_note: None, resolution: None, refund_pct: None, refunded: None });
            set_state(ctx, &mut p, S::Disputed, "advertiser", json!({"reason": format!("{:?}", reason)}));
            if p.payouts.r#final.state == PayoutState::Pending { p.payouts.r#final.state = PayoutState::HeldDispute; } // only this board's final half
            c.placements.insert(i, p);
        }
        Action::OwnerRespondDispute { pid, note } => {
            let i = idx(c, &pid)?;
            match c.placements[i].dispute.as_mut() {
                Some(d) if d.state == DisputeState::Open => { d.state = DisputeState::OwnerResponded; d.owner_note = note; }
                _ => return err("BAD_STATE", "No open dispute"),
            }
            ctx.log("owner", &pid, "dispute.owner_responded", json!({}));
        }
        Action::ResolveDispute { pid, resolution, refund_pct } => {
            let i = idx(c, &pid)?;
            let ok = c.placements[i].state == S::Disputed && c.placements[i].dispute.as_ref().map(|d| d.state != DisputeState::Resolved).unwrap_or(false);
            if !ok { return err("BAD_STATE", "No open dispute to resolve"); }
            if !(0..=100).contains(&refund_pct) { return err("BAD_PERCENT", "A refund is between 0 and 100 percent"); }
            let mut p = c.placements.remove(i);
            let full = p.payouts.r#final.amount;
            let pct = match resolution { Resolution::PartialRefund => refund_pct, Resolution::RefundFinalHalf => 100, Resolution::ReleaseToOwner => 0 };
            let refunded = full * pct / 100;
            if let Some(d) = p.dispute.as_mut() { d.state = DisputeState::Resolved; d.resolution = Some(resolution); d.refund_pct = Some(pct); d.refunded = Some(refunded); }
            if refunded > 0 { ctx.effects.push(Effect::RefundPayment { campaign_id: c.id.clone(), amount: refunded }); }
            if resolution == Resolution::RefundFinalHalf {
                p.payouts.r#final.state = PayoutState::Refunded;
            } else {
                p.payouts.r#final.amount = full - refunded;
                p.payouts.r#final.state = PayoutState::Pending;
                let now = ctx.now;
                release_final(ctx, &mut p, now);
            }
            set_state(ctx, &mut p, S::Completed, "admin", json!({"resolution": format!("{:?}", resolution)}));
            c.placements.insert(i, p);
        }
        Action::Tick => {}
    }
    tick(ctx, c);
    Ok(outcome)
}

// ------------------------------------------------------------------------------------------------
// Booking: authorise -> owner ladder
// ------------------------------------------------------------------------------------------------
fn start_ladder(ctx: &mut Ctx, p: &mut Placement) {
    p.ladder = Some(LadderRun {
        id: format!("LAD-{}", p.id), placement_id: p.id.clone(), started_at: ctx.now,
        deadline_at: ctx.now + CONFIRMATION_DEADLINE_HOURS * HOUR,
        steps: vec![LadderStep { kind: LadderStepKind::WhatsappSent, at: ctx.now, state: StepState::Done }],
        delivered: false, read: false, delivered_at: None, read_at: None, owner_reply: None, replied_at: None,
        alternate_dates: None, human_task_open: false, stopped: false,
    });
    p.decline = None;
    ctx.log("system", &p.id.clone(), "ladder.whatsapp_sent", json!({}));
    ctx.effects.push(Effect::OwnerRequest { placement_id: p.id.clone() });
}

/// Authorise (not charge) the full payable amount. Bookable boards confirm at once; the rest start the owner ladder.
fn authorise(ctx: &mut Ctx, c: &mut Campaign, provider_ref: Option<String>) -> Result<(), DomainError> {
    let pending: Vec<usize> = c.placements.iter().enumerate().filter(|(_, p)| matches!(p.state, S::Draft | S::Reserved | S::QuoteReceived)).map(|(i, _)| i).collect();
    if pending.is_empty() { return err("BAD_STATE", "Nothing to authorise"); }
    for &i in &pending {
        let p = &c.placements[i];
        let b = ctx.board(&p.board_id)?;
        if b.certainty == Certainty::BookableNow && p.state != S::Reserved { return err("RESERVATION_EXPIRED", "The 10-minute reservation ended. Reserve the slot again."); }
        if b.certainty == Certainty::EnquiryOnly && p.state == S::Draft { return err("ENQUIRY_ONLY", "This board is enquiry only. Send an enquiry first."); }
    }
    sync_payouts(ctx, c)?;
    let total = campaign_price(ctx, c)?.total;
    c.payment = PaymentRecord { campaign_id: c.id.clone(), amount: total, state: PaymentState::Authorised, provider_ref, authorised_at: Some(ctx.now), expires_at: Some(ctx.now + AUTH_VALIDITY_HOURS * HOUR), captured_at: None };
    ctx.log("advertiser", &c.id.clone(), "payment.authorised", json!({"amount": total}));
    for i in pending {
        let mut p = c.placements.remove(i);
        let b = ctx.board(&p.board_id)?;
        if p.state == S::Reserved {
            p.reserved_until = None;
            set_state(ctx, &mut p, S::Confirmed, "system", json!({"auto": true}));
        } else {
            set_state(ctx, &mut p, S::AwaitingOwner, "advertiser", json!({}));
            start_ladder(ctx, &mut p);
        }
        let _ = b;
        c.placements.insert(i, p);
    }
    Ok(())
}

fn owner_reply(ctx: &mut Ctx, c: &mut Campaign, pid: &str, reply: OwnerReply, alternate: Option<String>) -> Result<(), DomainError> {
    let i = idx(c, pid)?;
    if c.placements[i].state == S::Expired {
        ctx.log("owner", pid, "ladder.late_reply_ignored", json!({"reply": format!("{:?}", reply)}));
        return Ok(());
    }
    if c.placements[i].state != S::AwaitingOwner || c.placements[i].ladder.is_none() { return err("BAD_STATE", "This request is no longer waiting for the owner"); }
    if let Some(a) = alternate.as_deref() {
        if !super::dates::is_valid(a) { return err("BAD_DATE", "Choose a valid date"); }
    }
    let now = ctx.now;
    let mut p = c.placements.remove(i);
    {
        let l = p.ladder.as_mut().unwrap();
        l.read = true; l.read_at.get_or_insert(now); l.delivered = true;
        l.owner_reply = Some(reply); l.replied_at = Some(now);
    }
    match reply {
        OwnerReply::Confirm => {
            p.ladder.as_mut().unwrap().stopped = true;
            set_state(ctx, &mut p, S::Confirmed, "owner", json!({}));
        }
        OwnerReply::CantDo => {
            { let l = p.ladder.as_mut().unwrap(); l.stopped = true; l.alternate_dates = alternate.clone(); }
            p.decline = Some(Decline { kind: DeclineKind::CantDo, alternate_dates: alternate.clone() });
            let to = if alternate.is_some() { S::ChangeProposed } else { S::Declined };
            set_state(ctx, &mut p, to, "owner", json!({"alternate": alternate}));
        }
        OwnerReply::CallMe => {
            let l = p.ladder.as_mut().unwrap();
            l.human_task_open = true;
            if !l.steps.iter().any(|s| s.kind == LadderStepKind::HumanTask) { l.steps.push(LadderStep { kind: LadderStepKind::HumanTask, at: now, state: StepState::Done }); }
            ctx.log("owner", pid, "ladder.call_me", json!({}));
            ctx.effects.push(Effect::OwnerHumanTask { placement_id: pid.into() });
        }
    }
    c.placements.insert(i, p);
    Ok(())
}

fn reauthorise(ctx: &mut Ctx, c: &mut Campaign) -> Result<(), DomainError> {
    sync_payouts(ctx, c)?;
    let total = campaign_price(ctx, c)?.total;
    match c.payment.state {
        PaymentState::Authorised => {
            c.payment.amount = total; c.payment.authorised_at = Some(ctx.now); c.payment.expires_at = Some(ctx.now + AUTH_VALIDITY_HOURS * HOUR);
            ctx.log("advertiser", &c.id.clone(), "payment.reauthorised", json!({"amount": total}));
        }
        PaymentState::AuthReleased => {
            c.payment = PaymentRecord { campaign_id: c.id.clone(), amount: total, state: PaymentState::Authorised, provider_ref: c.payment.provider_ref.clone(), authorised_at: Some(ctx.now), expires_at: Some(ctx.now + AUTH_VALIDITY_HOURS * HOUR), captured_at: None };
            ctx.log("advertiser", &c.id.clone(), "payment.authorised", json!({"amount": total}));
        }
        _ => c.payment.amount = total,
    }
    Ok(())
}

fn cancel_all(ctx: &mut Ctx, c: &mut Campaign) -> Result<(), DomainError> {
    if c.placements.iter().any(|p| matches!(p.state, S::Live | S::AwaitingEndProof | S::InReview | S::Disputed | S::Completed)) {
        return err("TOO_LATE", "A campaign cannot be cancelled once a board is live");
    }
    let mut ps = std::mem::take(&mut c.placements);
    for p in ps.iter_mut() {
        if p.state == S::Cancelled { continue; }
        set_state(ctx, p, S::Cancelled, "advertiser", json!({}));
        if let Some(l) = p.ladder.as_mut() { l.stopped = true; }
    }
    c.placements = ps;
    match c.payment.state {
        PaymentState::Authorised => {
            c.payment.state = PaymentState::AuthReleased;
            ctx.log("system", &c.id.clone(), "payment.auth_released", json!({"reason": "cancelled"}));
            ctx.effects.push(Effect::ReleaseAuthorisation { campaign_id: c.id.clone() });
        }
        PaymentState::CapturedHeld => {
            c.payment.state = PaymentState::Refunded;
            ctx.log("system", &c.id.clone(), "payment.refunded", json!({"reason": "cancelled before live"}));
            ctx.effects.push(Effect::RefundPayment { campaign_id: c.id.clone(), amount: c.payment.amount });
        }
        _ => {}
    }
    Ok(())
}

// ------------------------------------------------------------------------------------------------
// Proof
// ------------------------------------------------------------------------------------------------
fn haversine_m(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    let r = 6_371_000.0;
    let (p1, p2) = (lat1.to_radians(), lat2.to_radians());
    let dphi = (lat2 - lat1).to_radians();
    let dl = (lng2 - lng1).to_radians();
    let a = (dphi / 2.0).sin().powi(2) + p1.cos() * p2.cos() * (dl / 2.0).sin().powi(2);
    2.0 * r * a.sqrt().asin()
}

fn check(id: CheckId, label: &str, pass: Option<bool>, automatic: bool) -> CheckResult { CheckResult { id, label: label.into(), pass, automatic } }

#[allow(clippy::too_many_arguments)]
fn submit_evidence(ctx: &mut Ctx, c: &mut Campaign, pid: &str, kind: EvidenceKind, image_key: String, captured_at: Option<i64>, lat: Option<f64>, lng: Option<f64>) -> Result<(), DomainError> {
    let i = idx(c, pid)?;
    let expected = if kind == EvidenceKind::Start { S::AwaitingStartProof } else { S::AwaitingEndProof };
    if c.placements[i].state != expected { return err("BAD_STATE", "Proof is not expected right now"); }
    if let Some(cur) = current_evidence(&c.placements[i], kind) {
        if matches!(cur.state, EvidenceState::Submitted | EvidenceState::UnderReview | EvidenceState::Verified) { return err("BAD_STATE", "Proof is already submitted"); }
    }
    let b = ctx.board(&c.placements[i].board_id)?;
    let fresh = captured_at.map(|t| t <= ctx.now + 5 * MINUTE && ctx.now - t <= PROOF_MAX_AGE_H * HOUR).unwrap_or(false);
    let near = match (lat, lng) { (Some(la), Some(lo)) => haversine_m(la, lo, b.lat, b.lng) <= PROOF_MAX_DISTANCE_M, _ => false };
    let checks = vec![
        check(CheckId::Framed, "Full board in frame", None, false),
        check(CheckId::Licence, "Licence number legible", None, false),
        check(CheckId::Timestamp, "Photo taken in the last day", Some(fresh), true),
        check(CheckId::Location, "Taken at the board", Some(near), true),
    ];
    let reason = if !fresh && !near { Some("The photo has no recent timestamp and no location at the board. Retake it at the board with location on.".to_string()) }
        else if !fresh { Some("The photo's timestamp is missing or older than a day. Retake it.".to_string()) }
        else if !near { Some(format!("The photo was not taken within {} m of the board, or has no location. Retake it at the board with location on.", PROOF_MAX_DISTANCE_M as i64)) }
        else { None };
    let id = ctx.id("EV");
    let rejected = reason.is_some();
    c.placements[i].evidence.push(EvidenceItem {
        id, placement_id: pid.into(), kind,
        state: if rejected { EvidenceState::Rejected } else { EvidenceState::Submitted },
        image_key: Some(image_key), captured_at, lat, lng, submitted_at: Some(ctx.now),
        review_at: if rejected { None } else { Some(ctx.now + MINUTE) },
        verified_at: None, checks: Some(checks), rejection_reason: reason, reviewed_by: None,
    });
    ctx.log("owner", pid, format!("evidence.{}_submitted", if kind == EvidenceKind::Start { "start" } else { "end" }), json!({"rejected": rejected}));
    Ok(())
}

/// A person decides the checks a machine cannot: is the whole board in frame, is the licence legible.
fn decide_evidence(ctx: &mut Ctx, c: &mut Campaign, pid: &str, evidence_id: &str, approve: bool, reason: Option<String>, reviewer: &str) -> Result<(), DomainError> {
    let i = idx(c, pid)?;
    let mut p = c.placements.remove(i);
    let res = (|| {
        let Some(ev) = p.evidence.iter_mut().find(|e| e.id == evidence_id) else { return err("NOT_FOUND", "No such proof") };
        if !matches!(ev.state, EvidenceState::Submitted | EvidenceState::UnderReview) { return err("BAD_STATE", "This proof is not waiting for a decision"); }
        ev.reviewed_by = Some(reviewer.to_string());
        let kind = ev.kind;
        if !approve {
            let r = reason.unwrap_or_default().trim().to_string();
            if r.is_empty() { return err("BAD_NOTE", "Say what is wrong with the photo"); }
            ev.state = EvidenceState::Rejected;
            ev.rejection_reason = Some(r);
            if let Some(cs) = ev.checks.as_mut() { for ch in cs.iter_mut().filter(|c| !c.automatic) { ch.pass = Some(false); } }
            ctx.log(reviewer, &p.id.clone(), format!("evidence.{}_rejected", if kind == EvidenceKind::Start { "start" } else { "end" }), json!({}));
            return Ok(());
        }
        ev.state = EvidenceState::Verified;
        ev.verified_at = Some(ctx.now);
        if let Some(cs) = ev.checks.as_mut() { for ch in cs.iter_mut().filter(|c| !c.automatic) { ch.pass = Some(true); } }
        ctx.log(reviewer, &p.id.clone(), format!("evidence.{}_verified", if kind == EvidenceKind::Start { "start" } else { "end" }), json!({}));
        let now = ctx.now;
        if kind == EvidenceKind::Start {
            set_state(ctx, &mut p, S::Live, "system", json!({}));
            release_first(ctx, &mut p, now);
            release_service(ctx, &mut p, "Printing");
            release_service(ctx, &mut p, "Installation");
        } else {
            p.review_ends_at = Some(now + REVIEW_WINDOW_HOURS * HOUR);
            set_state(ctx, &mut p, S::InReview, "system", json!({}));
            release_service(ctx, &mut p, "Removal");
        }
        Ok(())
    })();
    c.placements.insert(i, p);
    res
}

// ------------------------------------------------------------------------------------------------
// Time: tick applies everything due at ctx.now. The server's worker calls it on a schedule.
// ------------------------------------------------------------------------------------------------
pub fn tick(ctx: &mut Ctx, c: &mut Campaign) {
    for _ in 0..12 {
        let before = serde_json::to_string(c).unwrap_or_default();
        tick_campaign(ctx, c);
        if serde_json::to_string(c).unwrap_or_default() == before { break; }
    }
}

fn tick_campaign(ctx: &mut Ctx, c: &mut Campaign) {
    for i in 0..c.placements.len() {
        let mut p = c.placements.remove(i);
        tick_placement(ctx, c, &mut p);
        c.placements.insert(i, p);
    }

    // Authorisation lapses: release the hold, close whatever is still open.
    if c.payment.state == PaymentState::Authorised && c.payment.expires_at.map(|t| ctx.now >= t).unwrap_or(false) {
        c.payment.state = PaymentState::AuthReleased;
        ctx.log("system", &c.id.clone(), "payment.auth_released", json!({"reason": "authorisation_expired"}));
        ctx.effects.push(Effect::ReleaseAuthorisation { campaign_id: c.id.clone() });
        for p in c.placements.iter_mut() {
            if matches!(p.state, S::AwaitingOwner | S::Confirmed | S::Reserved) {
                if let Some(l) = p.ladder.as_mut() { l.stopped = true; }
                let to = if p.state == S::Confirmed { S::Cancelled } else { S::Expired };
                set_state(ctx, p, to, "system", json!({"reason": "authorisation_expired"}));
            }
        }
    }

    // D5: capture only when every placement is confirmed.
    if c.payment.state == PaymentState::Authorised {
        let active: Vec<usize> = c.placements.iter().enumerate().filter(|(_, p)| p.state != S::Cancelled).map(|(i, _)| i).collect();
        if !active.is_empty() && active.iter().all(|&i| c.placements[i].state == S::Confirmed) {
            c.payment.state = PaymentState::CapturedHeld;
            c.payment.captured_at = Some(ctx.now);
            ctx.log("system", &c.id.clone(), "payment.captured", json!({"amount": c.payment.amount}));
            ctx.effects.push(Effect::CapturePayment { campaign_id: c.id.clone(), amount: c.payment.amount });
            for i in active { let mut p = c.placements.remove(i); set_state(ctx, &mut p, S::CreativePending, "system", json!({})); c.placements.insert(i, p); }
        }
    }

    if c.payment.state == PaymentState::CapturedHeld && !c.placements.is_empty() && c.placements.iter().all(|p| matches!(p.state, S::Completed | S::Cancelled)) {
        c.payment.state = PaymentState::Settled;
        ctx.log("system", &c.id.clone(), "payment.settled", json!({}));
    }
}

fn tick_placement(ctx: &mut Ctx, c: &mut Campaign, p: &mut Placement) {
    let now = ctx.now;
    match p.state {
        S::Reserved => {
            if p.reserved_until.map(|t| now >= t).unwrap_or(false) {
                p.reserved_until = None;
                set_state(ctx, p, S::Draft, "system", json!({"reason": "reservation_expired"}));
            }
        }
        S::EnquirySent => {
            if p.quote_at.map(|t| now >= t).unwrap_or(false) { set_state(ctx, p, S::QuoteReceived, "owner", json!({})); }
        }
        S::AwaitingOwner => tick_ladder(ctx, c, p),
        S::CreativePending => {
            let due = p.artwork.as_ref().and_then(|a| match (a.submitted_at, a.approved_at) { (Some(s), None) => Some(s + ARTWORK_REVIEW_HOURS * HOUR), _ => None });
            if let Some(t) = due {
                if now >= t {
                    if let Some(a) = p.artwork.as_mut() { a.approved_at = Some(t); }
                    set_state(ctx, p, S::InstallScheduled, "system", json!({}));
                    release_service(ctx, p, "Design");
                }
            }
        }
        S::InstallScheduled => {
            if now >= go_live_at(p) {
                p.start_grace_until = Some(go_live_at(p) + START_PROOF_GRACE_H * HOUR);
                set_state(ctx, p, S::AwaitingStartProof, "system", json!({}));
            }
        }
        S::AwaitingStartProof => tick_evidence(ctx, p, EvidenceKind::Start),
        S::Live => {
            if now >= end_at(p) {
                p.end_grace_until = Some(end_at(p) + END_PROOF_GRACE_H * HOUR);
                set_state(ctx, p, S::AwaitingEndProof, "system", json!({}));
            }
        }
        S::AwaitingEndProof => tick_evidence(ctx, p, EvidenceKind::End),
        S::InReview => {
            if let Some(t) = p.review_ends_at {
                if now >= t {
                    set_state(ctx, p, S::Completed, "system", json!({"window_elapsed": true}));
                    release_final(ctx, p, t);
                }
            }
        }
        _ => {}
    }
}

fn tick_ladder(ctx: &mut Ctx, c: &mut Campaign, p: &mut Placement) {
    let now = ctx.now;
    let pid = p.id.clone();
    let Some(l) = p.ladder.as_mut() else { return };
    if !l.delivered && now >= l.started_at + MESSAGE_DELIVERED_MINUTES * MINUTE {
        l.delivered = true;
        l.delivered_at = Some(l.started_at + MESSAGE_DELIVERED_MINUTES * MINUTE);
    }
    if l.stopped { return; }
    let has = |l: &LadderRun, k: LadderStepKind| l.steps.iter().any(|s| s.kind == k);
    let at = |l: &LadderRun, h: i64| l.started_at + h * HOUR;

    if !has(l, LadderStepKind::Reminder) && now >= at(l, LADDER_REMINDER_AFTER_H) {
        let t = at(l, LADDER_REMINDER_AFTER_H);
        let seen = l.read && l.read_at.map(|r| r <= t).unwrap_or(false);
        l.steps.push(LadderStep { kind: LadderStepKind::Reminder, at: t, state: if seen { StepState::Skipped } else { StepState::Done } });
        ctx.log("system", &pid, if seen { "ladder.reminder_skipped" } else { "ladder.reminder_sent" }, json!({}));
        if !seen { ctx.effects.push(Effect::OwnerReminder { placement_id: pid.clone() }); }
    }
    if !has(l, LadderStepKind::Call) && now >= at(l, LADDER_CALL_AFTER_H) {
        l.steps.push(LadderStep { kind: LadderStepKind::Call, at: at(l, LADDER_CALL_AFTER_H), state: StepState::Done });
        ctx.log("system", &pid, "ladder.call_started", json!({}));
        ctx.effects.push(Effect::OwnerCall { placement_id: pid.clone() });
    }
    if !has(l, LadderStepKind::HumanTask) && now >= at(l, LADDER_HUMAN_TASK_AFTER_H) {
        l.steps.push(LadderStep { kind: LadderStepKind::HumanTask, at: at(l, LADDER_HUMAN_TASK_AFTER_H), state: StepState::Done });
        l.human_task_open = true;
        ctx.log("system", &pid, "ladder.human_task", json!({}));
        ctx.effects.push(Effect::OwnerHumanTask { placement_id: pid.clone() });
    }
    if !has(l, LadderStepKind::Expired) && now >= l.deadline_at {
        l.steps.push(LadderStep { kind: LadderStepKind::Expired, at: l.deadline_at, state: StepState::Done });
        l.stopped = true;
        p.decline = Some(Decline { kind: DeclineKind::Expired, alternate_dates: None });
        set_state(ctx, p, S::Expired, "system", json!({"reason": "no_reply"}));
        let all_closed = c.placements.iter().all(|q| CLOSED.contains(&q.state)) && p.state == S::Expired;
        if all_closed && c.payment.state == PaymentState::Authorised {
            c.payment.state = PaymentState::AuthReleased;
            ctx.log("system", &c.id.clone(), "payment.auth_released", json!({"reason": "expired"}));
            ctx.effects.push(Effect::ReleaseAuthorisation { campaign_id: c.id.clone() });
        }
    }
}

fn tick_evidence(ctx: &mut Ctx, p: &mut Placement, kind: EvidenceKind) {
    let now = ctx.now;
    if let Some(ev) = current_evidence_mut(p, kind) {
        if ev.state == EvidenceState::Submitted && ev.review_at.map(|t| now >= t).unwrap_or(false) { ev.state = EvidenceState::UnderReview; }
    }
    // Grace elapsed with nothing usable: flag it, keep the payout pending.
    let grace = if kind == EvidenceKind::Start { p.start_grace_until } else { p.end_grace_until };
    let latest = current_evidence(p, kind).map(|e| e.state);
    let usable = matches!(latest, Some(EvidenceState::Submitted | EvidenceState::UnderReview | EvidenceState::Verified));
    if grace.map(|g| now >= g).unwrap_or(false) && !usable && latest != Some(EvidenceState::Missing) {
        let id = ctx.id("EV");
        p.evidence.push(EvidenceItem { id, placement_id: p.id.clone(), kind, state: EvidenceState::Missing, image_key: None, captured_at: None, lat: None, lng: None, submitted_at: None, review_at: None, verified_at: None, checks: None, rejection_reason: None, reviewed_by: None });
        ctx.log("system", &p.id.clone(), format!("evidence.{}_missing", if kind == EvidenceKind::Start { "start" } else { "end" }), json!({}));
    }
}

/// The next instant (strictly after now) at which something will happen on its own, if anything.
pub fn next_due(now: i64, c: &Campaign) -> Option<i64> {
    let mut times: Vec<i64> = vec![];
    let mut add = |t: Option<i64>| { if let Some(t) = t { if t > now { times.push(t); } } };
    if c.payment.state == PaymentState::Authorised { add(c.payment.expires_at); }
    for p in &c.placements {
        match p.state {
            S::Reserved => add(p.reserved_until),
            S::EnquirySent => add(p.quote_at),
            S::AwaitingOwner => {
                if let Some(l) = &p.ladder {
                    if !l.delivered { add(Some(l.started_at + MESSAGE_DELIVERED_MINUTES * MINUTE)); }
                    if !l.stopped {
                        add(Some(l.started_at + LADDER_REMINDER_AFTER_H * HOUR));
                        add(Some(l.started_at + LADDER_CALL_AFTER_H * HOUR));
                        add(Some(l.started_at + LADDER_HUMAN_TASK_AFTER_H * HOUR));
                        add(Some(l.deadline_at));
                    }
                }
            }
            S::CreativePending => {
                if let Some(a) = &p.artwork { if let (Some(s), None) = (a.submitted_at, a.approved_at) { add(Some(s + ARTWORK_REVIEW_HOURS * HOUR)); } }
            }
            S::InstallScheduled => add(Some(go_live_at(p))),
            S::AwaitingStartProof | S::AwaitingEndProof => {
                let kind = if p.state == S::AwaitingStartProof { EvidenceKind::Start } else { EvidenceKind::End };
                add(if kind == EvidenceKind::Start { p.start_grace_until } else { p.end_grace_until });
                if let Some(ev) = current_evidence(p, kind) { if ev.state == EvidenceState::Submitted { add(ev.review_at); } }
            }
            S::Live => add(Some(end_at(p))),
            S::InReview => add(p.review_ends_at),
            _ => {}
        }
    }
    times.into_iter().min()
}
