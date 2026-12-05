//! Database access. Queries are runtime-checked (no live database is needed to build).
use crate::{domain::{engine::{campaign_status, next_due}, types::*}, error::{AppError, Res}};
use chrono::{NaiveDate, Utc};
use serde_json::Value;
use sqlx::{types::Json, PgConnection, Row};
use std::collections::HashMap;

pub fn now_ms() -> i64 { Utc::now().timestamp_millis() }

fn d(date: NaiveDate) -> String { date.format("%Y-%m-%d").to_string() }
fn parse_d(s: &str) -> Res<NaiveDate> { NaiveDate::parse_from_str(s, "%Y-%m-%d").map_err(|_| AppError::BadRequest(format!("'{s}' is not a date (use YYYY-MM-DD)"))) }

// ---- Boards ------------------------------------------------------------------------------------

/// Boards by id, with their uploaded photos and every blocked day: the seed's, the owner's, and other campaigns' holds.
pub async fn load_boards(c: &mut PgConnection, ids: &[String], exclude_campaign: Option<&str>) -> Res<HashMap<String, Board>> {
    if ids.is_empty() { return Ok(HashMap::new()); }
    let rows = sqlx::query("SELECT b.id, b.owner_id, b.data, NULLIF(u.company_name, '') AS company FROM boards b LEFT JOIN users u ON u.id = b.owner_id WHERE b.id = ANY($1)").bind(ids).fetch_all(&mut *c).await?;
    let mut boards: HashMap<String, Board> = HashMap::new();
    for r in rows {
        let mut b: Board = serde_json::from_value(r.get::<Value, _>("data")).map_err(|e| AppError::Internal(anyhow::anyhow!("board {} is unreadable: {e}", r.get::<String, _>("id"))))?;
        b.id = r.get("id");
        b.owner_id = r.get::<Option<uuid::Uuid>, _>("owner_id").map(|u| u.to_string());
        b.owner_company = r.get::<Option<String>, _>("company");
        b.blocked_ranges.clear();
        boards.insert(b.id.clone(), b);
    }
    let photos = sqlx::query("SELECT board_id, object_key, taken_on FROM board_photos WHERE board_id = ANY($1) ORDER BY is_cover DESC, position, created_at").bind(ids).fetch_all(&mut *c).await?;
    for r in photos {
        let id: String = r.get("board_id");
        if let Some(b) = boards.get_mut(&id) {
            b.photos.insert(b.photos.iter().take_while(|p| p.url.is_some()).count(), Photo { tone: 0, taken_on: d(r.get("taken_on")), url: Some(r.get("object_key")) });
        }
    }
    let blocks = sqlx::query(
        r#"SELECT board_id, start_date, end_date, kind FROM board_blocks WHERE board_id = ANY($1) AND end_date >= CURRENT_DATE - 1
           UNION ALL
           SELECT board_id, start_date, end_date,
                  CASE WHEN state IN ('RESERVED', 'AWAITING_OWNER') THEN 'HELD' ELSE 'BOOKED' END
             FROM placements
            WHERE board_id = ANY($1) AND ($2::text IS NULL OR campaign_id <> $2) AND end_date >= CURRENT_DATE - 1
              AND state IN ('RESERVED', 'AWAITING_OWNER', 'CONFIRMED', 'CREATIVE_PENDING', 'INSTALL_SCHEDULED', 'AWAITING_START_PROOF', 'LIVE', 'AWAITING_END_PROOF', 'IN_REVIEW', 'DISPUTED')"#,
    ).bind(ids).bind(exclude_campaign).fetch_all(&mut *c).await?;
    for r in blocks {
        let id: String = r.get("board_id");
        if let Some(b) = boards.get_mut(&id) {
            let kind = if r.get::<String, _>("kind") == "BOOKED" { BlockKind::Booked } else { BlockKind::Held };
            b.blocked_ranges.push(BlockedRange { start: d(r.get("start_date")), end: d(r.get("end_date")), kind });
        }
    }
    for b in boards.values_mut() { b.blocked_ranges.sort_by(|a, z| a.start.cmp(&z.start)); }
    Ok(boards)
}

