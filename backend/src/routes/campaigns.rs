//! The advertiser's side: build a campaign, hold the money, send artwork, confirm delivery or raise an issue.
use crate::{
    auth::AuthUser,
    campaigns as svc,
    domain::{engine::{apply, Action, Ctx, DraftInput}, types::*},
    error::{AppError, Res},
    routes::common::*,
    state::AppState,
    store,
};
use axum::{extract::{Multipart, Path, Query, State}, http::header, response::IntoResponse, routing::{get, post}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/campaigns", get(list).post(create))
        .route("/campaigns/:cid", get(one).patch(rename))
        .route("/campaigns/:cid/events", get(events))
        .route("/campaigns/:cid/authorise", post(authorise))
        .route("/campaigns/:cid/cancel", post(cancel))
        .route("/campaigns/:cid/placements", post(add_placement))
        .route("/campaigns/:cid/placements/:pid", axum::routing::put(update_placement).delete(remove_placement))
        .route("/campaigns/:cid/placements/:pid/reserve", post(reserve))
        .route("/campaigns/:cid/placements/:pid/enquiry", post(enquiry))
        .route("/campaigns/:cid/placements/:pid/cancel", post(cancel_placement))
        .route("/campaigns/:cid/placements/:pid/drop", post(drop_placement))
        .route("/campaigns/:cid/placements/:pid/swap", post(swap))
        .route("/campaigns/:cid/placements/:pid/accept-dates", post(accept_dates))
        .route("/campaigns/:cid/placements/:pid/artwork", post(upload_artwork).get(download_artwork))
        .route("/campaigns/:cid/placements/:pid/confirm-delivery", post(confirm_delivery))
        .route("/campaigns/:cid/placements/:pid/dispute", post(dispute))
        .route("/campaigns/:cid/placements/:pid/review", post(review))
}

fn own(u: &AuthUser, c: &Campaign) -> Res<()> {
    if c.advertiser_id == u.id.to_string() || u.is_admin() { Ok(()) } else { Err(AppError::NotFound("Campaign not found".into())) }
}

async fn finish(st: &AppState, a: svc::Applied) -> Res<Json<Value>> {
    match a.campaign {
        Some(c) => Ok(Json(campaign_view(st, &c).await?)),
        None => Ok(Json(json!({"deleted": true}))),
    }
}

async fn load(st: &AppState, u: &AuthUser, cid: &str) -> Res<Campaign> {
    let mut conn = st.db.acquire().await?;
    let c = store::get_campaign(&mut conn, cid).await?.ok_or_else(|| AppError::NotFound("Campaign not found".into()))?;
    own(u, &c)?;
    Ok(c)
}

#[derive(Deserialize)]
struct ListQ { all: Option<bool>, status: Option<String> }

async fn list(State(st): State<AppState>, u: AuthUser, Query(q): Query<ListQ>) -> Res<Json<Value>> {
    let all = q.all == Some(true) && u.is_admin();
    let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM campaigns WHERE ($1 OR advertiser_id = $2) AND ($3::text IS NULL OR status = $3) ORDER BY created_at DESC LIMIT 100").bind(all).bind(u.id).bind(q.status.as_ref().map(|s| s.to_uppercase())).fetch_all(&st.db).await?;
    let mut out = vec![];
    for id in ids {
        let mut conn = st.db.acquire().await?;
        if let Some(c) = store::get_campaign(&mut conn, &id).await? { out.push(campaign_view(&st, &c).await?); }
    }
    Ok(Json(json!({"campaigns": out})))
}

async fn one(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>) -> Res<Json<Value>> {
    Ok(Json(campaign_view(&st, &load(&st, &u, &cid).await?).await?))
}

#[derive(Deserialize)]
struct CreateIn { name: String, #[serde(default)] multi: bool, items: Vec<ItemIn> }

async fn create(State(st): State<AppState>, u: AuthUser, Json(b): Json<CreateIn>) -> Res<Json<Value>> {
    u.require_role(&["advertiser", "admin"])?;
    u.require_verified(&st)?;
    if b.items.is_empty() || b.items.len() > 25 { return Err(AppError::BadRequest("Add between 1 and 25 boards".into())); }
    let drafts: Vec<DraftInput> = b.items.into_iter().map(Into::into).collect();
    let c = svc::create(&st, u.id, &b.name, drafts, b.multi).await?;
    Ok(Json(campaign_view(&st, &c).await?))
}

#[derive(Deserialize)]
struct NameIn { name: String }

async fn rename(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>, Json(b): Json<NameIn>) -> Res<Json<Value>> {
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::Rename { name: b.name }) }).await?;
    finish(&st, a).await
}

