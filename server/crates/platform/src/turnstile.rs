//! Cloudflare Turnstile: human check for sign-in and sign-up. Off until both keys are set.

use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use serde_json::Value;
use std::time::Duration;

use crate::App;
use crate::error::ApiError;

/// Proof that the visitor passed the check (or that it is switched off).
pub struct Human;

impl FromRequestParts<App> for Human {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, ApiError> {
        let settings = &app.settings;
        if !settings.turnstile_enabled() {
            return Ok(Self);
        }
        let token = parts
            .headers
            .get("x-turnstile-token")
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default();
        if token.is_empty() || token.len() > 2048 {
            return Err(ApiError::coded(
                400,
                "TURNSTILE_REQUIRED",
                "Hãy hoàn tất bước xác minh bạn không phải robot.",
            ));
        }
        let verified = async {
            let form = [("secret", settings.turnstile_secret_key.as_str()), ("response", token)];
            let request = app
                .http
                .post(&settings.turnstile_verify_url)
                .form(&form)
                .timeout(Duration::from_secs(8));
            request.send().await?.error_for_status()?.json::<Value>().await
        };
        match verified.await {
            Ok(body) if body["success"] == true => Ok(Self),
            Ok(_) => Err(ApiError::coded(
                400,
                "TURNSTILE_FAILED",
                "Xác minh không thành công hoặc đã hết hạn. Vui lòng thử lại.",
            )),
            Err(_) => Err(ApiError::coded(
                503,
                "TURNSTILE_UNAVAILABLE",
                "Chưa xác minh được với Cloudflare. Vui lòng thử lại sau.",
            )),
        }
    }
}
