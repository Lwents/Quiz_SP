//! Quizzes and the question bank.

pub mod model;
mod questions;
mod settings;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use quiz_domain::student_view::learner_config;
use quiz_domain::types::{AttemptStatus, Difficulty, QuizStatus, Role};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::HashMap;
use uuid::Uuid;

use self::model::{Placed, Question, Quiz};
use self::questions::QuestionInput;
use self::settings::{NewQuiz, QuizChanges, check_publishable, check_settings, free_slug};
use crate::features::accounts::user::User;
use crate::features::auth::session::{CurrentUser, Teacher};
use crate::features::courses::access::{self, Access};
use crate::features::courses::{Subject, Topic};
use crate::features::teaching::access::{
    QUIZ_SUBJECT, ensure_manages_quiz, ensure_manages_subject, ensure_reads_question, managed_quiz,
};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/quizzes", get(list).post(create))
        .route("/quizzes/{id}", get(detail).patch(update).delete(remove))
        .route("/quizzes/{id}/questions", post(create_question))
        .route("/quizzes/{id}/questions/reorder", put(reorder))
        .route(
            "/quizzes/{id}/questions/{sub}",
            post(add_question).delete(remove_question),
        )
        .merge(questions::routes())
}

fn not_found(message: &str) -> ApiError {
    ApiError::coded(404, "QUIZ_NOT_FOUND", message)
}

async fn managed(db: &mut PgConnection, user: &User, id: Uuid, missing: &str) -> ApiResult<Quiz> {
    let quiz = Quiz::find(db, id).await?.ok_or_else(|| not_found(missing))?;
    ensure_manages_quiz(db, user, id).await?;
    Ok(quiz)
}

struct Filters {
    subject_id: Option<Uuid>,
    topic_id: Option<Uuid>,
    difficulty: Option<Difficulty>,
    search: String,
    status: Option<QuizStatus>,
}

impl Payload for Filters {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            subject_id: f.optional("subject_id"),
            topic_id: f.optional("topic_id"),
            difficulty: f.optional("difficulty"),
            search: f.optional("search").unwrap_or_default(),
            status: f.optional("status_filter"),
        }
    }
}

#[derive(FromRow)]
struct ListRow {
    #[sqlx(flatten)]
    quiz: Quiz,
    question_count: i64,
    total_points: f64,
}

