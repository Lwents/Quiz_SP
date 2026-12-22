//! The question bank. Teacher only: every answer here contains the answer key.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use quiz_domain::types::{Difficulty, QuestionType};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use serde_json::{Map, Value};
use sqlx::PgConnection;
use uuid::Uuid;

use super::model::Question;
use crate::features::auth::session::Teacher;
use crate::features::teaching::access::{ensure_edits_question, ensure_reads_question, visible_question};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/questions", get(list).post(create))
        .route("/questions/{id}", get(detail).patch(update).delete(remove))
}

pub struct QuestionInput {
    kind: QuestionType,
    title: Option<String>,
    content: String,
    points: f64,
    difficulty: Difficulty,
    config: Map<String, Value>,
    explanation: Option<String>,
}

impl Payload for QuestionInput {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            kind: f.required("type"),
            title: f.optional("title"),
            content: f.required("content"),
            points: f.or("points", 1.0),
            difficulty: f.or("difficulty", Difficulty::Medium),
            config: f.or("config", Map::new()),
            explanation: f.optional("explanation"),
        }
    }
}

impl QuestionInput {
    pub async fn insert(self, db: &mut PgConnection, author: Uuid) -> sqlx::Result<Question> {
        sqlx::query_as(
            "INSERT INTO questions (id, type, title, content, points, difficulty, config, explanation, created_by, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, now(), now()) RETURNING *",
        )
        .bind(self.kind)
        .bind(self.title)
        .bind(self.content)
        .bind(self.points)
        .bind(self.difficulty)
        .bind(Value::Object(self.config))
        .bind(self.explanation)
        .bind(author)
        .fetch_one(db)
        .await
    }
}

fn view(question: &Question) -> Value {
    question.full_view(question.points, 0)
}

struct Filters {
    kind: Option<QuestionType>,
    difficulty: Option<Difficulty>,
    search: String,
}

impl Payload for Filters {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            kind: f.optional("type"),
            difficulty: f.optional("difficulty"),
            search: f.optional("search").unwrap_or_default(),
        }
    }
}

async fn list(State(app): State<App>, Teacher(user): Teacher, Query(f): Query<Filters>) -> ApiResult<Json<Vec<Value>>> {
    let sql = format!(
        "SELECT qn.* FROM questions qn
         WHERE {} AND ($2::questiontype IS NULL OR qn.type = $2) AND ($3::difficultylevel IS NULL OR qn.difficulty = $3)
           AND ($4 = '' OR qn.content ILIKE '%' || $4 || '%')
         ORDER BY qn.created_at DESC",
        visible_question(1)
    );
    let questions: Vec<Question> = sqlx::query_as(&sql)
        .bind(user.id)
        .bind(f.kind)
        .bind(f.difficulty)
        .bind(f.search)
        .fetch_all(&app.db)
        .await?;
    Ok(Json(questions.iter().map(view).collect()))
}

async fn create(
    State(app): State<App>,
    Teacher(user): Teacher,
    Body(input): Body<QuestionInput>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let question = input.insert(&mut *app.db.acquire().await?, user.id).await?;
    Ok((StatusCode::CREATED, Json(view(&question))))
}

async fn find(db: &mut PgConnection, id: Uuid) -> ApiResult<Question> {
    Question::find(db, id)
        .await?
        .ok_or_else(|| ApiError::coded(404, "QUESTION_NOT_FOUND", "Question not found"))
}

async fn detail(State(app): State<App>, Teacher(user): Teacher, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let question = find(&mut db, id).await?;
    ensure_reads_question(&mut db, &user, id).await?;
    Ok(Json(view(&question)))
}

struct QuestionChanges {
    kind: Option<QuestionType>,
    title: Option<Option<String>>,
    content: Option<String>,
    points: Option<f64>,
    difficulty: Option<Difficulty>,
    config: Option<Map<String, Value>>,
    explanation: Option<Option<String>>,
}

impl Payload for QuestionChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            kind: f.optional("type"),
            title: f.patch("title"),
            content: f.optional("content"),
            points: f.optional("points"),
            difficulty: f.optional("difficulty"),
            config: f.optional("config"),
            explanation: f.patch("explanation"),
        }
    }
}

async fn update(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Body(changes): Body<QuestionChanges>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let question = find(&mut db, id).await?;
    ensure_edits_question(&mut db, &user, id, question.created_by).await?;
    let config = changes.config.map_or_else(|| question.config(), Value::Object);
    let question: Question = sqlx::query_as(
        "UPDATE questions SET type = $2, title = $3, content = $4, points = $5, difficulty = $6, config = $7,
             explanation = $8, updated_at = now() WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(changes.kind.unwrap_or(question.kind))
    .bind(changes.title.unwrap_or(question.title))
    .bind(changes.content.unwrap_or(question.content))
    .bind(changes.points.unwrap_or(question.points))
    .bind(changes.difficulty.unwrap_or(question.difficulty))
    .bind(config)
    .bind(changes.explanation.unwrap_or(question.explanation))
    .fetch_one(&mut *db)
    .await?;
    Ok(Json(view(&question)))
}

async fn remove(State(app): State<App>, Teacher(user): Teacher, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    let question = find(&mut tx, id).await?;
    ensure_edits_question(&mut tx, &user, id, question.created_by).await?;
    let answers: i64 = sqlx::query_scalar("SELECT count(*) FROM attempt_answers WHERE question_id = $1")
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
    if answers > 0 {
        return Err(ApiError::coded(
            400,
            "QUESTION_HAS_ATTEMPTS",
            format!(
                "Câu hỏi này đã được ghi nhận trong {answers} bài làm của học sinh. Không thể xóa để đảm bảo tính toàn vẹn của lịch sử và kết quả thi."
            ),
        ));
    }
    sqlx::query("DELETE FROM questions WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
