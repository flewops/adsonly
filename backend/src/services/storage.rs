//! Object storage on RustFS (S3-compatible, path-style). Photos, artwork and proof images live here; the database keeps only keys.
use crate::{config::Config, error::AppError};
use rusty_s3::{actions::{CreateBucket, DeleteObject, GetObject, PutObject}, Bucket, Credentials, S3Action, UrlStyle};
use std::time::Duration;

pub struct Storage { bucket: Option<Bucket>, creds: Credentials, http: reqwest::Client }

pub struct Object { pub bytes: Vec<u8>, pub content_type: String }

impl Storage {
    pub fn new(cfg: &Config) -> Storage {
        let bucket = cfg.storage_endpoint.parse().ok().and_then(|u| Bucket::new(u, UrlStyle::Path, cfg.storage_bucket.clone(), cfg.storage_region.clone()).ok());
        Storage {
            bucket,
            creds: Credentials::new(cfg.storage_access_key.clone(), cfg.storage_secret_key.clone()),
            http: reqwest::Client::builder().timeout(Duration::from_secs(60)).build().unwrap(),
        }
    }

    fn bucket(&self) -> Result<&Bucket, AppError> { self.bucket.as_ref().ok_or_else(|| AppError::Upstream("Storage is not configured".into())) }

    /// Creates the bucket if it is missing. Never fatal: the API still serves everything that does not need files.
    pub async fn ensure_bucket(&self) {
        let Ok(b) = self.bucket() else { return };
        let url = CreateBucket::new(b, &self.creds).sign(Duration::from_secs(60));
        match self.http.put(url).send().await {
            Ok(r) if r.status().is_success() => tracing::info!("storage: bucket created"),
            Ok(r) if r.status().as_u16() == 409 => {}
            Ok(r) => tracing::warn!("storage: bucket check returned {}", r.status()),
            Err(e) => tracing::warn!("storage unavailable: {e}"),
        }
    }

    pub async fn put(&self, key: &str, bytes: Vec<u8>, content_type: &str) -> Result<(), AppError> {
        let b = self.bucket()?;
        let mut action = PutObject::new(b, Some(&self.creds), key);
        action.headers_mut().insert("content-type", content_type);
        let url = action.sign(Duration::from_secs(120));
        let r = self.http.put(url).header("content-type", content_type).body(bytes).send().await.map_err(|e| AppError::Upstream(format!("storage: {e}")))?;
        if !r.status().is_success() { return Err(AppError::Upstream(format!("storage refused the file ({})", r.status()))); }
        Ok(())
    }

    pub async fn get(&self, key: &str) -> Result<Object, AppError> {
        let b = self.bucket()?;
        let url = GetObject::new(b, Some(&self.creds), key).sign(Duration::from_secs(60));
        let r = self.http.get(url).send().await.map_err(|e| AppError::Upstream(format!("storage: {e}")))?;
        if r.status().as_u16() == 404 { return Err(AppError::NotFound("File not found".into())); }
        if !r.status().is_success() { return Err(AppError::Upstream(format!("storage error ({})", r.status()))); }
        let content_type = r.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("application/octet-stream").to_string();
        Ok(Object { bytes: r.bytes().await.map_err(|e| AppError::Upstream(e.to_string()))?.to_vec(), content_type })
    }

    pub async fn delete(&self, key: &str) -> Result<(), AppError> {
        let b = self.bucket()?;
        let url = DeleteObject::new(b, Some(&self.creds), key).sign(Duration::from_secs(60));
        self.http.delete(url).send().await.map_err(|e| AppError::Upstream(format!("storage: {e}")))?;
        Ok(())
    }

    /// A short-lived address a phone can upload to directly. The content type is part of the signature.
    pub fn presign_put(&self, key: &str, content_type: &str, secs: u64) -> Result<String, AppError> {
        let b = self.bucket()?;
        let mut action = PutObject::new(b, Some(&self.creds), key);
        action.headers_mut().insert("content-type", content_type);
        Ok(action.sign(Duration::from_secs(secs)).to_string())
    }
}

/// What a file may be called and how big it may be; used by every upload route.
pub const MAX_IMAGE_BYTES: usize = 15 * 1024 * 1024;
pub fn image_extension(content_type: &str) -> Option<&'static str> {
    match content_type { "image/jpeg" => Some("jpg"), "image/png" => Some("png"), "image/webp" => Some("webp"), _ => None }
}
/// Checks the first bytes, so a file cannot claim to be a photo and be something else.
pub fn sniff_image(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) { Some("image/jpeg") }
    else if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { Some("image/png") }
    else if bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" { Some("image/webp") }
    else { None }
}
