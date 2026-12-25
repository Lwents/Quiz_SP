//! Profiles, and the account list administrators work with.

pub mod user;

use axum::extract::State;
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::classwork::percentage;
use quiz_domain::types::{AttemptStatus, Role};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Email, Ids, Payload, Query, Reader};
use quiz_platform::security::{hash_password, verify_password};
use quiz_platform::time::{iso, iso_or_null, zulu, zulu_or_null};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection, Row};
use std::collections::BTreeMap;
use uuid::Uuid;

use self::user::User;
use crate::features::admin::{audit, policy};
use crate::features::auth::read_password;
use crate::features::auth::session::{Admin, CurrentUser};
use crate::features::teaching::staffing::release_teacher;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/users/admin", get(list))
        .route("/users/admin/{id}", patch(update))
        .route("/users/admin/{id}/attempts", get(attempts))
        .route("/users/admin/{id}/attempts/{sub}/extend", post(extend_attempt))
        .route("/users/profile", get(profile).patch(update_profile))
        .route("/users/change-password", post(change_password))
        .route("/users/activity-heatmap", get(activity_heatmap))
}

struct Filters {
    search: String,
    role: Option<Role>,
    active: Option<bool>,
    access: Option<String>,
    limit: i64,
    offset: i64,
}

impl Payload for Filters {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            search: f.optional_text("search", 0, 255).unwrap_or_default(),
            role: f.optional("role"),
            active: f.optional("active"),
            access: f.has("access").then(|| f.choice("access", None, &["with", "without"])),
            limit: f.int("limit", 100, 1, 200),
            offset: f.int("offset", 0, 0, i64::from(i32::MAX)),
        }
    }
}

/// The columns an administrator sees for one account.
const ADMIN_VIEW: &str = "SELECT u.*,
    (SELECT max(a.occurred_at) FROM audit_logs a WHERE a.user_id = u.id AND a.action = 'login_success') AS last_login_at,
    CASE WHEN v.user_id IS NULL THEN 'LEGACY' WHEN v.verified_at IS NULL THEN 'PENDING' ELSE 'VERIFIED' END AS verification
    FROM users u LEFT JOIN email_verifications v ON v.user_id = u.id";

#[derive(FromRow)]
struct AdminRow {
    #[sqlx(flatten)]
    user: User,
    last_login_at: Option<DateTime<Utc>>,
    verification: String,
}

impl AdminRow {
    fn view(&self) -> Value {
        let mut out = self.user.public();
        out["created_at"] = zulu(self.user.created_at).into();
        out["last_login_at"] = zulu_or_null(self.last_login_at);
        out["email_verification_status"] = json!(self.verification);
        out
    }
}

async fn list(State(app): State<App>, _: Admin, Query(f): Query<Filters>) -> ApiResult<Json<Vec<Value>>> {
    // "without" access: locked by an administrator or still waiting for email confirmation.
    let sql = format!(
        "{ADMIN_VIEW}
         WHERE ($1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.full_name ILIKE '%' || $1 || '%')
           AND ($2::userrole IS NULL OR u.role = $2)
           AND ($3::boolean IS NULL OR u.is_active = $3)
           AND ($4::boolean IS NULL OR $4 = (u.is_active AND (v.user_id IS NULL OR v.verified_at IS NOT NULL)))
         ORDER BY u.created_at DESC, u.id LIMIT $5 OFFSET $6"
    );
    let rows: Vec<AdminRow> = sqlx::query_as(&sql)
        .bind(f.search.trim())
        .bind(f.role)
        .bind(f.active)
        .bind(f.access.map(|a| a == "with"))
        .bind(f.limit)
        .bind(f.offset)
        .fetch_all(&app.db)
        .await?;
    Ok(Json(rows.iter().map(AdminRow::view).collect()))
}

struct Page {
    limit: i64,
    offset: i64,
}

impl Payload for Page {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            limit: f.int("limit", 20, 1, 100),
            offset: f.int("offset", 0, 0, i64::from(i32::MAX)),
        }
    }
}

