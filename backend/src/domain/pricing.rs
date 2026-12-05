//! The single source of truth for money. Every amount shown or charged comes from [`price_breakdown`].
use super::config::{GST_RATE, PLATFORM_FEE_RATE};
use super::money::{format_money, mul_bps, to_bps, Money};
use super::types::{Board, DesignPackage, ServiceSel};
use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LineKind { Rent, Design, Printing, Installation, Removal, PlatformFee, Gst }

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PriceLine {
    pub id: String,
    pub placement_id: String,
    pub board_name: String,
    pub kind: LineKind,
    pub label: String,
    pub amount: Money,
    pub formula: String,
}

#[derive(Debug, Clone)]
pub struct DraftPlacement {
    pub id: String,
    pub board_id: String,
    pub periods: i64,
    pub period_days: i64,
    pub services: ServiceSel,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacementPrice { pub rent: Money, pub subtotal: Money, pub lines: Vec<PriceLine> }

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PriceBreakdown {
    pub lines: Vec<PriceLine>,
    pub subtotal: Money,
    pub gst: Money,
    pub total: Money,
    pub per_placement: HashMap<String, PlacementPrice>,
}

/// A listed rate (7 or 30 days) is used as listed; any other length is the 30-day rent pro rata, rounded to the paisa.
pub fn rent_for(board: &Board, period_days: i64) -> Result<Money, String> {
    if let Some(e) = board.rate_card.iter().find(|r| r.period_days == period_days) {
        return Ok(e.rent);
    }
    let month = board.rate_card.iter().find(|r| r.period_days == 30).ok_or_else(|| format!("{} has no 30-day rate", board.id))?;
    Ok((month.rent as f64 * period_days as f64 / 30.0).round() as i64)
}

pub fn monthly_rent(board: &Board) -> Money {
    board.rate_card.iter().find(|r| r.period_days == 30).map(|r| r.rent).unwrap_or(0)
}

/// Integer paise throughout; half-up rounding on the GST line and the platform fee.
pub fn price_breakdown(
    placements: &[DraftPlacement],
    boards: &HashMap<String, Board>,
    packages: &[DesignPackage],
) -> Result<PriceBreakdown, String> {
    let mut lines: Vec<PriceLine> = Vec::new();
    let mut per_placement = HashMap::new();
    let fee_bps = to_bps(PLATFORM_FEE_RATE);

    for p in placements {
        let board = boards.get(&p.board_id).ok_or_else(|| format!("unknown board {}", p.board_id))?;
        let area = (board.size_ft.w * board.size_ft.h).round() as i64;
        let mut mine: Vec<PriceLine> = Vec::new();
        let mut push = |kind: LineKind, label: String, amount: Money, formula: String| {
            mine.push(PriceLine { id: format!("{}:{:?}", p.id, kind), placement_id: p.id.clone(), board_name: board.locality.clone(), kind, label, amount, formula });
        };

        let unit = rent_for(board, p.period_days)?;
        let rent = unit * p.periods;
        let days = p.period_days * p.periods;
        push(
            LineKind::Rent,
            format!("Rent · {days} days"),
            rent,
            if p.periods == 1 { format!("{} for {} days", format_money(unit), p.period_days) } else { format!("{} × {} periods of {} days", format_money(unit), p.periods, p.period_days) },
        );

        if let Some(pkg) = p.services.design.as_ref().and_then(|d| packages.iter().find(|x| &x.id == d)) {
            push(LineKind::Design, format!("Design · {}", pkg.name), pkg.price, format!("Fixed package price, {}", pkg.provider));
        }
        let sr = &board.service_rates;
        if p.services.printing {
            if let Some(r) = sr.printing_per_sq_ft {
                push(LineKind::Printing, "Printing".into(), area * r, format!("{}/sq ft × {} sq ft", format_money(r), area));
            }
        }
        if p.services.mounting {
            if let Some(r) = sr.mounting_per_sq_ft {
                push(LineKind::Installation, "Installation".into(), area * r, format!("{}/sq ft × {} sq ft", format_money(r), area));
            }
        }
        if p.services.removal {
            if let Some(r) = sr.removal_per_sq_ft {
                push(LineKind::Removal, "Removal".into(), area * r, format!("{}/sq ft × {} sq ft", format_money(r), area));
            }
        }
        push(LineKind::PlatformFee, "Platform fee".into(), mul_bps(rent, fee_bps), format!("{}% of rent ({})", fee_bps as f64 / 100.0, format_money(rent)));

        let subtotal = mine.iter().map(|l| l.amount).sum();
        lines.extend(mine.iter().cloned());
        per_placement.insert(p.id.clone(), PlacementPrice { rent, subtotal, lines: mine });
    }

    let subtotal: Money = lines.iter().map(|l| l.amount).sum();
    let gst_bps = to_bps(GST_RATE);
    let gst = mul_bps(subtotal, gst_bps);
    lines.push(PriceLine {
        id: "GST".into(),
        placement_id: String::new(),
        board_name: String::new(),
        kind: LineKind::Gst,
        label: format!("GST {}%", gst_bps as f64 / 100.0),
        amount: gst,
        formula: format!("{}% of {}", gst_bps as f64 / 100.0, format_money(subtotal)),
    });
    Ok(PriceBreakdown { lines, subtotal, gst, total: subtotal + gst, per_placement })
}

/// D3: first half = floor(rent / 2), final = rent − first. No rounding loss.
pub fn split_rent(rent: Money) -> (Money, Money) {
    let first = rent.div_euclid(2);
    (first, rent - first)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::types::*;

    pub fn board(id: &str, rent30: Money) -> Board {
        Board {
            id: id.into(), owner_id: None, owner_company: None, name: id.into(), format: Format::Static, lit: Lit::Front,
            locality: "Adyar".into(), city: "Chennai".into(), lat: 13.0, lng: 80.25,
            size_ft: SizeFt { w: 20.0, h: 10.0 }, photos: vec![],
            rate_card: vec![RateEntry { period_days: 30, rent: rent30 }],
            included: vec![], excluded: vec![],
            service_rates: ServiceRates { printing_per_sq_ft: Some(1200), mounting_per_sq_ft: Some(600), removal_per_sq_ft: Some(400), provider_name: "x".into() },
            certainty: Certainty::BookableNow, certainty_confirmed_at: "2026-10-24".into(),
            licence: Licence { state: LicenceState::Checked, number: Some("L1".into()), issuer: None, valid_to: Some("2028-01-01".into()), checked_on: None },
            reach: ReachInfo::NoReliableData, context: vec![], area: Area::default(),
            site: SiteInfo { facing: "n".into(), road_type: "r".into(), speed_kmh: 30.0, viewing_distance_m: 50.0, lighting: "l".into() },
            creative: CreativeSpec::Static { print_mm: SizeFt { w: 1.0, h: 1.0 }, bleed_mm: 0.0, file: "f".into(), material: "m".into() },
            blocked_ranges: vec![],
        }
    }

    #[test]
    fn matches_the_booking_flow_video() {
        // 14 days of a ₹60,000/month board is not the video board; use ₹28,000 for 14 days via the 7-day rate.
        let mut b = board("B", 60_000_00);
        b.rate_card.push(RateEntry { period_days: 14, rent: 28_000_00 });
        let boards = HashMap::from([("B".to_string(), b)]);
        let d = DraftPlacement { id: "P".into(), board_id: "B".into(), periods: 1, period_days: 14, services: ServiceSel::default() };
        let pb = price_breakdown(&[d], &boards, &[]).unwrap();
        assert_eq!(pb.subtotal, 28_000_00 + 1_400_00);
        assert_eq!(pb.gst, 5_292_00);
        assert_eq!(pb.total, 34_692_00);
    }

    #[test]
    fn pro_rata_and_services() {
        let boards = HashMap::from([("B".to_string(), board("B", 30_000_00))]);
        assert_eq!(rent_for(&boards["B"], 10).unwrap(), 10_000_00);
        let d = DraftPlacement { id: "P".into(), board_id: "B".into(), periods: 1, period_days: 30, services: ServiceSel { design: None, printing: true, mounting: true, removal: false } };
        let pb = price_breakdown(&[d], &boards, &[]).unwrap();
        // 200 sq ft × (₹12 + ₹6) per sq ft, as paise rates.
        assert_eq!(pb.per_placement["P"].lines.iter().find(|l| l.kind == LineKind::Printing).unwrap().amount, 200 * 1200);
        assert_eq!(pb.total, pb.subtotal + pb.gst);
    }

    #[test]
    fn halves_lose_nothing() {
        for rent in [1, 2, 3, 9_999_99, 6_000_001] {
            let (a, b) = split_rent(rent);
            assert_eq!(a + b, rent);
            assert!(b >= a);
        }
    }
}
