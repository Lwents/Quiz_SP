//! HTTP API of Quiz_SP: puts the features together and starts the background work.

pub mod features;
mod http;
mod media_files;

use axum::extract::{DefaultBodyLimit, State};
use axum::middleware::{from_fn, from_fn_with_state};
use axum::routing::get;
use axum::{Json, Router};
use quiz_platform::App;
use serde_json::{Value, json};
use tower_http::catch_panic::CatchPanicLayer;

use features::attempts::lifecycle::expiry_worker;
use features::backups::schedule::r2_backup_worker;
use features::exam_schedule::reminders::reminder_worker;

pub fn router(app: App) -> Router {
    Router::new()
        .nest("/api/v1", features::routes())
        .merge(media_files::routes(&app))
        .route("/health", get(health))
        .fallback(http::not_found)
        .method_not_allowed_fallback(http::method_not_allowed)
        // `limit_body` decides the size for each area.
        .layer(DefaultBodyLimit::disable())
        .layer(CatchPanicLayer::custom(http::crashed))
        .layer(from_fn(http::limit_body))
        .layer(from_fn_with_state(app.clone(), http::security_headers))
        .layer(http::cors(&app.settings))
        .with_state(app)
}

/// Closes overdue attempts, sends exam reminders, and runs daily R2 backups for as long as the process runs.
pub fn start_workers(app: &App) {
    tokio::spawn(expiry_worker(app.clone()));
    tokio::spawn(reminder_worker(app.clone()));
    tokio::spawn(r2_backup_worker(app.clone()));
}

async fn health(State(app): State<App>) -> Json<Value> {
    Json(json!({"status": "ok", "project": app.settings.project_name, "backend": "rust"}))
}