async fn attempts(
    State(app): State<App>,
    _: Admin,
    Ids([user_id]): Ids<1>,
    Query(page): Query<Page>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    user::find(&mut db, user_id).await?.ok_or_else(not_found)?;
    let total: i64 = sqlx::query_scalar("SELECT count(*) FROM attempts WHERE user_id = $1")
        .bind(user_id)
        .fetch_one(&mut *db)
        .await?;
    let rows = sqlx::query(
        "SELECT a.*, q.title, q.duration_minutes > 0 AS timed FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
         WHERE a.user_id = $1 ORDER BY a.started_at DESC, a.id LIMIT $2 OFFSET $3",
    )
    .bind(user_id)
    .bind(page.limit)
    .bind(page.offset)
    .fetch_all(&mut *db)
    .await?;
    let items = rows.iter().map(|r| -> sqlx::Result<Value> {
        let (score, max_score): (f64, f64) = (r.try_get("score")?, r.try_get("max_score")?);
        Ok(json!({
            "id": r.try_get::<Uuid, _>("id")?, "quiz_title": r.try_get::<String, _>("title")?,
            "quiz_id": r.try_get::<Uuid, _>("quiz_id")?, "status": r.try_get::<AttemptStatus, _>("status")?,
            "score": score, "max_score": max_score, "percentage": percentage(score, max_score),
            "started_at": iso(r.try_get("started_at")?), "submitted_at": iso_or_null(r.try_get("submitted_at")?),
            "duration_seconds": r.try_get::<i32, _>("duration_seconds")?,
            "extra_minutes": r.try_get::<i32, _>("extra_minutes")?, "timed": r.try_get::<bool, _>("timed")?,
        }))
    });
    Ok(Json(
        json!({"total": total, "items": items.collect::<sqlx::Result<Vec<_>>>()?}),
    ))
}

fn not_found() -> ApiError {
    ApiError::new(404, "Không tìm thấy tài khoản")
}

struct Extension(i64);

impl Payload for Extension {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.strict_int("minutes", 1, 1440))
    }
}

/// Gives a running attempt `minutes` more, counted from now when its time is already over.
async fn extend_attempt(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([user_id, attempt_id]): Ids<2>,
    Body(Extension(minutes)): Body<Extension>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let row: Option<(AttemptStatus, DateTime<Utc>, i32, i32)> = sqlx::query_as(
        "SELECT a.status, a.started_at, a.extra_minutes, q.duration_minutes
         FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = $1 AND a.user_id = $2 FOR UPDATE OF a",
    )
    .bind(attempt_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?;
    let (status, started_at, extra, duration) = row.ok_or_else(|| ApiError::new(404, "Không tìm thấy lượt làm bài"))?;
    if status != AttemptStatus::InProgress || duration <= 0 {
        return Err(ApiError::new(
            409,
            "Chỉ gia hạn được lượt làm bài có giới hạn giờ và chưa nộp",
        ));
    }
    let elapsed = ((Utc::now() - started_at).num_milliseconds() as f64 / 60_000.0).ceil() as i64;
    let extra = i64::from(extra).max(elapsed - i64::from(duration)) + minutes;
    sqlx::query("UPDATE attempts SET extra_minutes = $2, updated_at = now() WHERE id = $1")
        .bind(attempt_id)
        .bind(i32::try_from(extra).unwrap_or(i32::MAX / 2))
        .execute(&mut *tx)
        .await?;
    audit::record(&mut tx, &admin, "attempt_extended").await?;
    tx.commit().await?;
    Ok(Json(json!({"extra_minutes": extra})))
}

struct AccountChanges {
    admin_password: Option<String>,
    full_name: Option<String>,
    role: Option<Role>,
    is_active: Option<bool>,
}

impl Payload for AccountChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        let full_name = f.optional_text("full_name", 1, 255).map(|n| n.trim().to_owned());
        if full_name.as_deref() == Some("") && f.has("full_name") {
            f.reject("full_name", "Họ tên không được để trống");
        }
        Self {
            admin_password: f.optional("admin_password"),
            full_name,
            role: f.optional("role"),
            is_active: f.optional("is_active"),
        }
    }
}

async fn update(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([user_id]): Ids<1>,
    Body(changes): Body<AccountChanges>,
) -> ApiResult<Json<Value>> {
    if changes.role.is_some() || changes.is_active.is_some() {
        policy::confirm_password(&app, &admin, changes.admin_password.as_deref()).await?;
    }
    let mut tx = app.db.begin().await?;
    // One change at a time, so two administrators cannot each remove the other as "the remaining one".
    sqlx::query("SELECT pg_advisory_xact_lock(724021)")
        .execute(&mut *tx)
        .await?;
    let mut target = user::find(&mut tx, user_id).await?.ok_or_else(not_found)?;
    if changes.is_active == Some(false) && target.id == admin.id {
        return Err(ApiError::new(
            400,
            "Không thể tự khóa tài khoản quản trị đang đăng nhập",
        ));
    }
    let new_role = changes.role.unwrap_or(target.role);
    if target.is_admin() && (new_role != Role::Admin || changes.is_active == Some(false)) {
        let others: i64 =
            sqlx::query_scalar("SELECT count(*) FROM users WHERE role = 'ADMIN' AND is_active AND id <> $1")
                .bind(target.id)
                .fetch_one(&mut *tx)
                .await?;
        if others == 0 {
            return Err(ApiError::new(
                400,
                "Phải giữ lại ít nhất một quản trị viên đang hoạt động",
            ));
        }
    }
    if target.role == Role::Teacher && new_role != Role::Teacher {
        release_teacher(&mut tx, target.id).await?;
    }
    target.role = new_role;
    target.is_active = changes.is_active.unwrap_or(target.is_active);
    target.full_name = changes.full_name.unwrap_or(target.full_name);
    sqlx::query("UPDATE users SET full_name = $2, role = $3, is_active = $4, updated_at = now() WHERE id = $1")
        .bind(target.id)
        .bind(&target.full_name)
        .bind(target.role)
        .bind(target.is_active)
        .execute(&mut *tx)
        .await?;
    if changes.is_active == Some(false) {
        revoke_sessions(&mut tx, target.id).await?;
    }
    audit::record(&mut tx, &admin, "account_updated").await?;
    let row: AdminRow = sqlx::query_as(&format!("{ADMIN_VIEW} WHERE u.id = $1"))
        .bind(target.id)
        .fetch_one(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(row.view()))
}

