//! Staff let single students read the answer key of a quiz without taking it.
//! Teachers can do so only for students of their own classes.

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use quiz_domain::types::QuizStatus;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use serde_json::{Map, Value, json};
use sqlx::PgConnection;
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::auth::session::{CurrentUser, Staff};
use crate::features::courses::access;
use crate::features::quizzes::model::{Placed, Quiz};
use crate::features::teaching::access::{ensure_manages_quiz, quiz_subject, scope, taught_student};

const MAX_GRANTS: usize = 5000;
/// The only configuration that describes the right answer; import notes stay on the server.
const ANSWER_KEYS: [&str; 8] = [
    "image_url",
    "options",
    "correct",
    "accepted_answers",
    "correct_order",
    "items",
    "pairs",
    "tolerance",
];

pub fn routes() -> Router<App> {
    Router::new()
        .route("/answer-access/students", get(students))
        .route("/answer-access/mine", get(mine))
        .route("/answer-access/quiz/{id}", get(grants).put(set_grants))
        .route("/answer-access/quiz/{id}/answers", get(answers))
}

async fn find(db: &mut PgConnection, id: Uuid) -> ApiResult<Quiz> {
    Quiz::find(db, id)
        .await?
        .ok_or_else(|| ApiError::new(404, "Không tìm thấy đề."))
}

/// SQL condition on `u`: students the person in `$1` may give answers to, in the course in `$2`.
fn grantable() -> String {
    format!("u.role = 'STUDENT' AND {}", taught_student(1, 2))
}

struct QuizFilter(Option<Uuid>);

impl Payload for QuizFilter {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.optional("quiz_id"))
    }
}

async fn students(
    State(app): State<App>,
    Staff(staff): Staff,
    Query(QuizFilter(quiz_id)): Query<QuizFilter>,
) -> ApiResult<Json<Vec<Value>>> {
    let mut db = app.db.acquire().await?;
    let mut subject = None;
    if let Some(id) = quiz_id {
        find(&mut db, id).await?;
        ensure_manages_quiz(&mut db, &staff, id).await?;
        subject = quiz_subject(&mut db, id).await?;
    }
    let sql = format!(
        "SELECT u.id, u.email, u.full_name FROM users u
         WHERE {} AND u.is_active ORDER BY u.full_name LIMIT $3",
        grantable()
    );
    let rows: Vec<(Uuid, String, String)> = sqlx::query_as(&sql)
        .bind(scope(&staff))
        .bind(subject)
        .bind(MAX_GRANTS as i64)
        .fetch_all(&mut *db)
        .await?;
    let view = |(id, email, name): (Uuid, String, String)| json!({"id": id, "email": email, "full_name": name});
    Ok(Json(rows.into_iter().map(view).collect()))
}

async fn mine(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Value>> {
    let ids: Vec<Uuid> = sqlx::query_scalar("SELECT quiz_id FROM quiz_answer_access WHERE user_id = $1")
        .bind(user.id)
        .fetch_all(&app.db)
        .await?;
    Ok(Json(json!({"quiz_ids": ids})))
}

/// The grants of this quiz that concern students of this person.
async fn granted(db: &mut PgConnection, staff: &User, quiz_id: Uuid, subject: Option<Uuid>) -> sqlx::Result<Vec<Uuid>> {
    let sql = format!(
        "SELECT u.id FROM quiz_answer_access g JOIN users u ON u.id = g.user_id
         WHERE {} AND g.quiz_id = $3",
        grantable()
    );
    sqlx::query_scalar(&sql)
        .bind(scope(staff))
        .bind(subject)
        .bind(quiz_id)
        .fetch_all(db)
        .await
}

async fn grants(State(app): State<App>, Staff(staff): Staff, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    find(&mut db, id).await?;
    ensure_manages_quiz(&mut db, &staff, id).await?;
    let subject = quiz_subject(&mut db, id).await?;
    Ok(Json(json!({"user_ids": granted(&mut db, &staff, id, subject).await?})))
}

struct GrantList(Vec<Uuid>);

impl Payload for GrantList {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.list("user_ids", 0, MAX_GRANTS))
    }
}

/// Replaces the grants of the students this person is responsible for; other grants stay.
async fn set_grants(
    State(app): State<App>,
    Staff(staff): Staff,
    Ids([id]): Ids<1>,
    Body(GrantList(wanted)): Body<GrantList>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    find(&mut tx, id).await?;
    ensure_manages_quiz(&mut tx, &staff, id).await?;
    let subject = quiz_subject(&mut tx, id).await?;
    let sql = format!("SELECT u.id FROM users u WHERE {} AND u.id = ANY($3)", grantable());
    let allowed: Vec<Uuid> = sqlx::query_scalar(&sql)
        .bind(scope(&staff))
        .bind(subject)
        .bind(wanted)
        .fetch_all(&mut *tx)
        .await?;
    let mut dropped = granted(&mut tx, &staff, id, subject).await?;
    dropped.retain(|user| !allowed.contains(user));
    sqlx::query("DELETE FROM quiz_answer_access WHERE quiz_id = $1 AND user_id = ANY($2)")
        .bind(id)
        .bind(dropped)
        .execute(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO quiz_answer_access (id, quiz_id, user_id, granted_by, created_at, updated_at)
         SELECT gen_random_uuid(), $1, u.id, $3, now(), now() FROM unnest($2::uuid[]) AS u(id)
         ON CONFLICT ON CONSTRAINT uq_quiz_answer_access_quiz_user DO NOTHING",
    )
    .bind(id)
    .bind(&allowed)
    .bind(staff.id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(json!({"user_ids": allowed})))
}

async fn answers(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let quiz = find(&mut db, id).await?;
    if user.is_student() {
        let granted: bool =
            sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM quiz_answer_access WHERE quiz_id = $1 AND user_id = $2)")
                .bind(id)
                .bind(user.id)
                .fetch_one(&mut *db)
                .await?;
        if !granted || quiz.status != QuizStatus::Published {
            return Err(ApiError::new(403, "Bạn chưa được cấp quyền xem đáp án của đề này."));
        }
    }
    access::ensure_quiz(&app, &mut db, &user, id).await?;
    let view = |placed: &Placed| {
        let question = &placed.question;
        let config = question.config();
        let shown: Map<String, Value> = ANSWER_KEYS
            .iter()
            .filter_map(|k| config.get(*k).map(|v| (k.to_string(), v.clone())))
            .collect();
        json!({"id": question.id, "type": question.kind, "content": question.content,
            "explanation": question.explanation, "config": shown})
    };
    let questions: Vec<Value> = Placed::of_quiz(&mut db, id).await?.iter().map(view).collect();
    Ok(Json(
        json!({"id": quiz.id, "title": quiz.title, "questions": questions}),
    ))
}
