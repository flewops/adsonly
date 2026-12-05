//! Chat between an advertiser and the owner of a board. One thread per advertiser and board, started by the advertiser from the
//! board's page. Both sides read and write it; nobody else can. New messages reach the other person as a notification.
use crate::{auth::AuthUser, error::{AppError, Res}, state::AppState, store};
use axum::{extract::{Path, Query, State}, routing::{get, post}, Json, Router};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/chat/conversations", get(list).post(start))
        .route("/chat/conversations/:id/messages", get(messages).post(send))
        .route("/chat/conversations/:id/read", post(read))
        .route("/chat/unread", get(unread))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StartIn { board_id: String }

/// Opens the thread with a board's owner, or returns the one that exists.
async fn start(State(st): State<AppState>, u: AuthUser, Json(b): Json<StartIn>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    u.require_advertiser()?;
    let owner: Option<uuid::Uuid> = sqlx::query_scalar("SELECT owner_id FROM boards WHERE id = $1 AND status = 'LIVE'").bind(&b.board_id).fetch_optional(&st.db).await?
        .ok_or_else(|| AppError::NotFound("Board not found".into()))?;
    let owner = owner.ok_or_else(|| AppError::Conflict("This board's owner is not on Adsonly yet, so there is no one to message".into()))?;
    let id: uuid::Uuid = sqlx::query_scalar(
        "INSERT INTO conversations (board_id, advertiser_id, owner_id) VALUES ($1, $2, $3) ON CONFLICT (board_id, advertiser_id) DO UPDATE SET updated_at = conversations.updated_at RETURNING id",
    ).bind(&b.board_id).bind(u.id).bind(owner).fetch_one(&st.db).await?;
    Ok(Json(json!({"id": id})))
}

