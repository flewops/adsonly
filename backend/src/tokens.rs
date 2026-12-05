//! Signed links, so a board owner can answer a request with one tap and no account.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, Mac};
use sha2::Sha256;

fn mac(secret: &str, payload: &str) -> String {
    let mut m = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("hmac accepts any key length");
    m.update(payload.as_bytes());
    hex::encode(m.finalize().into_bytes())
}

pub fn sign_reply(secret: &str, placement_id: &str, expires_at_secs: i64) -> String {
    let payload = format!("{placement_id}.{expires_at_secs}");
    format!("{}.{}", URL_SAFE_NO_PAD.encode(&payload), mac(secret, &payload))
}

/// The placement id the link is for, if the signature holds and it has not expired.
pub fn verify_reply(secret: &str, token: &str, now_secs: i64) -> Option<String> {
    let (p, sig) = token.split_once('.')?;
    let payload = String::from_utf8(URL_SAFE_NO_PAD.decode(p).ok()?).ok()?;
    let expected = mac(secret, &payload);
    let ok = expected.len() == sig.len() && expected.bytes().zip(sig.bytes()).fold(0u8, |a, (x, y)| a | (x ^ y)) == 0;
    if !ok { return None; }
    let (pid, exp) = payload.rsplit_once('.')?;
    if exp.parse::<i64>().ok()? < now_secs { return None; }
    Some(pid.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn links_verify_and_expire() {
        let t = sign_reply("s3cret", "PL-abc", 2_000);
        assert_eq!(verify_reply("s3cret", &t, 1_000).as_deref(), Some("PL-abc"));
        assert_eq!(verify_reply("s3cret", &t, 2_001), None, "expired");
        assert_eq!(verify_reply("other", &t, 1_000), None, "wrong secret");
        let mut bad = t.clone();
        bad.push('0');
        assert_eq!(verify_reply("s3cret", &bad, 1_000), None, "tampered");
        assert_eq!(verify_reply("s3cret", "garbage", 1_000), None);
    }
}
