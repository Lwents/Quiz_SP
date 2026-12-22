//! Courses and their passwords.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use quiz_platform::request::Client;
use quiz_platform::security::{hash_password, password_fingerprint, verify_password};
use serde_json::Value;
use sqlx::PgConnection;
use uuid::Uuid;

use super::access::{self, Access};
use super::{Subject, has_attempts, no_subject};
use crate::features::accounts::user::User;
use crate::features::admin::audit;
use crate::features::auth::session::{Admin, CurrentUser, Staff};
use crate::features::teaching::access::ensure_manages_subject;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/subjects", get(list).post(create))
        .route("/subjects/{id}", put(update).delete(remove))
        .route("/subjects/{id}/unlock", post(unlock))
        .route("/subjects/{id}/access-password", put(set_password))
}

async fn views(app: &App, db: &mut PgConnection, user: &User, subjects: &[Subject]) -> sqlx::Result<Vec<Value>> {
    let ids: Vec<Uuid> = subjects.iter().map(|s| s.id).collect();
    let states = access::states(app, db, user, &ids).await?;
    Ok(subjects.iter().map(|s| s.view(states[&s.id])).collect())
}

async fn view(app: &App, db: &mut PgConnection, user: &User, subject: &Subject) -> ApiResult<Json<Value>> {
    let mut views = views(app, db, user, std::slice::from_ref(subject)).await?;
    Ok(Json(views.pop().unwrap_or_default()))
}

async fn list(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Vec<Value>>> {
    let mut db = app.db.acquire().await?;
    let subjects: Vec<Subject> = sqlx::query_as(
        "SELECT * FROM subjects s WHERE NOT $2 OR s.id IN (SELECT subject_id FROM subject_teachers WHERE user_id = $1)
         ORDER BY s.name",
    )
    .bind(user.id)
    .bind(user.role == Role::Teacher)
    .fetch_all(&mut *db)
    .await?;
    Ok(Json(views(&app, &mut db, &user, &subjects).await?))
}

struct Unlock(String);

impl Payload for Unlock {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.text("password", 1, 200))
    }
}

async fn unlock(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    client: Client,
    Ids([id]): Ids<1>,
    Body(Unlock(password)): Body<Unlock>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let subject = Subject::find(&mut db, id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy khóa học"))?;
    if user.role == Role::Teacher {
        ensure_manages_subject(&mut db, &user, Some(id)).await?;
    }
    let hash: Option<String> = sqlx::query_scalar("SELECT password_hash FROM subject_access WHERE subject_id = $1")
        .bind(id)
        .fetch_optional(&mut *db)
        .await?;
    let Some(hash) = hash.filter(|_| user.is_student()) else {
        return view(&app, &mut db, &user, &subject).await;
    };

    // Every try counts, right or wrong, before the slow password check.
    app.limiter.check(format!("course-unlock:{}:{id}", user.id), 5, 300)?;
    app.limiter.check(format!("course-unlock-user:{}", user.id), 20, 3600)?;
    app.limiter
        .check(format!("course-unlock-client:{}", client.0), 30, 3600)?;
    if !verify_password(&password, &hash).await {
        audit::record(&mut db, &user, "course_unlock_failed").await?;
        return Err(ApiError::coded(
            403,
            "COURSE_PASSWORD_INVALID",
            "Mật khẩu khóa học không đúng",
        ));
    }
    sqlx::query(
        "INSERT INTO subject_unlocks (id, user_id, subject_id, password_fp, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, now(), now())
         ON CONFLICT ON CONSTRAINT uq_subject_unlock_user_subject
         DO UPDATE SET password_fp = excluded.password_fp, updated_at = now()",
    )
    .bind(user.id)
    .bind(id)
    .bind(password_fingerprint(&app.settings.secret_key, &hash))
    .execute(&mut *db)
    .await?;
    audit::record(&mut db, &user, "course_unlocked").await?;
    view(&app, &mut db, &user, &subject).await
}

struct NewPassword(Option<String>);

impl Payload for NewPassword {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.optional_text("password", 0, 200))
    }
}

