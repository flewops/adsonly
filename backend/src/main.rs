// Amounts are written as rupees then paise (60_000_00 is ₹60,000), which clippy reads as inconsistent grouping.
#![allow(clippy::inconsistent_digit_grouping)]

mod auth;
mod campaigns;
mod config;
mod domain;
mod error;
mod routes;
mod seed;
mod services;
mod state;
mod store;
mod tokens;
mod worker;

use auth::{KeyCache, KeycloakAdmin};
use config::Config;
use services::{notify::{LogNotifier, Notifier, WebhookNotifier}, payments::{Payments, Razorpay, Simulated, Stripe}, search::Search, storage::Storage};
use sqlx::postgres::PgPoolOptions;
use state::AppState;
use std::{sync::Arc, time::Duration};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // A .env beside the binary or in a parent folder is read if there is one; real environment variables win.
    for p in [".env", "../.env", "../../.env"] { if dotenvy::from_filename(p).is_ok() { break; } }
    tracing_subscriber::fmt().with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info,sqlx=warn,tower_http=info".into())).init();

    let cfg = Config::load();
    if cfg.is_production() && cfg.link_secret == "dev-only-change-me" { anyhow::bail!("LINK_SECRET must be set in production"); }
    if cfg.is_production() && cfg.keycloak_service_secret.is_empty() { tracing::warn!("KEYCLOAK_SERVICE_SECRET is empty: switching a user to the owner side will fail"); }

    let db = PgPoolOptions::new().max_connections(20).acquire_timeout(Duration::from_secs(10)).connect(&cfg.database_url).await?;
    sqlx::migrate!("./migrations").run(&db).await?;
    tracing::info!("database ready");

    let redis = match redis::Client::open(cfg.redis_url.as_str()) {
        Ok(c) => match redis::aio::ConnectionManager::new(c).await { Ok(m) => Some(m), Err(e) => { tracing::warn!("redis unavailable: {e}"); None } },
        Err(e) => { tracing::warn!("bad redis url: {e}"); None }
    };

    // Razorpay when its keys are set (rupee cards, UPI, netbanking), else Stripe, else simulated.
    let payments: Arc<dyn Payments> = if !cfg.payments_enabled { tracing::info!("PAYMENTS_ENABLED is off: booking requests are recorded and no money moves"); Arc::new(Simulated) } else if !cfg.razorpay_key_id.is_empty() && !cfg.razorpay_key_secret.is_empty() { Arc::new(Razorpay::new(&cfg.razorpay_key_id, &cfg.razorpay_key_secret)) } else if !cfg.stripe_secret_key.is_empty() { Arc::new(Stripe::new(&cfg.stripe_secret_key)) } else { tracing::warn!("no payment keys: payments are simulated"); Arc::new(Simulated) };
    let notifier: Arc<dyn Notifier> = if cfg.notify_webhook_url.is_empty() { Arc::new(LogNotifier { show_links: !cfg.is_production() }) } else { Arc::new(WebhookNotifier::new(&cfg.notify_webhook_url)) };

    let st = AppState {
        keys: KeyCache::new(cfg.jwks_url()),
        keycloak: Arc::new(KeycloakAdmin::new(&cfg.keycloak_realm)),
        storage: Arc::new(Storage::new(&cfg)),
        search: Arc::new(Search::new(&cfg.meili_host, &cfg.meili_key)),
        cfg: Arc::new(cfg), db, redis, payments, notifier,
    };

    seed::run(&st).await?;
    {
        let st = st.clone();
        tokio::spawn(async move { st.storage.ensure_bucket().await; st.search.setup().await; seed::index_all(&st).await; });
    }
    worker::spawn(st.clone());
    // Audience figures are worked out from map data in the background, a few boards a minute
    if std::env::var("ANALYTICS").map(|v| v != "false").unwrap_or(true) { services::analytics::spawn_refresh(st.clone()); }

    let app = routes::router(st.clone());
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", st.cfg.port)).await?;
    tracing::info!("adsonly api on :{} ({})", st.cfg.port, st.cfg.env);
    axum::serve(listener, app).with_graceful_shutdown(async { let _ = tokio::signal::ctrl_c().await; tracing::info!("shutting down"); }).await?;
    Ok(())
}