async fn list(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Query(f): Query<Filters>,
) -> ApiResult<Json<Vec<Value>>> {
    let mut db = app.db.acquire().await?;
    // Students see published quizzes of courses they have opened, teachers those of their courses.
    let student = user.is_student();
    let blocked: Vec<Uuid> = if student {
        access::blocked(&app, &mut db, &user).await?.into_iter().collect()
    } else {
        Vec::new()
    };
    let sql = format!(
        "SELECT q.*, (SELECT count(*) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
                (SELECT coalesce(sum(coalesce(nullif(qq.points_override, 0), 1.0)), 0.0)
                 FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS total_points
         FROM quizzes q
         WHERE ($1::uuid IS NULL OR {})
           AND NOT coalesce({QUIZ_SUBJECT} = ANY($2), false)
           AND ($3::quizstatus IS NULL OR q.status = $3)
           AND ($4::uuid IS NULL OR q.subject_id = $4)
           AND ($5::uuid IS NULL OR q.topic_id = $5)
           AND ($6::difficultylevel IS NULL OR q.difficulty = $6)
           AND ($7 = '' OR q.title ILIKE '%' || $7 || '%')
         ORDER BY q.created_at DESC",
        managed_quiz(1)
    );
    let rows: Vec<ListRow> = sqlx::query_as(&sql)
        .bind((user.role == Role::Teacher).then_some(user.id))
        .bind(blocked)
        .bind(if student { Some(QuizStatus::Published) } else { f.status })
        .bind(f.subject_id)
        .bind(f.topic_id)
        .bind(f.difficulty)
        .bind(f.search)
        .fetch_all(&mut *db)
        .await?;
    let ids = |pick: fn(&Quiz) -> Option<Uuid>| -> Vec<Uuid> { rows.iter().filter_map(|r| pick(&r.quiz)).collect() };
    let subjects: Vec<Subject> = sqlx::query_as("SELECT * FROM subjects WHERE id = ANY($1)")
        .bind(ids(|q| q.subject_id))
        .fetch_all(&mut *db)
        .await?;
    let topics: Vec<Topic> = sqlx::query_as("SELECT * FROM topics WHERE id = ANY($1)")
        .bind(ids(|q| q.topic_id))
        .fetch_all(&mut *db)
        .await?;
    let subjects: HashMap<Uuid, Value> = subjects
        .iter()
        .map(|s| {
            (
                s.id,
                s.view(Access {
                    locked: false,
                    open: true,
                }),
            )
        })
        .collect();
    let topics: HashMap<Uuid, Value> = topics.iter().map(|t| (t.id, t.view())).collect();
    let view = |row: &ListRow| {
        let mut out = row.quiz.staff_view();
        out["question_count"] = json!(row.question_count);
        out["total_points"] = json!(row.total_points);
        out["subject"] = json!(row.quiz.subject_id.and_then(|id| subjects.get(&id)));
        out["topic"] = json!(row.quiz.topic_id.and_then(|id| topics.get(&id)));
        out
    };
    Ok(Json(rows.iter().map(view).collect()))
}

fn with_questions(mut quiz: Value, questions: Vec<Value>, total_points: f64) -> Value {
    quiz["question_count"] = json!(questions.len());
    quiz["questions"] = Value::Array(questions);
    quiz["total_points"] = json!(total_points);
    quiz
}

async fn create(
    State(app): State<App>,
    Teacher(user): Teacher,
    Body(input): Body<NewQuiz>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut db = app.db.acquire().await?;
    ensure_manages_subject(&mut db, &user, input.subject_id).await?;
    let rules = settings::Rules {
        title: &input.title,
        subject_id: input.subject_id,
        topic_id: input.topic_id,
        duration_minutes: input.duration_minutes,
        pass_score: input.pass_score,
        max_attempts: input.max_attempts,
    };
    check_settings(&mut db, &rules).await?;
    if input.status == QuizStatus::Published {
        return Err(ApiError::coded(
            400,
            "EMPTY_QUIZ_PUBLISH",
            "Đề thi mới tạo chưa có câu hỏi nào, không thể để trạng thái PUBLISHED. Hãy lưu nháp (DRAFT) trước.",
        ));
    }
    let slug = free_slug(&mut db, &input.title, None).await?;
    let quiz: Quiz = sqlx::query_as(
        "INSERT INTO quizzes (id, title, slug, description, subject_id, topic_id, difficulty, duration_minutes, pass_score,
             max_attempts, shuffle_questions, shuffle_answers, show_answer_after_submit, allow_restart, status, created_by, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now(), now()) RETURNING *",
    )
    .bind(input.title)
    .bind(slug)
    .bind(input.description)
    .bind(input.subject_id)
    .bind(input.topic_id)
    .bind(input.difficulty)
    .bind(input.duration_minutes as i32)
    .bind(input.pass_score)
    .bind(input.max_attempts as i32)
    .bind(input.shuffle_questions)
    .bind(input.shuffle_answers)
    .bind(input.show_answer_after_submit)
    .bind(input.allow_restart)
    .bind(input.status)
    .bind(user.id)
    .fetch_one(&mut *db)
    .await
    .map_err(settings::slug_taken)?;
    Ok((
        StatusCode::CREATED,
        Json(with_questions(quiz.staff_view(), Vec::new(), 0.0)),
    ))
}

async fn detail(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let quiz = Quiz::find(&mut db, id)
        .await?
        .ok_or_else(|| not_found("Quiz not found"))?;
    if user.is_student() && quiz.status != QuizStatus::Published {
        return Err(ApiError::coded(403, "QUIZ_NOT_PUBLISHED", "This quiz is not available"));
    }
    access::ensure_quiz(&app, &mut db, &user, id).await?;
    detail_view(&app, &mut db, &user, &quiz).await.map(Json)
}

async fn detail_view(app: &App, db: &mut PgConnection, user: &User, quiz: &Quiz) -> ApiResult<Value> {
    let placed = Placed::of_quiz(db, quiz.id).await?;
    let total = placed.iter().map(Placed::points).sum();
    if !user.is_student() {
        return Ok(with_questions(
            quiz.staff_view(),
            placed.iter().map(Placed::full_view).collect(),
            total,
        ));
    }
    let learner = |p: &Placed| {
        let question = &p.question;
        let seed = format!("{}_{}", user.id, question.id);
        let config = learner_config(question.kind, &question.config(), &app.settings.secret_key, &seed);
        question.learner_view(config, p.points(), p.position)
    };
    Ok(with_questions(quiz.view(), placed.iter().map(learner).collect(), total))
}

