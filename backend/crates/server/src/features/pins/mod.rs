//! Questions a learner pinned during one attempt, to look at again with its result.
//! Quizzes share questions, so a pin belongs to the attempt and never to the question.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use sqlx::PgConnection;
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::attempts::model::Attempt;
use crate::features::auth::session::CurrentUser;

const MAX_PINS: usize = 500;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/pins/import", post(import))
        .route("/pins/attempt/{id}", get(list))
        .route("/pins/attempt/{id}/{sub}", put(pin).delete(unpin))
}

/// Pins the questions that really belong to the attempt's quiz and are not pinned yet.
async fn add(db: &mut PgConnection, attempt: &Attempt, questions: &[Uuid]) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO attempt_pins (id, attempt_id, question_id, created_at, updated_at)
         SELECT gen_random_uuid(), $1, qq.question_id, now(), now()
         FROM (SELECT DISTINCT question_id FROM quiz_questions WHERE quiz_id = $2 AND question_id = ANY($3)) qq
         WHERE NOT EXISTS (SELECT 1 FROM attempt_pins p WHERE p.attempt_id = $1 AND p.question_id = qq.question_id)
         LIMIT greatest(0, $4 - (SELECT count(*) FROM attempt_pins WHERE attempt_id = $1))
         ON CONFLICT DO NOTHING",
    )
    .bind(attempt.id)
    .bind(attempt.quiz_id)
    .bind(questions)
    .bind(MAX_PINS as i64)
    .execute(db)
    .await?;
    Ok(())
}

async fn list(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Vec<Uuid>>> {
    // Someone looking at another learner's result (a teacher) simply sees no pins.
    let ids = sqlx::query_scalar(
        "SELECT p.question_id FROM attempt_pins p JOIN attempts a ON a.id = p.attempt_id WHERE a.id = $1 AND a.user_id = $2",
    )
    .bind(id)
    .bind(user.id)
    .fetch_all(&app.db)
    .await?;
    Ok(Json(ids))
}

struct ImportItem {
    attempt_id: Uuid,
    question_ids: Vec<Uuid>,
}

impl Payload for ImportItem {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            attempt_id: f.required("attempt_id"),
            question_ids: f.list("question_ids", 0, MAX_PINS),
        }
    }
}

struct Import(Vec<ImportItem>);

impl Payload for Import {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.objects("items", 0, 100))
    }
}

/// Pins that were only kept in the browser, grouped by the attempt they were made in.
async fn import(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(Import(items)): Body<Import>,
) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    for item in items {
        if let Some(attempt) = Attempt::own(&mut tx, item.attempt_id, user.id).await? {
            add(&mut tx, &attempt, &item.question_ids).await?;
        }
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn own_attempt(db: &mut PgConnection, user: &User, id: Uuid) -> ApiResult<Attempt> {
    Attempt::own(db, id, user.id)
        .await?
        .ok_or_else(|| ApiError::new(404, "Không tìm thấy lượt làm bài."))
}

async fn pin(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id, question_id]): Ids<2>,
) -> ApiResult<StatusCode> {
    let mut db = app.db.acquire().await?;
    let attempt = own_attempt(&mut db, &user, id).await?;
    add(&mut db, &attempt, &[question_id]).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn unpin(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id, question_id]): Ids<2>,
) -> ApiResult<StatusCode> {
    let mut db = app.db.acquire().await?;
    own_attempt(&mut db, &user, id).await?;
    sqlx::query("DELETE FROM attempt_pins WHERE attempt_id = $1 AND question_id = $2")
        .bind(id)
        .bind(question_id)
        .execute(&mut *db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
