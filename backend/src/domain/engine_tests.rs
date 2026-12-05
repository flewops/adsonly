use super::dates::{at_hour, HOUR};
use super::engine::*;
use super::types::*;
use std::collections::HashMap;

const START: &str = "2026-11-10";

fn board(id: &str, certainty: Certainty) -> Board {
    Board {
        id: id.into(), owner_id: Some("owner-1".into()), owner_company: None, name: id.into(), format: Format::Static, lit: Lit::Front,
        locality: "Adyar".into(), city: "Chennai".into(), lat: 13.0062, lng: 80.2562,
        size_ft: SizeFt { w: 20.0, h: 10.0 }, photos: vec![Photo { tone: 1, taken_on: "2026-10-14".into(), url: None }],
        rate_card: vec![RateEntry { period_days: 30, rent: 60_000_00 }],
        included: vec!["Display space".into()], excluded: vec![],
        service_rates: ServiceRates { printing_per_sq_ft: Some(1200), mounting_per_sq_ft: Some(600), removal_per_sq_ft: Some(400), provider_name: "x".into() },
        certainty, certainty_confirmed_at: "2026-10-24".into(),
        licence: Licence { state: LicenceState::Checked, number: Some("L1".into()), issuer: None, valid_to: Some("2028-01-01".into()), checked_on: None },
        reach: ReachInfo::NoReliableData, context: vec![], area: Area::default(),
        site: SiteInfo { facing: "n".into(), road_type: "r".into(), speed_kmh: 30.0, viewing_distance_m: 50.0, lighting: "l".into() },
        creative: CreativeSpec::Static { print_mm: SizeFt { w: 1.0, h: 1.0 }, bleed_mm: 0.0, file: "f".into(), material: "m".into() },
        blocked_ranges: vec![],
    }
}

fn world(boards: Vec<Board>) -> HashMap<String, Board> { boards.into_iter().map(|b| (b.id.clone(), b)).collect() }
fn draft(board_id: &str) -> DraftInput { DraftInput { board_id: board_id.into(), start: START.into(), periods: 1, period_days: 30, services: ServiceSel::default() } }
fn now0() -> i64 { at_hour("2026-10-26", 10) }

fn run(boards: &HashMap<String, Board>, now: i64, c: &mut Campaign, a: Action) -> Result<Vec<Effect>, DomainError> {
    let mut ctx = Ctx::new(now, boards, &[]);
    apply(&mut ctx, c, a)?;
    Ok(ctx.effects)
}

/// Walk time forward event by event, like the worker does, collecting effects.
fn advance(boards: &HashMap<String, Board>, now: &mut i64, c: &mut Campaign, target: i64) -> Vec<Effect> {
    let mut all = vec![];
    for _ in 0..5000 {
        match next_due(*now, c) { Some(t) if t <= target => { *now = t; } _ => break }
        let mut ctx = Ctx::new(*now, boards, &[]);
        tick(&mut ctx, c);
        all.extend(ctx.effects);
    }
    *now = target;
    let mut ctx = Ctx::new(*now, boards, &[]);
    tick(&mut ctx, c);
    all.extend(ctx.effects);
    all
}

fn new_campaign(boards: &HashMap<String, Board>, ids: &[&str]) -> Campaign {
    let mut ctx = Ctx::new(now0(), boards, &[]);
    let drafts: Vec<DraftInput> = ids.iter().map(|i| draft(i)).collect();
    create_campaign(&mut ctx, "adv-1", "Diwali push", &drafts, ids.len() > 1).unwrap()
}

fn good_proof(boards: &HashMap<String, Board>, now: i64, kind: EvidenceKind, pid: &str) -> Action {
    let b = &boards["B1"];
    Action::SubmitEvidence { pid: pid.into(), kind, image_key: "proofs/x.jpg".into(), captured_at: Some(now - HOUR), lat: Some(b.lat), lng: Some(b.lng) }
}

