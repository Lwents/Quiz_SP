//! Administration: accounts, sessions, sign-in policy, activity, server health and reports.

pub mod audit;
mod notices;
pub mod policy;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use quiz_domain::python::round;
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Body, Email, Ids, Payload, Query, Reader};
use quiz_platform::security::hash_password;
use quiz_platform::time::iso;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::time::Instant;
use uuid::Uuid;

use self::policy::{Policy, confirm_password};
use crate::features::accounts::user::{self, NewUser};
use crate::features::accounts::{revoke_sessions, set_password};
use crate::features::auth::session::Admin;
use crate::features::auth::{email_taken, read_password};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/admin/policy", get(read_policy).put(save_policy))
        .route("/admin/users", post(create_account))
        .route("/admin/users/{id}/password", post(reset_password))
        .route("/admin/users/{id}/approve", post(approve_account))
        .route("/admin/users/{id}/unlock-login", post(unlock_login))
        .route("/admin/sessions", get(sessions))
        .route("/admin/sessions/{id}", delete(revoke_session))
        .route("/admin/activity", get(activity))
        .route("/admin/health", get(health))
        .route("/admin/reports", get(reports))
        .merge(notices::routes())
}

async fn read_policy(State(app): State<App>, _: Admin) -> ApiResult<Json<Policy>> {
    Ok(Json(policy::load(&mut *app.db.acquire().await?).await?))
}

async fn save_policy(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(policy): Body<Policy>,
) -> ApiResult<Json<Policy>> {
    let mut tx = app.db.begin().await?;
    policy::save_setting(&mut tx, "auth_policy", &json!(policy)).await?;
    audit::record(&mut tx, &admin, "policy_updated").await?;
    tx.commit().await?;
    Ok(Json(policy))
}

struct NewAccount {
    admin_password: Option<String>,
    email: String,
    full_name: String,
    password: String,
    role: Role,
}

impl Payload for NewAccount {
    fn read(f: &mut Reader<'_>) -> Self {
        let full_name = f.text("full_name", 1, 255);
        if !full_name.is_empty() && full_name.trim().is_empty() {
            f.reject("full_name", "Họ tên không được để trống");
        }
        Self {
            admin_password: f.optional("admin_password"),
            email: f.required::<Email>("email").0.to_lowercase(),
            full_name: full_name.trim().to_owned(),
            password: read_password(f, "password", 8),
            role: f.or("role", Role::Student),
        }
    }
}

async fn create_account(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(form): Body<NewAccount>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    if form.role != Role::Student {
        confirm_password(&app, &admin, form.admin_password.as_deref()).await?;
    }
    let taken = || ApiError::new(409, "Email đã tồn tại");
    let mut tx = app.db.begin().await?;
    if email_taken(&mut tx, &form.email).await? {
        return Err(taken());
    }
    let hashed_password = hash_password(form.password).await?;
    let new = NewUser {
        email: &form.email,
        full_name: &form.full_name,
        role: form.role,
        hashed_password: &hashed_password,
    };
    let user = user::insert(&mut tx, new).await.map_err(|e| conflict(e, taken()))?;
    audit::record(&mut tx, &admin, "account_created").await?;
    // Only self-registration creates a pending email challenge.
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(user.public())))
}

struct PasswordReset {
    admin_password: Option<String>,
    password: String,
}

impl Payload for PasswordReset {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            admin_password: f.optional("admin_password"),
            password: read_password(f, "password", 8),
        }
    }
}

fn no_account() -> ApiError {
    ApiError::new(404, "Không tìm thấy tài khoản")
}

async fn reset_password(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([user_id]): Ids<1>,
    Body(form): Body<PasswordReset>,
) -> ApiResult<Json<Value>> {
    confirm_password(&app, &admin, form.admin_password.as_deref()).await?;
    let mut tx = app.db.begin().await?;
    let user = user::find(&mut tx, user_id).await?.ok_or_else(no_account)?;
    set_password(&mut tx, user.id, form.password).await?;
    revoke_sessions(&mut tx, user.id).await?;
    audit::record(&mut tx, &admin, "password_reset").await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Đã đổi mật khẩu và thu hồi phiên cũ"})))
}

struct Confirmation(Option<String>);

impl Payload for Confirmation {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.optional("admin_password"))
    }
}

