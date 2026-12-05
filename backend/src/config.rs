use std::env;

fn var(key: &str, default: &str) -> String {
    env::var(key).ok().filter(|v| !v.is_empty()).unwrap_or_else(|| default.to_string())
}

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub env: String,
    pub database_url: String,
    pub redis_url: String,
    pub frontend_urls: Vec<String>,
    /// Keycloak, as the backend reaches it (inside Docker: http://keycloak:8080).
    pub keycloak_url: String,
    /// Keycloak, as browsers and phones reach it. Tokens carry this as their issuer.
    pub keycloak_public_url: String,
    pub keycloak_realm: String,
    /// Clients allowed to call this API (the token's `azp`).
    pub keycloak_clients: Vec<String>,
    pub keycloak_service_secret: String,
    pub storage_endpoint: String,
    pub storage_region: String,
    pub storage_access_key: String,
    pub storage_secret_key: String,
    pub storage_bucket: String,
    pub meili_host: String,
    pub meili_key: String,
    pub stripe_secret_key: String,
    pub stripe_webhook_secret: String,
    /// Off by default: no payment is taken, whatever provider keys are set. Turn on when the payment stage is ready.
    pub payments_enabled: bool,
    pub razorpay_key_id: String,
    pub razorpay_key_secret: String,
    pub razorpay_webhook_secret: String,
    pub message_central_customer_id: String,
    pub message_central_auth_token: String,
    /// Where owner messages (WhatsApp, calls) are posted for a messaging service to deliver. Empty: they are logged only.
    pub notify_webhook_url: String,
    /// Signs the links owners use to answer a request without an account.
    pub link_secret: String,
    pub public_app_url: String,
    pub require_phone_verified: bool,
}

impl Config {
    pub fn load() -> Config {
        let env_name = var("ENV", "development");
        let prod = env_name == "production";
        Config {
            port: var("PORT", "8080").parse().unwrap_or(8080),
            env: env_name,
            database_url: var("DATABASE_URL", "postgres://adsonly:adsonly_secret@localhost:5432/adsonly"),
            redis_url: var("REDIS_URL", "redis://localhost:6379"),
            frontend_urls: var("FRONTEND_URLS", "http://localhost:5190,http://localhost:5173,http://localhost:3000").split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect(),
            keycloak_url: var("KEYCLOAK_URL", "http://localhost:8180"),
            keycloak_public_url: var("KEYCLOAK_PUBLIC_URL", &var("KEYCLOAK_URL", "http://localhost:8180")),
            keycloak_realm: var("KEYCLOAK_REALM", "adsonly"),
            keycloak_clients: var("KEYCLOAK_CLIENTS", "adsonly-web,adsonly-mobile").split(',').map(|s| s.trim().to_string()).collect(),
            keycloak_service_secret: var("KEYCLOAK_SERVICE_SECRET", ""),
            storage_endpoint: var("RUSTFS_ENDPOINT", "http://localhost:9000"),
            storage_region: var("RUSTFS_REGION", "us-east-1"),
            storage_access_key: var("RUSTFS_ACCESS_KEY", "adsonly_rustfs"),
            storage_secret_key: var("RUSTFS_SECRET_KEY", "adsonly_rustfs_secret"),
            storage_bucket: var("RUSTFS_BUCKET", "adsonly-media"),
            meili_host: var("MEILI_HOST", "http://localhost:7700"),
            meili_key: var("MEILI_MASTER_KEY", "adsonly_meili_master_key"),
            stripe_secret_key: var("STRIPE_SECRET_KEY", ""),
            stripe_webhook_secret: var("STRIPE_WEBHOOK_SECRET", ""),
            payments_enabled: var("PAYMENTS_ENABLED", "false") == "true",
            razorpay_key_id: var("RAZORPAY_KEY_ID", ""),
            razorpay_key_secret: var("RAZORPAY_KEY_SECRET", ""),
            razorpay_webhook_secret: var("RAZORPAY_WEBHOOK_SECRET", ""),
            message_central_customer_id: var("MESSAGE_CENTRAL_CUSTOMER_ID", ""),
            message_central_auth_token: var("MESSAGE_CENTRAL_AUTH_TOKEN", ""),
            notify_webhook_url: var("NOTIFY_WEBHOOK_URL", ""),
            link_secret: var("LINK_SECRET", "dev-only-change-me"),
            public_app_url: var("PUBLIC_APP_URL", "http://localhost:5190"),
            require_phone_verified: var("REQUIRE_PHONE_VERIFIED", if prod { "true" } else { "false" }) == "true",
        }
    }

    pub fn is_production(&self) -> bool { self.env == "production" }
    pub fn issuer(&self) -> String { format!("{}/realms/{}", self.keycloak_public_url.trim_end_matches('/'), self.keycloak_realm) }
    pub fn jwks_url(&self) -> String { format!("{}/realms/{}/protocol/openid-connect/certs", self.keycloak_url.trim_end_matches('/'), self.keycloak_realm) }
}
