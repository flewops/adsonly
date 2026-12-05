//! Meilisearch over its REST API. Search is an extra: if it is down, the API falls back to the database.
use crate::domain::types::Board;
use serde_json::{json, Value};
use std::time::Duration;

pub struct Search { host: String, key: String, http: reqwest::Client }
const INDEX: &str = "boards";

impl Search {
    pub fn new(host: &str, key: &str) -> Search {
        Search { host: host.trim_end_matches('/').into(), key: key.into(), http: reqwest::Client::builder().timeout(Duration::from_secs(5)).build().unwrap() }
    }

    fn req(&self, m: reqwest::Method, path: &str) -> reqwest::RequestBuilder {
        self.http.request(m, format!("{}{}", self.host, path)).bearer_auth(&self.key)
    }

    pub async fn healthy(&self) -> bool {
        self.http.get(format!("{}/health", self.host)).send().await.map(|r| r.status().is_success()).unwrap_or(false)
    }

    pub async fn setup(&self) {
        if !self.healthy().await { tracing::warn!("search unavailable: results will come from the database"); return; }
        let _ = self.req(reqwest::Method::POST, "/indexes").json(&json!({"uid": INDEX, "primaryKey": "id"})).send().await;
        let _ = self.req(reqwest::Method::PATCH, &format!("/indexes/{INDEX}/settings")).json(&json!({
            "searchableAttributes": ["name", "ownerCompany", "locality", "city", "context", "road"],
            "filterableAttributes": ["locality", "format", "lit", "certainty", "context", "rent30", "daily"],
            "sortableAttributes": ["rent30", "daily"],
        })).send().await;
    }

    fn doc(b: &Board) -> Value {
        let daily = match &b.reach { crate::domain::types::ReachInfo::Estimate { daily, .. } => *daily, crate::domain::types::ReachInfo::OwnerDeclared { value, .. } => *value, _ => 0 };
        json!({
            "id": b.id, "name": b.name, "locality": b.locality, "city": b.city,
            "format": format!("{:?}", b.format).to_uppercase(), "lit": format!("{:?}", b.lit).to_uppercase(),
            "certainty": serde_json::to_value(b.certainty).unwrap_or(Value::Null),
            "context": b.context.iter().map(|c| serde_json::to_value(c).unwrap_or(Value::Null)).collect::<Vec<_>>(),
            "road": b.site.road_type, "rent30": crate::domain::pricing::monthly_rent(b), "daily": daily,
            "_geo": {"lat": b.lat, "lng": b.lng},
        })
    }

    pub async fn upsert(&self, boards: &[Board]) {
        if boards.is_empty() { return; }
        let docs: Vec<Value> = boards.iter().map(Self::doc).collect();
        if let Err(e) = self.req(reqwest::Method::POST, &format!("/indexes/{INDEX}/documents")).json(&docs).send().await { tracing::warn!("search index: {e}"); }
    }

    pub async fn remove(&self, id: &str) {
        let _ = self.req(reqwest::Method::DELETE, &format!("/indexes/{INDEX}/documents/{id}")).send().await;
    }

    /// Board ids that match, best first. `None` means search is unavailable and the caller should use the database.
    pub async fn query(&self, q: &str, filter: Option<String>, limit: i64, offset: i64) -> Option<(Vec<String>, i64)> {
        let mut body = json!({"q": q, "limit": limit, "offset": offset, "attributesToRetrieve": ["id"]});
        if let Some(f) = filter { body["filter"] = json!(f); }
        let r = self.req(reqwest::Method::POST, &format!("/indexes/{INDEX}/search")).json(&body).send().await.ok()?;
        if !r.status().is_success() { return None; }
        let v: Value = r.json().await.ok()?;
        let ids = v["hits"].as_array()?.iter().filter_map(|h| h["id"].as_str().map(String::from)).collect();
        Some((ids, v["estimatedTotalHits"].as_i64().unwrap_or(0)))
    }
}
