//! Taking a quiz: start or resume, save answers, submit and see the result.

pub mod lifecycle;
pub mod model;
pub mod wrong;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{delete, get, patch, post};
use axum::{Json, Router};
use chrono::Utc;
use quiz_domain::classwork::percentage;
use quiz_domain::python::Random;
use quiz_domain::scoring::is_blank;
use quiz_domain::student_view::learner_config;
use quiz_domain::types::QuizStatus;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use quiz_platform::time::{zulu, zulu_or_null};
use serde_json::{Value, json};
use sqlx::PgConnection;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use self::lifecycle::{close, finalize, questions};
use self::model::{Answer, Attempt, not_found};
use crate::features::accounts::user::User;
use crate::features::auth::session::CurrentUser;
use crate::features::courses::access;
use crate::features::quizzes::model::{Placed, Quiz};
use crate::features::teaching::access::can_review_attempt;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/attempts/quiz/{id}", post(start))
        .route("/attempts/quiz/{id}/in-progress", delete(discard))
        .route("/attempts/my-active", get(active))
        .merge(wrong::routes())
        .route("/attempts/{id}", get(state))
        .route("/attempts/{id}/progress", patch(progress))
        .route("/attempts/{id}/answers/{sub}", patch(save_answer))
        .route("/attempts/{id}/submit", post(submit))
        .route("/attempts/{id}/result", get(result))
}

fn students_only(user: &User, message: &str) -> ApiResult<()> {
    if user.is_student() {
        Ok(())
    } else {
        Err(ApiError::coded(403, "FORBIDDEN_ROLE", message))
    }
}

async fn finished(db: &mut PgConnection, quiz_id: Uuid, user_id: Uuid) -> sqlx::Result<i64> {
    sqlx::query_scalar("SELECT count(*) FROM attempts WHERE quiz_id = $1 AND user_id = $2 AND status <> 'IN_PROGRESS'")
        .bind(quiz_id)
        .bind(user_id)
        .fetch_one(db)
        .await
}

/// Two requests of one learner must not bypass `max_attempts` or open two attempts.
async fn take_turns(db: &mut PgConnection, user: &User) -> sqlx::Result<()> {
    sqlx::query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE")
        .bind(user.id)
        .execute(db)
        .await?;
    Ok(())
}

/// Starts an attempt, or resumes the unfinished one. The clock never pauses.
async fn start(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([quiz_id]): Ids<1>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    students_only(&user, "Chỉ sinh viên mới được tham gia làm bài thi")?;
    let mut tx = app.db.begin().await?;
    take_turns(&mut tx, &user).await?;
    let quiz = Quiz::find(&mut tx, quiz_id)
        .await?
        .ok_or_else(|| ApiError::coded(404, "QUIZ_NOT_FOUND", "Quiz not found"))?;
    if quiz.status != QuizStatus::Published {
        return Err(ApiError::coded(403, "QUIZ_NOT_PUBLISHED", "Quiz is not published"));
    }
    access::ensure_quiz(&app, &mut tx, &user, quiz_id).await?;
    let limit = i64::from(quiz.max_attempts);
    let exceeded = |message: String| Err(ApiError::coded(400, "MAX_ATTEMPTS_EXCEEDED", message));
    if limit > 0 && finished(&mut tx, quiz_id, user.id).await? >= limit {
        return exceeded(format!("Maximum allowed attempts ({limit}) reached"));
    }
    let mut attempt: Option<Attempt> = sqlx::query_as(
        "SELECT * FROM attempts WHERE quiz_id = $1 AND user_id = $2 AND status = 'IN_PROGRESS' ORDER BY started_at LIMIT 1",
    )
    .bind(quiz_id)
    .bind(user.id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(overdue) = attempt.as_ref().filter(|a| a.is_overdue(&quiz)) {
        attempt = Some(finalize(&mut tx, overdue.id, true).await?).filter(Attempt::is_running);
        if attempt.is_none() && limit > 0 && finished(&mut tx, quiz_id, user.id).await? >= limit {
            tx.commit().await?;
            return exceeded(format!(
                "Bài làm trước đó đã hết giờ và được tự động nộp. Bạn đã đạt tối đa ({limit}) lượt làm bài."
            ));
        }
    }
    let is_resumed = attempt.is_some();
    let attempt =
        match attempt {
            Some(attempt) => attempt,
            None => sqlx::query_as(
                "INSERT INTO attempts (id, user_id, quiz_id, started_at, status, score, max_score, duration_seconds,
                                       extra_minutes, created_at, updated_at)
                 VALUES (gen_random_uuid(), $1, $2, $3, 'IN_PROGRESS', 0, 0, 0, 0, now(), now()) RETURNING *",
            )
            .bind(user.id)
            .bind(quiz_id)
            .bind(Utc::now())
            .fetch_one(&mut *tx)
            .await?,
        };
    let questions = questions(&mut tx, &attempt).await?;
    let (existing_answers, pinned_ids) = if is_resumed {
        let answers = Answer::of_attempt(&mut tx, attempt.id).await?;
        let pins: Vec<Uuid> = sqlx::query_scalar("SELECT question_id FROM attempt_pins WHERE attempt_id = $1")
            .bind(attempt.id)
            .fetch_all(&mut *tx)
            .await?;
        (answers, pins)
    } else {
        (Vec::new(), Vec::new())
    };
    let duration_seconds = if is_resumed {
        (Utc::now() - attempt.started_at).num_seconds().max(0)
    } else {
        0
    };
    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(json!({
            "id": attempt.id, "quiz_id": quiz.id, "started_at": zulu(attempt.started_at), "status": attempt.status,
            "duration_minutes": attempt.minutes(&quiz), "duration_seconds": duration_seconds,
            "answers": existing_answers.iter().map(Answer::view).collect::<Vec<_>>(),
            "pinned_question_ids": pinned_ids,
            "questions": learner_questions(&app, &quiz, &attempt, questions),
        })),
    ))
}

