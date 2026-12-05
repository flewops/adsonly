use crate::domain::engine::DomainError;
use axum::{http::StatusCode, response::{IntoResponse, Response}, Json};
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    Domain(#[from] DomainError),
    #[error("{0}")]
    BadRequest(String),
    #[error("Authorization required")]
    Unauthorized,
    #[error("{0}")]
    Forbidden(String),
    #[error("{0}")]
    NotFound(String),
    #[error("{0}")]
    Conflict(String),
    #[error("{0}")]
    Upstream(String),
    #[error("database error")]
    Db(#[from] sqlx::Error),
    #[error("internal error")]
    Internal(#[from] anyhow::Error),
}

pub type Res<T> = Result<T, AppError>;

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code) = match &self {
            AppError::Domain(d) => (
                match d.code {
                    "NOT_FOUND" => StatusCode::NOT_FOUND,
                    "BAD_STATE" | "TOO_LATE" | "LOCKED" | "UNAVAILABLE" | "RESERVATION_EXPIRED" | "WINDOW_CLOSED" | "ENQUIRY_ONLY" | "NOT_BOOKABLE" => StatusCode::CONFLICT,
                    _ => StatusCode::UNPROCESSABLE_ENTITY,
                },
                d.code,
            ),
            AppError::BadRequest(_) => (StatusCode::BAD_REQUEST, "BAD_REQUEST"),
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "UNAUTHORIZED"),
            AppError::Forbidden(_) => (StatusCode::FORBIDDEN, "FORBIDDEN"),
            AppError::NotFound(_) => (StatusCode::NOT_FOUND, "NOT_FOUND"),
            AppError::Conflict(_) => (StatusCode::CONFLICT, "CONFLICT"),
            AppError::Upstream(_) => (StatusCode::BAD_GATEWAY, "UPSTREAM"),
            AppError::Db(_) | AppError::Internal(_) => (StatusCode::INTERNAL_SERVER_ERROR, "INTERNAL"),
        };
        let message = match &self {
            // Never hand a client the text of a database or internal failure.
            AppError::Db(e) => { tracing::error!("database error: {e}"); "Something went wrong. Try again.".to_string() }
            AppError::Internal(e) => { tracing::error!("internal error: {e:#}"); "Something went wrong. Try again.".to_string() }
            other => other.to_string(),
        };
        (status, Json(json!({ "error": message, "code": code }))).into_response()
    }
}
