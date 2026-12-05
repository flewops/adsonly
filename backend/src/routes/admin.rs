//! Our team's tools: approve listings, decide proof photos, resolve issues, mark payouts paid.
use crate::{
    auth::{Admin, AuthUser},
    campaigns as svc,
    domain::{dates::iso_of, engine::Action, listing::listing_gaps, types::*},
    error::{AppError, Res},
    routes::{boards::reindex, common::*},
    state::AppState,
    store,
};
use axum::{extract::{Path, Query, State}, http::header, response::IntoResponse, routing::{get, post, put}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/admin/stats", get(stats))
        .route("/admin/users", get(users))
        .route("/admin/users/:id/active", put(set_active))
        .route("/admin/boards", get(boards))
        .route("/admin/boards/:id/approve", post(approve))
        .route("/admin/boards/:id/analyse", post(analyse))
        .route("/admin/boards/:id/reject", post(reject))
        .route("/admin/boards/:id/owner", post(assign_owner))
        .route("/admin/proofs", get(proofs))
        .route("/admin/placements/:pid/evidence/:eid/decide", post(decide))
        .route("/admin/disputes", get(disputes))
        .route("/admin/placements/:pid/dispute/resolve", post(resolve))
        .route("/admin/payouts", get(payouts))
        .route("/admin/payouts/:id/paid", post(mark_paid))
        .route("/proofs/:pid/:eid/image", get(proof_image))
}

async fn stats(State(st): State<AppState>, _a: Admin) -> Res<Json<Value>> {
    let one = |sql: &'static str| { let db = st.db.clone(); async move { sqlx::query_scalar::<_, i64>(sql).fetch_one(&db).await } };
    Ok(Json(json!({
        "users": one("SELECT COUNT(*) FROM users").await?, "boardsLive": one("SELECT COUNT(*) FROM boards WHERE status = 'LIVE'").await?,
        "boardsPending": one("SELECT COUNT(*) FROM boards WHERE status = 'PENDING'").await?, "campaigns": one("SELECT COUNT(*) FROM campaigns").await?,
        "proofsWaiting": one("SELECT COUNT(*) FROM placements WHERE state IN ('AWAITING_START_PROOF', 'AWAITING_END_PROOF') AND data->'evidence' @> '[{\"state\": \"UNDER_REVIEW\"}]'::jsonb").await?,
        "disputesOpen": one("SELECT COUNT(*) FROM placements WHERE state = 'DISPUTED'").await?,
        "payoutsQueued": one("SELECT COALESCE(SUM(amount), 0)::BIGINT FROM payout_ledger WHERE status = 'QUEUED'").await?,
        "outboxFailed": one("SELECT COUNT(*) FROM outbox WHERE done_at IS NOT NULL AND last_error LIKE 'gave up%'").await?,
    })))
}

async fn users(State(st): State<AppState>, _a: Admin) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT id, email, role, first_name, last_name, is_active, email_verified, phone_verified, created_at FROM users ORDER BY created_at DESC LIMIT 200").fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"id": r.get::<uuid::Uuid, _>("id"), "email": r.get::<String, _>("email"), "role": r.get::<String, _>("role"), "name": format!("{} {}", r.get::<String, _>("first_name"), r.get::<String, _>("last_name")).trim(), "isActive": r.get::<bool, _>("is_active"), "emailVerified": r.get::<bool, _>("email_verified"), "phoneVerified": r.get::<bool, _>("phone_verified"), "createdAt": r.get::<chrono::DateTime<chrono::Utc>, _>("created_at")})).collect();
    Ok(Json(json!({"users": items})))
}