async fn events(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>) -> Res<Json<Value>> {
    load(&st, &u, &cid).await?;
    let rows = sqlx::query("SELECT at, actor, entity, action, meta FROM audit_events WHERE campaign_id = $1 ORDER BY id").bind(&cid).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"at": r.get::<chrono::DateTime<chrono::Utc>, _>("at"), "actor": r.get::<String, _>("actor"), "entity": r.get::<String, _>("entity"), "action": r.get::<String, _>("action"), "meta": r.get::<Value, _>("meta")})).collect();
    Ok(Json(json!({"events": items})))
}

async fn add_placement(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>, Json(b): Json<ItemIn>) -> Res<Json<Value>> {
    let extra = vec![b.board_id.clone()];
    let a = svc::run(&st, &cid, extra, |c, _| { own(&u, c)?; Ok(Action::AddPlacement { draft: b.into() }) }).await?;
    finish(&st, a).await
}
async fn update_placement(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>, Json(b): Json<ItemIn>) -> Res<Json<Value>> {
    let extra = vec![b.board_id.clone()];
    let a = svc::run(&st, &cid, extra, |c, _| { own(&u, c)?; Ok(Action::UpdateDraft { pid, draft: b.into() }) }).await?;
    finish(&st, a).await
}
async fn remove_placement(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>) -> Res<Json<Value>> {
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::RemoveDraftPlacement { pid }) }).await?;
    finish(&st, a).await
}

macro_rules! simple {
    ($name:ident, $action:expr) => {
        async fn $name(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>) -> Res<Json<Value>> {
            u.require_verified(&st)?;
            let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; let pid = pid.clone(); Ok($action(pid)) }).await?;
            finish(&st, a).await
        }
    };
}
simple!(reserve, |pid| Action::ReserveSlot { pid });
simple!(enquiry, |pid| Action::SendEnquiry { pid });
simple!(cancel_placement, |pid| Action::CancelPlacement { pid });
simple!(drop_placement, |pid| Action::DropPlacement { pid });
simple!(accept_dates, |pid| Action::AcceptProposedDates { pid });
simple!(confirm_delivery, |pid| Action::ConfirmDelivery { pid });

async fn cancel(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>) -> Res<Json<Value>> {
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::CancelCampaign) }).await?;
    finish(&st, a).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SwapIn { board_id: String }
async fn swap(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>, Json(b): Json<SwapIn>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let a = svc::run(&st, &cid, vec![b.board_id.clone()], |c, _| { own(&u, c)?; Ok(Action::SwapPlacement { pid, new_board_id: b.board_id }) }).await?;
    finish(&st, a).await
}

/// Holds the money. With a card provider this returns what the app needs to take the card details; the hold itself
/// is recorded when the provider says it exists (see the webhook). With none, it is simulated and says so.
async fn authorise(State(st): State<AppState>, u: AuthUser, Path(cid): Path<String>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let camp = load(&st, &u, &cid).await?;
    // Try it first on a copy, so nobody is asked for a card that would then be refused.
    {
        let mut conn = st.db.acquire().await?;
        let ids: Vec<String> = camp.placements.iter().map(|p| p.board_id.clone()).collect();
        let boards = store::load_boards(&mut conn, &ids, Some(&cid)).await?;
        let packages = store::design_packages(&mut conn).await?;
        let mut ctx = Ctx::new(store::now_ms(), &boards, &packages);
        let mut copy = camp.clone();
        apply(&mut ctx, &mut copy, Action::Authorise { provider_ref: None })?;
    }
    let hold = st.payments.create_hold(&cid, camp.payment.amount, &u.email).await?;
    if st.payments.live() {
        return Ok(Json(json!({"paymentLive": true, "provider": st.payments.name(), "clientSecret": hold.client_secret, "checkout": hold.checkout, "amount": camp.payment.amount, "message": "Confirm your payment details to place the hold. You are charged only when every owner has said yes."})));
    }
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::Authorise { provider_ref: Some(hold.provider_ref) }) }).await?;
    let mut v = finish(&st, a).await?.0;
    v["notice"] = json!("Payment is not live yet");
    Ok(Json(v))
}

