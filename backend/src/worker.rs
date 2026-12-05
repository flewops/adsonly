//! The background loop: moves campaigns along when their time comes, and does the outside work queued by the outbox.
use crate::{campaigns, services::notify::OwnerMessage, state::AppState, store, tokens};
use serde_json::Value;
use sqlx::Row;
use std::time::Duration;

pub fn spawn(st: AppState) {
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(Duration::from_secs(15));
        loop {
            tick.tick().await;
            match campaigns::tick_due(&st).await { Ok(n) if n > 0 => tracing::info!("worker: advanced {n} campaign(s)"), Ok(_) => {}, Err(e) => tracing::error!("worker tick: {e}") }
            if let Err(e) = drain_outbox(&st).await { tracing::error!("worker outbox: {e}"); }
        }
    });
}

const MAX_ATTEMPTS: i32 = 8;

async fn drain_outbox(st: &AppState) -> Result<(), sqlx::Error> {
    let mut tx = st.db.begin().await?;
    let rows = sqlx::query("SELECT id, kind, payload, attempts FROM outbox WHERE done_at IS NULL AND run_at <= NOW() ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED").fetch_all(&mut *tx).await?;
    for r in rows {
        let id: i64 = r.get("id");
        let kind: String = r.get("kind");
        let payload: Value = r.get("payload");
        let attempts: i32 = r.get("attempts");
        match handle(st, &kind, &payload).await {
            Ok(()) => { sqlx::query("UPDATE outbox SET done_at = NOW() WHERE id = $1").bind(id).execute(&mut *tx).await?; }
            Err(e) => {
                tracing::warn!("outbox {id} ({kind}) failed: {e}");
                if attempts + 1 >= MAX_ATTEMPTS {
                    sqlx::query("UPDATE outbox SET done_at = NOW(), attempts = attempts + 1, last_error = $2 WHERE id = $1").bind(id).bind(format!("gave up: {e}")).execute(&mut *tx).await?;
                } else {
                    // Back off: 30 s, 1 min, 2 min, ...
                    sqlx::query("UPDATE outbox SET attempts = attempts + 1, last_error = $2, run_at = NOW() + make_interval(secs => $3) WHERE id = $1")
                        .bind(id).bind(e.to_string()).bind(30.0 * 2f64.powi(attempts)).execute(&mut *tx).await?;
                }
            }
        }
    }
    tx.commit().await
}

async fn handle(st: &AppState, kind: &str, p: &Value) -> Result<(), crate::error::AppError> {
    let cid = p["campaignId"].as_str().unwrap_or_default();
    match kind {
        "OWNER_MESSAGE" => owner_message(st, p).await,
        "PAYMENT_CAPTURE" => { let r = provider_ref(st, cid).await?; st.payments.capture(&r, p["amount"].as_i64().unwrap_or(0)).await }
        "PAYMENT_RELEASE" => { let r = provider_ref(st, cid).await?; st.payments.release(&r).await }
        "PAYMENT_REFUND" => { let r = provider_ref(st, cid).await?; st.payments.refund(&r, p["amount"].as_i64().unwrap_or(0)).await }
        other => { tracing::warn!("outbox: unknown kind {other}"); Ok(()) }
    }
}

async fn provider_ref(st: &AppState, cid: &str) -> Result<String, crate::error::AppError> {
    let v: Option<Option<String>> = sqlx::query_scalar("SELECT payment->>'providerRef' FROM campaigns WHERE id = $1").bind(cid).fetch_optional(&st.db).await?;
    v.flatten().ok_or_else(|| crate::error::AppError::Conflict("no payment reference on this campaign".into()))
}

async fn owner_message(st: &AppState, p: &Value) -> Result<(), crate::error::AppError> {
    let (cid, pid, kind) = (p["campaignId"].as_str().unwrap_or_default(), p["placementId"].as_str().unwrap_or_default(), p["kind"].as_str().unwrap_or("REQUEST"));
    let mut conn = st.db.acquire().await?;
    let Some(camp) = store::get_campaign(&mut conn, cid).await? else { return Ok(()) };
    let Some(pl) = camp.placements.iter().find(|x| x.id == pid) else { return Ok(()) };
    // A reminder for a request that was answered in the meantime is not sent.
    if kind != "REQUEST" && pl.state != crate::domain::types::PlacementState::AwaitingOwner { return Ok(()) };
    let boards = store::load_boards(&mut conn, &[pl.board_id.clone()], None).await?;
    let Some(board) = boards.get(&pl.board_id) else { return Ok(()) };
    let owner = match board.owner_id.as_deref().and_then(|s| uuid::Uuid::parse_str(s).ok()) {
        Some(u) => sqlx::query("SELECT first_name, phone FROM users WHERE id = $1").bind(u).fetch_optional(&mut *conn).await?.map(|r| (r.get::<String, _>("first_name"), r.get::<Option<String>, _>("phone"))),
        None => None,
    };
    let deadline_secs = pl.ladder.as_ref().map(|l| l.deadline_at / 1000).unwrap_or(0);
    let token = tokens::sign_reply(&st.cfg.link_secret, pid, deadline_secs + 7 * 86_400);
    let (name, phone) = owner.unwrap_or_default();
    let end = crate::domain::engine::end_date(pl);
    let text = match kind {
        "REMINDER" => format!("Reminder: a booking request for {} ({} to {}) is waiting for your reply.", board.name, pl.start, end),
        "CALL" => format!("We are calling you about a booking request for {}.", board.name),
        "HUMAN_TASK" => format!("A person from our team will call you about the booking request for {}.", board.name),
        _ => format!("New booking request for {}: {} to {}. Reply yes or no, there is nothing to install.", board.name, pl.start, end),
    };
    let msg = OwnerMessage {
        kind: match kind { "REMINDER" => "REMINDER", "CALL" => "CALL", "HUMAN_TASK" => "HUMAN_TASK", _ => "REQUEST" },
        phone, name, board_name: board.name.clone(), text, reply_url: format!("{}/r/{}", st.cfg.public_app_url.trim_end_matches('/'), token),
    };
    st.notifier.send(&msg).await.map_err(crate::error::AppError::Upstream)
}
