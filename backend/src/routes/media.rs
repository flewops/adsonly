//! Files. Listing photos and avatars are public; anything private is served only to the people it belongs to.
use crate::{auth::{AuthUser, MaybeAuth}, error::{AppError, Res}, routes::common::*, services::storage::MAX_IMAGE_BYTES, state::AppState};
use axum::{extract::{Multipart, Path, Query, State}, http::header, response::IntoResponse, routing::{get, post}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/media/upload", post(upload))
        .route("/media/presigned-url", get(presigned))
        .route("/media/*key", get(serve))
}

async fn serve(State(st): State<AppState>, MaybeAuth(u): MaybeAuth, Path(key): Path<String>) -> Res<impl IntoResponse> {
    if key.contains("..") { return Err(AppError::NotFound("File not found".into())); }
    let public = key.starts_with("boards/") || key.starts_with("avatars/");
    if !public {
        // uploads/<user id>/…: only that person (or an admin).
        let owner = key.strip_prefix("uploads/").and_then(|r| r.split('/').next());
        let ok = u.as_ref().map(|u| u.is_admin() || owner == Some(u.id.to_string().as_str())).unwrap_or(false);
        if !ok { return Err(AppError::NotFound("File not found".into())); }
    }
    let o = st.storage.get(&key).await?;
    let cache = if public { "public, max-age=86400" } else { "private, max-age=60" };
    Ok(([(header::CONTENT_TYPE, o.content_type), (header::CACHE_CONTROL, cache.to_string())], o.bytes))
}

async fn upload(State(st): State<AppState>, u: AuthUser, mp: Multipart) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let (fields, file) = read_form(mp, MAX_IMAGE_BYTES).await?;
    let f = file.ok_or_else(|| AppError::BadRequest("Attach the photo as 'file'".into()))?;
    let (ct, ext) = check_file(&f, false)?;
    let prefix = if fields.get("purpose").map(String::as_str) == Some("avatar") { format!("avatars/{}", u.id) } else { format!("uploads/{}", u.id) };
    let key = format!("{prefix}/{}.{ext}", uuid::Uuid::new_v4());
    st.storage.put(&key, f.bytes, ct).await?;
    Ok(Json(json!({"key": key, "url": format!("/api/v1/media/{key}")})))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PresignQ { content_type: String }

/// For a phone that uploads straight to storage. The photo is then attached to a board or booking by its key.
async fn presigned(State(st): State<AppState>, u: AuthUser, Query(q): Query<PresignQ>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let ext = crate::services::storage::image_extension(&q.content_type).ok_or_else(|| AppError::BadRequest("Only JPEG, PNG or WebP photos".into()))?;
    let key = format!("uploads/{}/{}.{ext}", u.id, uuid::Uuid::new_v4());
    let url = st.storage.presign_put(&key, &q.content_type, 300)?;
    Ok(Json(json!({"uploadUrl": url, "key": key, "method": "PUT", "headers": {"content-type": q.content_type}, "expiresIn": 300})))
}
