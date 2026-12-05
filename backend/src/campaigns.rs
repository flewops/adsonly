//! The service that runs a campaign action: lock, load, apply the domain action, save, and turn its effects into
//! notifications, payouts and queued outside work, all in one transaction.
use crate::{
    domain::{engine::{apply, Action, Ctx, DraftInput, Effect, Outcome}, types::*},
    error::{AppError, Res},
    state::AppState,
    store,
};
use serde_json::json;
use std::collections::HashMap;

pub struct Applied { pub campaign: Option<Campaign> }

/// Runs one action on a campaign. `check` sees the campaign and its boards first: it decides whether this caller
/// may do this, and returns the action to run.
pub async fn run<F>(st: &AppState, cid: &str, extra_boards: Vec<String>, check: F) -> Res<Applied>
where
    F: FnOnce(&Campaign, &HashMap<String, Board>) -> Res<Action>,
{
    let mut tx = st.db.begin().await?;
    let mut camp = store::lock_campaign(&mut tx, cid).await?.ok_or_else(|| AppError::NotFound("Campaign not found".into()))?;
    let mut ids: Vec<String> = camp.placements.iter().map(|p| p.board_id.clone()).collect();
    ids.extend(extra_boards);
    store::lock_boards(&mut tx, &ids).await?;
    let boards = store::load_boards(&mut tx, &ids, Some(cid)).await?;
    let packages = store::design_packages(&mut tx).await?;
    let action = check(&camp, &boards)?;
    let now = store::now_ms();
    let mut ctx = Ctx::new(now, &boards, &packages);
    let outcome = apply(&mut ctx, &mut camp, action)?;
    let (audit, effects) = (std::mem::take(&mut ctx.audit), std::mem::take(&mut ctx.effects));
    store::write_audit(&mut tx, cid, &audit).await?;
    process_effects(&mut tx, &camp, &boards, &effects).await?;
    if outcome == Outcome::CampaignEmpty {
        store::delete_campaign(&mut tx, cid).await?;
        tx.commit().await?;
        return Ok(Applied { campaign: None });
    }
    store::save_campaign(&mut tx, &camp, &boards, now).await?;
    tx.commit().await?;
    let _ = st;
    Ok(Applied { campaign: Some(camp) })
}

/// Creates a campaign from drafts.
pub async fn create(st: &AppState, advertiser: uuid::Uuid, name: &str, drafts: Vec<DraftInput>, multi: bool) -> Res<Campaign> {
    let mut tx = st.db.begin().await?;
    let ids: Vec<String> = drafts.iter().map(|d| d.board_id.clone()).collect();
    store::lock_boards(&mut tx, &ids).await?;
    let boards = store::load_boards(&mut tx, &ids, None).await?;
    if let Some(id) = ids.iter().find(|i| !boards.contains_key(*i)) { return Err(AppError::NotFound(format!("Board {id} not found"))); }
    let live: Vec<String> = sqlx::query_scalar("SELECT id FROM boards WHERE id = ANY($1) AND status = 'LIVE'").bind(&ids).fetch_all(&mut *tx).await?;
    if let Some(id) = ids.iter().find(|i| !live.contains(i)) { return Err(AppError::NotFound(format!("Board {id} is not listed"))); }
    let packages = store::design_packages(&mut tx).await?;
    let now = store::now_ms();
    let mut ctx = Ctx::new(now, &boards, &packages);
    let camp = crate::domain::engine::create_campaign(&mut ctx, &advertiser.to_string(), name, &drafts, multi)?;
    let (audit, effects) = (std::mem::take(&mut ctx.audit), std::mem::take(&mut ctx.effects));
    store::save_campaign(&mut tx, &camp, &boards, now).await?;
    store::write_audit(&mut tx, &camp.id, &audit).await?;
    process_effects(&mut tx, &camp, &boards, &effects).await?;
    tx.commit().await?;
    Ok(camp)
}

/// Advances every campaign whose time has come. Called by the worker.
pub async fn tick_due(st: &AppState) -> Res<usize> {
    let now = store::now_ms();
    let due: Vec<String> = sqlx::query_scalar("SELECT id FROM campaigns WHERE next_due_at IS NOT NULL AND next_due_at <= $1 ORDER BY next_due_at LIMIT 100").bind(now).fetch_all(&st.db).await?;
    let mut n = 0;
    for id in due {
        match run(st, &id, vec![], |_, _| Ok(Action::Tick)).await {
            Ok(_) => n += 1,
            Err(e) => {
                tracing::error!("tick failed for {id}: {e}");
                // Push it back so one bad campaign cannot be retried every pass.
                sqlx::query("UPDATE campaigns SET next_due_at = $2 WHERE id = $1").bind(&id).bind(now + 5 * 60_000).execute(&st.db).await?;
            }
        }
    }
    Ok(n)
}

