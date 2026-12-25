//! One error type for every handler. The body is always `{"detail": ...}` with either a
//! sentence or `{"error": {"code", "message"}}`, the two forms the web app understands.

use axum::Json;
use axum::http::{HeaderName, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde_json::{Value, json};

#[derive(Debug)]
pub struct ApiError {
    pub status: StatusCode,
    pub detail: Value,
    headers: Vec<(HeaderName, HeaderValue)>,
    internal: bool,
}

pub type ApiResult<T> = Result<T, ApiError>;

impl ApiError {
    pub fn with_detail(status: u16, detail: Value) -> Self {
        let status = StatusCode::from_u16(status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        Self {
            status,
            detail,
            headers: Vec::new(),
            internal: false,
        }
    }

    /// `{"detail": "message"}`
    pub fn new(status: u16, message: impl Into<String>) -> Self {
        Self::with_detail(status, Value::String(message.into()))
    }

    /// `{"detail": {"error": {"code": ..., "message": ...}}}`
    pub fn coded(status: u16, code: &str, message: impl Into<String>) -> Self {
        Self::with_detail(status, json!({"error": {"code": code, "message": message.into()}}))
    }

    pub fn header(mut self, name: HeaderName, value: impl ToString) -> Self {
        if let Ok(value) = HeaderValue::from_str(&value.to_string()) {
            self.headers.push((name, value));
        }
        self
    }

    /// Something went wrong on our side: the cause is logged, never sent.
    pub fn internal(cause: impl std::fmt::Display) -> Self {
        tracing::error!("Unhandled application error: {cause:#}");
        let mut error = Self::with_detail(500, Value::Null);
        error.internal = true;
        error
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = if self.internal {
            json!({"error": {"code": "INTERNAL_SERVER_ERROR", "message": "Internal server error"}})
        } else {
            json!({"detail": self.detail})
        };
        let mut response = (self.status, Json(body)).into_response();
        response.headers_mut().extend(self.headers);
        response
    }
}

impl From<sqlx::Error> for ApiError {
    fn from(error: sqlx::Error) -> Self {
        // Class 22: text too long for its column, a NUL character, a number out of range...
        if let Some(code) = error.as_database_error().and_then(|e| e.code())
            && code.starts_with("22")
        {
            tracing::warn!("Rejected data: {error}");
            return Self::new(422, "Dữ liệu quá dài hoặc không hợp lệ.");
        }
        Self::internal(error)
    }
}

/// Whether a write failed because the row already exists or refers to a missing one.
pub fn is_integrity_error(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.code())
        .is_some_and(|code| code.starts_with("23"))
}

/// Turns a unique/foreign-key violation into the given answer, everything else into a 500.
pub fn conflict(error: sqlx::Error, answer: ApiError) -> ApiError {
    if is_integrity_error(&error) {
        answer
    } else {
        error.into()
    }
}

impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.status, self.detail)
    }
}

impl std::error::Error for ApiError {}