async fn update(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Body(changes): Body<QuizChanges>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let quiz = managed(&mut db, &user, id, "Quiz not found").await?;
    if let Some(subject_id) = changes.subject_id
        && subject_id != quiz.subject_id
    {
        // Moving a quiz needs both courses, and only an administrator may leave it without one.
        ensure_manages_subject(&mut db, &user, subject_id).await?;
    }
    let title = changes.title.clone().unwrap_or_else(|| quiz.title.clone());
    let rules = settings::Rules {
        title: &title,
        subject_id: changes.subject_id.flatten().or(quiz.subject_id),
        topic_id: changes.topic_id.flatten().or(quiz.topic_id),
        duration_minutes: changes.duration_minutes.unwrap_or(quiz.duration_minutes.into()),
        pass_score: changes.pass_score.unwrap_or(quiz.pass_score),
        max_attempts: changes.max_attempts.unwrap_or(quiz.max_attempts.into()),
    };
    check_settings(&mut db, &rules).await?;
    let status = changes.status.unwrap_or(quiz.status);
    if status == QuizStatus::Published {
        check_publishable(&mut db, id).await?;
    }
    let slug = match changes.slug.filter(|s| !s.is_empty()) {
        Some(slug) => slug,
        None if changes.title.is_some() => free_slug(&mut db, &title, Some(id)).await?,
        None => quiz.slug,
    };
    let became_strict =
        (quiz.duration_minutes == 0 && rules.duration_minutes > 0) || (quiz.max_attempts == 0 && rules.max_attempts > 0);
    let allow_restart = changes
        .allow_restart
        .unwrap_or(if became_strict { false } else { quiz.allow_restart });
    let quiz: Quiz = sqlx::query_as(
        "UPDATE quizzes SET title = $2, slug = $3, description = $4, subject_id = $5, topic_id = $6, difficulty = $7,
             duration_minutes = $8, pass_score = $9, max_attempts = $10, shuffle_questions = $11, shuffle_answers = $12,
             show_answer_after_submit = $13, allow_restart = $14, status = $15, updated_at = now()
         WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(&title)
    .bind(slug)
    .bind(changes.description.unwrap_or(quiz.description))
    .bind(changes.subject_id.unwrap_or(quiz.subject_id))
    .bind(changes.topic_id.unwrap_or(quiz.topic_id))
    .bind(changes.difficulty.unwrap_or(quiz.difficulty))
    .bind(rules.duration_minutes as i32)
    .bind(rules.pass_score)
    .bind(rules.max_attempts as i32)
    .bind(changes.shuffle_questions.unwrap_or(quiz.shuffle_questions))
    .bind(changes.shuffle_answers.unwrap_or(quiz.shuffle_answers))
    .bind(
        changes
            .show_answer_after_submit
            .unwrap_or(quiz.show_answer_after_submit),
    )
    .bind(allow_restart)
    .bind(status)
    .fetch_one(&mut *db)
    .await
    .map_err(settings::slug_taken)?;
    detail_view(&app, &mut db, &user, &quiz).await.map(Json)
}

async fn remove(State(app): State<App>, Teacher(user): Teacher, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    managed(&mut tx, &user, id, "Quiz not found").await?;
    let attempts: i64 = sqlx::query_scalar("SELECT count(*) FROM attempts WHERE quiz_id = $1")
        .bind(id)
        .fetch_one(&mut *tx)
        .await?;
    if attempts > 0 {
        return Err(has_attempts(format!(
            "Bài thi này đã có {attempts} lượt làm bài của học sinh. Để bảo vệ kết quả và lịch sử học tập, không thể xóa cứng bài thi. Vui lòng chuyển trạng thái sang 'Lưu trữ' (ARCHIVED)."
        )));
    }
    sqlx::query("DELETE FROM quizzes WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

fn has_attempts(message: String) -> ApiError {
    ApiError::coded(400, "QUIZ_HAS_ATTEMPTS", message)
}

async fn finished_attempts(db: &mut PgConnection, quiz_id: Uuid) -> sqlx::Result<i64> {
    sqlx::query_scalar("SELECT count(*) FROM attempts WHERE quiz_id = $1 AND status <> $2")
        .bind(quiz_id)
        .bind(AttemptStatus::InProgress)
        .fetch_one(db)
        .await
}

struct Placement {
    order: Option<i64>,
    points_override: Option<f64>,
}

impl Payload for Placement {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            order: f.optional("order"),
            points_override: f.optional("points_override"),
        }
    }
}

/// Puts a question into a quiz, at the end unless an order is given. Returns the order used.
async fn place(db: &mut PgConnection, quiz_id: Uuid, question_id: Uuid, at: &Placement) -> sqlx::Result<i32> {
    sqlx::query_scalar(
        r#"INSERT INTO quiz_questions (id, quiz_id, question_id, "order", points_override, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2,
                   coalesce($3, (SELECT coalesce(max("order"), -1) + 1 FROM quiz_questions WHERE quiz_id = $1)),
                   $4, now(), now())
           RETURNING "order""#,
    )
    .bind(quiz_id)
    .bind(question_id)
    .bind(at.order.map(|o| o as i32))
    .bind(at.points_override)
    .fetch_one(db)
    .await
}