/// Shuffled the same way every time the same attempt is opened.
fn learner_questions(app: &App, quiz: &Quiz, attempt: &Attempt, mut questions: Vec<Placed>) -> Vec<Value> {
    if quiz.shuffle_questions {
        Random::new(attempt.id.to_string().as_bytes()).shuffle(&mut questions);
    }
    let view = |(index, placed): (usize, &Placed)| {
        let question = &placed.question;
        let seed = format!("{}_{}", attempt.id, question.id);
        let mut config = learner_config(question.kind, &question.config(), &app.settings.secret_key, &seed);
        if quiz.shuffle_answers
            && let Some(options) = config.get_mut("options").and_then(Value::as_array_mut)
        {
            Random::new(seed.as_bytes()).shuffle(options);
        }
        question.learner_view(config, placed.points(), index as i32)
    };
    questions.iter().enumerate().map(view).collect()
}

/// Throws away the unfinished attempt with its answers and pins, so the next start is a fresh one.
/// Refused when the quiz disables restart (default for timed or attempt-limited exams).
async fn discard(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([quiz_id]): Ids<1>,
) -> ApiResult<StatusCode> {
    students_only(&user, "Chỉ sinh viên mới được làm lại bài thi")?;
    let mut tx = app.db.begin().await?;
    take_turns(&mut tx, &user).await?;
    let quiz = Quiz::find(&mut tx, quiz_id)
        .await?
        .ok_or_else(|| ApiError::coded(404, "QUIZ_NOT_FOUND", "Quiz not found"))?;
    access::ensure_quiz(&app, &mut tx, &user, quiz_id).await?;
    if !quiz.allow_restart {
        return Err(ApiError::coded(
            403,
            "RESTART_NOT_ALLOWED",
            "Đề này không cho phép hủy bài đang làm dở để làm lại từ đầu.",
        ));
    }
    // Close any already-overdue attempt first so an expired timed attempt can never be erased.
    let running: Option<Attempt> = sqlx::query_as(
        "SELECT * FROM attempts WHERE quiz_id = $1 AND user_id = $2 AND status = 'IN_PROGRESS' ORDER BY started_at LIMIT 1",
    )
    .bind(quiz_id)
    .bind(user.id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(attempt) = running
        && attempt.is_overdue(&quiz)
    {
        finalize(&mut tx, attempt.id, true).await?;
        tx.commit().await?;
        return Err(ApiError::coded(
            400,
            "TIME_EXPIRED",
            "Bài làm trước đó đã hết giờ và được tự động nộp.",
        ));
    }
    sqlx::query("DELETE FROM attempts WHERE quiz_id = $1 AND user_id = $2 AND status = 'IN_PROGRESS'")
        .bind(quiz_id)
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Quizzes with an unfinished attempt.
async fn active(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<HashSet<Uuid>>> {
    if !user.is_student() {
        return Ok(Json(HashSet::new()));
    }
    let running: Vec<Attempt> = sqlx::query_as("SELECT * FROM attempts WHERE user_id = $1 AND status = 'IN_PROGRESS'")
        .bind(user.id)
        .fetch_all(&app.db)
        .await?;
    let mut quizzes = HashSet::new();
    for attempt in running {
        // Closes the ones whose time ran out while the learner was away.
        if close(&app, attempt.id, true).await?.is_running() {
            quizzes.insert(attempt.quiz_id);
        }
    }
    Ok(Json(quizzes))
}

struct Progress(Option<i64>);

impl Payload for Progress {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.optional_int("duration_seconds", 0, 31_536_000))
    }
}

async fn progress(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
    Body(Progress(seconds)): Body<Progress>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được cập nhật tiến độ làm bài")?;
    let mut tx = app.db.begin().await?;
    let attempt = Attempt::lock(&mut tx, id).await?.filter(|a| a.user_id == user.id);
    let attempt = attempt.ok_or_else(|| ApiError::new(404, "Attempt not found"))?;
    if !attempt.is_running() {
        return Err(ApiError::new(400, "Attempt not in progress"));
    }
    let quiz = Quiz::find(&mut tx, attempt.quiz_id)
        .await?
        .ok_or_else(|| ApiError::new(404, "Attempt not found"))?;
    let seconds = attempt.duration_seconds.max(seconds.unwrap_or(0) as i32);
    sqlx::query("UPDATE attempts SET duration_seconds = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(seconds)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(
        json!({"status": "ok", "duration_seconds": seconds, "duration_minutes": attempt.minutes(&quiz)}),
    ))
}

