//! Audience figures worked out from real map data instead of typed in.
//!
//! The inputs are OpenStreetMap, read through the Overpass API (free, no key): the class and lane count of the road the board
//! faces, and counts of shops, eateries, transit stops, offices, schools, hospitals, places of worship, parks and buildings
//! around it. From those a daily count of people passing is MODELLED. It is an estimate, shown as one with its source and month;
//! it is not a measured count. There is no free public source of measured footfall for Indian boards, and nothing here pretends otherwise.
//! Age and gender are not modelled at all: no free source gives them per board.
use crate::{domain::types::*, error::{AppError, Res}, routes::boards::reindex, state::AppState};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

const OVERPASS: &str = "https://overpass-api.de/api/interpreter";
/// Overpass asks every client to say who it is.
const AGENT: &str = "adsonly-api/1.0 (board audience analytics)";

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct Inputs {
    /// The class of the nearest road, as OSM names it (primary, secondary, residential, …). Empty when none was found.
    pub road: String,
    pub lanes: Option<u32>,
    pub max_speed: Option<f64>,
    pub shops: i64,
    pub food: i64,
    pub transit: i64,
    pub offices: i64,
    pub schools: i64,
    pub colleges: i64,
    pub hospitals: i64,
    pub worship: i64,
    pub parks: i64,
    pub buildings: i64,
    pub homes: i64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Model {
    pub daily: i64,
    pub on_foot_share: f64,
    pub hourly: Vec<i64>,
    pub weekday_avg: i64,
    pub weekend_avg: i64,
    pub context: Vec<NicheTag>,
    pub basis: String,
    pub road_label: String,
    pub speed_kmh: f64,
}

fn road_rank(r: &str) -> i32 {
    match r { "motorway" | "motorway_link" => 9, "trunk" | "trunk_link" => 8, "primary" | "primary_link" => 7, "secondary" | "secondary_link" => 6, "tertiary" | "tertiary_link" => 5, "unclassified" => 4, "residential" => 3, "living_street" | "pedestrian" => 2, "service" => 1, _ => 0 }
}

/// Vehicles a day on a road of that class with two lanes: round figures for urban India, an assumption of this model.
fn vehicles(road: &str) -> f64 {
    match road { "motorway" | "motorway_link" => 80_000.0, "trunk" | "trunk_link" => 55_000.0, "primary" | "primary_link" => 38_000.0, "secondary" | "secondary_link" => 24_000.0, "tertiary" | "tertiary_link" => 12_000.0, "unclassified" => 5_000.0, "residential" => 2_500.0, "service" => 800.0, "" => 3_000.0, _ => 1_500.0 }
}

fn road_label(road: &str) -> &'static str {
    match road { "motorway" | "motorway_link" => "Expressway", "trunk" | "trunk_link" => "Highway", "primary" | "primary_link" => "Main road", "secondary" | "secondary_link" => "Arterial road", "tertiary" | "tertiary_link" => "Connector road", "residential" | "living_street" => "Residential street", "pedestrian" => "Pedestrian street", "service" => "Service road", "" => "Road", _ => "Local road" }
}

fn default_speed(road: &str) -> f64 {
    match road { "motorway" | "motorway_link" => 80.0, "trunk" | "trunk_link" => 60.0, "primary" | "primary_link" => 45.0, "secondary" | "secondary_link" => 35.0, "tertiary" | "tertiary_link" => 30.0, _ => 25.0 }
}

/// Typical shape of a day: people moving to and from work, and people shopping and eating. Each sums to 1.
fn curve(commute: bool) -> [f64; 24] {
    let raw: [f64; 24] = if commute {
        [1., 0.5, 0.4, 0.4, 1., 3., 6., 10., 11., 8., 6., 6., 6.5, 6., 5.5, 6., 8., 11., 12., 8., 5., 3.5, 2.5, 1.5]
    } else {
        [1., 0.5, 0.4, 0.3, 0.4, 1., 2., 4., 6., 7.5, 8.5, 9., 9.5, 9., 8.5, 8.5, 9., 10., 11., 11., 9.5, 7., 4., 2.]
    };
    let t: f64 = raw.iter().sum();
    let mut o = [0.0; 24];
    for i in 0..24 { o[i] = raw[i] / t; }
    o
}