async fn process_effects(tx: &mut sqlx::PgConnection, camp: &Campaign, boards: &HashMap<String, Board>, effects: &[Effect]) -> Res<()> {
    let advertiser = uuid::Uuid::parse_str(&camp.advertiser_id).ok();
    for e in effects {
        match e {
            Effect::StateChanged { placement_id, to, .. } => {
                let Some(p) = camp.placements.iter().find(|p| &p.id == placement_id) else { continue };
                let board = boards.get(&p.board_id);
                let bname = board.map(|b| b.name.as_str()).unwrap_or("the board");
                let owner = board.and_then(|b| b.owner_id.as_deref()).and_then(|s| uuid::Uuid::parse_str(s).ok());
                let data = json!({"campaignId": camp.id, "placementId": p.id, "boardId": p.board_id});
                use PlacementState as S;
                let (adv_msg, own_msg): (Option<(&str, String)>, Option<(&str, String)>) = match to {
                    S::AwaitingOwner => (None, Some(("Request waiting", format!("A request for {bname} is waiting for your reply.")))),
                    S::Confirmed => (Some(("Owner confirmed", format!("The owner of {bname} said yes."))), None),
                    S::Declined => (Some(("Owner can't do it", format!("The owner of {bname} can't take these dates."))), None),
                    S::ChangeProposed => (Some(("New dates offered", format!("The owner of {bname} offered other dates."))), None),
                    S::Expired => (Some(("No reply", format!("The owner of {bname} did not reply in time. You pay nothing for it."))), None),
                    S::CreativePending => (Some(("Send your artwork", format!("Every owner said yes. Send the artwork for {bname}."))), Some(("Artwork on its way", format!("The advertiser is sending artwork for {bname}.")))),
                    S::InstallScheduled => (None, Some(("Artwork approved", format!("Artwork for {bname} is approved. Get it installed for the start date.")))),
                    S::AwaitingStartProof => (None, Some(("Send the start photo", format!("{bname} should be up now. Send a photo of it.")))),
                    S::Live => (Some(("Your board is live", format!("{bname} is up and its start proof is checked."))), None),
                    S::AwaitingEndProof => (None, Some(("Send the end photo", format!("The run on {bname} has ended. Send a photo.")))),
                    S::InReview => (Some(("Check your delivery", format!("{bname}'s run is over. You have 48 hours to confirm or raise an issue."))), None),
                    S::Disputed => (Some(("Issue raised", format!("Your issue on {bname} was recorded."))), Some(("Issue raised", format!("The advertiser raised an issue on {bname}.")))),
                    S::Completed => (Some(("Run complete", format!("The run on {bname} is complete."))), Some(("Run complete", format!("The run on {bname} is complete.")))),
                    _ => (None, None),
                };
                if let (Some((t, b)), Some(u)) = (adv_msg, advertiser) { store::notify_user(tx, u, &format!("{:?}", to), t, &b, data.clone()).await?; }
                if let (Some((t, b)), Some(u)) = (own_msg, owner) { store::notify_user(tx, u, &format!("{:?}", to), t, &b, data.clone()).await?; }
            }
            Effect::OwnerRequest { placement_id } => store::enqueue(tx, "OWNER_MESSAGE", json!({"kind": "REQUEST", "campaignId": camp.id, "placementId": placement_id})).await?,
            Effect::OwnerReminder { placement_id } => store::enqueue(tx, "OWNER_MESSAGE", json!({"kind": "REMINDER", "campaignId": camp.id, "placementId": placement_id})).await?,
            Effect::OwnerCall { placement_id } => store::enqueue(tx, "OWNER_MESSAGE", json!({"kind": "CALL", "campaignId": camp.id, "placementId": placement_id})).await?,
            Effect::OwnerHumanTask { placement_id } => store::enqueue(tx, "OWNER_MESSAGE", json!({"kind": "HUMAN_TASK", "campaignId": camp.id, "placementId": placement_id})).await?,
            Effect::CapturePayment { campaign_id, amount } => store::enqueue(tx, "PAYMENT_CAPTURE", json!({"campaignId": campaign_id, "amount": amount})).await?,
            Effect::ReleaseAuthorisation { campaign_id } => store::enqueue(tx, "PAYMENT_RELEASE", json!({"campaignId": campaign_id})).await?,
            Effect::RefundPayment { campaign_id, amount } => store::enqueue(tx, "PAYMENT_REFUND", json!({"campaignId": campaign_id, "amount": amount})).await?,
            Effect::Payout { placement_id, recipient, label, amount } => {
                sqlx::query("INSERT INTO payout_ledger (placement_id, campaign_id, recipient, label, amount) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (placement_id, label) DO NOTHING")
                    .bind(placement_id).bind(&camp.id).bind(store::enum_str(recipient)).bind(label).bind(amount).execute(&mut *tx).await?;
            }
        }
    }
    Ok(())
}
