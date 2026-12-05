pub mod account;
pub mod admin;
pub mod boards;
pub mod campaigns;
pub mod chat;
pub mod common;
pub mod hooks;
pub mod media;
pub mod owner;

use crate::state::AppState;
use axum::{extract::{DefaultBodyLimit, State}, http::{header, HeaderValue, Method}, routing::get, Json, Router};
use serde_json::{json, Value};
use tower_http::{compression::CompressionLayer, cors::CorsLayer, trace::TraceLayer};

async fn health() -> Json<Value> { Json(json!({"status": "ok", "service": "adsonly-api", "version": env!("CARGO_PKG_VERSION")})) }

async fn ready(State(st): State<AppState>) -> (axum::http::StatusCode, Json<Value>) {
    let db = sqlx::query("SELECT 1").execute(&st.db).await.is_ok();
    let code = if db { axum::http::StatusCode::OK } else { axum::http::StatusCode::SERVICE_UNAVAILABLE };
    (code, Json(json!({"database": db, "search": st.search.healthy().await, "redis": st.redis.is_some(), "paymentsLive": st.payments.live(), "paymentProvider": st.payments.name()})))
}

pub fn router(st: AppState) -> Router {
    let origins: Vec<HeaderValue> = st.cfg.frontend_urls.iter().filter_map(|o| o.parse().ok()).collect();
    let cors = CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::PATCH, Method::DELETE, Method::OPTIONS])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::ACCEPT]);

    let api = Router::new()
        .merge(account::routes())
        .merge(boards::routes())
        .merge(campaigns::routes())
        .merge(chat::routes())
        .merge(owner::routes())
        .merge(admin::routes())
        .merge(media::routes())
        .merge(hooks::routes());

    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .nest("/api/v1", api)
        .layer(DefaultBodyLimit::max(45 * 1024 * 1024))
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(st)
}
