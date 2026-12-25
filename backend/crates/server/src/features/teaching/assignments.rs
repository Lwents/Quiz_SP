//! Quizzes given to a class, with an optional deadline.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{patch, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::types::QuizStatus;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Body, Ids, Moment, Payload, Reader};
use quiz_platform::time::iso_or_null;
use serde_json::{Value, json};
use uuid::Uuid;

use super::access::quiz_subject;
use super::classrooms::Classroom;
use super::classwork::Assignment;
use crate::features::auth::session::Teacher;
use crate::features::quizzes::model::Quiz;

pub fn routes() -> Router<App> {
    Router::new().route("/classrooms/{id}/assignments", post(assign)).route(
        "/classrooms/{id}/assignments/{sub}",
        patch(change_due_date).delete(withdraw),
    )
}

fn due_at(f: &mut Reader<'_>) -> Option<DateTime<Utc>> {
    match f.optional("due_at") {
        Some(Moment::At(at)) => Some(at),
        Some(Moment::Unzoned) => {
            f.reject("due_at", "Hạn nộp phải có múi giờ");
            None
        }
        None => None,
    }
}

struct NewAssignment {
    quiz_id: Uuid,
    due_at: Option<DateTime<Utc>>,
}

impl Payload for NewAssignment {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            quiz_id: f.required("quiz_id"),
            due_at: due_at(f),
        }
    }
}

async fn assign(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Body(input): Body<NewAssignment>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut tx = app.db.begin().await?;
    let class = Classroom::managed(&mut tx, &user, id).await?;
    class.ensure_open()?;
    let quiz = Quiz::find(&mut tx, input.quiz_id).await?;
    let subject = quiz_subject(&mut tx, input.quiz_id).await?;
    let Some(quiz) = quiz.filter(|_| subject == Some(class.subject_id)) else {
        return Err(ApiError::new(400, "Đề này không thuộc môn của lớp."));
    };
    if quiz.status != QuizStatus::Published {
        return Err(ApiError::new(400, "Chỉ giao được đề đã xuất bản."));
    }
    let new: Uuid = sqlx::query_scalar(
        "INSERT INTO classroom_assignments (id, classroom_id, quiz_id, due_at, assigned_by, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, now(), now()) RETURNING id",
    )
    .bind(id)
    .bind(quiz.id)
    .bind(input.due_at)
    .bind(user.id)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| conflict(e, ApiError::new(409, "Đề này đã được giao cho lớp.")))?;
    let assignments = Assignment::of_classes(&mut tx, &[id]).await?;
    tx.commit().await?;
    let created = assignments
        .iter()
        .find(|a| a.id == new)
        .map(Assignment::view)
        .unwrap_or_default();
    Ok((StatusCode::CREATED, Json(created)))
}

fn no_assignment() -> ApiError {
    ApiError::new(404, "Không tìm thấy bài đã giao.")
}

struct DueDate(Option<DateTime<Utc>>);

impl Payload for DueDate {
    fn read(f: &mut Reader<'_>) -> Self {
        // Must be sent; `null` removes the deadline.
        if !f.has("due_at") {
            f.required::<Moment>("due_at");
        }
        Self(due_at(f))
    }
}

async fn change_due_date(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id, assignment_id]): Ids<2>,
    Body(DueDate(due_at)): Body<DueDate>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?;
    let done = sqlx::query(
        "UPDATE classroom_assignments SET due_at = $3, updated_at = now() WHERE id = $1 AND classroom_id = $2",
    )
    .bind(assignment_id)
    .bind(id)
    .bind(due_at)
    .execute(&mut *tx)
    .await?;
    if done.rows_affected() == 0 {
        return Err(no_assignment());
    }
    tx.commit().await?;
    Ok(Json(json!({"id": assignment_id, "due_at": iso_or_null(due_at)})))
}

async fn withdraw(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id, assignment_id]): Ids<2>,
) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?;
    let done = sqlx::query("DELETE FROM classroom_assignments WHERE id = $1 AND classroom_id = $2")
        .bind(assignment_id)
        .bind(id)
        .execute(&mut *tx)
        .await?;
    if done.rows_affected() == 0 {
        return Err(no_assignment());
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