#[test]
fn bookable_board_runs_from_hold_to_settled() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    assert_eq!(c.payment.amount, 60_000_00 + 3_000_00 + 11_340_00, "rent + 5% fee + 18% GST");

    run(&boards, now, &mut c, Action::ReserveSlot { pid: pid.clone() }).unwrap();
    let fx = run(&boards, now, &mut c, Action::Authorise { provider_ref: Some("pi_1".into()) }).unwrap();
    // Every board is confirmed, so the hold is captured at once and artwork is next.
    assert!(fx.iter().any(|e| matches!(e, Effect::CapturePayment { .. })));
    assert_eq!(c.payment.state, PaymentState::CapturedHeld);
    assert_eq!(c.placements[0].state, PlacementState::CreativePending);

    run(&boards, now, &mut c, Action::SubmitArtwork { pid: pid.clone(), file_name: Some("a.pdf".into()), file_key: None }).unwrap();
    advance_by(&boards, &mut now, &mut c, 3 * HOUR);
    assert_eq!(c.placements[0].state, PlacementState::InstallScheduled);

    advance(&boards, &mut now, &mut c, at_hour(START, 9));
    assert_eq!(c.placements[0].state, PlacementState::AwaitingStartProof);

    run(&boards, now, &mut c, good_proof(&boards, now, EvidenceKind::Start, &pid)).unwrap();
    let ev = c.placements[0].evidence[0].id.clone();
    // Photos are never auto-verified: a person decides, and the first half stays pending until then.
    advance_by(&boards, &mut now, &mut c, HOUR);
    assert_eq!(c.placements[0].state, PlacementState::AwaitingStartProof);
    assert_eq!(c.placements[0].payouts.first.state, PayoutState::Pending);
    let fx = run(&boards, now, &mut c, Action::DecideEvidence { pid: pid.clone(), evidence_id: ev, approve: true, reason: None, reviewer: "admin".into() }).unwrap();
    assert_eq!(c.placements[0].state, PlacementState::Live);
    assert_eq!(c.placements[0].payouts.first.state, PayoutState::Released);
    assert!(fx.iter().any(|e| matches!(e, Effect::Payout { label, .. } if label == "First half of rent")));

    advance(&boards, &mut now, &mut c, at_hour("2026-12-10", 9));
    assert_eq!(c.placements[0].state, PlacementState::AwaitingEndProof);
    run(&boards, now, &mut c, good_proof(&boards, now, EvidenceKind::End, &pid)).unwrap();
    let ev = c.placements[0].evidence.last().unwrap().id.clone();
    run(&boards, now, &mut c, Action::DecideEvidence { pid: pid.clone(), evidence_id: ev, approve: true, reason: None, reviewer: "admin".into() }).unwrap();
    assert_eq!(c.placements[0].state, PlacementState::InReview);

    advance_by(&boards, &mut now, &mut c, 49 * HOUR);
    assert_eq!(c.placements[0].state, PlacementState::Completed);
    assert_eq!(c.placements[0].payouts.r#final.state, PayoutState::Released);
    assert_eq!(c.payment.state, PaymentState::Settled);
    let (a, b) = (c.placements[0].payouts.first.amount, c.placements[0].payouts.r#final.amount);
    assert_eq!(a + b, 60_000_00);
}

#[test]
fn silent_owner_lets_the_hold_go() {
    let boards = world(vec![board("B1", Certainty::OwnerConfirms)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let fx = run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    assert!(fx.iter().any(|e| matches!(e, Effect::OwnerRequest { .. })));
    assert_eq!(c.placements[0].state, PlacementState::AwaitingOwner);
    assert_eq!(c.payment.state, PaymentState::Authorised);

    let fx = advance_by(&boards, &mut now, &mut c, 25 * HOUR);
    assert_eq!(c.placements[0].state, PlacementState::Expired);
    assert_eq!(c.payment.state, PaymentState::AuthReleased);
    assert!(fx.iter().any(|e| matches!(e, Effect::OwnerReminder { .. })));
    assert!(fx.iter().any(|e| matches!(e, Effect::OwnerCall { .. })));
    assert!(fx.iter().any(|e| matches!(e, Effect::ReleaseAuthorisation { .. })));
    assert_eq!(campaign_status(&c), CampaignStatus::NeedsAttention);
}

#[test]
fn money_is_taken_only_when_every_owner_has_said_yes() {
    let boards = world(vec![board("B1", Certainty::OwnerConfirms), board("B2", Certainty::OwnerConfirms)]);
    let now = now0() + HOUR;
    let mut c = new_campaign(&boards, &["B1", "B2"]);
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    let (p1, p2) = (c.placements[0].id.clone(), c.placements[1].id.clone());
    let fx = run(&boards, now, &mut c, Action::OwnerReply { pid: p1, reply: OwnerReply::Confirm, alternate_start: None }).unwrap();
    assert!(!fx.iter().any(|e| matches!(e, Effect::CapturePayment { .. })));
    assert_eq!(c.payment.state, PaymentState::Authorised);
    let fx = run(&boards, now, &mut c, Action::OwnerReply { pid: p2, reply: OwnerReply::Confirm, alternate_start: None }).unwrap();
    assert!(fx.iter().any(|e| matches!(e, Effect::CapturePayment { .. })));
    assert_eq!(c.payment.state, PaymentState::CapturedHeld);
}

#[test]
fn declined_board_can_be_dropped_and_the_total_follows() {
    let boards = world(vec![board("B1", Certainty::OwnerConfirms), board("B2", Certainty::OwnerConfirms)]);
    let now = now0() + HOUR;
    let mut c = new_campaign(&boards, &["B1", "B2"]);
    let both = c.payment.amount;
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    let (p1, p2) = (c.placements[0].id.clone(), c.placements[1].id.clone());
    run(&boards, now, &mut c, Action::OwnerReply { pid: p1.clone(), reply: OwnerReply::CantDo, alternate_start: None }).unwrap();
    assert_eq!(c.placements[0].state, PlacementState::Declined);
    run(&boards, now, &mut c, Action::DropPlacement { pid: p1 }).unwrap();
    assert_eq!(c.placements.len(), 1);
    assert_eq!(c.payment.amount * 2, both);
    run(&boards, now, &mut c, Action::OwnerReply { pid: p2, reply: OwnerReply::Confirm, alternate_start: None }).unwrap();
    assert_eq!(c.payment.state, PaymentState::CapturedHeld);
}

#[test]
fn cannot_cancel_after_the_owner_accepted() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::ReserveSlot { pid: pid.clone() }).unwrap();
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    let e = run(&boards, now, &mut c, Action::CancelPlacement { pid }).unwrap_err();
    assert_eq!(e.code, "TOO_LATE");
}

#[test]
fn waiting_request_can_be_withdrawn_for_free() {
    let boards = world(vec![board("B1", Certainty::OwnerConfirms)]);
    let now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    let fx = run(&boards, now, &mut c, Action::CancelCampaign).unwrap();
    assert_eq!(c.payment.state, PaymentState::AuthReleased);
    assert!(fx.iter().any(|e| matches!(e, Effect::ReleaseAuthorisation { .. })));
    assert_eq!(campaign_status(&c), CampaignStatus::Cancelled);
}

#[test]
fn reservation_lapses_after_ten_minutes() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::ReserveSlot { pid }).unwrap();
    assert_eq!(c.placements[0].state, PlacementState::Reserved);
    advance_by(&boards, &mut now, &mut c, 11 * 60_000);
    assert_eq!(c.placements[0].state, PlacementState::Draft);
    assert_eq!(run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap_err().code, "RESERVATION_EXPIRED");
}