const NO_QUIZ: &str = "Không tìm thấy bài thi";

/// Creates a question and puts it into the quiz in one transaction, so no question is left without a quiz.
async fn create_question(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Query(at): Query<Placement>,
    Body(input): Body<QuestionInput>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut tx = app.db.begin().await?;
    managed(&mut tx, &user, id, NO_QUIZ).await?;
    let question = input.insert(&mut tx, user.id).await?;
    let order = place(&mut tx, id, question.id, &at).await?;
    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(question.full_view(at.points_override.unwrap_or(question.points), order)),
    ))
}

async fn add_question(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id, question_id]): Ids<2>,
    Query(at): Query<Placement>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let quiz = Quiz::find(&mut db, id).await?;
    let question = Question::find(&mut db, question_id).await?;
    if quiz.is_none() || question.is_none() {
        return Err(ApiError::coded(404, "NOT_FOUND", "Quiz or Question not found"));
    }
    ensure_manages_quiz(&mut db, &user, id).await?;
    ensure_reads_question(&mut db, &user, question_id).await?;
    let present: bool =
        sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM quiz_questions WHERE quiz_id = $1 AND question_id = $2)")
            .bind(id)
            .bind(question_id)
            .fetch_one(&mut *db)
            .await?;
    if present {
        return Ok(Json(json!({"message": "Question already in quiz"})));
    }
    let gone = || ApiError::coded(404, "NOT_FOUND", "Quiz or Question not found");
    let order = place(&mut db, id, question_id, &at)
        .await
        .map_err(|e| conflict(e, gone()))?;
    Ok(Json(
        json!({"message": "Question added to quiz successfully", "order": order}),
    ))
}

async fn remove_question(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id, question_id]): Ids<2>,
) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    managed(&mut tx, &user, id, NO_QUIZ).await?;
    let attempts = finished_attempts(&mut tx, id).await?;
    if attempts > 0 {
        return Err(has_attempts(format!(
            "Bài thi này đã có {attempts} lượt làm bài của học sinh. Để bảo vệ tính nhất quán của kết quả và xem lại bài thi, không thể gỡ câu hỏi khỏi đề thi."
        )));
    }
    sqlx::query("DELETE FROM quiz_questions WHERE quiz_id = $1 AND question_id = $2")
        .bind(id)
        .bind(question_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

struct Order(Vec<Uuid>);

impl Payload for Order {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.required("question_ids"))
    }
}

async fn reorder(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Body(Order(ids)): Body<Order>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    managed(&mut tx, &user, id, NO_QUIZ).await?;
    let attempts = finished_attempts(&mut tx, id).await?;
    if attempts > 0 {
        return Err(has_attempts(format!(
            "Bài thi này đã có {attempts} bài nộp của học sinh, không thể thay đổi thứ tự câu hỏi."
        )));
    }
    sqlx::query(
        r#"UPDATE quiz_questions qq SET "order" = o.position - 1, updated_at = now()
           FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position) WHERE qq.question_id = o.id AND qq.quiz_id = $1"#,
    )
    .bind(id)
    .bind(ids)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Questions reordered successfully"})))
}
