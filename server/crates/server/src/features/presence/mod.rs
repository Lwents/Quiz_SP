//! Who is online: every open tab reports itself, administrators watch a live stream.

use axum::body::Body as StreamBody;
use axum::extract::State;
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_platform::App;
use quiz_platform::error::ApiResult;
use quiz_platform::input::{Body, Payload, Reader};
use quiz_platform::security::Claims;
use quiz_platform::time::iso;
use serde_json::{Value, json};
use sqlx::PgConnection;
use std::convert::Infallible;
use std::time::Duration;
use uuid::Uuid;

use crate::features::accounts::user;
use crate::features::auth::session::{Admin, CurrentUser, SignedIn, token_matches, validate};

const ONLINE_SECONDS: f64 = 45.0;
const SAMPLE_EVERY: Duration = Duration::from_secs(3);

pub fn routes() -> Router<App> {
    Router::new()
        .route("/presence", post(heartbeat))
        .route("/admin/presence/stream", get(stream))
}

struct Heartbeat {
    tab_id: Uuid,
    visible: bool,
}

impl Payload for Heartbeat {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            tab_id: f.required("tab_id"),
            visible: f.or("visible", true),
        }
    }
}

async fn heartbeat(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(tab): Body<Heartbeat>,
) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("presence:{}", user.id), 120, 60)?;
    let mut tx = app.db.begin().await?;
    let statement = if tab.visible {
        "INSERT INTO user_presence (id, user_id, last_seen_at) VALUES ($1, $2, now())
         ON CONFLICT (id) DO UPDATE SET last_seen_at = now() WHERE user_presence.user_id = excluded.user_id"
    } else {
        "DELETE FROM user_presence WHERE id = $1 AND user_id = $2"
    };
    sqlx::query(statement)
        .bind(tab.tab_id)
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    sqlx::query("DELETE FROM user_presence WHERE last_seen_at < now() - interval '5 minutes'")
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(json!({"ok": true})))
}

async fn snapshot(db: &mut PgConnection) -> sqlx::Result<Value> {
    let rows: Vec<(Uuid, String, String, DateTime<Utc>)> = sqlx::query_as(
        "SELECT u.id, u.full_name, u.email, max(p.last_seen_at) FROM users u JOIN user_presence p ON p.user_id = u.id
         WHERE u.is_active AND p.last_seen_at >= now() - make_interval(secs => $1)
         GROUP BY u.id ORDER BY 4 DESC",
    )
    .bind(ONLINE_SECONDS)
    .fetch_all(db)
    .await?;
    let users: Vec<Value> = rows
        .iter()
        .take(200)
        .map(|(id, name, email, seen)| json!({"id": id, "full_name": name, "email": email, "last_seen_at": iso(*seen)}))
        .collect();
    Ok(json!({"total": rows.len(), "users": users, "updated_at": iso(Utc::now())}))
}

/// The next sample, or `None` once this administrator may no longer watch.
async fn sample(app: &App, user_id: Uuid, claims: &Claims) -> ApiResult<Option<Value>> {
    let mut db = app.db.acquire().await?;
    let allowed = claims.exp > Utc::now().timestamp()
        && user::find(&mut db, user_id)
            .await?
            .is_some_and(|user| user.is_admin() && token_matches(&app.settings.secret_key, claims, &user));
    if !allowed || validate(&mut db, claims, user_id, false).await.is_err() {
        return Ok(None);
    }
    Ok(Some(snapshot(&mut db).await?))
}

async fn stream(State(app): State<App>, Admin(admin): Admin, SignedIn { claims, .. }: SignedIn) -> Response {
    // Each sample borrows a connection only for a moment; the stream itself holds none.
    let events = async_stream::stream! {
        loop {
            match sample(&app, admin.id, &claims).await {
                Ok(Some(data)) => yield Ok::<_, Infallible>(format!("data: {data}\n\n")),
                Ok(None) => {
                    yield Ok("event: expired\ndata: {}\n\n".to_owned());
                    break;
                }
                Err(_) => break,
            }
            tokio::time::sleep(SAMPLE_EVERY).await;
        }
    };
    let headers = [
        (CONTENT_TYPE, "text/event-stream; charset=utf-8"),
        (CACHE_CONTROL, "no-store"),
    ];
    (headers, [("x-accel-buffering", "no")], StreamBody::from_stream(events)).into_response()
}