pub async fn revoke_sessions(db: &mut PgConnection, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query("UPDATE login_sessions SET revoked = true WHERE user_id = $1 AND NOT revoked")
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(())
}

async fn profile(CurrentUser(user): CurrentUser) -> Json<Value> {
    Json(user.public())
}

struct ProfileChanges {
    full_name: Option<String>,
    avatar_url: Option<String>,
}

impl Payload for ProfileChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        // Only the name and picture can be changed here; the address belongs to the sign-in.
        f.optional::<Email>("email");
        Self {
            full_name: f.optional_text("full_name", 1, 255),
            avatar_url: f.optional("avatar_url"),
        }
    }
}

async fn update_profile(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(changes): Body<ProfileChanges>,
) -> ApiResult<Json<Value>> {
    let avatar = match changes.avatar_url {
        Some(url) if url.is_empty() => None,
        Some(url) => Some(url.trim().to_owned()),
        None => user.avatar_url,
    };
    let user: User = sqlx::query_as(
        "UPDATE users SET full_name = $2, avatar_url = $3, updated_at = now() WHERE id = $1 RETURNING *",
    )
    .bind(user.id)
    .bind(changes.full_name.map_or(user.full_name, |n| n.trim().to_owned()))
    .bind(avatar)
    .fetch_one(&app.db)
    .await?;
    Ok(Json(user.public()))
}

struct PasswordChange {
    current: String,
    new: String,
}

impl Payload for PasswordChange {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            current: read_password(f, "current_password", 1),
            new: read_password(f, "new_password", 6),
        }
    }
}

async fn change_password(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(form): Body<PasswordChange>,
) -> ApiResult<Json<Value>> {
    if !verify_password(&form.current, &user.hashed_password).await {
        return Err(ApiError::coded(
            400,
            "INVALID_CURRENT_PASSWORD",
            "Mật khẩu hiện tại không chính xác",
        ));
    }
    set_password(&mut *app.db.acquire().await?, user.id, form.new).await?;
    Ok(Json(json!({"message": "Đổi mật khẩu thành công"})))
}

/// Tokens carry a fingerprint of the password, so this also ends every other session.
pub async fn set_password(db: &mut PgConnection, user_id: Uuid, password: String) -> ApiResult<()> {
    let hash = hash_password(password).await?;
    sqlx::query("UPDATE users SET hashed_password = $2, updated_at = now() WHERE id = $1")
        .bind(user_id)
        .bind(hash)
        .execute(db)
        .await?;
    Ok(())
}

struct Days(i64);

impl Payload for Days {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.int("days", 365, 1, 366))
    }
}

/// Finished quizzes and lessons per day.
async fn activity_heatmap(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Query(Days(days)): Query<Days>,
) -> ApiResult<Json<Value>> {
    let rows: Vec<(String, bool, i64)> = sqlx::query_as(
        "SELECT to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), quiz, count(*) FROM (
             SELECT submitted_at AS at, true AS quiz FROM attempts
             WHERE user_id = $1 AND $2 AND status IN ('SUBMITTED', 'GRADED')
             UNION ALL
             SELECT completed_at, false FROM user_lesson_progress WHERE user_id = $1 AND completed
         ) activity WHERE at >= now() - make_interval(days => $3) GROUP BY 1, 2",
    )
    .bind(user.id)
    .bind(user.is_student())
    .bind(days as i32)
    .fetch_all(&app.db)
    .await?;
    let mut by_day: BTreeMap<String, (i64, i64)> = BTreeMap::new();
    for (day, quiz, count) in rows {
        let entry = by_day.entry(day).or_default();
        if quiz { entry.0 += count } else { entry.1 += count }
    }
    let total: i64 = by_day.values().map(|(quizzes, lessons)| quizzes + lessons).sum();
    let activities: Vec<Value> = by_day
        .into_iter()
        .map(|(date, (quizzes, lessons))| json!({"date": date, "count": quizzes + lessons, "quizzes": quizzes, "lessons": lessons}))
        .collect();
    Ok(Json(
        json!({"days": days, "total_activities": total, "activities": activities}),
    ))
}
