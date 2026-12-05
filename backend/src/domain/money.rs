/// Money is whole paise everywhere.
pub type Money = i64;

/// `amount * bps / 10000`, rounded half up. `bps` is a rate in basis points.
pub fn mul_bps(amount: Money, bps: i64) -> Money {
    (amount * bps + 5000).div_euclid(10000)
}

pub fn to_bps(rate: f64) -> i64 {
    (rate * 10000.0).round() as i64
}

/// "₹1,23,456" (Indian digit grouping), with paise only when there are some.
pub fn format_money(paise: Money) -> String {
    let sign = if paise < 0 { "-" } else { "" };
    let abs = paise.abs();
    let (r, p) = (abs / 100, abs % 100);
    let s = r.to_string();
    let grouped = if s.len() <= 3 {
        s
    } else {
        let (head, tail) = s.split_at(s.len() - 3);
        let mut out = String::new();
        for (i, ch) in head.chars().rev().enumerate() {
            if i > 0 && i % 2 == 0 {
                out.push(',');
            }
            out.push(ch);
        }
        format!("{},{}", out.chars().rev().collect::<String>(), tail)
    };
    if p == 0 { format!("{sign}₹{grouped}") } else { format!("{sign}₹{grouped}.{p:02}") }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rounds_half_up() {
        assert_eq!(mul_bps(28_000_00, 500), 1_400_00);
        assert_eq!(mul_bps(1, 5000), 1);
        assert_eq!(mul_bps(1, 4999), 0);
    }
    #[test]
    fn formats_indian_grouping() {
        assert_eq!(format_money(123_456_00), "₹1,23,456");
        assert_eq!(format_money(60_000_00), "₹60,000");
        assert_eq!(format_money(1_050), "₹10.50");
        assert_eq!(format_money(0), "₹0");
    }
}