async fn approve_account(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([user_id]): Ids<1>,
    Body(Confirmation(password)): Body<Confirmation>,
) -> ApiResult<Json<Value>> {
    confirm_password(&app, &admin, password.as_deref()).await?;
    let mut tx = app.db.begin().await?;
    let email: Option<String> = sqlx::query_scalar("SELECT email FROM users WHERE id = $1 FOR UPDATE")
        .bind(user_id)
        .fetch_optional(&mut *tx)
        .await?;
    let email = email.ok_or_else(no_account)?;
    // Retire only a pending challenge. Approval does not prove mailbox ownership or lift a lock.
    let result = sqlx::query("DELETE FROM email_verifications WHERE user_id = $1 AND verified_at IS NULL")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::new(409, "Tài khoản không còn chờ xác minh email."));
    }
    audit::write(&mut tx, Some(admin.id), &email, "account_approved").await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Đã duyệt tài khoản."})))
}

async fn unlock_login(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([user_id]): Ids<1>,
    Body(Confirmation(password)): Body<Confirmation>,
) -> ApiResult<Json<Value>> {
    confirm_password(&app, &admin, password.as_deref()).await?;
    let mut db = app.db.acquire().await?;
    let user = user::find(&mut db, user_id).await?.ok_or_else(no_account)?;
    // The reset is one more event; the history of failed attempts stays as it was.
    audit::write(
        &mut db,
        Some(admin.id),
        &user.email.trim().to_lowercase(),
        "login_unlocked",
    )
    .await?;
    Ok(Json(
        json!({"message": "Đã gỡ khóa đăng nhập do nhập sai. Trạng thái khóa/mở tài khoản không thay đổi."}),
    ))
}

struct SessionFilter(bool);

impl Payload for SessionFilter {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.or("active_only", false))
    }
}

async fn sessions(
    State(app): State<App>,
    _: Admin,
    Query(SessionFilter(active_only)): Query<SessionFilter>,
) -> ApiResult<Json<Vec<Value>>> {
    type Session = (Uuid, Uuid, String, String, DateTime<Utc>, DateTime<Utc>, DateTime<Utc>);
    let mut db = app.db.acquire().await?;
    let idle = policy::load(&mut db).await?.idle_minutes;
    let minutes = if active_only { idle.min(10) } else { idle };
    let rows: Vec<Session> = sqlx::query_as(
        "SELECT s.id, s.user_id, u.email, u.full_name, s.created_at, s.last_seen_at, s.expires_at
         FROM login_sessions s JOIN users u ON u.id = s.user_id
         WHERE NOT s.revoked AND s.expires_at > now() AND u.is_active AND s.last_seen_at >= $1
         ORDER BY s.last_seen_at DESC LIMIT 200",
    )
    .bind(Utc::now() - TimeDelta::minutes(minutes))
    .fetch_all(&mut *db)
    .await?;
    let view = |(id, user_id, email, full_name, created, seen, expires): Session| {
        json!({"id": id, "user_id": user_id, "email": email, "full_name": full_name,
            "created_at": iso(created), "last_seen_at": iso(seen), "expires_at": iso(expires)})
    };
    Ok(Json(rows.into_iter().map(view).collect()))
}

async fn revoke_session(State(app): State<App>, Admin(admin): Admin, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let done = sqlx::query("UPDATE login_sessions SET revoked = true WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    if done.rows_affected() == 0 {
        return Err(ApiError::new(404, "Không tìm thấy phiên"));
    }
    audit::record(&mut tx, &admin, "session_revoked").await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Đã thu hồi phiên"})))
}

struct ActivityFilter {
    action: String,
    offset: i64,
}

impl Payload for ActivityFilter {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            action: f.optional_text("action", 0, 48).unwrap_or_default(),
            offset: f.int("offset", 0, 0, i64::from(i32::MAX)),
        }
    }
}

async fn activity(State(app): State<App>, _: Admin, Query(f): Query<ActivityFilter>) -> ApiResult<Json<Vec<Value>>> {
    let rows: Vec<(Uuid, Option<String>, String, DateTime<Utc>)> = sqlx::query_as(
        "SELECT id, email, action, occurred_at FROM audit_logs WHERE $1 = '' OR action = $1
         ORDER BY occurred_at DESC OFFSET $2 LIMIT 100",
    )
    .bind(f.action)
    .bind(f.offset)
    .fetch_all(&app.db)
    .await?;
    let view = |(id, email, action, at)| json!({"id": id, "email": email, "action": action, "occurred_at": iso(at)});
    Ok(Json(rows.into_iter().map(view).collect()))
}

