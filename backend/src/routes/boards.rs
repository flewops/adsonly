//! What anyone can see: the listings, their availability, a price quote, the product's rules, search.
use crate::{
    auth::MaybeAuth,
    domain::{config::*, dates::{add_days, iso_of}, engine::{day_status, earliest_go_live}, listing::listing_gaps, pricing::{price_breakdown, DraftPlacement}, types::*},
    error::{AppError, Res},
    routes::common::*,
    state::AppState,
    store,
};
use axum::{extract::{Path, Query, State}, routing::{get, post}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::collections::HashMap;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/boards", get(list))
        .route("/boards/:id", get(one))
        .route("/boards/:id/availability", get(availability))
        .route("/boards/:id/reviews", get(reviews))
        .route("/boards/:id/view", post(track_view))
        .route("/pricing/quote", post(quote))
        .route("/config/product", get(product))
        .route("/search", get(search))
}

#[derive(Deserialize, Default)]
struct ListQ {
    q: Option<String>, locality: Option<String>, format: Option<String>, lit: Option<String>, certainty: Option<String>, niche: Option<String>,
    sort: Option<String>, limit: Option<i64>, offset: Option<i64>, availability: Option<bool>,
}

const WHERE: &str = r#"status = 'LIVE'
    AND ($1::text IS NULL OR locality = $1) AND ($2::text IS NULL OR format = $2) AND ($3::text IS NULL OR lit = $3)
    AND ($4::text IS NULL OR certainty = $4) AND ($5::text IS NULL OR data->'context' @> to_jsonb($5::text))
    AND ($6::text IS NULL OR position(lower($6) in lower(name || ' ' || locality)) > 0
         OR owner_id IN (SELECT id FROM users WHERE position(lower($6) in lower(COALESCE(company_name, ''))) > 0))"#;

async fn list(State(st): State<AppState>, Query(q): Query<ListQ>) -> Res<Json<Value>> {
    let order = match q.sort.as_deref() { Some("price_asc") => "rent30 ASC, id", Some("price_desc") => "rent30 DESC, id", Some("name") => "name, id", _ => "id" };
    let limit = q.limit.unwrap_or(100).clamp(1, 200);
    let offset = q.offset.unwrap_or(0).max(0);
    let sql = format!("SELECT id FROM boards WHERE {WHERE} ORDER BY {order} LIMIT $7 OFFSET $8");
    let ids: Vec<String> = sqlx::query_scalar(&sql).bind(&q.locality).bind(&q.format).bind(&q.lit).bind(&q.certainty).bind(&q.niche).bind(&q.q).bind(limit).bind(offset).fetch_all(&st.db).await?;
    let total: i64 = sqlx::query_scalar(&format!("SELECT COUNT(*) FROM boards WHERE {WHERE}")).bind(&q.locality).bind(&q.format).bind(&q.lit).bind(&q.certainty).bind(&q.niche).bind(&q.q).fetch_one(&st.db).await?;
    let mut conn = st.db.acquire().await?;
    let mut by_id = store::load_boards(&mut conn, &ids, None).await?;
    let boards: Vec<Board> = ids.iter().filter_map(|i| by_id.remove(i)).map(|mut b| { if q.availability != Some(true) { b.blocked_ranges.clear(); } b }).collect();
    Ok(Json(json!({"boards": boards, "total": total})))
}

async fn one(State(st): State<AppState>, MaybeAuth(u): MaybeAuth, Path(id): Path<String>) -> Res<Json<Value>> {
    let mut conn = st.db.acquire().await?;
    let r = sqlx::query("SELECT status, owner_id, review_note FROM boards WHERE id = $1").bind(&id).fetch_optional(&mut *conn).await?.ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    let status: String = r.get("status");
    let owner: Option<uuid::Uuid> = r.get("owner_id");
    if status != "LIVE" {
        // Unlisted boards are visible to their owner and to admins only.
        let allowed = u.as_ref().map(|u| u.is_admin() || Some(u.id) == owner).unwrap_or(false);
        if !allowed { return Err(AppError::NotFound("Board not found".into())); }
    }
    let b = store::load_boards(&mut conn, &[id.clone()], None).await?.remove(&id).ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    let (avg, count): (Option<f64>, i64) = sqlx::query_as("SELECT AVG(rating)::float8, COUNT(*) FROM reviews WHERE board_id = $1").bind(&id).fetch_one(&mut *conn).await?;
    let mut v = serde_json::to_value(&b).map_err(|e| AppError::Internal(e.into()))?;
    v["status"] = json!(status);
    v["listingGaps"] = json!(listing_gaps(&b));
    v["reviews"] = json!({"average": avg, "count": count});
    Ok(Json(v))
}