#[derive(Deserialize)]
struct ActiveIn { active: bool }
async fn set_active(State(st): State<AppState>, Admin(me): Admin, Path(id): Path<uuid::Uuid>, Json(b): Json<ActiveIn>) -> Res<Json<Value>> {
    if id == me.id && !b.active { return Err(AppError::Conflict("You cannot switch off your own account".into())); }
    sqlx::query("UPDATE users SET is_active = $2 WHERE id = $1").bind(id).bind(b.active).execute(&st.db).await?;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct StatusQ { status: Option<String> }

async fn boards(State(st): State<AppState>, _a: Admin, Query(q): Query<StatusQ>) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT id, status, owner_id, owner_ref FROM boards WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC LIMIT 300").bind(q.status.map(|s| s.to_uppercase())).fetch_all(&st.db).await?;
    let ids: Vec<String> = rows.iter().map(|r| r.get("id")).collect();
    let mut conn = st.db.acquire().await?;
    let mut by = store::load_boards(&mut conn, &ids, None).await?;
    let items: Vec<Value> = rows.iter().filter_map(|r| { let id: String = r.get("id"); by.remove(&id).map(|b| { let gaps = listing_gaps(&b); json!({"board": b, "status": r.get::<String, _>("status"), "ownerRef": r.get::<Option<String>, _>("owner_ref"), "listingGaps": gaps}) }) }).collect();
    Ok(Json(json!({"boards": items})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ApproveIn { #[serde(default)] licence_checked: bool, certainty: Option<Certainty> }

/// Works the board's audience figures out again from map data.
async fn analyse(State(st): State<AppState>, _a: Admin, Path(id): Path<String>) -> Res<Json<Value>> {
    let m = crate::services::analytics::analyse_board(&st, &id).await?;
    Ok(Json(json!({"daily": m.daily, "basis": m.basis})))
}

async fn approve(State(st): State<AppState>, _a: Admin, Path(id): Path<String>, Json(b): Json<ApproveIn>) -> Res<Json<Value>> {
    let mut conn = st.db.acquire().await?;
    let mut board = store::load_boards(&mut conn, &[id.clone()], None).await?.remove(&id).ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    // Uploaded photos are rows of their own, so their presence counts here.
    let gaps = listing_gaps(&board);
    if !gaps.is_empty() { return Err(AppError::BadRequest(format!("It still needs: {}", gaps.join(", ")))); }
    if b.licence_checked { board.licence.state = LicenceState::Checked; board.licence.checked_on = Some(iso_of(store::now_ms())); }
    if let Some(c) = b.certainty { board.certainty = c; }
    let owner_ref: Option<String> = sqlx::query_scalar("SELECT owner_ref FROM boards WHERE id = $1").bind(&id).fetch_one(&mut *conn).await?;
    store::upsert_board(&mut conn, &board, "LIVE", owner_ref.as_deref()).await?;
    sqlx::query("UPDATE boards SET review_note = NULL WHERE id = $1").bind(&id).execute(&mut *conn).await?;
    if let Some(o) = board.owner_id.as_deref().and_then(|s| uuid::Uuid::parse_str(s).ok()) {
        store::notify_user(&mut conn, o, "BOARD_LIVE", "Your board is live", &format!("{} is now listed.", board.name), json!({"boardId": id})).await?;
    }
    drop(conn);
    reindex(&st, &id).await;
    Ok(Json(json!({"ok": true, "status": "LIVE"})))
}

#[derive(Deserialize)]
struct NoteIn { note: String }
async fn reject(State(st): State<AppState>, _a: Admin, Path(id): Path<String>, Json(b): Json<NoteIn>) -> Res<Json<Value>> {
    let note = b.note.trim();
    if note.is_empty() { return Err(AppError::BadRequest("Say what is wrong".into())); }
    let owner: Option<Option<uuid::Uuid>> = sqlx::query_scalar("UPDATE boards SET status = 'REJECTED', review_note = $2 WHERE id = $1 RETURNING owner_id").bind(&id).bind(note).fetch_optional(&st.db).await?;
    let owner = owner.ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    if let Some(o) = owner { let mut c = st.db.acquire().await?; store::notify_user(&mut c, o, "BOARD_REJECTED", "Your board needs changes", note, json!({"boardId": id})).await?; }
    reindex(&st, &id).await;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct OwnerIn { email: String }
/// Links a listing (for example a seed board) to an owner's account.
async fn assign_owner(State(st): State<AppState>, _a: Admin, Path(id): Path<String>, Json(b): Json<OwnerIn>) -> Res<Json<Value>> {
    let uid: uuid::Uuid = sqlx::query_scalar("SELECT id FROM users WHERE lower(email) = lower($1)").bind(b.email.trim()).fetch_optional(&st.db).await?.ok_or_else(|| AppError::NotFound("No account with that email".into()))?;
    let mut tx = st.db.begin().await?;
    let r = sqlx::query("UPDATE boards SET owner_id = $2 WHERE id = $1").bind(&id).bind(uid).execute(&mut *tx).await?;
    if r.rows_affected() == 0 { return Err(AppError::NotFound("Board not found".into())); }
    sqlx::query("UPDATE placements SET owner_id = $2 WHERE board_id = $1").bind(&id).bind(uid).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(Json(json!({"ok": true})))
}

// ---- Proof photos -------------------------------------------------------------------------------
async fn proofs(State(st): State<AppState>, _a: Admin) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT p.data, b.name AS board_name, p.campaign_id FROM placements p JOIN boards b ON b.id = p.board_id WHERE p.state IN ('AWAITING_START_PROOF', 'AWAITING_END_PROOF') ORDER BY p.start_date").fetch_all(&st.db).await?;
    let mut out = vec![];
    for r in rows {
        let p: Placement = serde_json::from_value(r.get::<Value, _>("data")).map_err(|e| AppError::Internal(e.into()))?;
        let kind = if p.state == PlacementState::AwaitingStartProof { EvidenceKind::Start } else { EvidenceKind::End };
        if let Some(ev) = crate::domain::engine::current_evidence(&p, kind) {
            if matches!(ev.state, EvidenceState::Submitted | EvidenceState::UnderReview) {
                out.push(json!({"placementId": p.id, "campaignId": r.get::<String, _>("campaign_id"), "boardName": r.get::<String, _>("board_name"), "evidence": ev, "imageUrl": format!("/api/v1/proofs/{}/{}/image", p.id, ev.id)}));
            }
        }
    }
    Ok(Json(json!({"proofs": out})))
}

#[derive(Deserialize)]
struct DecideIn { approve: bool, reason: Option<String> }
async fn decide(State(st): State<AppState>, Admin(a): Admin, Path((pid, eid)): Path<(String, String)>, Json(b): Json<DecideIn>) -> Res<Json<Value>> {
    let cid = campaign_id_of(&st, &pid).await?;
    svc::run(&st, &cid, vec![], |_, _| Ok(Action::DecideEvidence { pid, evidence_id: eid, approve: b.approve, reason: b.reason, reviewer: format!("admin:{}", a.id) })).await?;
    Ok(Json(json!({"ok": true})))
}

/// A proof photo may be seen by the board's owner, the advertiser and our team.
async fn proof_image(State(st): State<AppState>, u: AuthUser, Path((pid, eid)): Path<(String, String)>) -> Res<impl IntoResponse> {
    let cid = campaign_id_of(&st, &pid).await?;
    let mut conn = st.db.acquire().await?;
    let c = store::get_campaign(&mut conn, &cid).await?.ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let p = c.placements.iter().find(|p| p.id == pid).ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let owner: Option<uuid::Uuid> = sqlx::query_scalar("SELECT owner_id FROM boards WHERE id = $1").bind(&p.board_id).fetch_one(&mut *conn).await?;
    if !(u.is_admin() || c.advertiser_id == u.id.to_string() || owner == Some(u.id)) { return Err(AppError::NotFound("Not found".into())); }
    let key = p.evidence.iter().find(|e| e.id == eid).and_then(|e| e.image_key.clone()).ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let o = st.storage.get(&key).await?;
    Ok(([(header::CONTENT_TYPE, o.content_type), (header::CACHE_CONTROL, "private, max-age=300".to_string())], o.bytes))
}

// ---- Issues ---------------------------------------------------------------------------------------
async fn disputes(State(st): State<AppState>, _a: Admin) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT p.data, b.name AS board_name, p.campaign_id FROM placements p JOIN boards b ON b.id = p.board_id WHERE p.state = 'DISPUTED' ORDER BY p.start_date").fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().filter_map(|r| serde_json::from_value::<Placement>(r.get::<Value, _>("data")).ok().map(|p| json!({"placementId": p.id, "campaignId": r.get::<String, _>("campaign_id"), "boardName": r.get::<String, _>("board_name"), "dispute": p.dispute, "finalHalf": p.payouts.r#final.amount}))).collect();
    Ok(Json(json!({"disputes": items})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ResolveIn { resolution: Resolution, #[serde(default)] refund_pct: i64 }
async fn resolve(State(st): State<AppState>, _a: Admin, Path(pid): Path<String>, Json(b): Json<ResolveIn>) -> Res<Json<Value>> {
    let cid = campaign_id_of(&st, &pid).await?;
    svc::run(&st, &cid, vec![], |_, _| Ok(Action::ResolveDispute { pid, resolution: b.resolution, refund_pct: b.refund_pct })).await?;
    Ok(Json(json!({"ok": true})))
}

// ---- Payouts --------------------------------------------------------------------------------------
async fn payouts(State(st): State<AppState>, _a: Admin, Query(q): Query<StatusQ>) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT id, placement_id, campaign_id, recipient, label, amount, status, released_at FROM payout_ledger WHERE ($1::text IS NULL OR status = $1) ORDER BY released_at DESC LIMIT 300").bind(q.status.map(|s| s.to_uppercase())).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"id": r.get::<i64, _>("id"), "placementId": r.get::<String, _>("placement_id"), "campaignId": r.get::<String, _>("campaign_id"), "recipient": r.get::<String, _>("recipient"), "label": r.get::<String, _>("label"), "amount": r.get::<i64, _>("amount"), "status": r.get::<String, _>("status"), "releasedAt": r.get::<chrono::DateTime<chrono::Utc>, _>("released_at")})).collect();
    Ok(Json(json!({"payouts": items})))
}

#[derive(Deserialize)]
struct PaidIn { reference: String }
async fn mark_paid(State(st): State<AppState>, _a: Admin, Path(id): Path<i64>, Json(b): Json<PaidIn>) -> Res<Json<Value>> {
    let r = sqlx::query("UPDATE payout_ledger SET status = 'PAID', paid_ref = $2, paid_at = NOW() WHERE id = $1 AND status = 'QUEUED'").bind(id).bind(b.reference.trim()).execute(&st.db).await?;
    if r.rows_affected() == 0 { return Err(AppError::Conflict("That payout is not waiting to be paid".into())); }
    Ok(Json(json!({"ok": true})))
}
