//! Account endpoints. Sign-in lives in Keycloak; here are the profile, phone OTP and saved boards.
use crate::{auth::AuthUser, error::{AppError, Res}, state::AppState};
use axum::{extract::{Path, State}, routing::{get, post, put}, Json, Router};
use redis::AsyncCommands;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/users/me", get(me).put(update_me))
        .route("/users/sync", post(me))
        .route("/users/me/password", put(password))
        .route("/users/me/saved", get(saved))
        .route("/users/me/saved/:board_id", put(save).delete(unsave))
        .route("/users/:id/public", get(public_profile))
        .route("/auth/phone/send-otp", post(send_otp))
        .route("/auth/phone/verify-otp", post(verify_otp))
        .route("/notifications", get(notifications))
        .route("/notifications/read", post(mark_read))
}

async fn user_json(st: &AppState, u: &AuthUser) -> Res<Value> {
    let r = sqlx::query("SELECT id, email, role, first_name, last_name, company_name, phone, avatar_url, bio, website, is_verified, is_active, email_verified, phone_verified, created_at FROM users WHERE id = $1")
        .bind(u.id).fetch_one(&st.db).await?;
    Ok(json!({
        "id": r.get::<uuid::Uuid, _>("id"), "email": r.get::<String, _>("email"), "role": u.role, "roles": u.roles,
        "firstName": r.get::<String, _>("first_name"), "lastName": r.get::<String, _>("last_name"),
        "companyName": r.get::<Option<String>, _>("company_name"), "phone": r.get::<Option<String>, _>("phone"),
        "avatarUrl": r.get::<Option<String>, _>("avatar_url"), "bio": r.get::<Option<String>, _>("bio"), "website": r.get::<Option<String>, _>("website"),
        "onboarded": u.onboarded, "phoneRequired": st.cfg.require_phone_verified, "accountType": if u.onboarded { json!(u.role) } else { Value::Null },
        "emailVerified": r.get::<bool, _>("email_verified"), "phoneVerified": r.get::<bool, _>("phone_verified"),
        "createdAt": r.get::<chrono::DateTime<chrono::Utc>, _>("created_at"),
    }))
}

async fn me(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> { Ok(Json(user_json(&st, &u).await?)) }

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProfileIn { first_name: Option<String>, last_name: Option<String>, company_name: Option<String>, bio: Option<String>, website: Option<String>, avatar_url: Option<String> }

async fn update_me(State(st): State<AppState>, u: AuthUser, Json(b): Json<ProfileIn>) -> Res<Json<Value>> {
    if !u.email_verified { return Err(AppError::Forbidden("Email verification required".into())); }
    for (name, v, max) in [("first name", &b.first_name, 80), ("last name", &b.last_name, 80), ("company", &b.company_name, 160), ("bio", &b.bio, 1000), ("website", &b.website, 200)] {
        if v.as_ref().map(|s| s.chars().count() > max).unwrap_or(false) { return Err(AppError::BadRequest(format!("Your {name} is too long"))); }
    }
    sqlx::query(
        r#"UPDATE users SET first_name = COALESCE(NULLIF($2, ''), first_name), last_name = COALESCE(NULLIF($3, ''), last_name),
           company_name = COALESCE($4, company_name), bio = COALESCE($5, bio), website = COALESCE($6, website), avatar_url = COALESCE($7, avatar_url) WHERE id = $1"#,
    ).bind(u.id).bind(&b.first_name).bind(&b.last_name).bind(&b.company_name).bind(&b.bio).bind(&b.website).bind(&b.avatar_url).execute(&st.db).await?;
    Ok(Json(user_json(&st, &u).await?))
}

async fn password(State(st): State<AppState>, _u: AuthUser) -> Json<Value> {
    Json(json!({"message": "Passwords are managed by the sign-in service", "url": st.keycloak.account_url(&st.cfg.keycloak_public_url)}))
}

async fn public_profile(State(st): State<AppState>, u: AuthUser, Path(id): Path<uuid::Uuid>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let r = sqlx::query("SELECT id, first_name, last_name, company_name, avatar_url, bio, website, is_verified FROM users WHERE id = $1").bind(id).fetch_optional(&st.db).await?.ok_or_else(|| AppError::NotFound("User not found".into()))?;
    Ok(Json(json!({
        "id": r.get::<uuid::Uuid, _>("id"), "firstName": r.get::<String, _>("first_name"), "lastName": r.get::<String, _>("last_name"),
        "companyName": r.get::<Option<String>, _>("company_name"), "avatarUrl": r.get::<Option<String>, _>("avatar_url"),
        "bio": r.get::<Option<String>, _>("bio"), "website": r.get::<Option<String>, _>("website"), "isVerified": r.get::<bool, _>("is_verified"),
    })))
}

// ---- Saved boards ----------------------------------------------------------------------------
async fn saved(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    let ids: Vec<String> = sqlx::query_scalar("SELECT board_id FROM saved_boards WHERE user_id = $1 ORDER BY created_at DESC").bind(u.id).fetch_all(&st.db).await?;
    Ok(Json(json!({"boardIds": ids})))
}
async fn save(State(st): State<AppState>, u: AuthUser, Path(board): Path<String>) -> Res<Json<Value>> {
    let ok: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM boards WHERE id = $1 AND status = 'LIVE')").bind(&board).fetch_one(&st.db).await?;
    if !ok { return Err(AppError::NotFound("Board not found".into())); }
    sqlx::query("INSERT INTO saved_boards (user_id, board_id) VALUES ($1, $2) ON CONFLICT DO NOTHING").bind(u.id).bind(&board).execute(&st.db).await?;
    Ok(Json(json!({"saved": true})))
}
async fn unsave(State(st): State<AppState>, u: AuthUser, Path(board): Path<String>) -> Res<Json<Value>> {
    sqlx::query("DELETE FROM saved_boards WHERE user_id = $1 AND board_id = $2").bind(u.id).bind(&board).execute(&st.db).await?;
    Ok(Json(json!({"saved": false})))
}

