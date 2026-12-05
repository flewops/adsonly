use crate::{
    domain::{engine::{campaign_price, campaign_status, Ctx, DraftInput}, types::*},
    error::{AppError, Res},
    state::AppState,
    store,
};
use axum::extract::Multipart;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;

/// One board in a request, as the apps send it.
#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ItemIn {
    pub board_id: String,
    pub start: String,
    #[serde(default = "one")]
    pub periods: i64,
    pub period_days: i64,
    #[serde(default)]
    pub services: ServiceSel,
}
fn one() -> i64 { 1 }

impl From<ItemIn> for DraftInput {
    fn from(i: ItemIn) -> DraftInput { DraftInput { board_id: i.board_id, start: i.start, periods: i.periods, period_days: i.period_days, services: i.services } }
}

/// A campaign as the apps read it: its placements, its status, the price sheet, and the little they need to show each board.
pub async fn campaign_view(st: &AppState, camp: &Campaign) -> Res<Value> {
    let mut conn = st.db.acquire().await?;
    let ids: Vec<String> = camp.placements.iter().map(|p| p.board_id.clone()).collect();
    let boards = store::load_boards(&mut conn, &ids, None).await?;
    let packages = store::design_packages(&mut conn).await?;
    let ctx = Ctx::new(store::now_ms(), &boards, &packages);
    let price = campaign_price(&ctx, camp)?;
    let mini: HashMap<&String, Value> = boards.iter().map(|(id, b)| (id, json!({"id": b.id, "name": b.name, "locality": b.locality, "format": b.format, "lit": b.lit, "certainty": b.certainty, "photos": b.photos.first()}))).collect();
    let mut v = serde_json::to_value(camp).map_err(|e| AppError::Internal(e.into()))?;
    v["status"] = json!(campaign_status(camp));
    v["price"] = serde_json::to_value(&price).map_err(|e| AppError::Internal(e.into()))?;
    v["boards"] = json!(mini);
    v["paymentLive"] = json!(st.payments.live());
    Ok(v)
}

pub async fn campaign_id_of(st: &AppState, pid: &str) -> Res<String> {
    sqlx::query_scalar("SELECT campaign_id FROM placements WHERE id = $1").bind(pid).fetch_optional(&st.db).await?.ok_or_else(|| AppError::NotFound("That booking was not found".into()))
}

pub struct Upload { pub file_name: String, pub bytes: Vec<u8> }

/// Reads a multipart form into its text fields and at most one file called `file`.
pub async fn read_form(mut mp: Multipart, max_bytes: usize) -> Res<(HashMap<String, String>, Option<Upload>)> {
    let mut fields = HashMap::new();
    let mut file = None;
    while let Some(field) = mp.next_field().await.map_err(|e| AppError::BadRequest(format!("bad upload: {e}")))? {
        let name = field.name().unwrap_or_default().to_string();
        if name == "file" {
            let file_name = field.file_name().unwrap_or("upload").to_string();
            let bytes = field.bytes().await.map_err(|e| AppError::BadRequest(format!("bad upload: {e}")))?;
            if bytes.len() > max_bytes { return Err(AppError::BadRequest(format!("That file is larger than {} MB", max_bytes / 1_048_576))); }
            file = Some(Upload { file_name, bytes: bytes.to_vec() });
        } else {
            fields.insert(name, field.text().await.map_err(|e| AppError::BadRequest(format!("bad upload: {e}")))?);
        }
    }
    Ok((fields, file))
}

/// Accepts a photo or, where allowed, a PDF, by what the bytes are and not what the sender says they are.
pub fn check_file(u: &Upload, allow_pdf: bool) -> Res<(&'static str, &'static str)> {
    if let Some(ct) = crate::services::storage::sniff_image(&u.bytes) {
        let ext = crate::services::storage::image_extension(ct).unwrap_or("bin");
        return Ok((ct, ext));
    }
    if allow_pdf && u.bytes.starts_with(b"%PDF") { return Ok(("application/pdf", "pdf")); }
    Err(AppError::BadRequest(if allow_pdf { "Send a JPEG, PNG, WebP or PDF file".into() } else { "Send a JPEG, PNG or WebP photo".into() }))
}

pub fn parse_date(s: &str) -> Res<String> {
    if crate::domain::dates::is_valid(s) { Ok(s.to_string()) } else { Err(AppError::BadRequest(format!("'{s}' is not a date (use YYYY-MM-DD)"))) }
}