/// One `Name: 123 kB` line of /proc/meminfo, in bytes.
fn memory(info: &str, name: &str) -> Option<u64> {
    let line = info
        .lines()
        .find_map(|line| line.strip_prefix(name)?.strip_prefix(':'))?;
    Some(line.split_whitespace().next()?.parse::<u64>().ok()? * 1024)
}

async fn health(State(app): State<App>, _: Admin) -> ApiResult<Json<Value>> {
    let tick = Instant::now();
    sqlx::query("SELECT 1").execute(&app.db).await?;
    let database_ms = round(tick.elapsed().as_secs_f64() * 1000.0, 2);
    let disk = rustix::fs::statvfs(app.settings.media_dir.as_str()).map_err(ApiError::internal)?;
    let info = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
    let load = std::fs::read_to_string("/proc/loadavg").unwrap_or_default();
    Ok(Json(json!({
        "status": "ok", "database_ms": database_ms, "uptime_seconds": app.started.elapsed().as_secs(),
        "cpu_load_1m": load.split(' ').next().and_then(|v| v.parse::<f64>().ok()),
        "cpu_count": std::thread::available_parallelism().map(usize::from).ok(),
        "memory_total": memory(&info, "MemTotal"), "memory_available": memory(&info, "MemAvailable"),
        "disk_total": disk.f_blocks * disk.f_frsize, "disk_used": (disk.f_blocks - disk.f_bfree) * disk.f_frsize,
        "scope": "Tài nguyên mà tiến trình backend nhìn thấy; có thể khác giới hạn container/VPS.",
    })))
}

struct Period(i64);

impl Payload for Period {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.int("days", 30, 7, 90))
    }
}

/// The first of the last `days` UTC days, today included.
pub fn first_day(days: i64) -> NaiveDate {
    Utc::now().date_naive() - TimeDelta::days(days - 1)
}

async fn reports(State(app): State<App>, _: Admin, Query(Period(days)): Query<Period>) -> ApiResult<Json<Value>> {
    let start = first_day(days);
    let rows: Vec<(NaiveDate, Uuid, f64, f64, i32)> = sqlx::query_as(
        "SELECT (a.submitted_at AT TIME ZONE 'UTC')::date, a.user_id, a.score, a.max_score, a.duration_seconds
         FROM attempts a JOIN users u ON u.id = a.user_id
         WHERE u.role = 'STUDENT' AND a.status IN ('SUBMITTED', 'GRADED') AND a.submitted_at >= $1::timestamp AT TIME ZONE 'UTC'",
    )
    .bind(start)
    .fetch_all(&app.db)
    .await?;
    let mut per_day: HashMap<NaiveDate, i64> = HashMap::new();
    let mut buckets = [0i64; 5];
    let mut scores = Vec::new();
    for (day, _, score, max_score, _) in &rows {
        *per_day.entry(*day).or_default() += 1;
        if *max_score > 0.0 {
            let percentage = (score / max_score * 100.0).clamp(0.0, 100.0);
            buckets[((percentage / 20.0) as usize).min(4)] += 1;
            scores.push(percentage);
        }
    }
    let learners: std::collections::HashSet<Uuid> = rows.iter().map(|r| r.1).collect();
    let average = (!scores.is_empty()).then(|| round(scores.iter().sum::<f64>() / scores.len() as f64, 1));
    let daily: Vec<Value> = start
        .iter_days()
        .take(days as usize)
        .map(|day| json!({"date": day, "count": per_day.get(&day).copied().unwrap_or(0)}))
        .collect();
    let labels = ["0–<20%", "20–<40%", "40–<60%", "60–<80%", "80–100%"];
    Ok(Json(json!({
        "submissions": rows.len(), "learners": learners.len(), "average_percentage": average,
        "study_seconds": rows.iter().map(|r| i64::from(r.4)).sum::<i64>(), "daily": daily,
        "scores": labels.iter().zip(buckets).map(|(label, count)| json!({"label": label, "count": count})).collect::<Vec<_>>(),
    })))
}

#[cfg(test)]
mod tests {
    use super::memory;

    #[test]
    fn reads_kernel_memory_lines() {
        let info = "MemTotal:       16000 kB\nMemFree: 5 kB\nMemAvailable:    8000 kB\n";
        assert_eq!(memory(info, "MemTotal"), Some(16_384_000));
        assert_eq!(memory(info, "MemAvailable"), Some(8_192_000));
        assert_eq!(memory(info, "Swap"), None);
    }
}
