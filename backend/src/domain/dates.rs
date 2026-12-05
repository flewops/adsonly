//! All calendar maths is done in IST (UTC+5:30), so results never depend on the server's zone.
use chrono::{Datelike, Duration, NaiveDate};

pub const HOUR: i64 = 3_600_000;
pub const MINUTE: i64 = 60_000;
const DAY: i64 = 86_400_000;
const IST_MS: i64 = 330 * MINUTE;

/// ISO calendar day, `YYYY-MM-DD`.
pub type IsoDate = String;

fn parse(iso: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(iso, "%Y-%m-%d").ok()
}

pub fn is_valid(iso: &str) -> bool {
    parse(iso).is_some()
}

fn epoch() -> NaiveDate {
    NaiveDate::from_ymd_opt(1970, 1, 1).unwrap()
}

/// Days since 1970-01-01. Panics never: an unparsable date counts as day 0 (callers validate input first).
pub fn day_number(iso: &str) -> i64 {
    parse(iso).map(|d| (d - epoch()).num_days()).unwrap_or(0)
}

pub fn from_day_number(n: i64) -> IsoDate {
    (epoch() + Duration::days(n)).format("%Y-%m-%d").to_string()
}

pub fn add_days(iso: &str, n: i64) -> IsoDate {
    from_day_number(day_number(iso) + n)
}

pub fn diff_days(a: &str, b: &str) -> i64 {
    day_number(a) - day_number(b)
}

pub fn compare(a: &str, b: &str) -> std::cmp::Ordering {
    day_number(a).cmp(&day_number(b))
}

/// IST calendar day of an instant (ms since the Unix epoch).
pub fn iso_of(ms: i64) -> IsoDate {
    from_day_number((ms + IST_MS).div_euclid(DAY))
}

/// The instant for `hour` o'clock IST on a calendar day.
pub fn at_hour(iso: &str, hour: i64) -> i64 {
    day_number(iso) * DAY - IST_MS + hour * HOUR
}

pub fn year_month(iso: &str) -> Option<(i32, u32)> {
    parse(iso).map(|d| (d.year(), d.month()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn day_maths() {
        assert_eq!(add_days("2026-10-31", 1), "2026-11-01");
        assert_eq!(add_days("2026-03-01", -1), "2026-02-28");
        assert_eq!(diff_days("2026-11-12", "2026-11-02"), 10);
    }
    #[test]
    fn ist_boundaries() {
        // 2026-10-26 18:30 UTC is already 27 Oct 00:00 in IST.
        let ms = at_hour("2026-10-27", 0);
        assert_eq!(iso_of(ms), "2026-10-27");
        assert_eq!(iso_of(ms - 1), "2026-10-26");
        assert_eq!(at_hour("2026-10-27", 9) - ms, 9 * HOUR);
    }
}
