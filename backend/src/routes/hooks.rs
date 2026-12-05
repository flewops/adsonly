//! Calls from outside that are not a signed-in person: the card provider, and an owner answering from a link.
use crate::{
    campaigns as svc,
    domain::{engine::{end_date, Action}, pricing::rent_for, types::*},
    error::{AppError, Res},
    routes::common::*,
    services::payments::{verify_razorpay_signature, verify_stripe_signature, StripeEvent},
    state::AppState,
    store, tokens,
};
use axum::{body::Bytes, extract::{Path, Query, State}, http::{header, HeaderMap}, response::IntoResponse, routing::{get, post}, Json, Router};
use chrono::Utc;
use serde::Deserialize;
use serde_json::{json, Value};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/webhooks/stripe", post(stripe))
        .route("/webhooks/razorpay", post(razorpay))
        .route("/pay/razorpay", get(razorpay_page))
        .route("/replies/:token", get(reply_summary).post(reply_answer))
}

async fn stripe(State(st): State<AppState>, headers: HeaderMap, body: Bytes) -> Res<Json<Value>> {
    if st.cfg.stripe_webhook_secret.is_empty() { return Err(AppError::BadRequest("Webhooks are not set up".into())); }
    let sig = headers.get("stripe-signature").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !verify_stripe_signature(&body, sig, &st.cfg.stripe_webhook_secret, Utc::now().timestamp()) { return Err(AppError::BadRequest("Bad signature".into())); }
    let ev: StripeEvent = serde_json::from_slice(&body).map_err(|_| AppError::BadRequest("Bad event".into()))?;
    // The card was authorised (money held, not taken): record the hold, which confirms bookable boards and asks the others.
    if ev.kind == "payment_intent.amount_capturable_updated" {
        let o = &ev.data.object;
        let (pi, cid) = (o["id"].as_str().unwrap_or_default().to_string(), o["metadata"]["campaign_id"].as_str().unwrap_or_default().to_string());
        let held = o["amount_capturable"].as_i64().unwrap_or(0);
        if pi.is_empty() || cid.is_empty() { return Ok(Json(json!({"ok": true}))); }
        let pi2 = pi.clone();
        let res = svc::run(&st, &cid, vec![], |c, _| {
            // The hold must be for what the campaign now costs; if it was edited since, let the hold go.
            if c.payment.amount != held { return Err(AppError::Conflict("The price changed after the hold was placed".into())); }
            Ok(Action::Authorise { provider_ref: Some(pi2) })
        }).await;
        if let Err(e) = res {
            tracing::warn!("hold {pi} for {cid} not accepted: {e}");
            let _ = st.payments.release(&pi).await;
        }
    }
    Ok(Json(json!({"ok": true})))
}

#[derive(Deserialize)]
struct PayQ { order: String }