#[derive(Deserialize)]
struct RangeQ { from: Option<String>, to: Option<String> }

async fn availability(State(st): State<AppState>, Path(id): Path<String>, Query(q): Query<RangeQ>) -> Res<Json<Value>> {
    let mut conn = st.db.acquire().await?;
    let b = store::load_boards(&mut conn, &[id.clone()], None).await?.remove(&id).ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    let today = iso_of(store::now_ms());
    let from = match q.from { Some(f) => parse_date(&f)?, None => today.clone() };
    let to = match q.to { Some(t) => parse_date(&t)?, None => add_days(&from, 120) };
    let span = crate::domain::dates::diff_days(&to, &from);
    if !(1..=400).contains(&span) { return Err(AppError::BadRequest("Ask for between 1 and 400 days".into())); }
    let days: Vec<Value> = (0..span).map(|i| { let d = add_days(&from, i); json!({"date": d, "status": day_status(&b, &d, &today)}) }).collect();
    Ok(Json(json!({"boardId": id, "from": from, "to": to, "days": days, "checkedOn": b.certainty_confirmed_at})))
}

async fn reviews(State(st): State<AppState>, Path(id): Path<String>) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT r.rating, r.comment, r.owner_reply, r.created_at, u.first_name FROM reviews r JOIN users u ON u.id = r.reviewer_id WHERE r.board_id = $1 ORDER BY r.created_at DESC LIMIT 50").bind(&id).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"rating": r.get::<i32, _>("rating"), "comment": r.get::<Option<String>, _>("comment"), "ownerReply": r.get::<Option<String>, _>("owner_reply"), "createdAt": r.get::<chrono::DateTime<chrono::Utc>, _>("created_at"), "reviewer": r.get::<String, _>("first_name")})).collect();
    Ok(Json(json!({"items": items})))
}

