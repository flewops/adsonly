//! Card holds. The product promise is "authorised, not charged, until every owner has said yes", which is a
//! manual-capture authorisation: a Stripe PaymentIntent, or a Razorpay order whose payment is captured later (Razorpay
//! serves rupee cards, UPI and netbanking in India). With no key the provider is simulated and says so everywhere.
use crate::error::AppError;
use async_trait::async_trait;
use hmac::{Hmac, Mac};
use serde::Deserialize;
use sha2::Sha256;

/// `checkout` is what the app needs to take the payer's details (Razorpay: key id and order id).
pub struct Hold { pub provider_ref: String, pub client_secret: Option<String>, pub checkout: Option<serde_json::Value> }

#[async_trait]
pub trait Payments: Send + Sync {
    /// False when payments are simulated: screens must then say "Payment is not live yet".
    fn live(&self) -> bool;
    fn name(&self) -> &'static str;
    /// The campaign an order was made for, read back from the provider so a webhook is never trusted for it.
    async fn order_campaign(&self, _order_id: &str) -> Result<Option<(String, i64)>, AppError> { Ok(None) }
    async fn create_hold(&self, campaign_id: &str, amount: i64, email: &str) -> Result<Hold, AppError>;
    async fn capture(&self, provider_ref: &str, amount: i64) -> Result<(), AppError>;
    async fn release(&self, provider_ref: &str) -> Result<(), AppError>;
    async fn refund(&self, provider_ref: &str, amount: i64) -> Result<(), AppError>;
}

pub struct Simulated;

#[async_trait]
impl Payments for Simulated {
    fn live(&self) -> bool { false }
    fn name(&self) -> &'static str { "simulated" }
    async fn create_hold(&self, campaign_id: &str, _amount: i64, _email: &str) -> Result<Hold, AppError> {
        Ok(Hold { provider_ref: format!("sim_{campaign_id}"), client_secret: None, checkout: None })
    }
    async fn capture(&self, _: &str, _: i64) -> Result<(), AppError> { Ok(()) }
    async fn release(&self, _: &str) -> Result<(), AppError> { Ok(()) }
    async fn refund(&self, _: &str, _: i64) -> Result<(), AppError> { Ok(()) }
}

pub struct Stripe { key: String, http: reqwest::Client }

impl Stripe {
    pub fn new(key: &str) -> Stripe { Stripe { key: key.into(), http: reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build().unwrap() } }

    async fn post(&self, path: &str, form: &[(&str, String)]) -> Result<serde_json::Value, AppError> {
        let r = self.http.post(format!("https://api.stripe.com/v1{path}")).bearer_auth(&self.key).form(form).send().await.map_err(|e| AppError::Upstream(format!("payments: {e}")))?;
        let ok = r.status().is_success();
        let v: serde_json::Value = r.json().await.map_err(|e| AppError::Upstream(format!("payments: {e}")))?;
        if !ok { return Err(AppError::Upstream(format!("payments: {}", v["error"]["message"].as_str().unwrap_or("request failed")))); }
        Ok(v)
    }
}

#[async_trait]
impl Payments for Stripe {
    fn live(&self) -> bool { true }
    fn name(&self) -> &'static str { "stripe" }

    async fn create_hold(&self, campaign_id: &str, amount: i64, email: &str) -> Result<Hold, AppError> {
        let v = self.post("/payment_intents", &[
            ("amount", amount.to_string()), ("currency", "inr".into()), ("capture_method", "manual".into()),
            ("automatic_payment_methods[enabled]", "true".into()), ("receipt_email", email.into()),
            ("metadata[campaign_id]", campaign_id.into()),
        ]).await?;
        Ok(Hold { provider_ref: v["id"].as_str().unwrap_or_default().into(), client_secret: v["client_secret"].as_str().map(String::from), checkout: None })
    }
    async fn capture(&self, r: &str, amount: i64) -> Result<(), AppError> { self.post(&format!("/payment_intents/{r}/capture"), &[("amount_to_capture", amount.to_string())]).await.map(|_| ()) }
    async fn release(&self, r: &str) -> Result<(), AppError> { self.post(&format!("/payment_intents/{r}/cancel"), &[]).await.map(|_| ()) }
    async fn refund(&self, r: &str, amount: i64) -> Result<(), AppError> { self.post("/refunds", &[("payment_intent", r.to_string()), ("amount", amount.to_string())]).await.map(|_| ()) }
}

/// Razorpay. An order is made for the amount; the payer authorises it in Razorpay's checkout (card, UPI or netbanking),
/// and the payment is captured only when every owner has confirmed. Uncaptured payments are refunded by Razorpay after
/// its own window (5 days unless the account is set otherwise), so a long wait for an owner can end in a release.
pub struct Razorpay { key_id: String, secret: String, http: reqwest::Client }

impl Razorpay {
    pub fn new(key_id: &str, secret: &str) -> Razorpay { Razorpay { key_id: key_id.into(), secret: secret.into(), http: reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build().unwrap() } }

