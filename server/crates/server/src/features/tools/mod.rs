//! The TTDPT practice tool is not part of this server. Its page still asks whether the
//! tool is available, and gets the same answer as an installation without it.

use axum::routing::{any, get};
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::ApiError;
use serde_json::{Value, json};

use crate::features::auth::session::CurrentUser;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/tools/ttdpt/status", get(status))
        .route("/tools/ttdpt/{*rest}", any(unavailable))
}

async fn status(CurrentUser(user): CurrentUser) -> Json<Value> {
    Json(json!({
        "enabled": false, "running": false, "stopping": false, "queuePosition": null, "passJob": null, "logs": [],
        "canViewResults": user.is_admin(),
    }))
}

async fn unavailable(_: CurrentUser) -> ApiError {
    ApiError::new(503, "Công cụ TTDPT chưa được cấu hình trên máy chủ.")
}
