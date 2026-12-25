//! Grades attempts under a row lock and closes timed attempts without a browser.

use chrono::Utc;
use quiz_domain::python::round;
use quiz_domain::scoring::{is_blank, score};
use quiz_domain::student_view::question_in_attempt;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use serde_json::Value;
use sqlx::PgConnection;
use std::collections::HashMap;
use std::time::Duration;
use uuid::Uuid;

use super::model::{Answer, Attempt, not_found};
use crate::features::quizzes::model::{Placed, Quiz};

const SWEEP_EVERY: Duration = Duration::from_secs(5);
const SWEEP_LIMIT: i64 = 100;

/// The questions that belong to this attempt, in quiz order.
pub async fn questions(db: &mut PgConnection, attempt: &Attempt) -> sqlx::Result<Vec<Placed>> {
    let mut placed = Placed::of_quiz(db, attempt.quiz_id).await?;
    placed.retain(|p| question_in_attempt(&p.question.config(), attempt.quiz_id, attempt.started_at));
    Ok(placed)
}

/// Grades and closes an attempt inside the caller's transaction. An attempt that is already
/// closed, or not yet due when `only_if_expired` is set, comes back unchanged.
pub async fn finalize(db: &mut PgConnection, attempt_id: Uuid, only_if_expired: bool) -> ApiResult<Attempt> {
    let attempt = Attempt::lock(db, attempt_id).await?.ok_or_else(not_found)?;
    if !attempt.is_running() {
        return Ok(attempt);
    }
    let quiz = Quiz::find(db, attempt.quiz_id)
        .await?
        .ok_or_else(|| ApiError::internal("attempt without a quiz"))?;
    if only_if_expired && !attempt.is_overdue(&quiz) {
        return Ok(attempt);
    }
    let now = Utc::now();
    let submitted_at = attempt
        .submitted_at
        .unwrap_or_else(|| attempt.deadline(&quiz).map_or(now, |at| at.min(now)));
    let answers: HashMap<Uuid, Answer> = Answer::of_attempt(db, attempt_id)
        .await?
        .into_iter()
        .map(|a| (a.question_id, a))
        .collect();

    let (mut ids, mut scores, mut maxima, mut verdicts) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for placed in questions(db, &attempt).await? {
        let question = &placed.question;
        let points = placed.points();
        let given = answers.get(&question.id).map_or(&Value::Null, Answer::value);
        let (verdict, earned) = if is_blank(given) {
            ("false", 0.0)
        } else {
            let result = score(question.kind, &question.config(), given, points);
            (result.verdict(), result.score)
        };
        ids.push(question.id);
        scores.push(earned);
        maxima.push(points);
        verdicts.push(verdict);
    }
    sqlx::query(
        "UPDATE attempt_answers a SET score = r.score, max_score = r.max_score, is_correct = r.verdict, updated_at = now()
         FROM unnest($2::uuid[], $3::float8[], $4::float8[], $5::text[]) AS r(question_id, score, max_score, verdict)
         WHERE a.attempt_id = $1 AND a.question_id = r.question_id",
    )
    .bind(attempt_id)
    .bind(&ids)
    .bind(&scores)
    .bind(&maxima)
    .bind(&verdicts)
    .execute(&mut *db)
    .await?;
    // Questions left open get a row too, so the result shows them.
    sqlx::query(
        "INSERT INTO attempt_answers (id, attempt_id, question_id, answer, score, max_score, is_correct, created_at, updated_at)
         SELECT gen_random_uuid(), $1, r.question_id, NULL, r.score, r.max_score, r.verdict, now(), now()
         FROM unnest($2::uuid[], $3::float8[], $4::float8[], $5::text[]) AS r(question_id, score, max_score, verdict)
         WHERE NOT EXISTS (SELECT 1 FROM attempt_answers a WHERE a.attempt_id = $1 AND a.question_id = r.question_id)",
    )
    .bind(attempt_id)
    .bind(&ids)
    .bind(&scores)
    .bind(&maxima)
    .bind(&verdicts)
    .execute(&mut *db)
    .await?;
    let attempt = sqlx::query_as(
        "UPDATE attempts SET status = 'GRADED', submitted_at = $2, duration_seconds = $3, score = $4, max_score = $5,
             updated_at = now() WHERE id = $1 RETURNING *",
    )
    .bind(attempt_id)
    .bind(submitted_at)
    .bind(i32::try_from((submitted_at - attempt.started_at).num_seconds().max(0)).unwrap_or(i32::MAX))
    .bind(round(scores.iter().sum(), 2))
    .bind(round(maxima.iter().sum(), 2))
    .fetch_one(db)
    .await?;
    Ok(attempt)
}

/// `finalize` in a transaction of its own.
pub async fn close(app: &App, attempt_id: Uuid, only_if_expired: bool) -> ApiResult<Attempt> {
    let mut tx = app.db.begin().await?;
    let attempt = finalize(&mut tx, attempt_id, only_if_expired).await?;
    tx.commit().await?;
    Ok(attempt)
}

async fn close_overdue(app: &App) -> sqlx::Result<()> {
    let due: Vec<Uuid> = sqlx::query_scalar(
        "SELECT a.id FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
         WHERE a.status = 'IN_PROGRESS' AND q.duration_minutes > 0
           AND a.started_at + make_interval(mins => q.duration_minutes + a.extra_minutes) <= now()
         ORDER BY a.started_at, a.id LIMIT $1",
    )
    .bind(SWEEP_LIMIT)
    .fetch_all(&app.db)
    .await?;
    for id in due {
        // One attempt that cannot be graded must not keep the others open.
        if let Err(error) = close(app, id, true).await {
            tracing::error!("Unable to auto-submit expired attempt {id}: {error}");
        }
    }
    Ok(())
}

/// Runs for as long as the server does, starting with attempts left open before a restart.
pub async fn expiry_worker(app: App) {
    loop {
        if let Err(error) = close_overdue(&app).await {
            tracing::error!("Attempt expiry sweep failed; retrying on the next tick: {error}");
        }
        tokio::time::sleep(SWEEP_EVERY).await;
    }
}