async fn track_view(State(st): State<AppState>, MaybeAuth(u): MaybeAuth, Path(id): Path<String>) -> Res<Json<Value>> {
    sqlx::query("INSERT INTO analytics_events (board_id, user_id, event_type) SELECT id, $2, 'view' FROM boards WHERE id = $1").bind(&id).bind(u.map(|u| u.id)).execute(&st.db).await?;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct QuoteIn { items: Vec<ItemIn> }

/// A price before anyone signs in. The same function prices a real campaign.
async fn quote(State(st): State<AppState>, Json(b): Json<QuoteIn>) -> Res<Json<Value>> {
    if b.items.is_empty() || b.items.len() > 25 { return Err(AppError::BadRequest("Quote between 1 and 25 boards".into())); }
    let ids: Vec<String> = b.items.iter().map(|i| i.board_id.clone()).collect();
    let mut conn = st.db.acquire().await?;
    let boards = store::load_boards(&mut conn, &ids, None).await?;
    let packages = store::design_packages(&mut conn).await?;
    let mut drafts = vec![];
    for (i, it) in b.items.iter().enumerate() {
        if !boards.contains_key(&it.board_id) { return Err(AppError::NotFound(format!("Board {} not found", it.board_id))); }
        if it.period_days < MIN_DAYS || it.periods < 1 || it.period_days * it.periods > MAX_DAYS { return Err(AppError::BadRequest(format!("Choose between {MIN_DAYS} and {MAX_DAYS} days"))); }
        drafts.push(DraftPlacement { id: format!("q{i}"), board_id: it.board_id.clone(), periods: it.periods, period_days: it.period_days, services: it.services.clone() });
    }
    let pb = price_breakdown(&drafts, &boards, &packages).map_err(AppError::BadRequest)?;
    Ok(Json(serde_json::to_value(pb).map_err(|e| AppError::Internal(e.into()))?))
}

async fn product(State(st): State<AppState>) -> Res<Json<Value>> {
    let mut conn = st.db.acquire().await?;
    let packages = store::design_packages(&mut conn).await?;
    let today = iso_of(store::now_ms());
    Ok(Json(json!({
        "gstRate": GST_RATE, "platformFeeRate": PLATFORM_FEE_RATE, "minDays": MIN_DAYS, "maxDays": MAX_DAYS,
        "reservationMinutes": SLOT_RESERVATION_MINUTES, "confirmationHours": CONFIRMATION_DEADLINE_HOURS, "reviewWindowHours": REVIEW_WINDOW_HOURS,
        "earliestStart": {"STATIC": earliest_go_live(&today, Format::Static), "DIGITAL": earliest_go_live(&today, Format::Digital)},
        "deliveryRemedy": DELIVERY_REMEDY.iter().map(|(w, t)| json!({"when": w, "what": t})).collect::<Vec<_>>(),
        "designPackages": packages, "paymentsLive": st.payments.live(),
        "notices": {"payment": if st.payments.live() { Value::Null } else { json!("Payment is not live yet") }},
    })))
}

#[derive(Deserialize)]
struct SearchQ { q: Option<String>, locality: Option<String>, format: Option<String>, limit: Option<i64>, offset: Option<i64> }

fn quote_filter(s: &str) -> String { format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\"")) }

async fn search(State(st): State<AppState>, Query(q): Query<SearchQ>) -> Res<Json<Value>> {
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let offset = q.offset.unwrap_or(0).max(0);
    let mut filters = vec![];
    if let Some(l) = &q.locality { filters.push(format!("locality = {}", quote_filter(l))); }
    if let Some(f) = &q.format { filters.push(format!("format = {}", quote_filter(&f.to_uppercase()))); }
    let text = q.q.clone().unwrap_or_default();
    let mut engine = "search";
    let (ids, total) = match st.search.query(&text, if filters.is_empty() { None } else { Some(filters.join(" AND ")) }, limit, offset).await {
        Some(r) => r,
        None => {
            engine = "database";
            let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM boards WHERE status = 'LIVE' AND ($1::text IS NULL OR locality = $1) AND ($2::text IS NULL OR format = $2) AND ($3 = '' OR position(lower($3) in lower(name || ' ' || locality)) > 0) ORDER BY similarity(name, $3) DESC, id LIMIT $4 OFFSET $5")
                .bind(&q.locality).bind(q.format.as_ref().map(|f| f.to_uppercase())).bind(&text).bind(limit).bind(offset).fetch_all(&st.db).await?;
            let n = ids.len() as i64;
            (ids, n)
        }
    };
    let mut conn = st.db.acquire().await?;
    let mut by_id: HashMap<String, Board> = store::load_boards(&mut conn, &ids, None).await?;
    let boards: Vec<Board> = ids.iter().filter_map(|i| by_id.remove(i)).map(|mut b| { b.blocked_ranges.clear(); b }).collect();
    Ok(Json(json!({"boards": boards, "total": total, "engine": engine})))
}

/// Used after a status change so search follows the database.
pub async fn reindex(st: &AppState, id: &str) {
    let Ok(mut conn) = st.db.acquire().await else { return };
    let live: Option<bool> = sqlx::query_scalar("SELECT status = 'LIVE' FROM boards WHERE id = $1").bind(id).fetch_optional(&mut *conn).await.ok().flatten();
    match live {
        Some(true) => if let Ok(mut m) = store::load_boards(&mut conn, &[id.to_string()], None).await { if let Some(b) = m.remove(id) { st.search.upsert(&[b]).await; } },
        _ => st.search.remove(id).await,
    }
}

