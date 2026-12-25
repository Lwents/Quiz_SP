//! Password hashes, sign-in tokens and one-way fingerprints.

use hmac::{Hmac, Mac};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::{ApiError, ApiResult};

pub const MAX_PASSWORD_BYTES: usize = 72; // bcrypt ignores everything after this

/// Runs bcrypt off the async threads: one hash takes about a quarter of a second.
pub async fn hash_password(password: String) -> ApiResult<String> {
    tokio::task::spawn_blocking(move || bcrypt::hash(password, 12))
        .await
        .map_err(ApiError::internal)?
        .map_err(ApiError::internal)
}

pub async fn verify_password(password: &str, hash: &str) -> bool {
    let (password, hash) = (password.to_owned(), hash.to_owned());
    tokio::task::spawn_blocking(move || bcrypt::verify(password, &hash).unwrap_or(false))
        .await
        .unwrap_or(false)
}

fn mac(secret_key: &str, message: &[u8]) -> Hmac<Sha256> {
    #[allow(clippy::expect_used)]
    let mut mac =
        <Hmac<Sha256> as Mac>::new_from_slice(secret_key.as_bytes()).expect("HMAC accepts keys of any length");
    mac.update(message);
    mac
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Hex HMAC-SHA256 under the server secret.
pub fn sign(secret_key: &str, message: &str) -> String {
    hex(&mac(secret_key, message.as_bytes()).finalize().into_bytes())
}

pub fn sign_raw(secret_key: &str, message: &str) -> [u8; 32] {
    mac(secret_key, message.as_bytes()).finalize().into_bytes().into()
}

/// Constant-time comparison of two hex signatures.
pub fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |diff, (x, y)| diff | (x ^ y)) == 0
}

/// Changes whenever the password changes, which cancels tokens and course unlocks made before.
pub fn password_fingerprint(secret_key: &str, password_hash: &str) -> String {
    sign(secret_key, password_hash)
}

pub fn sha256_hex(value: &[u8]) -> String {
    hex(&Sha256::digest(value))
}

/// 256 random bits, URL-safe.
pub fn random_token() -> String {
    use base64::Engine;
    let bytes: [u8; 32] = rand::rng().random();
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub exp: i64,
    pub sub: String,
    #[serde(rename = "type")]
    pub kind: String,
    /// Tokens issued before sessions were tracked have no `sid`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pwd: Option<String>,
}

pub struct TokenOwner<'a> {
    pub user_id: Uuid,
    pub password_hash: &'a str,
    pub session_id: Uuid,
}

pub fn create_token(secret_key: &str, kind: &str, owner: &TokenOwner<'_>, seconds: i64) -> ApiResult<String> {
    let claims = Claims {
        exp: chrono::Utc::now().timestamp() + seconds,
        sub: owner.user_id.to_string(),
        kind: kind.to_owned(),
        sid: Some(owner.session_id.to_string()),
        pwd: Some(password_fingerprint(secret_key, owner.password_hash)),
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret_key.as_bytes()),
    )
    .map_err(ApiError::internal)
}

pub fn decode_token(secret_key: &str, token: &str) -> Option<Claims> {
    let mut rules = Validation::new(Algorithm::HS256);
    rules.leeway = 0;
    rules.validate_aud = false;
    rules.set_required_spec_claims(&["exp", "sub"]);
    decode::<Claims>(token, &DecodingKey::from_secret(secret_key.as_bytes()), &rules)
        .ok()
        .map(|data| data.claims)
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "test-only-secret-key-0123456789abcdef";

    #[test]
    fn tokens_round_trip_and_expire() {
        let owner = TokenOwner {
            user_id: Uuid::from_u128(1),
            password_hash: "h",
            session_id: Uuid::from_u128(2),
        };
        let token = create_token(KEY, "access", &owner, 60).expect("token");
        let claims = decode_token(KEY, &token).expect("valid");
        assert_eq!(
            (claims.kind.as_str(), claims.pwd),
            ("access", Some(password_fingerprint(KEY, "h")))
        );
        assert!(decode_token("another-secret-key-0123456789abcdef!", &token).is_none());
        let old = create_token(KEY, "access", &owner, -5).expect("token");
        assert!(decode_token(KEY, &old).is_none());
    }

    #[tokio::test]
    async fn passwords() {
        let hash = hash_password("mật khẩu".into()).await.expect("hash");
        assert!(hash.starts_with("$2b$12$"));
        assert!(verify_password("mật khẩu", &hash).await);
        assert!(!verify_password("mat khau", &hash).await);
        assert!(!verify_password("x", "not a hash").await);
    }
}
