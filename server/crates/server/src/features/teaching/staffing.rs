//! Which courses each teacher is responsible for. Only administrators decide.

use axum::extract::State;
use axum::routing::{get, put};
use axum::{Json, Router};
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use serde_json::{Value, json};
use sqlx::PgConnection;
use std::collections::HashSet;
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::admin::audit;
use crate::features::auth::session::Admin;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/teaching/teachers", get(list))
        .route("/teaching/teachers/{id}/subjects", put(set_subjects))
}

async fn list(State(app): State<App>, _: Admin) -> ApiResult<Json<Vec<Value>>> {
    let rows: Vec<(Uuid, String, String, bool, Vec<Uuid>)> = sqlx::query_as(
        "SELECT u.id, u.full_name, u.email, u.is_active,
                ARRAY(SELECT st.subject_id FROM subject_teachers st WHERE st.user_id = u.id)
         FROM users u WHERE u.role = 'TEACHER' ORDER BY u.full_name",
    )
    .fetch_all(&app.db)
    .await?;
    let view = |(id, name, email, active, subjects)| json!({"id": id, "full_name": name, "email": email, "is_active": active, "subject_ids": subjects});
    Ok(Json(rows.into_iter().map(view).collect()))
}

struct SubjectList(Vec<Uuid>);

impl Payload for SubjectList {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.list("subject_ids", 0, 500))
    }
}

/// Replaces the courses of one teacher.
async fn set_subjects(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([id]): Ids<1>,
    Body(SubjectList(ids)): Body<SubjectList>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    // Locking the account keeps two administrators from interleaving their changes.
    let teacher: Option<User> = sqlx::query_as("SELECT * FROM users WHERE id = $1 FOR UPDATE")
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?;
    if teacher.is_none_or(|t| t.role != Role::Teacher) {
        return Err(ApiError::new(404, "Không tìm thấy tài khoản giáo viên."));
    }
    let wanted: Vec<Uuid> = ids.into_iter().collect::<HashSet<_>>().into_iter().collect();
    let known: i64 = sqlx::query_scalar("SELECT count(*) FROM subjects WHERE id = ANY($1)")
        .bind(&wanted)
        .fetch_one(&mut *tx)
        .await?;
    if known != wanted.len() as i64 {
        return Err(ApiError::new(400, "Có môn học không tồn tại."));
    }
    let running: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM classrooms c JOIN subject_teachers st ON st.user_id = c.teacher_id AND st.subject_id = c.subject_id
         WHERE c.teacher_id = $1 AND NOT c.is_archived AND c.subject_id <> ALL($2)",
    )
    .bind(id)
    .bind(&wanted)
    .fetch_one(&mut *tx)
    .await?;
    if running > 0 {
        return Err(ApiError::new(
            409,
            format!(
                "Giáo viên còn {running} lớp đang mở ở môn bị bỏ. Hãy chuyển lớp cho giáo viên khác hoặc lưu trữ lớp trước."
            ),
        ));
    }
    sqlx::query("DELETE FROM subject_teachers WHERE user_id = $1 AND subject_id <> ALL($2)")
        .bind(id)
        .bind(&wanted)
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO subject_teachers (id, subject_id, user_id, assigned_by, created_at, updated_at)
         SELECT gen_random_uuid(), s.id, $1, $3, now(), now() FROM unnest($2::uuid[]) AS s(id)
         ON CONFLICT ON CONSTRAINT uq_subject_teacher DO NOTHING",
    )
    .bind(id)
    .bind(&wanted)
    .bind(admin.id)
    .execute(&mut *tx)
    .await?;
    audit::record(&mut tx, &admin, "teacher_subjects_set").await?;
    tx.commit().await?;
    Ok(Json(json!({"subject_ids": wanted})))
}

/// Drops every course when an account stops being a teacher; refuses while open classes
/// would be left without one.
pub async fn release_teacher(db: &mut PgConnection, user_id: Uuid) -> ApiResult<()> {
    let running: i64 = sqlx::query_scalar("SELECT count(*) FROM classrooms WHERE teacher_id = $1 AND NOT is_archived")
        .bind(user_id)
        .fetch_one(&mut *db)
        .await?;
    if running > 0 {
        return Err(ApiError::new(
            409,
            format!("Giáo viên còn {running} lớp đang mở. Hãy chuyển lớp cho giáo viên khác hoặc lưu trữ lớp trước."),
        ));
    }
    sqlx::query("DELETE FROM subject_teachers WHERE user_id = $1")
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(())
}