#[test]
fn drafts_are_checked() {
    let mut b = board("B1", Certainty::BookableNow);
    b.blocked_ranges.push(BlockedRange { start: "2026-11-15".into(), end: "2026-11-20".into(), kind: BlockKind::Booked });
    let boards = world(vec![b]);
    let mut ctx = Ctx::new(now0(), &boards, &[]);
    let mut d = draft("B1");
    assert_eq!(create_campaign(&mut ctx, "a", "x", &[d.clone()], false).unwrap_err().code, "UNAVAILABLE");
    d.start = "2026-10-27".into();
    assert_eq!(create_campaign(&mut ctx, "a", "x", &[d.clone()], false).unwrap_err().code, "TOO_SOON");
    d.start = "2026-12-01".into();
    d.period_days = 3;
    assert_eq!(create_campaign(&mut ctx, "a", "x", &[d.clone()], false).unwrap_err().code, "BAD_PERIOD");
    d.period_days = 30;
    d.start = "2027-12-20".into(); // the licence ends 2028-01-01
    assert_eq!(create_campaign(&mut ctx, "a", "x", &[d], false).unwrap_err().code, "LICENCE_ENDS");
    assert_eq!(create_campaign(&mut ctx, "a", "   ", &[draft("B1")], false).unwrap_err().code, "UNAVAILABLE"); // dates are checked before the name
}

