use super::dates::compare;
use super::types::{Board, LicenceState};
use std::cmp::Ordering;

/// The completeness gate: what a listing must carry before it can go live. An empty list means it can be published.
pub fn listing_gaps(b: &Board) -> Vec<&'static str> {
    let mut gaps = Vec::new();
    if !(b.size_ft.w > 0.0 && b.size_ft.h > 0.0) { gaps.push("size"); }
    if b.photos.first().map(|p| p.taken_on.is_empty()).unwrap_or(true) { gaps.push("a dated photo"); }
    if !b.rate_card.iter().any(|r| r.period_days == 30 && r.rent > 0) { gaps.push("a 30-day rate"); }
    if b.included.is_empty() { gaps.push("what the rent includes"); }
    if b.licence.number.as_deref().unwrap_or("").is_empty() { gaps.push("the licence number"); }
    if b.licence.valid_to.is_none() { gaps.push("the licence validity"); }
    if b.certainty_confirmed_at.is_empty() { gaps.push("when availability was last checked"); }
    gaps
}

/// True when the licence is valid on every day of a run ending (exclusive) on `end`.
pub fn licence_covers(b: &Board, end_exclusive: &str) -> bool {
    if b.licence.state == LicenceState::Expired { return false; }
    match &b.licence.valid_to {
        Some(v) => compare(&super::dates::add_days(end_exclusive, -1), v) != Ordering::Greater,
        None => false,
    }
}