/// The estimate, from the map counts alone. Pure, so it can be tested.
pub fn model(i: &Inputs) -> Model {
    let lanes = i.lanes.map(|l| (l as f64 / 2.0).clamp(0.6, 2.5)).unwrap_or(1.0);
    let in_vehicles = vehicles(&i.road) * lanes * 1.5; // people per vehicle, mixing two-wheelers, cars, autos and buses
    let attract = 60.0 * (i.shops + i.food) as f64 + 120.0 * i.transit as f64 + 40.0 * i.offices as f64 + 35.0 * (i.schools + i.colleges) as f64
        + 50.0 * i.hospitals as f64 + 15.0 * i.worship as f64 + 10.0 * i.parks as f64 + 0.5 * i.buildings as f64;
    let fast = matches!(i.road.as_str(), "motorway" | "motorway_link" | "trunk" | "trunk_link");
    let on_foot = (attract * if fast { 0.3 } else { 1.0 }).min(60_000.0);
    let daily_f = in_vehicles + on_foot;
    let daily = ((daily_f / 100.0).round() * 100.0) as i64;

    let work = (i.offices * 3 + i.schools + i.colleges * 2) as f64;
    let retail = (i.shops + i.food) as f64;
    let w = if work + retail == 0.0 { 0.5 } else { work / (work + retail) };
    let (c, r) = (curve(true), curve(false));
    let hourly: Vec<i64> = (0..24).map(|h| (daily as f64 * (w * c[h] + (1.0 - w) * r[h])).round() as i64).collect();

    let retail_share = if work + retail == 0.0 { 0.0 } else { retail / (work + retail) };
    let weekend = daily as f64 * (1.0 + 0.15 * retail_share - 0.2 * w);
    let weekday = (7.0 * daily as f64 - 2.0 * weekend) / 5.0;

    let mut context = vec![];
    if i.offices >= 8 { context.push(NicheTag::ItCorridor); }
    if i.schools + i.colleges >= 4 { context.push(NicheTag::Colleges); }
    if i.shops + i.food >= 25 { context.push(NicheTag::Retail); }
    if i.hospitals >= 3 { context.push(NicheTag::Hospitals); }
    if matches!(i.road.as_str(), "motorway" | "motorway_link" | "trunk" | "trunk_link" | "primary" | "primary_link") { context.push(NicheTag::Highway); }
    if i.homes >= 60 { context.push(NicheTag::Residential); }

    let lane_txt = i.lanes.map(|l| format!(", {l} lanes")).unwrap_or_default();
    let basis = format!(
        "{}{lane_txt}. Within about 300 m: {} shops and eateries, {} transit stops, {} offices, {} schools and colleges, {} hospitals and clinics. {} buildings within 200 m.",
        road_label(&i.road), i.shops + i.food, i.transit, i.offices, i.schools + i.colleges, i.hospitals, i.buildings
    );
    Model {
        daily, on_foot_share: if daily_f > 0.0 { (on_foot / daily_f * 100.0).round() / 100.0 } else { 0.0 }, hourly,
        weekday_avg: weekday.round() as i64, weekend_avg: weekend.round() as i64, context, basis,
        road_label: road_label(&i.road).into(), speed_kmh: i.max_speed.unwrap_or_else(|| default_speed(&i.road)),
    }
}

fn query(lat: f64, lng: f64) -> String {
    format!(
        r#"[out:json][timeout:60];
way(around:60,{lat},{lng})["highway"]->.roads; .roads out tags;
nwr(around:300,{lat},{lng})["shop"];out count;
nwr(around:300,{lat},{lng})["amenity"~"^(restaurant|cafe|fast_food|food_court|bar|pub|ice_cream)$"];out count;
(nwr(around:400,{lat},{lng})["highway"="bus_stop"];nwr(around:500,{lat},{lng})["railway"~"^(station|halt|tram_stop|subway_entrance)$"];);out count;
nwr(around:400,{lat},{lng})["office"];out count;
nwr(around:400,{lat},{lng})["amenity"~"^(school|kindergarten)$"];out count;
nwr(around:500,{lat},{lng})["amenity"~"^(college|university)$"];out count;
nwr(around:500,{lat},{lng})["amenity"~"^(hospital|clinic|doctors)$"];out count;
nwr(around:300,{lat},{lng})["amenity"="place_of_worship"];out count;
nwr(around:400,{lat},{lng})["leisure"="park"];out count;
way(around:200,{lat},{lng})["building"];out count;
way(around:200,{lat},{lng})["building"~"^(residential|apartments|house|detached|terrace|dormitory)$"];out count;"#
    )
}

