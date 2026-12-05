use crate::{auth::{KeyCache, KeycloakAdmin}, config::Config, services::{notify::Notifier, payments::Payments, search::Search, storage::Storage}};
use std::sync::Arc;

#[derive(Clone)]
pub struct AppState {
    pub cfg: Arc<Config>,
    pub db: sqlx::PgPool,
    pub redis: Option<redis::aio::ConnectionManager>,
    pub keys: Arc<KeyCache>,
    pub keycloak: Arc<KeycloakAdmin>,
    pub storage: Arc<Storage>,
    pub search: Arc<Search>,
    pub payments: Arc<dyn Payments>,
    pub notifier: Arc<dyn Notifier>,
}
