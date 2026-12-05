//! The booking domain: pricing, the placement state machine, payouts and the clock rules.
//! Pure code (no database, no network). Anything that must touch the outside world is returned
//! as an [`engine::Effect`] for the service layer to carry out after the change is saved.
pub mod config;
pub mod dates;
pub mod engine;
pub mod money;
pub mod pricing;
pub mod types;
pub mod listing;
#[cfg(test)]
mod engine_tests;