pub async fn live_board_ids(c: &mut PgConnection) -> Res<Vec<String>> {
    Ok(sqlx::query_scalar("SELECT id FROM boards WHERE status = 'LIVE' ORDER BY id").fetch_all(c).await?)
}

pub async fn upsert_board(c: &mut PgConnection, b: &Board, status: &str, owner_ref: Option<&str>) -> Res<()> {
    let mut doc = b.clone();
    doc.blocked_ranges.clear();
    doc.owner_id = None;
    // Photos uploaded to storage are rows of their own; the document keeps only the drawn-scene entries.
    doc.photos.retain(|p| p.url.is_none());
    let owner = b.owner_id.as_deref().and_then(|s| uuid::Uuid::parse_str(s).ok());
    sqlx::query(
        r#"INSERT INTO boards (id, owner_id, owner_ref, status, name, format, lit, locality, city, lat, lng, certainty, rent30, data)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id, status = EXCLUDED.status, name = EXCLUDED.name, format = EXCLUDED.format,
               lit = EXCLUDED.lit, locality = EXCLUDED.locality, city = EXCLUDED.city, lat = EXCLUDED.lat, lng = EXCLUDED.lng,
               certainty = EXCLUDED.certainty, rent30 = EXCLUDED.rent30, data = EXCLUDED.data"#,
    )
    .bind(&b.id).bind(owner).bind(owner_ref).bind(status).bind(&b.name)
    .bind(enum_str(&b.format)).bind(enum_str(&b.lit)).bind(&b.locality).bind(&b.city).bind(b.lat).bind(b.lng)
    .bind(enum_str(&b.certainty)).bind(crate::domain::pricing::monthly_rent(b)).bind(Json(&doc))
    .execute(c).await?;
    Ok(())
}

pub fn enum_str<T: serde::Serialize>(v: &T) -> String {
    serde_json::to_value(v).ok().and_then(|x| x.as_str().map(String::from)).unwrap_or_default()
}

pub async fn design_packages(c: &mut PgConnection) -> Res<Vec<DesignPackage>> {
    let rows = sqlx::query("SELECT id, name, detail, price, provider FROM design_packages WHERE active ORDER BY id").fetch_all(c).await?;
    Ok(rows.into_iter().map(|r| DesignPackage { id: r.get("id"), name: r.get("name"), detail: r.get("detail"), price: r.get("price"), provider: r.get("provider") }).collect())
}

// ---- Campaigns ---------------------------------------------------------------------------------

async fn read_campaign(c: &mut PgConnection, id: &str, lock: bool) -> Res<Option<Campaign>> {
    let sql = format!(
        "SELECT id, advertiser_id, name, multi, payment, (EXTRACT(EPOCH FROM created_at) * 1000)::BIGINT AS created_ms FROM campaigns WHERE id = $1{}",
        if lock { " FOR UPDATE" } else { "" }
    );
    let Some(r) = sqlx::query(&sql).bind(id).fetch_optional(&mut *c).await? else { return Ok(None) };
    let payment: PaymentRecord = serde_json::from_value(r.get::<Value, _>("payment")).map_err(|e| AppError::Internal(e.into()))?;
    let rows = sqlx::query("SELECT data FROM placements WHERE campaign_id = $1 ORDER BY position, id").bind(id).fetch_all(&mut *c).await?;
    let mut placements = Vec::with_capacity(rows.len());
    for p in rows { placements.push(serde_json::from_value::<Placement>(p.get::<Value, _>("data")).map_err(|e| AppError::Internal(e.into()))?); }
    Ok(Some(Campaign { id: r.get("id"), advertiser_id: r.get::<uuid::Uuid, _>("advertiser_id").to_string(), name: r.get("name"), placements, payment, created_at: r.get("created_ms"), multi: r.get("multi") }))
}

pub async fn get_campaign(c: &mut PgConnection, id: &str) -> Res<Option<Campaign>> { read_campaign(c, id, false).await }
pub async fn lock_campaign(c: &mut PgConnection, id: &str) -> Res<Option<Campaign>> { read_campaign(c, id, true).await }