/// Sets the password, or removes it when none is given. Every earlier unlock is cancelled.
async fn set_password(
    State(app): State<App>,
    Staff(user): Staff,
    Ids([id]): Ids<1>,
    Body(NewPassword(password)): Body<NewPassword>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let subject = Subject::find(&mut tx, id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy khóa học"))?;
    ensure_manages_subject(&mut tx, &user, Some(id)).await?;
    let action = match password.filter(|p| !p.is_empty()) {
        None => {
            sqlx::query("DELETE FROM subject_access WHERE subject_id = $1")
                .bind(id)
                .execute(&mut *tx)
                .await?;
            "course_password_removed"
        }
        Some(password) => {
            access::check_new_password(&password)?;
            sqlx::query(
                "INSERT INTO subject_access (id, subject_id, password_hash, created_at, updated_at)
                 VALUES (gen_random_uuid(), $1, $2, now(), now())
                 ON CONFLICT (subject_id) DO UPDATE SET password_hash = excluded.password_hash, updated_at = now()",
            )
            .bind(id)
            .bind(hash_password(password).await?)
            .execute(&mut *tx)
            .await?;
            "course_password_set"
        }
    };
    sqlx::query("DELETE FROM subject_unlocks WHERE subject_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut tx, &user, action).await?;
    let out = view(&app, &mut tx, &user, &subject).await?;
    tx.commit().await?;
    Ok(out)
}

struct SubjectInput {
    name: String,
    code: String,
    description: Option<String>,
}

impl Payload for SubjectInput {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            name: f.required::<String>("name").trim().to_owned(),
            code: f.required::<String>("code").trim().to_uppercase(),
            description: f
                .optional::<String>("description")
                .filter(|d| !d.is_empty())
                .map(|d| d.trim().to_owned()),
        }
    }
}

/// `other` completes the message when an existing course is edited.
async fn check_subject(db: &mut PgConnection, input: &SubjectInput, id: Option<Uuid>, taken: &str) -> ApiResult<()> {
    if input.name.is_empty() || input.code.is_empty() {
        return Err(ApiError::coded(
            400,
            "INVALID_INPUT",
            "Tên và mã môn học không được để trống",
        ));
    }
    let (code, name): (bool, bool) = sqlx::query_as(
        "SELECT EXISTS (SELECT 1 FROM subjects WHERE code = $1 AND id IS DISTINCT FROM $3),
                EXISTS (SELECT 1 FROM subjects WHERE name = $2 AND id IS DISTINCT FROM $3)",
    )
    .bind(&input.code)
    .bind(&input.name)
    .bind(id)
    .fetch_one(db)
    .await?;
    if code {
        return Err(ApiError::coded(
            400,
            "SUBJECT_CODE_EXISTS",
            format!("Mã môn học '{}' {taken}", input.code),
        ));
    }
    if name {
        return Err(ApiError::coded(
            400,
            "SUBJECT_NAME_EXISTS",
            format!("Tên môn học '{}' {taken}", input.name),
        ));
    }
    Ok(())
}

async fn create(
    State(app): State<App>,
    _: Admin,
    Body(input): Body<SubjectInput>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut db = app.db.acquire().await?;
    check_subject(&mut db, &input, None, "đã tồn tại").await?;
    let subject: Subject = sqlx::query_as(
        "INSERT INTO subjects (id, name, code, description, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, now(), now()) RETURNING *",
    )
    .bind(input.name)
    .bind(input.code)
    .bind(input.description)
    .fetch_one(&mut *db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(subject.view(Access {
            locked: false,
            open: true,
        })),
    ))
}

async fn update(
    State(app): State<App>,
    Admin(user): Admin,
    Ids([id]): Ids<1>,
    Body(input): Body<SubjectInput>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    Subject::find(&mut db, id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy môn học"))?;
    check_subject(&mut db, &input, Some(id), "đã được dùng bởi môn học khác").await?;
    let subject: Subject = sqlx::query_as(
        "UPDATE subjects SET name = $2, code = $3, description = $4, updated_at = now() WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(input.name)
    .bind(input.code)
    .bind(input.description)
    .fetch_one(&mut *db)
    .await?;
    view(&app, &mut db, &user, &subject).await
}

async fn remove(State(app): State<App>, _: Admin, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    Subject::find(&mut tx, id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy môn học"))?;
    let attempts: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.subject_id = $1",
    )
    .bind(id)
    .fetch_one(&mut *tx)
    .await?;
    if attempts > 0 {
        return Err(has_attempts(
            "SUBJECT_HAS_ATTEMPTS",
            "môn học",
            attempts,
            "thay vì xóa môn",
        ));
    }
    sqlx::query("DELETE FROM subjects WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