async fn upload_artwork(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>, mp: Multipart) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let camp = load(&st, &u, &cid).await?;
    // Refuse before storing anything if the booking is not waiting for artwork.
    match camp.placements.iter().find(|p| p.id == pid) {
        Some(p) if p.state == PlacementState::CreativePending => {}
        Some(_) => return Err(AppError::Conflict("Artwork is not expected yet".into())),
        None => return Err(AppError::NotFound("Booking not found".into())),
    }
    let (_, file) = read_form(mp, 40 * 1024 * 1024).await?;
    let f = file.ok_or_else(|| AppError::BadRequest("Attach the artwork as 'file'".into()))?;
    let (ct, ext) = check_file(&f, true)?;
    let key = format!("private/artwork/{cid}/{pid}/{}.{ext}", uuid::Uuid::new_v4());
    let name: String = f.file_name.chars().filter(|c| !c.is_control()).take(120).collect();
    // The file goes in first: a booking never points at a file that is not there.
    st.storage.put(&key, f.bytes, ct).await?;
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::SubmitArtwork { pid, file_name: Some(name), file_key: Some(key.clone()) }) }).await?;
    finish(&st, a).await
}

async fn download_artwork(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>) -> Res<impl IntoResponse> {
    let mut conn = st.db.acquire().await?;
    let c = store::get_campaign(&mut conn, &cid).await?.ok_or_else(|| AppError::NotFound("Campaign not found".into()))?;
    let p = c.placements.iter().find(|p| p.id == pid).ok_or_else(|| AppError::NotFound("Booking not found".into()))?;
    let board_owner: Option<uuid::Uuid> = sqlx::query_scalar("SELECT owner_id FROM boards WHERE id = $1").bind(&p.board_id).fetch_one(&mut *conn).await?;
    if !(c.advertiser_id == u.id.to_string() || Some(u.id) == board_owner || u.is_admin()) { return Err(AppError::NotFound("Booking not found".into())); }
    let key = p.artwork.as_ref().and_then(|a| a.file_key.clone()).ok_or_else(|| AppError::NotFound("No artwork yet".into()))?;
    let o = st.storage.get(&key).await?;
    Ok(([(header::CONTENT_TYPE, o.content_type), (header::CACHE_CONTROL, "private, max-age=60".to_string())], o.bytes))
}

#[derive(Deserialize)]
struct DisputeIn { reason: DisputeReason, description: String }

async fn dispute(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>, Json(b): Json<DisputeIn>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let d = b.description.trim().to_string();
    if d.is_empty() || d.chars().count() > 2000 { return Err(AppError::BadRequest("Say what went wrong, in up to 2000 characters".into())); }
    let a = svc::run(&st, &cid, vec![], |c, _| { own(&u, c)?; Ok(Action::RaiseDispute { pid, reason: b.reason, description: d }) }).await?;
    finish(&st, a).await
}

#[derive(Deserialize)]
struct ReviewIn { rating: i32, comment: Option<String> }

async fn review(State(st): State<AppState>, u: AuthUser, Path((cid, pid)): Path<(String, String)>, Json(b): Json<ReviewIn>) -> Res<Json<Value>> {
    if !(1..=5).contains(&b.rating) { return Err(AppError::BadRequest("Rate from 1 to 5".into())); }
    let c = load(&st, &u, &cid).await?;
    let p = c.placements.iter().find(|p| p.id == pid).ok_or_else(|| AppError::NotFound("Booking not found".into()))?;
    if p.state != PlacementState::Completed { return Err(AppError::Conflict("You can review a board once its run is complete".into())); }
    let r = sqlx::query("INSERT INTO reviews (placement_id, board_id, reviewer_id, rating, comment) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (placement_id) DO NOTHING")
        .bind(&pid).bind(&p.board_id).bind(u.id).bind(b.rating).bind(b.comment.map(|s| s.chars().take(1000).collect::<String>())).execute(&st.db).await?;
    if r.rows_affected() == 0 { return Err(AppError::Conflict("You already reviewed this run".into())); }
    Ok(Json(json!({"ok": true})))
}