#[test]
fn a_photo_from_elsewhere_is_rejected_at_once() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::ReserveSlot { pid: pid.clone() }).unwrap();
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    run(&boards, now, &mut c, Action::SubmitArtwork { pid: pid.clone(), file_name: None, file_key: None }).unwrap();
    advance(&boards, &mut now, &mut c, at_hour(START, 10));
    assert_eq!(c.placements[0].state, PlacementState::AwaitingStartProof);
    let far = Action::SubmitEvidence { pid: pid.clone(), kind: EvidenceKind::Start, image_key: "k".into(), captured_at: Some(now), lat: Some(12.9), lng: Some(80.0) };
    run(&boards, now, &mut c, far).unwrap();
    assert_eq!(c.placements[0].evidence[0].state, EvidenceState::Rejected);
    assert!(c.placements[0].evidence[0].rejection_reason.as_ref().unwrap().contains("board"));
    // A retake is allowed.
    run(&boards, now, &mut c, good_proof(&boards, now, EvidenceKind::Start, &pid)).unwrap();
    assert_eq!(c.placements[0].evidence.len(), 2);
}

#[test]
fn missing_proof_is_flagged_and_pay_stays_pending() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::ReserveSlot { pid: pid.clone() }).unwrap();
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    run(&boards, now, &mut c, Action::SubmitArtwork { pid, file_name: None, file_key: None }).unwrap();
    advance(&boards, &mut now, &mut c, at_hour(START, 9) + 25 * HOUR);
    let p = &c.placements[0];
    assert_eq!(p.evidence.last().unwrap().state, EvidenceState::Missing);
    assert_eq!(p.payouts.first.state, PayoutState::Pending);
}

#[test]
fn a_dispute_holds_only_that_boards_final_half() {
    let boards = world(vec![board("B1", Certainty::BookableNow)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::ReserveSlot { pid: pid.clone() }).unwrap();
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    run(&boards, now, &mut c, Action::SubmitArtwork { pid: pid.clone(), file_name: None, file_key: None }).unwrap();
    advance(&boards, &mut now, &mut c, at_hour(START, 10));
    for (kind, when) in [(EvidenceKind::Start, at_hour(START, 10)), (EvidenceKind::End, at_hour("2026-12-10", 10))] {
        advance(&boards, &mut now, &mut c, when);
        run(&boards, now, &mut c, good_proof(&boards, now, kind, &pid)).unwrap();
        let ev = c.placements[0].evidence.last().unwrap().id.clone();
        run(&boards, now, &mut c, Action::DecideEvidence { pid: pid.clone(), evidence_id: ev, approve: true, reason: None, reviewer: "admin".into() }).unwrap();
    }
    assert_eq!(c.placements[0].state, PlacementState::InReview);
    run(&boards, now, &mut c, Action::RaiseDispute { pid: pid.clone(), reason: DisputeReason::NotLive, description: "Not up".into() }).unwrap();
    assert_eq!(c.placements[0].payouts.r#final.state, PayoutState::HeldDispute);
    let fx = run(&boards, now, &mut c, Action::ResolveDispute { pid, resolution: Resolution::PartialRefund, refund_pct: 40 }).unwrap();
    let p = &c.placements[0];
    assert_eq!(p.state, PlacementState::Completed);
    assert_eq!(p.dispute.as_ref().unwrap().refunded, Some(12_000_00));
    assert_eq!(p.payouts.r#final.amount, 18_000_00);
    assert_eq!(p.payouts.r#final.state, PayoutState::Released);
    assert!(fx.iter().any(|e| matches!(e, Effect::RefundPayment { amount, .. } if *amount == 12_000_00)));
}

#[test]
fn late_yes_never_captures() {
    let boards = world(vec![board("B1", Certainty::OwnerConfirms)]);
    let mut now = now0();
    let mut c = new_campaign(&boards, &["B1"]);
    let pid = c.placements[0].id.clone();
    run(&boards, now, &mut c, Action::Authorise { provider_ref: None }).unwrap();
    advance_by(&boards, &mut now, &mut c, 25 * HOUR);
    run(&boards, now, &mut c, Action::OwnerReply { pid: pid.clone(), reply: OwnerReply::Confirm, alternate_start: None }).unwrap();
    assert_eq!(c.placements[0].state, PlacementState::Expired);
    assert_eq!(c.payment.state, PaymentState::AuthReleased);
    run(&boards, now, &mut c, Action::OfferAgain { pid }).unwrap();
    assert!(c.placements[0].offered_again);
}

fn advance_by(boards: &HashMap<String, Board>, now: &mut i64, c: &mut Campaign, delta: i64) -> Vec<Effect> {
    let target = *now + delta;
    advance(boards, now, c, target)
}