    async fn call(&self, method: reqwest::Method, path: &str, body: Option<serde_json::Value>) -> Result<serde_json::Value, AppError> {
        let mut r = self.http.request(method, format!("https://api.razorpay.com/v1{path}")).basic_auth(&self.key_id, Some(&self.secret));
        if let Some(b) = body { r = r.json(&b); }
        let r = r.send().await.map_err(|e| AppError::Upstream(format!("payments: {e}")))?;
        let ok = r.status().is_success();
        let v: serde_json::Value = r.json().await.map_err(|e| AppError::Upstream(format!("payments: {e}")))?;
        if !ok { return Err(AppError::Upstream(format!("payments: {}", v["error"]["description"].as_str().unwrap_or("request failed")))); }
        Ok(v)
    }
}

#[async_trait]
impl Payments for Razorpay {
    fn live(&self) -> bool { true }
    fn name(&self) -> &'static str { "razorpay" }

    async fn create_hold(&self, campaign_id: &str, amount: i64, email: &str) -> Result<Hold, AppError> {
        let v = self.call(reqwest::Method::POST, "/orders", Some(serde_json::json!({
            "amount": amount, "currency": "INR", "payment_capture": false,
            "receipt": campaign_id.chars().take(40).collect::<String>(),
            "notes": { "campaign_id": campaign_id, "email": email },
        }))).await?;
        let id: String = v["id"].as_str().unwrap_or_default().into();
        Ok(Hold { provider_ref: id.clone(), client_secret: None, checkout: Some(serde_json::json!({ "keyId": self.key_id, "orderId": id, "amount": amount, "currency": "INR", "email": email })) })
    }
    async fn order_campaign(&self, order_id: &str) -> Result<Option<(String, i64)>, AppError> {
        let v = self.call(reqwest::Method::GET, &format!("/orders/{order_id}"), None).await?;
        Ok(v["notes"]["campaign_id"].as_str().map(|c| (c.to_string(), v["amount"].as_i64().unwrap_or(0))))
    }
    async fn capture(&self, r: &str, amount: i64) -> Result<(), AppError> {
        self.call(reqwest::Method::POST, &format!("/payments/{r}/capture"), Some(serde_json::json!({ "amount": amount, "currency": "INR" }))).await.map(|_| ())
    }
    async fn release(&self, r: &str) -> Result<(), AppError> {
        // An authorised payment that is not captured goes back to the payer; ask for it now rather than wait for the window.
        self.call(reqwest::Method::POST, &format!("/payments/{r}/refund"), Some(serde_json::json!({}))).await.map(|_| ())
    }
    async fn refund(&self, r: &str, amount: i64) -> Result<(), AppError> {
        self.call(reqwest::Method::POST, &format!("/payments/{r}/refund"), Some(serde_json::json!({ "amount": amount }))).await.map(|_| ())
    }
}

/// Checks a Razorpay webhook: the signature is the hex HMAC-SHA256 of the raw body.
pub fn verify_razorpay_signature(payload: &[u8], header: &str, secret: &str) -> bool {
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(secret.as_bytes()) else { return false };
    mac.update(payload);
    constant_eq(header.as_bytes(), hex::encode(mac.finalize().into_bytes()).as_bytes())
}

/// Checks a Stripe webhook's signature (`t=…,v1=…`) and that it is recent.
pub fn verify_stripe_signature(payload: &[u8], header: &str, secret: &str, now_secs: i64) -> bool {
    let mut t = None;
    let mut sigs = vec![];
    for part in header.split(',') {
        match part.split_once('=') { Some(("t", v)) => t = v.parse::<i64>().ok(), Some(("v1", v)) => sigs.push(v.to_string()), _ => {} }
    }
    let Some(t) = t else { return false };
    if (now_secs - t).abs() > 300 { return false; }
    let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(secret.as_bytes()) else { return false };
    mac.update(format!("{t}.").as_bytes());
    mac.update(payload);
    let expected = hex::encode(mac.finalize().into_bytes());
    sigs.iter().any(|s| constant_eq(s.as_bytes(), expected.as_bytes()))
}

fn constant_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

#[derive(Deserialize)]
pub struct StripeEvent { #[serde(rename = "type")] pub kind: String, pub data: StripeData }
#[derive(Deserialize)]
pub struct StripeData { pub object: serde_json::Value }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn razorpay_signature() {
        let mut mac = Hmac::<Sha256>::new_from_slice(b"rzp_secret").unwrap();
        mac.update(b"{\"event\":\"payment.authorized\"}");
        let sig = hex::encode(mac.finalize().into_bytes());
        assert!(verify_razorpay_signature(b"{\"event\":\"payment.authorized\"}", &sig, "rzp_secret"));
        assert!(!verify_razorpay_signature(b"{}", &sig, "rzp_secret"), "tampered");
        assert!(!verify_razorpay_signature(b"{\"event\":\"payment.authorized\"}", &sig, "other"), "wrong secret");
    }

    #[test]
    fn webhook_signature() {
        let secret = "whsec_test";
        let payload = br#"{"a":1}"#;
        let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(b"1700000000.");
        mac.update(payload);
        let sig = hex::encode(mac.finalize().into_bytes());
        let header = format!("t=1700000000,v1={sig}");
        assert!(verify_stripe_signature(payload, &header, secret, 1_700_000_100));
        assert!(!verify_stripe_signature(payload, &header, secret, 1_700_001_000), "old");
        assert!(!verify_stripe_signature(b"{}", &header, secret, 1_700_000_100), "tampered");
        assert!(!verify_stripe_signature(payload, &header, "other", 1_700_000_100), "wrong secret");
    }
}
