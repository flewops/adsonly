//! Keycloak sign-in: the web and phone apps log in with Keycloak (OIDC, PKCE) and send the access token here.
//! Tokens are checked against the realm's published keys; no session is kept on this side.
use crate::{error::AppError, state::AppState};
use axum::{async_trait, extract::FromRequestParts, http::{header, request::Parts}};
use jsonwebtoken::{decode, decode_header, Algorithm, DecodingKey, Validation};
use serde::Deserialize;
use std::{collections::HashMap, sync::Arc, time::{Duration, Instant}};
use tokio::sync::RwLock;

#[derive(Debug, Deserialize)]
struct Jwk { kid: String, kty: String, n: Option<String>, e: Option<String> }
#[derive(Debug, Deserialize)]
struct Jwks { keys: Vec<Jwk> }

/// The realm's signing keys, fetched on demand and kept for a few minutes.
pub struct KeyCache {
    url: String,
    http: reqwest::Client,
    keys: RwLock<(HashMap<String, DecodingKey>, Option<Instant>)>,
}

impl KeyCache {
    pub fn new(url: String) -> Arc<Self> {
        Arc::new(KeyCache { url, http: reqwest::Client::builder().timeout(Duration::from_secs(5)).build().unwrap(), keys: RwLock::new((HashMap::new(), None)) })
    }

    async fn refresh(&self) -> Result<(), AppError> {
        let jwks: Jwks = self.http.get(&self.url).send().await.map_err(|e| AppError::Upstream(format!("sign-in service unreachable: {e}")))?.json().await.map_err(|e| AppError::Upstream(format!("bad key set: {e}")))?;
        let mut map = HashMap::new();
        for k in jwks.keys.into_iter().filter(|k| k.kty == "RSA") {
            if let (Some(n), Some(e)) = (k.n, k.e) {
                if let Ok(key) = DecodingKey::from_rsa_components(&n, &e) { map.insert(k.kid, key); }
            }
        }
        *self.keys.write().await = (map, Some(Instant::now()));
        Ok(())
    }

    async fn key(&self, kid: &str) -> Result<DecodingKey, AppError> {
        {
            let g = self.keys.read().await;
            if let (Some(k), Some(at)) = (g.0.get(kid), g.1) { if at.elapsed() < Duration::from_secs(600) { return Ok(k.clone()); } }
        }
        // Unknown key or stale cache: look again, but not more than once every 30 s when the key is simply wrong.
        let recently = { self.keys.read().await.1.map(|t| t.elapsed() < Duration::from_secs(30)).unwrap_or(false) };
        if !recently || !self.keys.read().await.0.contains_key(kid) { self.refresh().await?; }
        self.keys.read().await.0.get(kid).cloned().ok_or(AppError::Unauthorized)
    }
}

#[derive(Debug, Deserialize)]
struct RealmAccess { #[serde(default)] roles: Vec<String> }

#[derive(Debug, Deserialize)]
struct Claims {
    sub: String,
    #[serde(default)] azp: Option<String>,
    #[serde(default)] email: Option<String>,
    #[serde(default)] email_verified: bool,
    #[serde(default)] given_name: Option<String>,
    #[serde(default)] family_name: Option<String>,
    /// The mobile number on the account, and whether Keycloak's "Confirm your mobile number" step confirmed it by code.
    #[serde(default)] phone_number: Option<String>,
    #[serde(default)] phone_number_verified: bool,
    /// The adspace company an owner named in Keycloak's onboarding step.
    #[serde(default)] company_name: Option<String>,
    #[serde(default)] realm_access: Option<RealmAccess>,
}

/// The signed-in person, resolved to a local user row (created on first sight).
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub id: uuid::Uuid,
    pub email: String,
    /// The side they are acting as: advertiser, owner or admin.
    pub role: String,
    /// Every role the token grants.
    pub roles: Vec<String>,
    pub email_verified: bool,
    pub phone_verified: bool,
    /// Keycloak has given the account a side (advertiser, owner or admin).
    pub onboarded: bool,
}

impl AuthUser {
    pub fn has_role(&self, r: &str) -> bool { self.roles.iter().any(|x| x == r) }
    pub fn is_admin(&self) -> bool { self.has_role("admin") }
    /// Booking boards is the advertiser side; owners and admins do not book.
    pub fn require_advertiser(&self) -> Result<(), AppError> { if self.role == "advertiser" && self.onboarded { Ok(()) } else { Err(AppError::Forbidden("Only advertiser accounts can do this".into())) } }
    pub fn require_role(&self, roles: &[&str]) -> Result<(), AppError> {
        if roles.iter().any(|r| self.has_role(r)) { Ok(()) } else { Err(AppError::Forbidden("Insufficient permissions".into())) }
    }
    /// Money and listings need a verified email, and a verified phone where the deployment requires it.
    pub fn require_verified(&self, st: &AppState) -> Result<(), AppError> {
        if !self.onboarded { return Err(AppError::Forbidden("This account has no type yet. Sign out and sign in again to choose one".into())); }
        if !self.email_verified { return Err(AppError::Forbidden("Email verification required".into())); }
        if st.cfg.require_phone_verified && !self.phone_verified { return Err(AppError::Forbidden("Confirm your mobile number first: sign out and sign in again".into())); }
        Ok(())
    }
}

