//! Product constants. Every number is a placeholder until confirmed with a CA and operations.
pub const GST_RATE: f64 = 0.18;
pub const PLATFORM_FEE_RATE: f64 = 0.05; // of rent
pub const SLOT_RESERVATION_MINUTES: i64 = 10;
pub const CONFIRMATION_DEADLINE_HOURS: i64 = 24;
pub const CONFIRMATION_DEADLINE_DAYS: i64 = 1;
pub const AUTH_VALIDITY_HOURS: i64 = 72; // must be >= deadline + 24
pub const LADDER_REMINDER_AFTER_H: i64 = 2;
pub const LADDER_CALL_AFTER_H: i64 = 6;
pub const LADDER_HUMAN_TASK_AFTER_H: i64 = 12;
pub const REVIEW_WINDOW_HOURS: i64 = 48;
pub const START_PROOF_GRACE_H: i64 = 24;
pub const END_PROOF_GRACE_H: i64 = 24;
pub const ARTWORK_REVIEW_DAYS: i64 = 2;
pub const PRINT_DAYS: i64 = 5;
pub const INSTALL_DAYS: i64 = 1;
pub const DIGITAL_SCHEDULE_DAYS: i64 = 1;
pub const ENQUIRY_REPLY_HOURS: i64 = 6;
pub const ARTWORK_REVIEW_HOURS: i64 = 2;
pub const MESSAGE_DELIVERED_MINUTES: i64 = 1;
pub const GO_LIVE_HOUR: i64 = 9; // IST
pub const MIN_DAYS: i64 = 7;
pub const MAX_DAYS: i64 = 180;
pub const CAMPAIGN_NAME_MAX: usize = 60;
/// Start and end proof photos must be taken this close to the board (metres) and this recently (hours).
pub const PROOF_MAX_DISTANCE_M: f64 = 250.0;
pub const PROOF_MAX_AGE_H: i64 = 24;
/// Owner's share is rent less this platform share (kept equal to the fee charged to advertisers).
pub const OWNER_FEE: f64 = 0.05;

pub const DELIVERY_REMEDY: [(&str, &str); 3] = [
    ("Installed late", "Your run is extended by the days lost, or those days are refunded."),
    ("Taken down early", "The days not shown are refunded, or re-run on another board of the same kind, your choice."),
    ("Not shown, or not as promised", "Raise an issue after the end proof. Only that board's final half of the rent stays held until it is settled."),
];
