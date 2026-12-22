//! Learners read questions without a verified answer key and propose answers; staff review them.
//!
//! Open questions belong to a non-archived quiz of a course the learner may open. Only
//! presentation fields leave the server; accepting a proposal writes it into the answer key.

use axum::extract::State;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::answer_key::{accepted_explanation, apply, describe, is_open, matching_sides, normalize};
use quiz_domain::python::truthy;
use quiz_domain::student_view::learner_config;
use quiz_domain::types::{QuestionType, SuggestionStatus};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use quiz_platform::time::iso;
use serde_json::{Map, Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::HashMap;
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::auth::session::{CurrentUser, Teacher};
use crate::features::courses::access::blocked;
use crate::features::quizzes::model::Question;
use crate::features::teaching::access::{QUIZ_SUBJECT, ensure_edits_question, visible_question};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/answer-suggestions", get(list))
        .route("/answer-suggestions/open", get(open_questions))
        .route("/answer-suggestions/questions/{id}", post(suggest))
        .route("/answer-suggestions/questions/{id}/verify", post(verify))
        .route("/answer-suggestions/verification/{id}", get(verification))
        .route("/answer-suggestions/{id}/accept", post(accept))
        .route("/answer-suggestions/{id}/reject", post(reject))
}

#[derive(FromRow)]
struct OpenQuestion {
    #[sqlx(flatten)]
    question: Question,
    quiz_id: Uuid,
    quiz_title: String,
    subject_name: Option<String>,
    suggestion_count: i64,
}

/// Open questions this user may read, in quiz order; only `question_id` when given.
async fn open_rows(
    app: &App,
    db: &mut PgConnection,
    user: &User,
    question_id: Option<Uuid>,
) -> sqlx::Result<Vec<OpenQuestion>> {
    let blocked: Vec<Uuid> = blocked(app, db, user).await?.into_iter().collect();
    let sql = format!(
        r#"SELECT qn.*, q.id AS quiz_id, q.title AS quiz_title,
                  (SELECT s.name FROM subjects s WHERE s.id = q.subject_id) AS subject_name,
                  (SELECT count(*) FROM answer_suggestions a WHERE a.question_id = qn.id) AS suggestion_count
           FROM questions qn JOIN quiz_questions qq ON qq.question_id = qn.id JOIN quizzes q ON q.id = qq.quiz_id
           WHERE q.status <> 'ARCHIVED' AND qn.config->>'answer_source' = 'unverified'
             AND ($1::uuid IS NULL OR qn.id = $1) AND NOT coalesce({QUIZ_SUBJECT} = ANY($2), false)
           ORDER BY q.title, qq."order""#
    );
    sqlx::query_as(&sql).bind(question_id).bind(blocked).fetch_all(db).await
}

fn shown_config(app: &App, question: &Question) -> Map<String, Value> {
    let config = question.config();
    let mut shown = learner_config(
        question.kind,
        &config,
        &app.settings.secret_key,
        &question.id.to_string(),
    );
    if question.kind == QuestionType::Matching && !shown.get("left_items").is_some_and(truthy) {
        let (left, mut right) = matching_sides(&config);
        right.sort_by_key(quiz_domain::python::text);
        shown.insert("left_items".into(), left.into());
        shown.insert("right_items".into(), right.into());
    }
    shown
}

async fn open_questions(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let rows = open_rows(&app, &mut db, &user, None).await?;
    let own: Vec<(Uuid, Value, Option<String>, SuggestionStatus)> =
        sqlx::query_as("SELECT question_id, answer, note, status FROM answer_suggestions WHERE user_id = $1")
            .bind(user.id)
            .fetch_all(&mut *db)
            .await?;
    let own: HashMap<Uuid, _> = own
        .into_iter()
        .map(|(id, answer, note, status)| (id, (answer, note, status)))
        .collect();
    let mut groups: Vec<(Uuid, Value, Vec<Value>)> = Vec::new();
    for row in &rows {
        let question = &row.question;
        let mine = own.get(&question.id).map(|(answer, note, status)| {
            json!({"answer": answer, "note": note, "status": status,
                "answer_text": describe(question.kind, &question.config(), answer)})
        });
        let view = json!({
            "id": question.id, "type": question.kind, "content": question.content, "config": shown_config(&app, question),
            // For unverified questions the explanation only lists answers already graded wrong.
            "explanation": question.explanation, "auto_verify": false, "my_verification": null,
            "suggestion_count": row.suggestion_count, "my_suggestion": mine,
        });
        match groups.iter_mut().find(|(id, ..)| *id == row.quiz_id) {
            Some((.., questions)) => questions.push(view),
            None => {
                let head =
                    json!({"quiz_id": row.quiz_id, "quiz_title": row.quiz_title, "subject_name": row.subject_name});
                groups.push((row.quiz_id, head, vec![view]));
            }
        }
    }
    let groups = groups.into_iter().map(|(_, mut group, questions)| {
        group["questions"] = questions.into();
        group
    });
    Ok(Json(json!({"total": rows.len(), "groups": groups.collect::<Vec<_>>()})))
}

