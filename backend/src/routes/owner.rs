//! The board owner's side: listings, blocked days, photos, requests, artwork review, proof photos, earnings.
use crate::{
    auth::AuthUser,
    campaigns as svc,
    domain::{config::*, dates::{add_days, diff_days, iso_of, HOUR}, engine::{end_date, first_conflict, Action}, listing::listing_gaps, pricing::rent_for, types::*},
    error::{AppError, Res},
    routes::{boards::reindex, common::*},
    state::AppState,
    store,
};
use axum::{extract::{Multipart, Path, State}, routing::{delete, get, post, put}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::collections::HashMap;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/owner/boards", get(my_boards).post(new_board))
        .route("/owner/boards/:id", put(edit_board))
        .route("/owner/boards/:id/blocks", get(blocks).post(add_block))
        .route("/owner/boards/:id/blocks/:block_id", delete(remove_block))
        .route("/owner/boards/:id/photos", post(add_photo))
        .route("/owner/boards/:id/photos/:photo_id", delete(remove_photo))
        .route("/owner/boards/:id/photos/:photo_id/cover", put(set_cover))
        .route("/owner/work", get(work))
        .route("/owner/placements/:pid/reply", post(reply))
        .route("/owner/placements/:pid/artwork-review", post(artwork_review))
        .route("/owner/placements/:pid/offer-again", post(offer_again))
        .route("/owner/placements/:pid/evidence", post(evidence))
        .route("/owner/placements/:pid/dispute/respond", post(dispute_respond))
        .route("/owner/stats", get(stats))
        .route("/owner/payouts", get(payouts))
}

fn owner(u: &AuthUser) -> Res<()> { u.require_role(&["owner", "admin"]) }

/// The board must be this person's (admins may act on any).
async fn own_board(st: &AppState, u: &AuthUser, id: &str) -> Res<(Board, String)> {
    let mut conn = st.db.acquire().await?;
    let r = sqlx::query("SELECT owner_id, status FROM boards WHERE id = $1").bind(id).fetch_optional(&mut *conn).await?.ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    let o: Option<uuid::Uuid> = r.get("owner_id");
    if !(u.is_admin() || o == Some(u.id)) { return Err(AppError::NotFound("Board not found".into())); }
    let b = store::load_boards(&mut conn, &[id.to_string()], None).await?.remove(id).ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    Ok((b, r.get("status")))
}