async fn state(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let mut attempt = Attempt::find(&mut db, id).await?.ok_or_else(not_found)?;
    if attempt.user_id != user.id && !can_review_attempt(&mut db, &user, id).await? {
        return Err(ApiError::coded(403, "FORBIDDEN", "You cannot access this attempt"));
    }
    let answers = Answer::of_attempt(&mut db, id).await?;
    drop(db);
    if attempt.is_running() {
        attempt = close(&app, id, true).await?;
    }
    let seconds = if attempt.is_running() {
        (Utc::now() - attempt.started_at).num_seconds()
    } else {
        i64::from(attempt.duration_seconds)
    };
    Ok(Json(json!({
        "id": attempt.id, "quiz_id": attempt.quiz_id, "started_at": zulu(attempt.started_at),
        "submitted_at": zulu_or_null(attempt.submitted_at), "status": attempt.status, "duration_seconds": seconds,
        "answers": answers.iter().map(Answer::view).collect::<Vec<_>>(),
    })))
}

struct AnswerInput(Value);

const MAX_ANSWER_BYTES: usize = 64 * 1024;

impl Payload for AnswerInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let answer: Value = f.required("answer");
        if answer.to_string().len() > MAX_ANSWER_BYTES {
            f.reject("answer", "Answer exceeds 64 KiB");
        }
        Self(answer)
    }
}

async fn save_answer(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id, question_id]): Ids<2>,
    Body(AnswerInput(answer)): Body<AnswerInput>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được lưu đáp án bài thi")?;
    let mut tx = app.db.begin().await?;
    let attempt = Attempt::lock(&mut tx, id).await?.ok_or_else(not_found)?;
    if attempt.user_id != user.id {
        return Err(ApiError::coded(403, "FORBIDDEN", "Forbidden"));
    }
    if !attempt.is_running() {
        return Err(ApiError::coded(
            400,
            "ATTEMPT_ALREADY_CLOSED",
            "Attempt is already submitted",
        ));
    }
    // The same deadline as the expiry worker.
    if !finalize(&mut tx, id, true).await?.is_running() {
        tx.commit().await?;
        return Err(ApiError::coded(
            400,
            "TIME_EXPIRED",
            "Thời gian làm bài thi đã kết thúc",
        ));
    }
    if !questions(&mut tx, &attempt)
        .await?
        .iter()
        .any(|p| p.question.id == question_id)
    {
        return Err(ApiError::new(404, "Question does not belong to this quiz"));
    }
    let updated: Option<Answer> = sqlx::query_as(
        "UPDATE attempt_answers SET answer = $3, updated_at = now() WHERE attempt_id = $1 AND question_id = $2 RETURNING *",
    )
    .bind(id)
    .bind(question_id)
    .bind(&answer)
    .fetch_optional(&mut *tx)
    .await?;
    let saved = match updated {
        Some(saved) => saved,
        None => {
            sqlx::query_as(
                "INSERT INTO attempt_answers (id, attempt_id, question_id, answer, score, max_score, created_at, updated_at)
                 VALUES (gen_random_uuid(), $1, $2, $3, 0, 1, now(), now()) RETURNING *",
            )
            .bind(id)
            .bind(question_id)
            .bind(&answer)
            .fetch_one(&mut *tx)
            .await?
        }
    };
    tx.commit().await?;
    Ok(Json(saved.view()))
}

