//! Serves uploaded files. Course slides need the signature that lesson pages put in their links.

use axum::Router;
use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::middleware::{Next, from_fn_with_state};
use axum::response::{IntoResponse, Response};
use quiz_platform::App;
use quiz_platform::media_signing::{allows, is_protected, percent_decode};
use tower_http::services::ServeDir;

use crate::http;

pub fn routes(app: &App) -> Router<App> {
    let files = ServeDir::new(&app.settings.media_dir).append_index_html_on_directories(false);
    Router::new()
        .nest_service("/media", files)
        .layer(from_fn_with_state(app.clone(), check_signature))
}

async fn check_signature(State(app): State<App>, request: Request, next: Next) -> Response {
    let path = percent_decode(request.uri().path().trim_start_matches("/media"));
    // The same file must not be reachable under another spelling of its path.
    let path: Vec<&str> = path
        .split(['/', '\\'])
        .filter(|part| !part.is_empty() && *part != ".")
        .collect();
    let path = path.join("/");
    let query = request.uri().query().unwrap_or_default();
    if is_protected(&path) && !allows(&app.settings.secret_key, &path, query) {
        return (StatusCode::FORBIDDEN, "Liên kết tài liệu đã hết hạn hoặc không hợp lệ.").into_response();
    }
    let response = next.run(request).await;
    if response.status() == StatusCode::NOT_FOUND {
        http::not_found().await
    } else {
        response
    }
}
