//! Messages to board owners, who are often not app users: a WhatsApp first, a reminder, then a call.
//! Delivery is handed to a messaging service through a webhook; without one the message is only logged.
use async_trait::async_trait;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct OwnerMessage {
    /// REQUEST, REMINDER, CALL or HUMAN_TASK.
    pub kind: &'static str,
    pub phone: Option<String>,
    pub name: String,
    pub board_name: String,
    pub text: String,
    /// A signed link where the owner can answer with one tap, no account needed.
    pub reply_url: String,
}

#[async_trait]
pub trait Notifier: Send + Sync {
    async fn send(&self, msg: &OwnerMessage) -> Result<(), String>;
}

/// With no messaging service the message is only logged. The reply link answers a booking, so outside
/// development it is left out of the log.
pub struct LogNotifier { pub show_links: bool }
#[async_trait]
impl Notifier for LogNotifier {
    async fn send(&self, m: &OwnerMessage) -> Result<(), String> {
        let link = if self.show_links { m.reply_url.as_str() } else { "(link hidden)" };
        tracing::info!(kind = m.kind, to = m.phone.as_deref().unwrap_or("(no phone)"), "owner message (not delivered, no messaging service): {} {}", m.text, link);
        Ok(())
    }
}

pub struct WebhookNotifier { url: String, http: reqwest::Client }
impl WebhookNotifier {
    pub fn new(url: &str) -> Self { WebhookNotifier { url: url.into(), http: reqwest::Client::builder().timeout(std::time::Duration::from_secs(10)).build().unwrap() } }
}
#[async_trait]
impl Notifier for WebhookNotifier {
    async fn send(&self, m: &OwnerMessage) -> Result<(), String> {
        let r = self.http.post(&self.url).json(m).send().await.map_err(|e| e.to_string())?;
        if r.status().is_success() { Ok(()) } else { Err(format!("messaging service returned {}", r.status())) }
    }
}