struct Submission {
    /// Sent by the browser's own timer: refused while the server still sees time left.
    automatic: bool,
}

impl Payload for Submission {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            automatic: f.or("automatic", false),
        }
    }
}

async fn submit(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
    Query(submission): Query<Submission>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được nộp bài thi")?;
    let mut db = app.db.acquire().await?;
    let attempt = Attempt::find(&mut db, id).await?.ok_or_else(not_found)?;
    if attempt.user_id != user.id {
        return Err(ApiError::coded(
            403,
            "FORBIDDEN",
            "Bạn không có quyền nộp bài thi của người khác",
        ));
    }
    // Submitting twice simply shows the result again.
    let attempt = close(&app, id, submission.automatic).await?;
    if attempt.is_running() {
        let quiz = Quiz::find(&mut db, attempt.quiz_id).await?.ok_or_else(not_found)?;
        return Err(ApiError::with_detail(
            409,
            json!({"duration_minutes": attempt.minutes(&quiz)}),
        ));
    }
    result_view(&mut db, &user, &attempt).await.map(Json)
}

async fn result(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let attempt = Attempt::find(&mut db, id).await?.ok_or_else(not_found)?;
    if attempt.user_id != user.id && !can_review_attempt(&mut db, &user, id).await? {
        return Err(ApiError::coded(403, "FORBIDDEN", "Forbidden"));
    }
    if attempt.is_running() {
        return Err(ApiError::new(409, "Submit the attempt before viewing results"));
    }
    result_view(&mut db, &user, &attempt).await.map(Json)
}

async fn result_view(db: &mut PgConnection, user: &User, attempt: &Attempt) -> ApiResult<Value> {
    let quiz = Quiz::find(db, attempt.quiz_id).await?.ok_or_else(not_found)?;
    let questions = questions(db, attempt).await?;
    let answers: HashMap<Uuid, Answer> = Answer::of_attempt(db, attempt.id)
        .await?
        .into_iter()
        .map(|a| (a.question_id, a))
        .collect();
    let (mut correct, mut incorrect, mut unanswered) = (0, 0, 0);
    for placed in &questions {
        let answer = answers.get(&placed.question.id).filter(|a| !is_blank(a.value()));
        match answer.and_then(|a| a.is_correct.as_deref()) {
            Some("true") => correct += 1,
            Some("false" | "partial") => incorrect += 1,
            _ => unanswered += 1,
        }
    }
    let may_review = quiz.show_answer_after_submit || can_review_attempt(db, user, attempt.id).await?;
    let review = may_review.then(|| {
        let item = |placed: &Placed| {
            let answer = answers.get(&placed.question.id);
            json!({
                "question": placed.full_view(), "user_answer": answer.map(Answer::value),
                "is_correct": answer.map_or(Some("false"), |a| a.is_correct.as_deref()),
                "score": answer.map_or(0.0, |a| a.score), "max_score": placed.points(),
            })
        };
        questions.iter().map(item).collect::<Vec<_>>()
    });
    let percentage = percentage(attempt.score, attempt.max_score);
    Ok(json!({
        "id": attempt.id, "quiz_id": quiz.id, "quiz_title": quiz.title, "started_at": zulu(attempt.started_at),
        "submitted_at": zulu_or_null(attempt.submitted_at), "duration_seconds": attempt.duration_seconds,
        "score": attempt.score, "max_score": attempt.max_score, "percentage": percentage,
        "passed": quiz.pass_score == 0.0 || percentage >= quiz.pass_score / 10.0 * 100.0,
        "total_questions": questions.len(), "correct_count": correct, "incorrect_count": incorrect,
        "unanswered_count": unanswered, "questions_review": review,
    }))
}