/// Writes the whole campaign: its row, one row per placement, and when the worker must look at it next.
pub async fn save_campaign(c: &mut PgConnection, camp: &Campaign, boards: &HashMap<String, Board>, now: i64) -> Res<()> {
    let adv = uuid::Uuid::parse_str(&camp.advertiser_id).map_err(|e| AppError::Internal(e.into()))?;
    let status = enum_str(&campaign_status(camp));
    let due = next_due(now, camp);
    sqlx::query(
        r#"INSERT INTO campaigns (id, advertiser_id, name, multi, payment, status, next_due_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, to_timestamp($8 / 1000.0))
           ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, payment = EXCLUDED.payment, status = EXCLUDED.status, next_due_at = EXCLUDED.next_due_at"#,
    ).bind(&camp.id).bind(adv).bind(&camp.name).bind(camp.multi).bind(Json(&camp.payment)).bind(status).bind(due).bind(camp.created_at as f64).execute(&mut *c).await?;
    let ids: Vec<String> = camp.placements.iter().map(|p| p.id.clone()).collect();
    sqlx::query("DELETE FROM placements WHERE campaign_id = $1 AND id <> ALL($2)").bind(&camp.id).bind(&ids).execute(&mut *c).await?;
    for (i, p) in camp.placements.iter().enumerate() {
        let owner = boards.get(&p.board_id).and_then(|b| b.owner_id.as_deref()).and_then(|s| uuid::Uuid::parse_str(s).ok());
        let start = parse_d(&p.start)?;
        let end = parse_d(&crate::domain::engine::end_date(p))?;
        sqlx::query(
            r#"INSERT INTO placements (id, campaign_id, board_id, owner_id, state, start_date, end_date, position, data)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               ON CONFLICT (id) DO UPDATE SET board_id = EXCLUDED.board_id, owner_id = EXCLUDED.owner_id, state = EXCLUDED.state,
                   start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, position = EXCLUDED.position, data = EXCLUDED.data"#,
        ).bind(&p.id).bind(&camp.id).bind(&p.board_id).bind(owner).bind(enum_str(&p.state)).bind(start).bind(end).bind(i as i32).bind(Json(p)).execute(&mut *c).await?;
    }
    Ok(())
}

pub async fn delete_campaign(c: &mut PgConnection, id: &str) -> Res<()> {
    sqlx::query("DELETE FROM campaigns WHERE id = $1").bind(id).execute(c).await?;
    Ok(())
}

pub async fn write_audit(c: &mut PgConnection, campaign_id: &str, events: &[AuditEvent]) -> Res<()> {
    for e in events {
        sqlx::query("INSERT INTO audit_events (at, campaign_id, actor, entity, action, meta) VALUES (to_timestamp($1 / 1000.0), $2, $3, $4, $5, $6)")
            .bind(e.at as f64).bind(campaign_id).bind(&e.actor).bind(&e.entity).bind(&e.action).bind(Json(&e.meta)).execute(&mut *c).await?;
    }
    Ok(())
}

pub async fn notify_user(c: &mut PgConnection, user: uuid::Uuid, kind: &str, title: &str, body: &str, data: Value) -> Res<()> {
    sqlx::query("INSERT INTO notifications (user_id, kind, title, body, data) VALUES ($1, $2, $3, $4, $5)").bind(user).bind(kind).bind(title).bind(body).bind(Json(data)).execute(c).await?;
    Ok(())
}

pub async fn enqueue(c: &mut PgConnection, kind: &str, payload: Value) -> Res<()> {
    sqlx::query("INSERT INTO outbox (kind, payload) VALUES ($1, $2)").bind(kind).bind(Json(payload)).execute(c).await?;
    Ok(())
}

/// Serialises work on one board, so two people cannot take the same days at once. Locks are released at commit.
pub async fn lock_boards(c: &mut PgConnection, ids: &[String]) -> Res<()> {
    let mut sorted: Vec<&String> = ids.iter().collect();
    sorted.sort();
    sorted.dedup();
    for id in sorted { sqlx::query("SELECT pg_advisory_xact_lock(hashtext($1))").bind(id).execute(&mut *c).await?; }
    Ok(())
}