struct Proposal {
    answer: Value,
    note: Option<String>,
}

impl Payload for Proposal {
    fn read(f: &mut Reader<'_>) -> Self {
        let note = f
            .optional_text("note", 0, 500)
            .map(|n| n.trim().to_owned())
            .filter(|n| !n.is_empty());
        Self {
            answer: f.required("answer"),
            note,
        }
    }
}

fn invalid_answer(message: String) -> ApiError {
    ApiError::coded(422, "INVALID_ANSWER", message)
}

async fn suggest(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
    Body(proposal): Body<Proposal>,
) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("answer-suggestion:{}", user.id), 30, 60)?;
    let mut tx = app.db.begin().await?;
    let readable = !open_rows(&app, &mut tx, &user, Some(id)).await?.is_empty();
    let question = Question::lock(&mut tx, id)
        .await?
        .filter(|question| readable && is_open(&question.config()))
        .ok_or_else(|| ApiError::coded(404, "QUESTION_NOT_OPEN", "Câu hỏi không còn nhận đề xuất đáp án."))?;
    let config = question.config();
    let answer = normalize(question.kind, &config, &proposal.answer).map_err(invalid_answer)?;
    sqlx::query(
        "INSERT INTO answer_suggestions (id, question_id, user_id, answer, note, status, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'PENDING', now(), now())
         ON CONFLICT ON CONSTRAINT uq_answer_suggestion_question_user DO UPDATE
         SET answer = excluded.answer, note = excluded.note, status = 'PENDING', reviewed_by = NULL, reviewed_at = NULL,
             updated_at = now()",
    )
    .bind(id)
    .bind(user.id)
    .bind(&answer)
    .bind(proposal.note)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    let text = describe(question.kind, &config, &answer);
    Ok(Json(
        json!({"status": SuggestionStatus::Pending, "answer": answer, "answer_text": text}),
    ))
}

/// Checking answers on another website is not part of this server.
async fn verify(_: CurrentUser, _: Ids<1>) -> ApiError {
    ApiError::new(503, "Công cụ kiểm chứng trên Learning2ne1 chưa được bật.")
}

/// The outcome of a check made in the past.
async fn verification(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let job: Option<(String, i32, Option<String>)> =
        sqlx::query_as("SELECT status, scanned, message FROM answer_verifications WHERE id = $1 AND user_id = $2")
            .bind(id)
            .bind(user.id)
            .fetch_optional(&app.db)
            .await?;
    let (status, scanned, message) = job.ok_or_else(|| ApiError::new(404, "Không tìm thấy phiên kiểm chứng."))?;
    Ok(Json(
        json!({"id": id, "status": status, "scanned": scanned, "max_rounds": 20, "message": message}),
    ))
}

struct StatusFilter(Option<SuggestionStatus>);

impl Payload for StatusFilter {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.optional("status_filter"))
    }
}

#[derive(FromRow)]
struct Suggested {
    #[sqlx(flatten)]
    question: Question,
    suggestion_id: Uuid,
    status: SuggestionStatus,
    suggested_at: DateTime<Utc>,
    changed_at: DateTime<Utc>,
    note: Option<String>,
    answer: Value,
    full_name: String,
    email: String,
    quizzes: Vec<String>,
}