// ---- Notifications ----------------------------------------------------------------------------
async fn notifications(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    let rows = sqlx::query("SELECT id, kind, title, body, data, is_read, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50").bind(u.id).fetch_all(&st.db).await?;
    let unread: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND NOT is_read").bind(u.id).fetch_one(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({"id": r.get::<uuid::Uuid, _>("id"), "kind": r.get::<String, _>("kind"), "title": r.get::<String, _>("title"), "body": r.get::<String, _>("body"), "data": r.get::<Value, _>("data"), "isRead": r.get::<bool, _>("is_read"), "createdAt": r.get::<chrono::DateTime<chrono::Utc>, _>("created_at")})).collect();
    Ok(Json(json!({"unread": unread, "items": items})))
}

#[derive(Deserialize)]
struct ReadIn { ids: Option<Vec<uuid::Uuid>> }
async fn mark_read(State(st): State<AppState>, u: AuthUser, Json(b): Json<ReadIn>) -> Res<Json<Value>> {
    match b.ids {
        Some(ids) => sqlx::query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND id = ANY($2)").bind(u.id).bind(&ids).execute(&st.db).await?,
        None => sqlx::query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1").bind(u.id).execute(&st.db).await?,
    };
    Ok(Json(json!({"ok": true})))
}

// ---- Phone OTP (Message Central) --------------------------------------------------------------
/// "+91 98765 43210", "9876543210" and "919876543210" all become ("91", "9876543210").
pub fn parse_phone(raw: &str) -> Option<(String, String)> {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    match digits.len() {
        10 => Some(("91".into(), digits)),
        12 if digits.starts_with("91") => Some(("91".into(), digits[2..].into())),
        n if (11..=15).contains(&n) => Some((digits[..n - 10].into(), digits[n - 10..].into())),
        _ => None,
    }
}

#[derive(Deserialize)]
struct SendIn { phone: String }