/// Reads what the map holds around a point.
pub async fn read_map(lat: f64, lng: f64) -> Res<Inputs> {
    let url = std::env::var("OVERPASS_URL").unwrap_or_else(|_| OVERPASS.into());
    let http = reqwest::Client::builder().user_agent(AGENT).timeout(Duration::from_secs(90)).build().map_err(|e| AppError::Upstream(e.to_string()))?;
    let r = http.post(&url).form(&[("data", query(lat, lng))]).send().await.map_err(|e| AppError::Upstream(format!("map data: {e}")))?;
    if !r.status().is_success() { return Err(AppError::Upstream(format!("map data: {}", r.status()))); }
    let v: Value = r.json().await.map_err(|e| AppError::Upstream(format!("map data: {e}")))?;
    parse(&v).ok_or_else(|| AppError::Upstream("map data: unexpected answer".into()))
}

pub fn parse(v: &Value) -> Option<Inputs> {
    let els = v["elements"].as_array()?;
    let counts: Vec<i64> = els.iter().filter(|e| e["type"] == "count").map(|e| e["tags"]["total"].as_str().and_then(|s| s.parse().ok()).unwrap_or(0)).collect();
    if counts.len() < 11 { return None; }
    // The nearest road is the most important one within 60 m.
    let best = els.iter().filter(|e| e["type"] == "way").filter_map(|e| e["tags"]["highway"].as_str().map(|h| (h, &e["tags"]))).max_by_key(|(h, _)| road_rank(h));
    let (road, lanes, max_speed) = match best {
        Some((h, t)) => (h.to_string(), t["lanes"].as_str().and_then(|s| s.parse().ok()), t["maxspeed"].as_str().and_then(|s| s.split_whitespace().next()).and_then(|s| s.parse().ok())),
        None => (String::new(), None, None),
    };
    Some(Inputs { road, lanes, max_speed, shops: counts[0], food: counts[1], transit: counts[2], offices: counts[3], schools: counts[4], colleges: counts[5], hospitals: counts[6], worship: counts[7], parks: counts[8], buildings: counts[9], homes: counts[10] })
}

const MONTHS: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/// Works out one board's figures, stores them on the board, and reindexes it.
pub async fn analyse_board(st: &AppState, id: &str) -> Res<Model> {
    let (lat, lng): (f64, f64) = sqlx::query_as("SELECT lat, lng FROM boards WHERE id = $1").bind(id).fetch_one(&st.db).await.map_err(|_| AppError::NotFound("Board not found".into()))?;
    let inputs = read_map(lat, lng).await?;
    let m = model(&inputs);
    let now = chrono::Utc::now();
    let as_of = now.format("%Y-%m-%d").to_string();
    let source = format!("Modelled from OpenStreetMap roads, places and buildings, {} {}", MONTHS[(now.format("%m").to_string().parse::<usize>().unwrap_or(1)) - 1], now.format("%Y"));
    let reach = json!({"status": "ESTIMATE", "source": source, "asOf": as_of, "daily": m.daily, "onFootShare": m.on_foot_share, "hourly": m.hourly, "weekdayAvg": m.weekday_avg, "weekendAvg": m.weekend_avg, "basis": m.basis});
    let context: Vec<Value> = m.context.iter().map(|t| serde_json::to_value(t).unwrap_or(Value::Null)).collect();
    let mut tx = st.db.begin().await?;
    sqlx::query(
        "UPDATE boards SET data = jsonb_set(jsonb_set(jsonb_set(jsonb_set(data, '{reach}', $2::jsonb), '{context}', $3::jsonb), '{site,roadType}', to_jsonb($4::text)), '{site,speedKmh}', to_jsonb($5::float8)) WHERE id = $1",
    ).bind(id).bind(reach).bind(Value::Array(context)).bind(&m.road_label).bind(m.speed_kmh).execute(&mut *tx).await?;
    sqlx::query("INSERT INTO board_analytics (board_id, inputs) VALUES ($1, $2) ON CONFLICT (board_id) DO UPDATE SET analysed_at = NOW(), inputs = EXCLUDED.inputs")
        .bind(id).bind(serde_json::to_value(&inputs).unwrap_or(Value::Null)).execute(&mut *tx).await?;
    tx.commit().await?;
    reindex(st, id).await;
    Ok(m)
}

