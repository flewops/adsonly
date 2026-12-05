//! First-run data: the design packages and the sample listings. Skipped in production unless asked for.
use crate::{domain::{listing::listing_gaps, types::*}, state::AppState, store};
use serde::Deserialize;

#[derive(Deserialize)]
struct SeedFile { boards: Vec<Board>, #[serde(rename = "designPackages")] design_packages: Vec<DesignPackage> }

const SEED: &str = include_str!("../seed/boards.json");

pub async fn run(st: &AppState) -> anyhow::Result<()> {
    let wanted = match std::env::var("SEED_BOARDS").ok().as_deref() { Some("true") => true, Some("false") => false, _ => !st.cfg.is_production() };
    if !wanted { return Ok(()); }
    let file: SeedFile = serde_json::from_str(SEED)?;
    let mut tx = st.db.begin().await?;
    for p in &file.design_packages {
        sqlx::query("INSERT INTO design_packages (id, name, detail, price, provider) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING")
            .bind(&p.id).bind(&p.name).bind(&p.detail).bind(p.price).bind(&p.provider).execute(&mut *tx).await?;
    }
    let existing: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM boards").fetch_one(&mut *tx).await?;
    if existing > 0 { tx.commit().await?; return Ok(()); }
    let mut live = 0;
    for mut b in file.boards {
        let owner_ref = b.owner_id.take();
        b.id = b.id.replacen("DEMO-", "BRD-", 1);
        let ranges = std::mem::take(&mut b.blocked_ranges);
        // A board without its papers is stored but not listed, the same rule new listings follow.
        let status = if listing_gaps(&b).is_empty() { live += 1; "LIVE" } else { "PENDING" };
        store::upsert_board(&mut tx, &b, status, owner_ref.as_deref()).await?;
        for r in ranges {
            sqlx::query("INSERT INTO board_blocks (board_id, start_date, end_date, kind, source) VALUES ($1, $2::date, $3::date, $4, 'SEED')")
                .bind(&b.id).bind(&r.start).bind(&r.end).bind(if r.kind == BlockKind::Booked { "BOOKED" } else { "HELD" }).execute(&mut *tx).await?;
        }
    }
    tx.commit().await?;
    tracing::info!("seeded sample boards ({live} listed)");
    Ok(())
}

/// Puts every listed board into the search index.
pub async fn index_all(st: &AppState) {
    let Ok(mut conn) = st.db.acquire().await else { return };
    let Ok(ids) = store::live_board_ids(&mut conn).await else { return };
    if let Ok(map) = store::load_boards(&mut conn, &ids, None).await {
        let boards: Vec<Board> = map.into_values().collect();
        st.search.upsert(&boards).await;
        tracing::info!("search: indexed {} boards", boards.len());
    }
}