async fn send_otp(State(st): State<AppState>, u: AuthUser, Json(b): Json<SendIn>) -> Res<Json<Value>> {
    if !u.email_verified { return Err(AppError::Forbidden("Verify your email first".into())); }
    let (cc, mobile) = parse_phone(&b.phone).ok_or_else(|| AppError::BadRequest("That does not look like a phone number".into()))?;
    let full = format!("+{cc}{mobile}");
    let taken: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE phone = $1 AND phone_verified AND id <> $2)").bind(&full).bind(u.id).fetch_one(&st.db).await?;
    if taken { return Err(AppError::Conflict("This phone number is already linked to another account".into())); }
    let Some(mut redis) = st.redis.clone() else { return Err(AppError::Upstream("Verification is unavailable right now".into())) };
    if st.cfg.message_central_auth_token.is_empty() {
        if st.cfg.is_production() { return Err(AppError::Upstream("SMS is not set up".into())); }
        // Development without an SMS account: the code is always 0000 and is not sent anywhere.
        let _: () = redis.set_ex(format!("otp:{}", u.id), format!("dev:{full}"), 600).await.map_err(|e| AppError::Upstream(e.to_string()))?;
        return Ok(Json(json!({"message": "Development mode: use code 0000", "dev": true})));
    }
    let http = reqwest::Client::new();
    let resp = http.post(format!("https://cpaas.messagecentral.com/verification/v3/send?countryCode={cc}&customerId={}&flowType=SMS&mobileNumber={mobile}&otpLength=4", st.cfg.message_central_customer_id))
        .header("authToken", &st.cfg.message_central_auth_token).send().await.map_err(|_| AppError::Upstream("SMS service unavailable".into()))?;
    let v: Value = resp.json().await.map_err(|_| AppError::Upstream("SMS service unavailable".into()))?;
    if v["responseCode"].as_i64() == Some(102) { return Err(AppError::Conflict("A code was just sent. Wait a minute before asking again.".into())); }
    let vid = v["data"]["verificationId"].as_str().filter(|_| v["responseCode"].as_i64() == Some(200)).ok_or_else(|| AppError::Upstream("Could not send the code. Try again.".into()))?;
    let _: () = redis.set_ex(format!("otp:{}", u.id), format!("{vid}:{full}"), 900).await.map_err(|e| AppError::Upstream(e.to_string()))?;
    Ok(Json(json!({"message": "Code sent"})))
}

#[derive(Deserialize)]
struct VerifyIn { code: String }

async fn verify_otp(State(st): State<AppState>, u: AuthUser, Json(b): Json<VerifyIn>) -> Res<Json<Value>> {
    let Some(mut redis) = st.redis.clone() else { return Err(AppError::Upstream("Verification is unavailable right now".into())) };
    let stored: Option<String> = redis.get(format!("otp:{}", u.id)).await.map_err(|e| AppError::Upstream(e.to_string()))?;
    let stored = stored.ok_or_else(|| AppError::BadRequest("The code expired. Ask for a new one.".into()))?;
    let (vid, phone) = stored.split_once(':').map(|(a, b)| (a.to_string(), b.to_string())).ok_or_else(|| AppError::BadRequest("The code expired. Ask for a new one.".into()))?;
    let ok = if vid.starts_with("dev") { !st.cfg.is_production() && b.code == "0000" } else {
        let (cc, mobile) = parse_phone(&phone).ok_or_else(|| AppError::BadRequest("Bad phone number".into()))?;
        let r = reqwest::Client::new().get(format!("https://cpaas.messagecentral.com/verification/v3/validateOtp?countryCode={cc}&mobileNumber={mobile}&verificationId={vid}&customerId={}&code={}", st.cfg.message_central_customer_id, urlencode(&b.code)))
            .header("authToken", &st.cfg.message_central_auth_token).send().await.map_err(|_| AppError::Upstream("SMS service unavailable".into()))?;
        let v: Value = r.json().await.map_err(|_| AppError::Upstream("SMS service unavailable".into()))?;
        v["data"]["verificationStatus"].as_str() == Some("VERIFICATION_COMPLETED")
    };
    if !ok { return Err(AppError::BadRequest("That code is not right. Check it and try again.".into())); }
    let r = sqlx::query("UPDATE users SET phone = $2, phone_verified = TRUE WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM users WHERE phone = $2 AND phone_verified AND id <> $1)").bind(u.id).bind(&phone).execute(&st.db).await?;
    if r.rows_affected() == 0 { return Err(AppError::Conflict("This phone number is already linked to another account".into())); }
    let _: () = redis.del(format!("otp:{}", u.id)).await.unwrap_or(());
    Ok(Json(json!({"message": "Phone verified"})))
}

fn urlencode(s: &str) -> String { url::form_urlencoded::byte_serialize(s.as_bytes()).collect() }


#[cfg(test)]
mod tests {
    use super::parse_phone;
    #[test]
    fn phones() {
        assert_eq!(parse_phone("+91 98765 43210"), Some(("91".into(), "9876543210".into())));
        assert_eq!(parse_phone("9876543210"), Some(("91".into(), "9876543210".into())));
        assert_eq!(parse_phone("919876543210"), Some(("91".into(), "9876543210".into())));
        assert_eq!(parse_phone("12345"), None);
    }
}