/// Works through every board that has no figures yet, or old ones, one at a time and gently: the map service is shared and free.
pub fn spawn_refresh(st: AppState) {
    tokio::spawn(async move {
        let ids: Vec<String> = match sqlx::query_scalar(
            "SELECT b.id FROM boards b LEFT JOIN board_analytics a ON a.board_id = b.id WHERE a.board_id IS NULL OR a.analysed_at < NOW() - INTERVAL '45 days' ORDER BY a.analysed_at NULLS FIRST, b.id",
        ).fetch_all(&st.db).await { Ok(v) => v, Err(e) => { tracing::warn!("analytics: {e}"); return; } };
        if ids.is_empty() { return; }
        tracing::info!("analytics: {} board(s) to work out from map data", ids.len());
        let (mut ok, mut failed) = (0, 0);
        for id in ids {
            match analyse_board(&st, &id).await { Ok(_) => ok += 1, Err(e) => { failed += 1; tracing::warn!("analytics {id}: {e}"); } }
            tokio::time::sleep(Duration::from_secs(2)).await;
        }
        tracing::info!("analytics: done ({ok} updated, {failed} failed; failed boards keep their old figures and are retried at the next start)");
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn busy() -> Inputs { Inputs { road: "primary".into(), lanes: Some(4), shops: 30, food: 20, transit: 4, offices: 2, schools: 1, buildings: 300, homes: 100, ..Default::default() } }

    #[test]
    fn a_busy_main_road_beats_a_quiet_street() {
        let quiet = Inputs { road: "residential".into(), homes: 80, buildings: 120, ..Default::default() };
        assert!(model(&busy()).daily > 5 * model(&quiet).daily);
    }

    #[test]
    fn hours_add_up_to_the_day_and_peaks_follow_the_neighbourhood() {
        let m = model(&busy());
        let sum: i64 = m.hourly.iter().sum();
        assert!((sum - m.daily).abs() <= 24, "{sum} vs {}", m.daily);
        let office = model(&Inputs { road: "primary".into(), offices: 40, ..Default::default() });
        let peak = office.hourly.iter().enumerate().max_by_key(|(_, v)| **v).unwrap().0;
        assert!(peak == 8 || peak == 18, "office streets peak at the commute, not {peak}");
    }

    #[test]
    fn a_board_with_no_map_data_still_gets_a_plain_estimate() {
        let m = model(&Inputs::default());
        assert!(m.daily > 0 && m.on_foot_share == 0.0 && m.context.is_empty());
    }

    #[test]
    fn tags_come_from_what_is_nearby() {
        let m = model(&busy());
        assert!(m.context.contains(&NicheTag::Retail) && m.context.contains(&NicheTag::Highway) && m.context.contains(&NicheTag::Residential));
    }

    #[test]
    fn reads_an_overpass_answer() {
        let v = json!({"elements": [
            {"type":"way","id":1,"tags":{"highway":"residential"}},
            {"type":"way","id":2,"tags":{"highway":"secondary","lanes":"2","maxspeed":"40"}},
            {"type":"count","tags":{"total":"7"}},{"type":"count","tags":{"total":"9"}},{"type":"count","tags":{"total":"2"}},
            {"type":"count","tags":{"total":"0"}},{"type":"count","tags":{"total":"1"}},{"type":"count","tags":{"total":"1"}},
            {"type":"count","tags":{"total":"0"}},{"type":"count","tags":{"total":"3"}},{"type":"count","tags":{"total":"1"}},
            {"type":"count","tags":{"total":"55"}},{"type":"count","tags":{"total":"30"}}]});
        let i = parse(&v).unwrap();
        assert_eq!((i.road.as_str(), i.lanes, i.max_speed, i.shops, i.food, i.buildings, i.homes), ("secondary", Some(2), Some(40.0), 7, 9, 55, 30));
        assert!(parse(&json!({"elements": []})).is_none(), "an empty answer is not trusted");
    }
}