async fn my_boards(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    owner(&u)?;
    let rows = sqlx::query("SELECT id, status, review_note FROM boards WHERE owner_id = $1 ORDER BY created_at DESC").bind(u.id).fetch_all(&st.db).await?;
    let ids: Vec<String> = rows.iter().map(|r| r.get("id")).collect();
    let mut conn = st.db.acquire().await?;
    let mut by = store::load_boards(&mut conn, &ids, None).await?;
    let items: Vec<Value> = rows.iter().filter_map(|r| {
        let id: String = r.get("id");
        by.remove(&id).map(|b| { let gaps = listing_gaps(&b); json!({"board": b, "status": r.get::<String, _>("status"), "reviewNote": r.get::<Option<String>, _>("review_note"), "listingGaps": gaps}) })
    }).collect();
    Ok(Json(json!({"boards": items})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewBoardIn {
    name: String, format: Format, lit: Lit, width_ft: f64, height_ft: f64, locality: String, city: Option<String>, lat: f64, lng: f64,
    facing: String, road_type: Option<String>, speed_kmh: Option<f64>, rent30: i64, rent7: Option<i64>, licence_number: String, licence_valid_to: String,
    #[serde(default)] included: Vec<String>,
}

fn check_rent(r: i64) -> Res<()> {
    if (1_000_00..=10_00_00_000_00).contains(&r) { Ok(()) } else { Err(AppError::BadRequest("Rent is between ₹1,000 and ₹10 crore for 30 days (in paise)".into())) }
}
fn check_text(name: &str, s: &str, max: usize) -> Res<String> {
    let t = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if t.is_empty() || t.chars().count() > max { return Err(AppError::BadRequest(format!("{name} is required, up to {max} characters"))); }
    Ok(t)
}

async fn new_board(State(st): State<AppState>, u: AuthUser, Json(b): Json<NewBoardIn>) -> Res<Json<Value>> {
    owner(&u)?;
    u.require_verified(&st)?;
    let name = check_text("Name", &b.name, 80)?;
    let locality = check_text("Locality", &b.locality, 60)?;
    let facing = check_text("Which traffic sees it", &b.facing, 60)?;
    let licence = check_text("Licence number", &b.licence_number, 60)?;
    check_rent(b.rent30)?;
    if let Some(r) = b.rent7 { check_rent(r)?; }
    if !(b.width_ft > 0.0 && b.width_ft <= 500.0 && b.height_ft > 0.0 && b.height_ft <= 500.0) { return Err(AppError::BadRequest("Give the size in feet, up to 500".into())); }
    if !(-90.0..=90.0).contains(&b.lat) || !(-180.0..=180.0).contains(&b.lng) { return Err(AppError::BadRequest("Pin the board on the map".into())); }
    let valid_to = parse_date(&b.licence_valid_to)?;
    let today = iso_of(store::now_ms());
    let digital = b.format == Format::Digital;
    let mut rate = vec![RateEntry { period_days: 30, rent: b.rent30 }];
    if let Some(r) = b.rent7 { rate.insert(0, RateEntry { period_days: 7, rent: r }); }
    let board = Board {
        id: format!("BRD-{}", &uuid::Uuid::new_v4().simple().to_string()[..8].to_uppercase()), owner_id: Some(u.id.to_string()), owner_company: None, name, format: b.format,
        lit: if digital { Lit::Non } else { b.lit }, locality, city: b.city.unwrap_or_else(|| "Chennai".into()), lat: b.lat, lng: b.lng,
        size_ft: SizeFt { w: b.width_ft, h: b.height_ft }, photos: vec![], rate_card: rate,
        included: if b.included.is_empty() { vec!["Display space for the period".into(), "Start and end proof photos".into()] } else { b.included.into_iter().take(12).collect() },
        excluded: vec!["Printing and mounting (optional, itemised)".into(), "Creative design".into(), "GST and platform fee (shown in the price sheet)".into()],
        service_rates: ServiceRates::default(), certainty: Certainty::OwnerConfirms, certainty_confirmed_at: today,
        licence: Licence { state: LicenceState::Unchecked, number: Some(licence), issuer: None, valid_to: Some(valid_to), checked_on: None },
        reach: ReachInfo::NoReliableData, context: vec![], area: Area::default(),
        site: SiteInfo { facing, road_type: b.road_type.unwrap_or_else(|| "Road".into()), speed_kmh: b.speed_kmh.unwrap_or(30.0), viewing_distance_m: 50.0, lighting: "Not stated".into() },
        creative: if digital { CreativeSpec::Digital { resolution: SizeFt { w: 1920.0, h: 1080.0 }, slot_sec: 10.0, loop_sec: 60.0, file: "MP4 or JPEG".into() } }
                  else { CreativeSpec::Static { print_mm: SizeFt { w: (b.width_ft * 304.8).round(), h: (b.height_ft * 304.8).round() }, bleed_mm: 25.0, file: "PDF or TIFF, 100 dpi at full size".into(), material: "Flex".into() } },
        blocked_ranges: vec![],
    };
    let mut conn = st.db.acquire().await?;
    store::upsert_board(&mut conn, &board, "PENDING", None).await?;
    drop(conn);
    // Its audience figures come from map data; the owner does not wait for them.
    { let st = st.clone(); let id = board.id.clone(); tokio::spawn(async move { if let Err(e) = crate::services::analytics::analyse_board(&st, &id).await { tracing::warn!("analytics {id}: {e}"); } }); }
    let gaps = listing_gaps(&board);
    Ok(Json(json!({"board": board, "status": "PENDING", "listingGaps": gaps, "message": "Saved. It goes live after a photo is added and we have checked the licence."})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct EditIn { name: Option<String>, rent30: Option<i64>, rent7: Option<i64>, lit: Option<Lit>, licence_number: Option<String>, licence_valid_to: Option<String>, certainty: Option<Certainty>, paused: Option<bool> }

async fn edit_board(State(st): State<AppState>, u: AuthUser, Path(id): Path<String>, Json(e): Json<EditIn>) -> Res<Json<Value>> {
    owner(&u)?;
    let (mut b, mut status) = own_board(&st, &u, &id).await?;
    if let Some(n) = e.name { b.name = check_text("Name", &n, 80)?; }
    if let Some(r) = e.rent30 { check_rent(r)?; for x in b.rate_card.iter_mut().filter(|x| x.period_days == 30) { x.rent = r; } }
    if let Some(r) = e.rent7 {
        check_rent(r)?;
        match b.rate_card.iter_mut().find(|x| x.period_days == 7) { Some(x) => x.rent = r, None => b.rate_card.insert(0, RateEntry { period_days: 7, rent: r }) }
    }
    if let Some(l) = e.lit { if b.format == Format::Static { b.lit = l; } }
    if let Some(n) = e.licence_number { b.licence.number = Some(check_text("Licence number", &n, 60)?); b.licence.state = LicenceState::Unchecked; b.licence.checked_on = None; }
    if let Some(v) = e.licence_valid_to { b.licence.valid_to = Some(parse_date(&v)?); b.licence.state = LicenceState::Unchecked; b.licence.checked_on = None; }
    if let Some(c) = e.certainty {
        // Instant booking is switched on by us after checks, never by the owner.
        if c == Certainty::BookableNow && !u.is_admin() { return Err(AppError::Forbidden("Instant booking is switched on by our team".into())); }
        b.certainty = c;
    }
    b.certainty_confirmed_at = iso_of(store::now_ms());
    if let Some(p) = e.paused {
        match (status.as_str(), p) { ("LIVE", true) => status = "PAUSED".into(), ("PAUSED", false) => status = "LIVE".into(), ("PENDING" | "REJECTED", _) => return Err(AppError::Conflict("This board is not live yet".into())), _ => {} }
    }
    let mut conn = st.db.acquire().await?;
    let owner_ref: Option<String> = sqlx::query_scalar("SELECT owner_ref FROM boards WHERE id = $1").bind(&id).fetch_one(&mut *conn).await?;
    store::upsert_board(&mut conn, &b, &status, owner_ref.as_deref()).await?;
    drop(conn);
    reindex(&st, &id).await;
    Ok(Json(json!({"board": b, "status": status, "listingGaps": listing_gaps(&b)})))
}

// ---- Blocked days -------------------------------------------------------------------------------
async fn blocks(State(st): State<AppState>, u: AuthUser, Path(id): Path<String>) -> Res<Json<Value>> {
    owner(&u)?;
    own_board(&st, &u, &id).await?;
    let rows = sqlx::query("SELECT id, start_date, end_date FROM board_blocks WHERE board_id = $1 AND source = 'OWNER' AND end_date >= CURRENT_DATE ORDER BY start_date").bind(&id).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"id": r.get::<i64, _>("id"), "start": r.get::<chrono::NaiveDate, _>("start_date").to_string(), "end": r.get::<chrono::NaiveDate, _>("end_date").to_string()})).collect();
    Ok(Json(json!({"blocks": items})))
}

#[derive(Deserialize)]
struct BlockIn { start: String, end: Option<String> }

async fn add_block(State(st): State<AppState>, u: AuthUser, Path(id): Path<String>, Json(b): Json<BlockIn>) -> Res<Json<Value>> {
    owner(&u)?;
    let (board, _) = own_board(&st, &u, &id).await?;
    let start = parse_date(&b.start)?;
    let end = match b.end { Some(e) => parse_date(&e)?, None => add_days(&start, 1) };
    let today = iso_of(store::now_ms());
    let span = diff_days(&end, &start);
    if diff_days(&start, &today) < 0 { return Err(AppError::BadRequest("Pick today or a later day".into())); }
    if !(1..=366).contains(&span) { return Err(AppError::BadRequest("Block between 1 and 366 days".into())); }
    if let Some((day, BlockKind::Booked)) = first_conflict(&board, &start, span) { return Err(AppError::Conflict(format!("{day} is already booked, so it cannot be taken off the market"))); }
    let new_id: i64 = sqlx::query_scalar("INSERT INTO board_blocks (board_id, start_date, end_date, kind, source) VALUES ($1, $2::date, $3::date, 'HELD', 'OWNER') RETURNING id").bind(&id).bind(&start).bind(&end).fetch_one(&st.db).await?;
    Ok(Json(json!({"id": new_id, "start": start, "end": end})))
}

async fn remove_block(State(st): State<AppState>, u: AuthUser, Path((id, block)): Path<(String, i64)>) -> Res<Json<Value>> {
    owner(&u)?;
    own_board(&st, &u, &id).await?;
    sqlx::query("DELETE FROM board_blocks WHERE id = $1 AND board_id = $2 AND source = 'OWNER'").bind(block).bind(&id).execute(&st.db).await?;
    Ok(Json(json!({"ok": true})))
}

// ---- Photos -------------------------------------------------------------------------------------
async fn add_photo(State(st): State<AppState>, u: AuthUser, Path(id): Path<String>, mp: Multipart) -> Res<Json<Value>> {
    owner(&u)?;
    own_board(&st, &u, &id).await?;
    let (fields, file) = read_form(mp, crate::services::storage::MAX_IMAGE_BYTES).await?;
    let f = file.ok_or_else(|| AppError::BadRequest("Attach the photo as 'file'".into()))?;
    let (ct, ext) = check_file(&f, false)?;
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM board_photos WHERE board_id = $1").bind(&id).fetch_one(&st.db).await?;
    if count >= 12 { return Err(AppError::Conflict("A board can have up to 12 photos".into())); }
    let today = iso_of(store::now_ms());
    let taken = match fields.get("takenOn") { Some(t) => parse_date(t)?, None => today.clone() };
    if diff_days(&taken, &today) > 0 { return Err(AppError::BadRequest("The photo date cannot be in the future".into())); }
    let key = format!("boards/{id}/{}.{ext}", uuid::Uuid::new_v4());
    st.storage.put(&key, f.bytes, ct).await?;
    let photo_id: uuid::Uuid = sqlx::query_scalar("INSERT INTO board_photos (board_id, object_key, taken_on, is_cover, position) VALUES ($1, $2, $3::date, $4, $5) RETURNING id")
        .bind(&id).bind(&key).bind(&taken).bind(count == 0).bind(count as i32).fetch_one(&st.db).await?;
    Ok(Json(json!({"id": photo_id, "key": key, "url": format!("/api/v1/media/{key}"), "takenOn": taken, "isCover": count == 0})))
}

async fn remove_photo(State(st): State<AppState>, u: AuthUser, Path((id, photo)): Path<(String, uuid::Uuid)>) -> Res<Json<Value>> {
    owner(&u)?;
    own_board(&st, &u, &id).await?;
    let r = sqlx::query("DELETE FROM board_photos WHERE id = $1 AND board_id = $2 RETURNING object_key, is_cover").bind(photo).bind(&id).fetch_optional(&st.db).await?.ok_or_else(|| AppError::NotFound("Photo not found".into()))?;
    let _ = st.storage.delete(&r.get::<String, _>("object_key")).await;
    if r.get::<bool, _>("is_cover") {
        sqlx::query("UPDATE board_photos SET is_cover = TRUE WHERE id = (SELECT id FROM board_photos WHERE board_id = $1 ORDER BY position, created_at LIMIT 1)").bind(&id).execute(&st.db).await?;
    }
    Ok(Json(json!({"ok": true})))
}

async fn set_cover(State(st): State<AppState>, u: AuthUser, Path((id, photo)): Path<(String, uuid::Uuid)>) -> Res<Json<Value>> {
    owner(&u)?;
    own_board(&st, &u, &id).await?;
    let mut tx = st.db.begin().await?;
    sqlx::query("UPDATE board_photos SET is_cover = FALSE WHERE board_id = $1").bind(&id).execute(&mut *tx).await?;
    let r = sqlx::query("UPDATE board_photos SET is_cover = TRUE WHERE id = $1 AND board_id = $2").bind(photo).bind(&id).execute(&mut *tx).await?;
    if r.rows_affected() == 0 { return Err(AppError::NotFound("Photo not found".into())); }
    tx.commit().await?;
    Ok(Json(json!({"ok": true})))
}

// ---- Work to do --------------------------------------------------------------------------------
async fn work(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    owner(&u)?;
    let rows = sqlx::query(
        r#"SELECT p.data, c.name AS campaign_name, b.name AS board_name FROM placements p
           JOIN campaigns c ON c.id = p.campaign_id JOIN boards b ON b.id = p.board_id
           WHERE p.owner_id = $1 AND p.state IN ('AWAITING_OWNER', 'CREATIVE_PENDING', 'INSTALL_SCHEDULED', 'AWAITING_START_PROOF', 'LIVE', 'AWAITING_END_PROOF', 'IN_REVIEW', 'DISPUTED')
           ORDER BY p.start_date"#,
    ).bind(u.id).fetch_all(&st.db).await?;
    let mut mine = vec![];
    for r in &rows {
        let p: Placement = serde_json::from_value(r.get::<Value, _>("data")).map_err(|e| AppError::Internal(e.into()))?;
        mine.push((p, r.get::<String, _>("campaign_name"), r.get::<String, _>("board_name")));
    }
    let ids: Vec<String> = mine.iter().map(|(p, _, _)| p.board_id.clone()).collect();
    let mut conn = st.db.acquire().await?;
    let boards = store::load_boards(&mut conn, &ids, None).await?;
    let now = store::now_ms();
    let (mut requests, mut artwork, mut proofs, mut disputes, mut running) = (vec![], vec![], vec![], vec![], vec![]);
    for (p, cname, bname) in mine {
        let rent = boards.get(&p.board_id).and_then(|b| rent_for(b, p.period_days).ok()).map(|r| r * p.periods).unwrap_or(0);
        let hours_left = p.ladder.as_ref().map(|l| ((l.deadline_at - now) as f64 / HOUR as f64 * 10.0).floor() / 10.0);
        let mut v = serde_json::to_value(&p).map_err(|e| AppError::Internal(e.into()))?;
        v["campaignName"] = json!(cname); v["boardName"] = json!(bname); v["rentToOwner"] = json!(rent); v["end"] = json!(end_date(&p)); v["hoursLeft"] = json!(hours_left);
        use PlacementState as S;
        match p.state {
            S::AwaitingOwner => requests.push(v),
            S::CreativePending => { if p.artwork.as_ref().map(|a| a.submitted_at.is_some() && a.approved_at.is_none()).unwrap_or(false) { artwork.push(v) } else { running.push(v) } }
            S::AwaitingStartProof | S::AwaitingEndProof => proofs.push(v),
            S::Disputed => disputes.push(v),
            _ => running.push(v),
        }
    }
    Ok(Json(json!({"requests": requests, "artworkToReview": artwork, "proofsDue": proofs, "disputes": disputes, "running": running})))
}

fn mine(c: &Campaign, boards: &HashMap<String, Board>, pid: &str, u: &AuthUser) -> Res<()> {
    let p = c.placements.iter().find(|p| p.id == pid).ok_or_else(|| AppError::NotFound("Booking not found".into()))?;
    let o = boards.get(&p.board_id).and_then(|b| b.owner_id.clone());
    if u.is_admin() || o.as_deref() == Some(&u.id.to_string()) { Ok(()) } else { Err(AppError::NotFound("Booking not found".into())) }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReplyIn { reply: OwnerReply, alternate_start: Option<String> }

async fn reply(State(st): State<AppState>, u: AuthUser, Path(pid): Path<String>, Json(b): Json<ReplyIn>) -> Res<Json<Value>> {
    owner(&u)?;
    u.require_verified(&st)?;
    let cid = campaign_id_of(&st, &pid).await?;
    let p2 = pid.clone();
    svc::run(&st, &cid, vec![], |c, boards| { mine(c, boards, &p2, &u)?; Ok(Action::OwnerReply { pid: p2.clone(), reply: b.reply, alternate_start: b.alternate_start }) }).await?;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct ArtworkReviewIn { approve: bool, note: Option<String> }

async fn artwork_review(State(st): State<AppState>, u: AuthUser, Path(pid): Path<String>, Json(b): Json<ArtworkReviewIn>) -> Res<Json<Value>> {
    owner(&u)?;
    let cid = campaign_id_of(&st, &pid).await?;
    let p2 = pid.clone();
    svc::run(&st, &cid, vec![], |c, boards| { mine(c, boards, &p2, &u)?; Ok(Action::ReviewArtwork { pid: p2.clone(), approve: b.approve, note: b.note }) }).await?;
    Ok(Json(json!({"ok": true})))
}

/// A late "yes" never takes money: it only tells the advertiser the owner could still do it.
async fn offer_again(State(st): State<AppState>, u: AuthUser, Path(pid): Path<String>) -> Res<Json<Value>> {
    owner(&u)?;
    let cid = campaign_id_of(&st, &pid).await?;
    let p2 = pid.clone();
    svc::run(&st, &cid, vec![], |c, boards| { mine(c, boards, &p2, &u)?; Ok(Action::OfferAgain { pid: p2.clone() }) }).await?;
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct RespondIn { note: Option<String> }

async fn dispute_respond(State(st): State<AppState>, u: AuthUser, Path(pid): Path<String>, Json(b): Json<RespondIn>) -> Res<Json<Value>> {
    owner(&u)?;
    let cid = campaign_id_of(&st, &pid).await?;
    let p2 = pid.clone();
    let note = b.note.map(|n| n.chars().take(2000).collect::<String>());
    svc::run(&st, &cid, vec![], |c, boards| { mine(c, boards, &p2, &u)?; Ok(Action::OwnerRespondDispute { pid: p2.clone(), note }) }).await?;
    Ok(Json(json!({"ok": true})))
}

/// Reads when and where a JPEG was taken from its own metadata.
pub fn exif_meta(bytes: &[u8]) -> (Option<i64>, Option<f64>, Option<f64>) {
    let Ok(ex) = exif::Reader::new().read_from_container(&mut std::io::Cursor::new(bytes)) else { return (None, None, None) };
    let taken = ex.get_field(exif::Tag::DateTimeOriginal, exif::In::PRIMARY).and_then(|f| {
        let s = f.display_value().to_string();
        let naive = chrono::NaiveDateTime::parse_from_str(s.trim_matches('"'), "%Y-%m-%d %H:%M:%S").ok().or_else(|| chrono::NaiveDateTime::parse_from_str(s.trim_matches('"'), "%Y:%m:%d %H:%M:%S").ok())?;
        // EXIF carries no zone unless an offset tag is present; boards are in India, so read it as IST.
        Some(naive.and_utc().timestamp_millis() - 330 * 60_000)
    });
    let coord = |tag, ref_tag| -> Option<f64> {
        let f = ex.get_field(tag, exif::In::PRIMARY)?;
        let exif::Value::Rational(v) = &f.value else { return None };
        if v.len() < 3 { return None; }
        let deg = v[0].to_f64() + v[1].to_f64() / 60.0 + v[2].to_f64() / 3600.0;
        let r = ex.get_field(ref_tag, exif::In::PRIMARY).map(|f| f.display_value().to_string()).unwrap_or_default();
        Some(if r.contains('S') || r.contains('W') { -deg } else { deg })
    };
    (taken, coord(exif::Tag::GPSLatitude, exif::Tag::GPSLatitudeRef), coord(exif::Tag::GPSLongitude, exif::Tag::GPSLongitudeRef))
}

/// The start or end photo. The photo's own metadata is used first; a phone that strips it can send the time and place it knows.
async fn evidence(State(st): State<AppState>, u: AuthUser, Path(pid): Path<String>, mp: Multipart) -> Res<Json<Value>> {
    owner(&u)?;
    u.require_verified(&st)?;
    let (fields, file) = read_form(mp, crate::services::storage::MAX_IMAGE_BYTES).await?;
    let f = file.ok_or_else(|| AppError::BadRequest("Attach the photo as 'file'".into()))?;
    let (ct, ext) = check_file(&f, false)?;
    let kind = match fields.get("kind").map(|s| s.to_uppercase()).as_deref() { Some("START") => EvidenceKind::Start, Some("END") => EvidenceKind::End, _ => return Err(AppError::BadRequest("kind must be START or END".into())) };
    let (t, la, lo) = exif_meta(&f.bytes);
    let captured = t.or_else(|| fields.get("capturedAt").and_then(|s| s.parse::<i64>().ok()));
    let lat = la.or_else(|| fields.get("lat").and_then(|s| s.parse().ok()));
    let lng = lo.or_else(|| fields.get("lng").and_then(|s| s.parse().ok()));
    let cid = campaign_id_of(&st, &pid).await?;
    let key = format!("private/proofs/{cid}/{pid}/{}.{ext}", uuid::Uuid::new_v4());
    st.storage.put(&key, f.bytes, ct).await?;
    let (p2, k2) = (pid.clone(), key.clone());
    let a = svc::run(&st, &cid, vec![], |c, boards| { mine(c, boards, &p2, &u)?; Ok(Action::SubmitEvidence { pid: p2.clone(), kind, image_key: k2, captured_at: captured, lat, lng }) }).await?;
    // The item this upload made (a later "missing" marker may sit after it).
    let ev = a.campaign.and_then(|c| c.placements.into_iter().find(|p| p.id == pid)).and_then(|p| p.evidence.into_iter().rev().find(|e| e.image_key.as_deref() == Some(key.as_str())));
    Ok(Json(json!({"evidence": ev})))
}

// ---- Earnings -----------------------------------------------------------------------------------
async fn stats(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    owner(&u)?;
    let rows = sqlx::query("SELECT p.data, p.board_id FROM placements p WHERE p.owner_id = $1").bind(u.id).fetch_all(&st.db).await?;
    let mut ps: Vec<Placement> = vec![];
    for r in &rows { ps.push(serde_json::from_value(r.get::<Value, _>("data")).map_err(|e| AppError::Internal(e.into()))?); }
    let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM boards WHERE owner_id = $1").bind(u.id).fetch_all(&st.db).await?;
    let mut conn = st.db.acquire().await?;
    let boards = store::load_boards(&mut conn, &ids, None).await?;
    let today = iso_of(store::now_ms());
    let (ty, tm) = crate::domain::dates::year_month(&today).unwrap_or((2026, 1));

    use PlacementState as S;
    let counts = |s: S| !matches!(s, S::Draft | S::Reserved | S::EnquirySent | S::QuoteReceived | S::AwaitingOwner | S::Declined | S::ChangeProposed | S::Expired | S::Cancelled);
    let rent_of = |p: &Placement| boards.get(&p.board_id).and_then(|b| rent_for(b, p.period_days).ok()).map(|r| r * p.periods).unwrap_or(0);
    let month_start = |back: i64| -> String { let t = ty as i64 * 12 + (tm as i64 - 1) - back; format!("{}-{:02}-01", t.div_euclid(12), t.rem_euclid(12) + 1) };
    let mut series = vec![];
    for back in (0..6).rev() {
        let (a, z) = (month_start(back), month_start(back - 1));
        let mut total = 0f64;
        for p in ps.iter().filter(|p| counts(p.state)) {
            let (s, e) = (p.start.clone(), end_date(p));
            let (lo, hi) = (if s > a { s } else { a.clone() }, if e < z { e.clone() } else { z.clone() });
            let overlap = diff_days(&hi, &lo).max(0) as f64;
            let days = (p.periods * p.period_days) as f64;
            total += rent_of(p) as f64 * overlap / days * (1.0 - OWNER_FEE);
        }
        series.push(json!({"month": a, "earned": total.round() as i64}));
    }
    let running = ps.iter().filter(|p| matches!(p.state, S::Live | S::AwaitingEndProof)).count();
    let booked_ahead: i64 = ps.iter().filter(|p| counts(p.state) && p.start > today).map(&rent_of).sum();
    let held: i64 = ps.iter().filter(|p| matches!(p.state, S::CreativePending | S::InstallScheduled | S::AwaitingStartProof | S::Live | S::AwaitingEndProof | S::InReview | S::Disputed))
        .map(|p| [&p.payouts.first, &p.payouts.r#final].iter().filter(|r| matches!(r.state, PayoutState::Pending | PayoutState::HeldDispute)).map(|r| r.amount).sum::<i64>()).sum();
    let paid: i64 = sqlx::query_scalar("SELECT COALESCE(SUM(l.amount), 0)::BIGINT FROM payout_ledger l JOIN placements p ON p.id = l.placement_id WHERE p.owner_id = $1 AND l.recipient = 'OWNER'").bind(u.id).fetch_one(&st.db).await?;
    let waiting = ps.iter().filter(|p| p.state == S::AwaitingOwner).count();
    let per_board: Vec<Value> = boards.values().map(|b| {
        let end30 = add_days(&today, 30);
        let mut booked = 0i64;
        for p in ps.iter().filter(|p| p.board_id == b.id && counts(p.state)) {
            let (lo, hi) = (if p.start > today { p.start.clone() } else { today.clone() }, { let e = end_date(p); if e < end30 { e } else { end30.clone() } });
            booked += diff_days(&hi, &lo).max(0);
        }
        json!({"boardId": b.id, "name": b.name, "occupancyNext30": (booked as f64 / 30.0 * 100.0).round() / 100.0, "freeDaysNext30": 30 - booked})
    }).collect();
    Ok(Json(json!({
        "boards": ids.len(), "runningNow": running, "requestsWaiting": waiting,
        "earnedThisMonth": series.last().map(|s| s["earned"].clone()).unwrap_or(json!(0)), "series": series,
        "paid": paid, "held": held, "bookedAhead": booked_ahead, "perBoard": per_board,
        "note": "Worked out from real bookings. Earned is rent for the days a board was on rent, less the platform's share.",
    })))
}

async fn payouts(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    owner(&u)?;
    let rows = sqlx::query("SELECT l.id, l.placement_id, l.label, l.amount, l.status, l.released_at, l.paid_at FROM payout_ledger l JOIN placements p ON p.id = l.placement_id WHERE p.owner_id = $1 AND l.recipient = 'OWNER' ORDER BY l.released_at DESC LIMIT 200").bind(u.id).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"id": r.get::<i64, _>("id"), "placementId": r.get::<String, _>("placement_id"), "label": r.get::<String, _>("label"), "amount": r.get::<i64, _>("amount"), "status": r.get::<String, _>("status"), "releasedAt": r.get::<chrono::DateTime<chrono::Utc>, _>("released_at"), "paidAt": r.get::<Option<chrono::DateTime<chrono::Utc>>, _>("paid_at")})).collect();
    Ok(Json(json!({"payouts": items})))
}