/// My threads, newest activity first, with the other side's name, the last message and how many I have not read.
async fn list(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let rows = sqlx::query(
        r#"SELECT c.id, c.board_id, c.updated_at, bd.name AS board_name,
                  o.id AS other_id, NULLIF(TRIM(o.first_name || ' ' || o.last_name), '') AS other_name, o.company_name AS other_company,
                  (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_body,
                  (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_at,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
             FROM conversations c
             JOIN boards bd ON bd.id = c.board_id
             JOIN users o ON o.id = CASE WHEN c.advertiser_id = $1 THEN c.owner_id ELSE c.advertiser_id END
            WHERE c.advertiser_id = $1 OR c.owner_id = $1
            ORDER BY c.updated_at DESC LIMIT 100"#,
    ).bind(u.id).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({
        "id": r.get::<uuid::Uuid, _>("id"), "boardId": r.get::<String, _>("board_id"), "boardName": r.get::<String, _>("board_name"),
        "with": { "id": r.get::<uuid::Uuid, _>("other_id"), "name": r.get::<Option<String>, _>("other_name"), "company": r.get::<Option<String>, _>("other_company") },
        "lastMessage": r.get::<Option<String>, _>("last_body"), "lastAt": r.get::<Option<chrono::DateTime<chrono::Utc>>, _>("last_at"),
        "unread": r.get::<i64, _>("unread"),
    })).collect();
    Ok(Json(json!({"conversations": items})))
}

async fn member(st: &AppState, u: &AuthUser, id: uuid::Uuid) -> Res<(uuid::Uuid, String)> {
    let r = sqlx::query("SELECT advertiser_id, owner_id, board_id FROM conversations WHERE id = $1").bind(id).fetch_optional(&st.db).await?.ok_or_else(|| AppError::NotFound("Conversation not found".into()))?;
    let (a, o): (uuid::Uuid, uuid::Uuid) = (r.get("advertiser_id"), r.get("owner_id"));
    if u.id != a && u.id != o { return Err(AppError::NotFound("Conversation not found".into())); }
    Ok((if u.id == a { o } else { a }, r.get("board_id")))
}

#[derive(Deserialize)]
struct After { after: Option<i64> }

async fn messages(State(st): State<AppState>, u: AuthUser, Path(id): Path<uuid::Uuid>, Query(q): Query<After>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let (other, board) = member(&st, &u, id).await?;
    let rows = sqlx::query("SELECT id, sender_id, body, created_at FROM messages WHERE conversation_id = $1 AND id > $2 ORDER BY id LIMIT 200").bind(id).bind(q.after.unwrap_or(0)).fetch_all(&st.db).await?;
    let items: Vec<Value> = rows.iter().map(|r| json!({
        "id": r.get::<i64, _>("id"), "mine": r.get::<uuid::Uuid, _>("sender_id") == u.id, "body": r.get::<String, _>("body"), "at": r.get::<chrono::DateTime<chrono::Utc>, _>("created_at"),
    })).collect();
    let o = sqlx::query("SELECT NULLIF(TRIM(first_name || ' ' || last_name), '') AS name, company_name FROM users WHERE id = $1").bind(other).fetch_one(&st.db).await?;
    let bname: String = sqlx::query_scalar("SELECT name FROM boards WHERE id = $1").bind(&board).fetch_one(&st.db).await?;
    Ok(Json(json!({"messages": items, "board": {"id": board, "name": bname}, "with": {"name": o.get::<Option<String>, _>("name"), "company": o.get::<Option<String>, _>("company_name")}})))
}

#[derive(Deserialize)]
struct SendIn { body: String }

async fn send(State(st): State<AppState>, u: AuthUser, Path(id): Path<uuid::Uuid>, Json(b): Json<SendIn>) -> Res<Json<Value>> {
    u.require_verified(&st)?;
    let (other, board) = member(&st, &u, id).await?;
    let body = b.body.trim().to_string();
    if body.is_empty() || body.chars().count() > 2000 { return Err(AppError::BadRequest("A message is between 1 and 2000 characters".into())); }
    let mut tx = st.db.begin().await?;
    let mid: i64 = sqlx::query_scalar("INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3) RETURNING id").bind(id).bind(u.id).bind(&body).fetch_one(&mut *tx).await?;
    sqlx::query("UPDATE conversations SET updated_at = NOW() WHERE id = $1").bind(id).execute(&mut *tx).await?;
    let from: String = sqlx::query_scalar("SELECT COALESCE(NULLIF(company_name, ''), NULLIF(TRIM(first_name || ' ' || last_name), ''), 'Someone') FROM users WHERE id = $1").bind(u.id).fetch_one(&mut *tx).await?;
    // One unread notification per thread is enough: it is replaced rather than piled up.
    sqlx::query("DELETE FROM notifications WHERE user_id = $1 AND kind = 'NEW_MESSAGE' AND NOT is_read AND data->>'conversationId' = $2").bind(other).bind(id.to_string()).execute(&mut *tx).await?;
    store::notify_user(&mut tx, other, "NEW_MESSAGE", &format!("New message from {from}"), &body.chars().take(120).collect::<String>(), json!({"conversationId": id, "boardId": board})).await?;
    tx.commit().await?;
    Ok(Json(json!({"id": mid})))
}

async fn read(State(st): State<AppState>, u: AuthUser, Path(id): Path<uuid::Uuid>) -> Res<Json<Value>> {
    member(&st, &u, id).await?;
    sqlx::query("UPDATE messages SET read_at = NOW() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL").bind(id).bind(u.id).execute(&st.db).await?;
    sqlx::query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND kind = 'NEW_MESSAGE' AND NOT is_read AND data->>'conversationId' = $2").bind(u.id).bind(id.to_string()).execute(&st.db).await?;
    Ok(Json(json!({"ok": true})))
}

async fn unread(State(st): State<AppState>, u: AuthUser) -> Res<Json<Value>> {
    let n: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE (c.advertiser_id = $1 OR c.owner_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL",
    ).bind(u.id).fetch_one(&st.db).await?;
    Ok(Json(json!({"unread": n})))
}
