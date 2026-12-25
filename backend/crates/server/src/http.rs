//! Rules for every request: body size, security headers and which websites may call the API.

use axum::Json;
use axum::body::{Body, to_bytes};
use axum::extract::{Request, State};
use axum::http::header::{
    CACHE_CONTROL, CONTENT_LENGTH, CONTENT_SECURITY_POLICY, REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS, X_FRAME_OPTIONS,
};
use axum::http::{HeaderValue, Method, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use quiz_platform::config::Settings;
use quiz_platform::{App, error::ApiError};
use serde_json::json;
use std::any::Any;
use tower_http::cors::{AllowHeaders, AllowMethods, AllowOrigin, CorsLayer};

const KIB: usize = 1024;
const MIB: usize = 1024 * KIB;

fn size_limit(path: &str) -> usize {
    match path {
        "/api/v1/ai/chat" => 140 * MIB,
        "/api/v1/exam-events/extract" => 3 * MIB,
        p if p.starts_with("/api/v1/auth/") => 16 * KIB,
        p if p.starts_with("/api/v1/ai/") => 32 * KIB,
        p if p.starts_with("/api/v1/media/") => 9 * MIB,
        p if p.starts_with("/api/v1/backups/") => 52 * MIB,
        _ => MIB,
    }
}

/// Refuses oversized bodies before any JSON or form reader sees them.
pub async fn limit_body(request: Request, next: Next) -> Response {
    if !matches!(*request.method(), Method::POST | Method::PUT | Method::PATCH) {
        return next.run(request).await;
    }
    let limit = size_limit(request.uri().path());
    let too_large = || ApiError::new(413, "Request body too large").into_response();
    if let Some(length) = request.headers().get(CONTENT_LENGTH) {
        match length.to_str().ok().and_then(|l| l.parse::<usize>().ok()) {
            None => return ApiError::new(400, "Invalid Content-Length").into_response(),
            Some(length) if length > limit => return too_large(),
            Some(_) => {}
        }
    }
    let (parts, body) = request.into_parts();
    match to_bytes(body, limit).await {
        Ok(bytes) => next.run(Request::from_parts(parts, Body::from(bytes))).await,
        Err(_) => too_large(),
    }
}

pub async fn security_headers(State(app): State<App>, request: Request, next: Next) -> Response {
    let path = request.uri().path();
    let (is_api, is_media) = (path.starts_with("/api/v1"), path.starts_with("/media/"));
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(
        REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    if is_media {
        // Lesson pages show slides in a frame; only our own websites may do that.
        let sites = app
            .settings
            .cors_origins
            .iter()
            .filter(|o| o.starts_with("https://") || o.starts_with("http://"));
        let policy = sites.fold("frame-ancestors 'self'".to_owned(), |policy, site| {
            format!("{policy} {site}")
        });
        if let Ok(policy) = HeaderValue::from_str(&policy) {
            headers.insert(CONTENT_SECURITY_POLICY, policy);
        }
    } else {
        headers.insert(X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    }
    if is_api {
        headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    response
}

pub fn cors(settings: &Settings) -> CorsLayer {
    let origins = settings
        .cors_origins
        .iter()
        .filter_map(|origin| HeaderValue::from_str(origin).ok());
    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_credentials(true)
        .allow_methods(AllowMethods::mirror_request())
        .allow_headers(AllowHeaders::mirror_request())
}

pub async fn not_found() -> Response {
    (StatusCode::NOT_FOUND, Json(json!({"detail": "Not Found"}))).into_response()
}

pub async fn method_not_allowed() -> Response {
    (
        StatusCode::METHOD_NOT_ALLOWED,
        Json(json!({"detail": "Method Not Allowed"})),
    )
        .into_response()
}

/// A bug in one request must not end the connection without an answer.
pub fn crashed(_: Box<dyn Any + Send>) -> Response {
    ApiError::internal("a request handler panicked").into_response()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_area_has_its_own_limit() {
        assert_eq!(size_limit("/api/v1/auth/login"), 16 * KIB);
        assert_eq!(size_limit("/api/v1/ai/chat"), 140 * MIB);
        assert_eq!(size_limit("/api/v1/ai/explain"), 32 * KIB);
        assert_eq!(size_limit("/api/v1/exam-events/extract"), 3 * MIB);
        assert_eq!(size_limit("/api/v1/exam-events"), MIB);
        assert_eq!(size_limit("/api/v1/backups/restore"), 52 * MIB);
    }
}