async fn authenticate(st: &AppState, token: &str) -> Result<AuthUser, AppError> {
    let header = decode_header(token).map_err(|_| AppError::Unauthorized)?;
    if header.alg != Algorithm::RS256 { return Err(AppError::Unauthorized); }
    let kid = header.kid.ok_or(AppError::Unauthorized)?;
    let key = st.keys.key(&kid).await?;
    let mut v = Validation::new(Algorithm::RS256);
    v.set_issuer(&[st.cfg.issuer()]);
    v.validate_aud = false; // Keycloak access tokens name the client in `azp`; checked below.
    v.leeway = 10;
    let claims = decode::<Claims>(token, &key, &v).map_err(|e| { tracing::debug!("token rejected: {e}"); AppError::Unauthorized })?.claims;
    match &claims.azp {
        Some(a) if st.cfg.keycloak_clients.iter().any(|c| c == a) => {}
        _ => return Err(AppError::Unauthorized),
    }
    let kc_id = uuid::Uuid::parse_str(&claims.sub).map_err(|_| AppError::Unauthorized)?;
    let email = claims.email.clone().unwrap_or_default();
    if email.is_empty() { return Err(AppError::Forbidden("Your account has no email address".into())); }
    // The side is a realm role Keycloak's onboarding step grants once and the person cannot edit: admin, owner or advertiser.
    let roles_in_token = claims.realm_access.map(|r| r.roles).unwrap_or_default();
    let side = ["admin", "owner", "advertiser"].into_iter().find(|s| roles_in_token.iter().any(|r| r == s));
    let company = claims.company_name.as_deref().map(str::trim).unwrap_or("");
    let row: (uuid::Uuid, String, bool, bool, bool, bool) = sqlx::query_as(
        r#"INSERT INTO users (keycloak_id, email, role, first_name, last_name, company_name, email_verified, is_verified, phone, onboarded, phone_verified)
           VALUES ($1, $2, $3, COALESCE($4, ''), COALESCE($5, ''), NULLIF($6, ''), $7, $7, NULLIF($8, ''), $9, $10)
           ON CONFLICT (keycloak_id) DO UPDATE SET
               email = EXCLUDED.email, email_verified = EXCLUDED.email_verified, is_verified = EXCLUDED.email_verified,
               first_name = COALESCE(NULLIF(EXCLUDED.first_name, ''), users.first_name),
               last_name = COALESCE(NULLIF(EXCLUDED.last_name, ''), users.last_name),
               company_name = COALESCE(EXCLUDED.company_name, users.company_name),
               phone = COALESCE(EXCLUDED.phone, users.phone),
               phone_verified = EXCLUDED.phone_verified,
               role = CASE WHEN $9 THEN EXCLUDED.role ELSE users.role END,
               onboarded = $9
           RETURNING id, role, email_verified, phone_verified, is_active, onboarded"#,
    )
    .bind(kc_id).bind(&email).bind(side.unwrap_or("advertiser")).bind(&claims.given_name).bind(&claims.family_name).bind(company)
    .bind(claims.email_verified).bind(claims.phone_number.as_deref().unwrap_or("").trim()).bind(side.is_some())
    .bind(claims.phone_number_verified && !claims.phone_number.as_deref().unwrap_or("").trim().is_empty())
    .fetch_one(&st.db).await?;
    if !row.4 { return Err(AppError::Forbidden("This account is switched off".into())); }
    let roles = if row.5 { vec![row.1.clone()] } else { vec![] };
    Ok(AuthUser { id: row.0, email, role: row.1, roles, email_verified: row.2, phone_verified: row.3, onboarded: row.5 })
}

fn bearer(parts: &Parts) -> Option<String> {
    let h = parts.headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    h.strip_prefix("Bearer ").map(|s| s.trim().to_string())
}

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, st: &AppState) -> Result<Self, AppError> {
        let token = bearer(parts).ok_or(AppError::Unauthorized)?;
        authenticate(st, &token).await
    }
}

/// For public pages that show more to someone signed in. A bad token is treated as no token.
pub struct MaybeAuth(pub Option<AuthUser>);

#[async_trait]
impl FromRequestParts<AppState> for MaybeAuth {
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, st: &AppState) -> Result<Self, AppError> {
        match bearer(parts) { Some(t) => Ok(MaybeAuth(authenticate(st, &t).await.ok())), None => Ok(MaybeAuth(None)) }
    }
}

/// An admin-only extractor.
pub struct Admin(pub AuthUser);

#[async_trait]
impl FromRequestParts<AppState> for Admin {
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, st: &AppState) -> Result<Self, AppError> {
        let u = AuthUser::from_request_parts(parts, st).await?;
        if !u.is_admin() { return Err(AppError::Forbidden("Admins only".into())); }
        Ok(Admin(u))
    }
}

// ---- Keycloak account links ----------------------------------------------------------------
/// Where a person manages their sign-in details. The account type (advertiser or owner) is a realm role Keycloak's onboarding step grants.
pub struct KeycloakAdmin { realm: String }

impl KeycloakAdmin {
    pub fn new(realm: &str) -> Self { KeycloakAdmin { realm: realm.into() } }
    pub fn account_url(&self, public_base: &str) -> String { format!("{}/realms/{}/account", public_base.trim_end_matches('/'), self.realm) }
}