async fn list(
    State(app): State<App>,
    Teacher(staff): Teacher,
    Query(StatusFilter(status)): Query<StatusFilter>,
) -> ApiResult<Json<Vec<Value>>> {
    let sql = format!(
        "SELECT qn.*, s.id AS suggestion_id, s.status, s.created_at AS suggested_at, s.updated_at AS changed_at, s.note,
                s.answer, u.full_name, u.email,
                ARRAY(SELECT z.title FROM quizzes z JOIN quiz_questions qq ON qq.quiz_id = z.id WHERE qq.question_id = qn.id) AS quizzes
         FROM answer_suggestions s JOIN questions qn ON qn.id = s.question_id JOIN users u ON u.id = s.user_id
         WHERE {} AND ($2::suggestionstatus IS NULL OR s.status = $2) ORDER BY s.updated_at DESC LIMIT 500",
        visible_question(1)
    );
    let rows: Vec<Suggested> = sqlx::query_as(&sql)
        .bind(staff.id)
        .bind(status)
        .fetch_all(&app.db)
        .await?;
    let view = |row: &Suggested| {
        let question = &row.question;
        let config = question.config();
        json!({
            "id": row.suggestion_id, "status": row.status, "created_at": iso(row.suggested_at), "updated_at": iso(row.changed_at),
            "note": row.note, "answer": row.answer, "answer_text": describe(question.kind, &config, &row.answer),
            "user": {"full_name": row.full_name, "email": row.email},
            "question": {
                "id": question.id, "type": question.kind, "content": question.content, "image_url": config["image_url"],
                "explanation": question.explanation, "still_open": is_open(&config), "quizzes": row.quizzes,
            },
        })
    };
    Ok(Json(rows.iter().map(view).collect()))
}

/// The suggestion's answer and its question, locked, once this person may edit that question.
async fn reviewable(db: &mut PgConnection, staff: &User, id: Uuid) -> ApiResult<(Value, Question)> {
    let missing = || ApiError::coded(404, "SUGGESTION_NOT_FOUND", "Không tìm thấy đề xuất.");
    let row: Option<(Uuid, Value)> = sqlx::query_as("SELECT question_id, answer FROM answer_suggestions WHERE id = $1")
        .bind(id)
        .fetch_optional(&mut *db)
        .await?;
    let (question_id, answer) = row.ok_or_else(missing)?;
    let question = Question::lock(db, question_id).await?.ok_or_else(missing)?;
    ensure_edits_question(db, staff, question_id, question.created_by).await?;
    Ok((answer, question))
}

async fn close(db: &mut PgConnection, id: Uuid, status: SuggestionStatus, staff: &User) -> sqlx::Result<()> {
    sqlx::query("UPDATE answer_suggestions SET status = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(status)
        .bind(staff.id)
        .execute(db)
        .await?;
    Ok(())
}

async fn accept(State(app): State<App>, Teacher(staff): Teacher, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let (answer, question) = reviewable(&mut tx, &staff, id).await?;
    let config = question.config();
    if !is_open(&config) {
        return Err(ApiError::new(409, "Câu hỏi đã có đáp án được xác nhận."));
    }
    let answer = normalize(question.kind, &config, &answer).map_err(invalid_answer)?;
    let config = apply(question.kind, &config, &answer).map_err(invalid_answer)?;
    sqlx::query("UPDATE questions SET config = $2, explanation = $3, updated_at = now() WHERE id = $1")
        .bind(question.id)
        .bind(config)
        .bind(accepted_explanation(question.explanation.as_deref()))
        .execute(&mut *tx)
        .await?;
    close(&mut tx, id, SuggestionStatus::Accepted, &staff).await?;
    // The key is now set: close the other pending proposals for this question.
    sqlx::query(
        "UPDATE answer_suggestions SET status = 'REJECTED', reviewed_by = $3, reviewed_at = now(), updated_at = now()
         WHERE question_id = $1 AND id <> $2 AND status = 'PENDING'",
    )
    .bind(question.id)
    .bind(id)
    .bind(staff.id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(
        json!({"status": SuggestionStatus::Accepted, "question_id": question.id}),
    ))
}

async fn reject(State(app): State<App>, Teacher(staff): Teacher, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    reviewable(&mut tx, &staff, id).await?;
    close(&mut tx, id, SuggestionStatus::Rejected, &staff).await?;
    tx.commit().await?;
    Ok(Json(json!({"status": SuggestionStatus::Rejected})))
}