/// A page for the phone app, which has no Razorpay window of its own: it opens this in the system browser, the page opens
/// Razorpay Checkout for the order, and sends the phone back to the app with the outcome. Nothing here is secret: the key
/// is Razorpay's public one, and an order can only be paid, never read or changed, from this page.
async fn razorpay_page(State(st): State<AppState>, Query(q): Query<PayQ>) -> Res<impl IntoResponse> {
    if st.cfg.razorpay_key_id.is_empty() || !q.order.starts_with("order_") || !q.order.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err(AppError::BadRequest("Not a valid payment".into()));
    }
    let html = format!(r##"<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Adsonly payment</title>
<style>body{{font:16px system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;color:#222}}</style></head>
<body><p id="m">Opening payment…</p><script src="https://checkout.razorpay.com/v1/checkout.js"></script><script>
var back=function(s){{location.href="adsonly://pay?status="+s}};
var r=new Razorpay({{key:"{key}",order_id:"{order}",name:"Adsonly",theme:{{color:"#0f5132"}},
handler:function(){{document.getElementById("m").textContent="Payment received. Returning to the app…";back("paid")}},
modal:{{ondismiss:function(){{back("cancelled")}}}}}});
r.on("payment.failed",function(){{back("failed")}});r.open();
</script></body></html>"##, key = st.cfg.razorpay_key_id, order = q.order);
    Ok(([(header::CONTENT_TYPE, "text/html; charset=utf-8"), (header::CACHE_CONTROL, "no-store")], html))
}

/// Razorpay says a payment was authorised (money held, not taken): record the hold against the campaign the order was made for.
async fn razorpay(State(st): State<AppState>, headers: HeaderMap, body: Bytes) -> Res<Json<Value>> {
    if st.cfg.razorpay_webhook_secret.is_empty() { return Err(AppError::BadRequest("Webhooks are not set up".into())); }
    let sig = headers.get("x-razorpay-signature").and_then(|v| v.to_str().ok()).unwrap_or("");
    if !verify_razorpay_signature(&body, sig, &st.cfg.razorpay_webhook_secret) { return Err(AppError::BadRequest("Bad signature".into())); }
    let ev: Value = serde_json::from_slice(&body).map_err(|_| AppError::BadRequest("Bad event".into()))?;
    if ev["event"] != "payment.authorized" { return Ok(Json(json!({"ok": true}))); }
    let pay = &ev["payload"]["payment"]["entity"];
    let (payment, order, held) = (pay["id"].as_str().unwrap_or_default().to_string(), pay["order_id"].as_str().unwrap_or_default().to_string(), pay["amount"].as_i64().unwrap_or(0));
    if payment.is_empty() || order.is_empty() { return Ok(Json(json!({"ok": true}))); }
    // The campaign comes from our own order, read back from Razorpay, not from anything in the event.
    let Some((cid, ordered)) = st.payments.order_campaign(&order).await? else { return Ok(Json(json!({"ok": true}))) };
    let pay2 = payment.clone();
    let res = svc::run(&st, &cid, vec![], |c, _| {
        if c.payment.amount != held || ordered != held { return Err(AppError::Conflict("The price changed after the hold was placed".into())); }
        Ok(Action::Authorise { provider_ref: Some(pay2) })
    }).await;
    if let Err(e) = res {
        tracing::warn!("hold {payment} for {cid} not accepted: {e}");
        let _ = st.payments.release(&payment).await;
    }
    Ok(Json(json!({"ok": true})))
}

async fn resolve(st: &AppState, token: &str) -> Res<(String, String)> {
    let pid = tokens::verify_reply(&st.cfg.link_secret, token, Utc::now().timestamp()).ok_or_else(|| AppError::NotFound("This link has expired or is not valid".into()))?;
    let cid = campaign_id_of(st, &pid).await?;
    Ok((cid, pid))
}

/// What the owner is being asked, so the page can show it before they answer.
async fn reply_summary(State(st): State<AppState>, Path(token): Path<String>) -> Res<Json<Value>> {
    let (cid, pid) = resolve(&st, &token).await?;
    // Opening the link is reading the message: a reminder is then not needed.
    let p1 = pid.clone();
    let _ = svc::run(&st, &cid, vec![], |_, _| Ok(Action::MarkRead { pid: p1 })).await;
    let mut conn = st.db.acquire().await?;
    let c = store::get_campaign(&mut conn, &cid).await?.ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let p = c.placements.iter().find(|p| p.id == pid).ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let boards = store::load_boards(&mut conn, &[p.board_id.clone()], None).await?;
    let b = boards.get(&p.board_id).ok_or_else(|| AppError::NotFound("Not found".into()))?;
    let rent = rent_for(b, p.period_days).unwrap_or(0) * p.periods;
    let hours_left = p.ladder.as_ref().map(|l| ((l.deadline_at - store::now_ms()) as f64 / 3_600_000.0).max(0.0));
    Ok(Json(json!({
        "boardName": b.name, "locality": b.locality, "start": p.start, "end": end_date(p), "rentToOwner": rent,
        "state": p.state, "canReply": p.state == PlacementState::AwaitingOwner, "hoursLeft": hours_left,
    })))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AnswerIn { reply: OwnerReply, alternate_start: Option<String> }

async fn reply_answer(State(st): State<AppState>, Path(token): Path<String>, Json(b): Json<AnswerIn>) -> Res<Json<Value>> {
    let (cid, pid) = resolve(&st, &token).await?;
    let p2 = pid.clone();
    let a = svc::run(&st, &cid, vec![], |c, _| {
        match c.placements.iter().find(|p| p.id == p2) {
            Some(p) if p.state == PlacementState::AwaitingOwner => Ok(Action::OwnerReply { pid: p2.clone(), reply: b.reply, alternate_start: b.alternate_start }),
            Some(_) => Err(AppError::Conflict("This request has already been closed.".into())),
            None => Err(AppError::NotFound("Not found".into())),
        }
    }).await?;
    let state = a.campaign.and_then(|c| c.placements.into_iter().find(|p| p.id == pid)).map(|p| p.state);
    Ok(Json(json!({"ok": true, "state": state})))
}
