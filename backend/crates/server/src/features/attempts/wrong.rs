//! Redo frequently wrong and pinned (bookmarked) questions per subject for students.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::classwork::percentage;
use quiz_domain::python::Random;
use quiz_domain::scoring::{is_blank, score};
use quiz_domain::student_view::learner_config;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use quiz_platform::time::{zulu, zulu_or_null};
use serde_json::{Map, Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::auth::session::CurrentUser;
use crate::features::courses::access;
use crate::features::quizzes::model::Question;

const MAX_CHECK_ANSWERS: usize = 500;
const MAX_ANSWER_BYTES: usize = 64 * 1024;
const MAX_DRAFT_ANSWERS_BYTES: usize = 256 * 1024;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/attempts/wrong-questions/summary", get(summary))
        .route("/attempts/wrong-questions/subject/{id}", get(list_for_subject))
        .route("/attempts/wrong-questions/subject/{id}/check", post(check_for_subject))
        .route(
            "/attempts/wrong-questions/subject/{id}/draft",
            put(save_draft).delete(delete_draft),
        )
}

fn students_only(user: &User, message: &str) -> ApiResult<()> {
    if user.is_student() {
        Ok(())
    } else {
        Err(ApiError::coded(403, "FORBIDDEN_ROLE", message))
    }
}

/// True while the learner has an unfinished timed exam whose clock has not expired yet.
async fn timed_exam_running(db: &mut PgConnection, user: &User) -> sqlx::Result<bool> {
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
             WHERE a.user_id = $1 AND a.status = 'IN_PROGRESS' AND q.duration_minutes > 0
               AND a.started_at + make_interval(mins => q.duration_minutes + a.extra_minutes) > now())",
    )
    .bind(user.id)
    .fetch_one(db)
    .await
}

async fn ensure_no_timed_exam(db: &mut PgConnection, user: &User) -> ApiResult<()> {
    if timed_exam_running(db, user).await? {
        return Err(ApiError::coded(
            403,
            "TIMED_EXAM_IN_PROGRESS",
            "Bạn đang làm bài thi tính giờ nên tạm khóa Kho ôn tập. Hãy nộp bài thi trước nhé.",
        ));
    }
    Ok(())
}

#[derive(Debug, FromRow)]
struct SummaryRow {
    subject_id: Uuid,
    subject_name: String,
    subject_code: String,
    wrong_question_count: i64,
    total_wrong_times: i64,
    pinned_question_count: i64,
    total_review_count: i64,
    draft_answered_count: Option<i32>,
    draft_checked_count: Option<i32>,
    draft_total_count: Option<i32>,
    draft_current_index: Option<i32>,
    draft_subset_only: Option<bool>,
    draft_updated_at: Option<DateTime<Utc>>,
}

#[derive(Debug, FromRow)]
struct ReviewDraftRow {
    question_limit: i32,
    question_ids: Value,
    subset_only: bool,
    current_index: i32,
    answers: Value,
    checked_ids: Value,
    answered_count: i32,
    total_count: i32,
    updated_at: DateTime<Utc>,
}

/// Counts of missed and pinned questions per subject for the signed-in student.
async fn summary(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Value>> {
    if !user.is_student() {
        return Ok(Json(json!([])));
    }
    let mut db = app.db.acquire().await?;
    let blocked = access::blocked(&app, &mut db, &user).await?;
    let rows: Vec<SummaryRow> = sqlx::query_as(
        "WITH attempt_activity AS (
             SELECT a.id AS attempt_id,
                    COUNT(*)::bigint AS total_q,
                    COUNT(*) FILTER (
                        WHERE aa.answer IS NOT NULL
                          AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}')
                    )::bigint AS answered_q
             FROM attempts a
             JOIN attempt_answers aa ON aa.attempt_id = a.id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
             GROUP BY a.id
         ),
         wrong_events AS (
             SELECT COALESCE(qz.subject_id, tp.subject_id) AS subject_id,
                    aa.question_id,
                    COALESCE(a.submitted_at, aa.updated_at) AS event_at
             FROM attempt_answers aa
             JOIN attempts a ON a.id = aa.attempt_id
             JOIN attempt_activity act ON act.attempt_id = a.id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) IS NOT NULL
               AND aa.is_correct IN ('false', 'partial')
               AND (
                   (aa.answer IS NOT NULL AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}'))
                   OR (act.total_q > 0 AND act.answered_q * 5 >= act.total_q)
               )
         ),
         pin_events AS (
             SELECT COALESCE(qz.subject_id, tp.subject_id) AS subject_id,
                    p.question_id,
                    COALESCE(p.updated_at, p.created_at) AS event_at
             FROM attempt_pins p
             JOIN attempts a ON a.id = p.attempt_id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) IS NOT NULL
         ),
         wrong_by_sub AS (
             SELECT subject_id,
                    COUNT(DISTINCT question_id)::bigint AS wrong_question_count,
                    COUNT(*)::bigint AS total_wrong_times,
                    MAX(event_at) AS last_at
             FROM wrong_events
             GROUP BY subject_id
         ),
         pin_by_sub AS (
             SELECT subject_id,
                    COUNT(DISTINCT question_id)::bigint AS pinned_question_count,
                    MAX(event_at) AS last_at
             FROM pin_events
             GROUP BY subject_id
         ),
         union_by_sub AS (
             SELECT subject_id,
                    COUNT(DISTINCT question_id)::bigint AS total_review_count
             FROM (
                 SELECT subject_id, question_id FROM wrong_events
                 UNION ALL
                 SELECT subject_id, question_id FROM pin_events
             ) u
             GROUP BY subject_id
         )
         SELECT s.id AS subject_id,
                s.name AS subject_name,
                s.code AS subject_code,
                COALESCE(w.wrong_question_count, 0)::bigint AS wrong_question_count,
                COALESCE(w.total_wrong_times, 0)::bigint AS total_wrong_times,
                COALESCE(p.pinned_question_count, 0)::bigint AS pinned_question_count,
                u.total_review_count,
                d.answered_count AS draft_answered_count,
                CASE WHEN d.id IS NOT NULL AND jsonb_typeof(d.checked_ids) = 'array'
                     THEN jsonb_array_length(d.checked_ids)::integer
                     ELSE NULL
                END AS draft_checked_count,
                d.total_count AS draft_total_count,
                d.current_index AS draft_current_index,
                d.subset_only AS draft_subset_only,
                d.updated_at AS draft_updated_at
         FROM union_by_sub u
         JOIN subjects s ON s.id = u.subject_id
         LEFT JOIN wrong_by_sub w ON w.subject_id = u.subject_id
         LEFT JOIN pin_by_sub p ON p.subject_id = u.subject_id
         LEFT JOIN review_bank_drafts d ON d.user_id = $1 AND d.subject_id = u.subject_id
         ORDER BY GREATEST(
             COALESCE(w.last_at, '1970-01-01'::timestamptz),
             COALESCE(p.last_at, '1970-01-01'::timestamptz)
         ) DESC, s.name ASC",
    )
    .bind(user.id)
    .fetch_all(&mut *db)
    .await?;

    let items: Vec<Value> = rows
        .into_iter()
        .filter(|row| !blocked.contains(&row.subject_id))
        .map(|row| {
            let answered = row.draft_answered_count.unwrap_or(0);
            let checked = row.draft_checked_count.unwrap_or(0);
            let draft = if (answered > 0 || checked > 0) && row.draft_updated_at.is_some() {
                let total = row
                    .draft_total_count
                    .unwrap_or(row.total_review_count as i32)
                    .max(answered);
                let current_index = row
                    .draft_current_index
                    .unwrap_or(0)
                    .clamp(0, total.saturating_sub(1));
                json!({
                    "answered_count": answered,
                    "checked_count": checked,
                    "total_count": total,
                    "current_index": current_index,
                    "subset_only": row.draft_subset_only.unwrap_or(false),
                    "updated_at": zulu_or_null(row.draft_updated_at),
                })
            } else {
                Value::Null
            };
            json!({
                "subject_id": row.subject_id,
                "subject_name": row.subject_name,
                "subject_code": row.subject_code,
                "wrong_question_count": row.wrong_question_count,
                "total_wrong_times": row.total_wrong_times,
                "pinned_question_count": row.pinned_question_count,
                "total_review_count": row.total_review_count,
                "draft": draft,
            })
        })
        .collect();
    Ok(Json(Value::Array(items)))
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ReviewMode {
    All,
    Wrong,
    Pinned,
}

impl ReviewMode {
    fn as_str(self) -> &'static str {
        match self {
            Self::All => "all",
            Self::Wrong => "wrong",
            Self::Pinned => "pinned",
        }
    }
}

struct ListQuery {
    limit: Option<i64>,
    mode: ReviewMode,
}

impl Payload for ListQuery {
    fn read(f: &mut Reader<'_>) -> Self {
        let mode_raw = f
            .optional::<String>("mode")
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        let mode = match mode_raw.as_str() {
            "wrong" => ReviewMode::Wrong,
            "pinned" => ReviewMode::Pinned,
            _ => ReviewMode::All,
        };
        Self {
            limit: f.optional_int("limit", 1, 500),
            mode,
        }
    }
}

#[derive(Debug, FromRow)]
struct SubjectRow {
    id: Uuid,
    name: String,
    code: String,
}

#[derive(Debug, FromRow)]
struct SubjectTotalsRow {
    total_wrong_questions: i64,
    total_pinned_questions: i64,
    total_review_questions: i64,
}

#[derive(Debug, FromRow)]
struct ReviewQuestionRow {
    #[sqlx(flatten)]
    question: Question,
    wrong_count: i64,
    correct_count: i64,
    pin_count: i64,
    last_wrong_at: Option<DateTime<Utc>>,
    last_pinned_at: Option<DateTime<Utc>>,
    source_quiz_title: Option<String>,
}

/// List a student's missed and/or pinned questions for one subject in sanitized learner view.
async fn list_for_subject(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([subject_id]): Ids<1>,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được luyện lại câu sai và câu đã ghim")?;
    let mut db = app.db.acquire().await?;
    ensure_no_timed_exam(&mut db, &user).await?;
    let subject: SubjectRow = sqlx::query_as("SELECT id, name, code FROM subjects WHERE id = $1")
        .bind(subject_id)
        .fetch_optional(&mut *db)
        .await?
        .ok_or_else(|| ApiError::coded(404, "SUBJECT_NOT_FOUND", "Không tìm thấy môn học"))?;
    access::ensure_subject(&app, &mut db, &user, Some(subject.id)).await?;

    let saved_draft: Option<ReviewDraftRow> = sqlx::query_as(
        "SELECT question_limit, question_ids, subset_only, current_index, answers, checked_ids,
                answered_count, total_count, updated_at
         FROM review_bank_drafts
         WHERE user_id = $1 AND subject_id = $2",
    )
    .bind(user.id)
    .bind(subject.id)
    .fetch_optional(&mut *db)
    .await?;

    let effective_limit = query
        .limit
        .or_else(|| saved_draft.as_ref().map(|d| i64::from(d.question_limit)))
        .unwrap_or(500)
        .clamp(1, 500);

    let totals: SubjectTotalsRow = sqlx::query_as(
        "WITH attempt_activity AS (
             SELECT a.id AS attempt_id,
                    COUNT(*)::bigint AS total_q,
                    COUNT(*) FILTER (
                        WHERE aa.answer IS NOT NULL
                          AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}')
                    )::bigint AS answered_q
             FROM attempts a
             JOIN attempt_answers aa ON aa.attempt_id = a.id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
             GROUP BY a.id
         ),
         wrong_q AS (
             SELECT DISTINCT aa.question_id
             FROM attempt_answers aa
             JOIN attempts a ON a.id = aa.attempt_id
             JOIN attempt_activity act ON act.attempt_id = a.id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) = $2
               AND aa.is_correct IN ('false', 'partial')
               AND (
                   (aa.answer IS NOT NULL AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}'))
                   OR (act.total_q > 0 AND act.answered_q * 5 >= act.total_q)
               )
         ),
         pinned_q AS (
             SELECT DISTINCT p.question_id
             FROM attempt_pins p
             JOIN attempts a ON a.id = p.attempt_id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) = $2
         )
         SELECT (SELECT COUNT(*)::bigint FROM wrong_q) AS total_wrong_questions,
                (SELECT COUNT(*)::bigint FROM pinned_q) AS total_pinned_questions,
                (SELECT COUNT(DISTINCT question_id)::bigint FROM (
                    SELECT question_id FROM wrong_q
                    UNION ALL
                    SELECT question_id FROM pinned_q
                ) u) AS total_review_questions",
    )
    .bind(user.id)
    .bind(subject.id)
    .fetch_one(&mut *db)
    .await?;

    let mode_filter = match query.mode {
        ReviewMode::All => "COALESCE(ag.wrong_count, 0) > 0 OR COALESCE(pg.pin_count, 0) > 0",
        ReviewMode::Wrong => "COALESCE(ag.wrong_count, 0) > 0",
        ReviewMode::Pinned => "COALESCE(pg.pin_count, 0) > 0",
    };

    let order_clause = match query.mode {
        ReviewMode::Pinned => "pg.last_pinned_at DESC NULLS LAST, COALESCE(ag.wrong_count, 0) DESC, qn.id",
        ReviewMode::Wrong => {
            "COALESCE(ag.wrong_count, 0) DESC,
             (COALESCE(ag.wrong_count, 0)::double precision / GREATEST(COALESCE(ag.attempt_count, 1), 1)) DESC,
             ag.last_wrong_at DESC NULLS LAST,
             qn.id"
        }
        ReviewMode::All => {
            "((COALESCE(ag.wrong_count, 0) > 0) AND (COALESCE(pg.pin_count, 0) > 0)) DESC,
             GREATEST(
                 COALESCE(ag.last_wrong_at, '1970-01-01'::timestamptz),
                 COALESCE(pg.last_pinned_at, '1970-01-01'::timestamptz)
             ) DESC,
             COALESCE(ag.wrong_count, 0) DESC,
             qn.id"
        }
    };

    let sql = format!(
        "WITH attempt_activity AS (
             SELECT a.id AS attempt_id,
                    COUNT(*)::bigint AS total_q,
                    COUNT(*) FILTER (
                        WHERE aa.answer IS NOT NULL
                          AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{{}}')
                    )::bigint AS answered_q
             FROM attempts a
             JOIN attempt_answers aa ON aa.attempt_id = a.id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
             GROUP BY a.id
         ),
         subject_answers AS (
             SELECT aa.question_id,
                    COALESCE(a.submitted_at, aa.updated_at) AS answered_at,
                    qz.title AS quiz_title,
                    (aa.is_correct IN ('false', 'partial')
                     AND (
                         (aa.answer IS NOT NULL AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{{}}'))
                         OR (act.total_q > 0 AND act.answered_q * 5 >= act.total_q)
                     )) AS is_wrong,
                    (aa.is_correct = 'true') AS is_right
             FROM attempt_answers aa
             JOIN attempts a ON a.id = aa.attempt_id
             JOIN attempt_activity act ON act.attempt_id = a.id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) = $2
         ),
         answer_agg AS (
             SELECT question_id,
                    COUNT(*) FILTER (WHERE is_wrong)::bigint AS wrong_count,
                    COUNT(*) FILTER (WHERE is_right)::bigint AS correct_count,
                    COUNT(*) FILTER (WHERE is_wrong OR is_right)::bigint AS attempt_count,
                    MAX(answered_at) FILTER (WHERE is_wrong) AS last_wrong_at,
                    (ARRAY_AGG(quiz_title ORDER BY answered_at DESC) FILTER (WHERE is_wrong))[1] AS wrong_quiz_title
             FROM subject_answers
             GROUP BY question_id
         ),
         pin_agg AS (
             SELECT p.question_id,
                    COUNT(*)::bigint AS pin_count,
                    MAX(COALESCE(p.updated_at, p.created_at)) AS last_pinned_at,
                    (ARRAY_AGG(qz.title ORDER BY COALESCE(p.updated_at, p.created_at) DESC))[1] AS pin_quiz_title
             FROM attempt_pins p
             JOIN attempts a ON a.id = p.attempt_id
             JOIN quizzes qz ON qz.id = a.quiz_id
             LEFT JOIN topics tp ON tp.id = qz.topic_id
             WHERE a.user_id = $1
               AND a.status IN ('SUBMITTED', 'GRADED')
               AND qz.status = 'PUBLISHED'
               AND qz.show_answer_after_submit = TRUE
               AND COALESCE(qz.subject_id, tp.subject_id) = $2
             GROUP BY p.question_id
         )
         SELECT qn.*,
                COALESCE(ag.wrong_count, 0)::bigint AS wrong_count,
                COALESCE(ag.correct_count, 0)::bigint AS correct_count,
                COALESCE(pg.pin_count, 0)::bigint AS pin_count,
                ag.last_wrong_at,
                pg.last_pinned_at,
                COALESCE(ag.wrong_quiz_title, pg.pin_quiz_title) AS source_quiz_title
         FROM answer_agg ag
         FULL OUTER JOIN pin_agg pg ON pg.question_id = ag.question_id
         JOIN questions qn ON qn.id = COALESCE(ag.question_id, pg.question_id)
         WHERE ({mode_filter})
         ORDER BY {order_clause}
         LIMIT $3"
    );

    let rows: Vec<ReviewQuestionRow> = sqlx::query_as(&sql)
        .bind(user.id)
        .bind(subject.id)
        .bind(effective_limit)
        .fetch_all(&mut *db)
        .await?;

    let draft_json = saved_draft.as_ref().map(|draft| {
        let by_id: HashMap<String, (usize, &Question)> = rows
            .iter()
            .enumerate()
            .map(|(idx, r)| (r.question.id.to_string(), (idx, &r.question)))
            .collect();
        let answers_obj = draft.answers.as_object();
        let mut checked_by_id = Map::new();
        if let Some(checked_arr) = draft.checked_ids.as_array() {
            for raw_id in checked_arr {
                let Some(id_str) = raw_id.as_str() else {
                    continue;
                };
                let Some((idx, question)) = by_id.get(id_str) else {
                    continue;
                };
                let answer = answers_obj
                    .and_then(|m| m.get(id_str))
                    .cloned()
                    .unwrap_or(Value::Null);
                if is_blank(&answer) {
                    continue;
                }
                let points = question.points;
                let graded = score(question.kind, &question.config(), &answer, points);
                checked_by_id.insert(
                    id_str.to_owned(),
                    json!({
                        "question_id": question.id,
                        "user_answer": answer,
                        "is_correct": graded.verdict(),
                        "score": graded.score,
                        "max_score": points,
                        "question": question.full_view(points, *idx as i32),
                    }),
                );
            }
        }
        json!({
            "limit": draft.question_limit,
            "question_ids": draft.question_ids,
            "subset_only": draft.subset_only,
            "current_index": draft.current_index,
            "answers": draft.answers,
            "checked_by_id": Value::Object(checked_by_id),
            "answered_count": draft.answered_count,
            "total_count": draft.total_count,
            "updated_at": zulu(draft.updated_at),
        })
    });

    let questions: Vec<Value> = rows
        .into_iter()
        .enumerate()
        .map(|(index, row)| {
            let seed = format!("wrong_{}_{}", user.id, row.question.id);
            let mut config = learner_config(
                row.question.kind,
                &row.question.config(),
                &app.settings.secret_key,
                &seed,
            );
            if let Some(options) = config.get_mut("options").and_then(Value::as_array_mut) {
                Random::new(seed.as_bytes()).shuffle(options);
            }
            let mut view = row.question.learner_view(config, row.question.points, index as i32);
            if let Some(obj) = view.as_object_mut() {
                obj.insert("wrong_count".into(), json!(row.wrong_count));
                obj.insert("correct_count".into(), json!(row.correct_count));
                obj.insert("is_pinned".into(), json!(row.pin_count > 0));
                obj.insert("pin_count".into(), json!(row.pin_count));
                obj.insert("last_wrong_at".into(), json!(zulu_or_null(row.last_wrong_at)));
                obj.insert("last_pinned_at".into(), json!(zulu_or_null(row.last_pinned_at)));
                obj.insert("source_quiz_title".into(), json!(row.source_quiz_title));
            }
            view
        })
        .collect();

    Ok(Json(json!({
        "subject_id": subject.id,
        "subject_name": subject.name,
        "subject_code": subject.code,
        "mode": query.mode.as_str(),
        "total_wrong_questions": totals.total_wrong_questions,
        "total_pinned_questions": totals.total_pinned_questions,
        "total_review_questions": totals.total_review_questions,
        "questions": questions,
        "draft": draft_json,
    })))
}

struct DraftInput {
    limit: i32,
    question_ids: Vec<Uuid>,
    subset_only: bool,
    current_index: i32,
    answers: Map<String, Value>,
    checked_ids: Vec<Uuid>,
}

impl Payload for DraftInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let limit = f.int("limit", 500, 1, 500) as i32;
        let question_ids = f.list::<Uuid>("question_ids", 0, MAX_CHECK_ANSWERS);
        let subset_only = f.or("subset_only", false);
        let current_index = f.int("current_index", 0, 0, MAX_CHECK_ANSWERS as i64) as i32;
        let checked_ids = f.list::<Uuid>("checked_ids", 0, MAX_CHECK_ANSWERS);
        let raw_answers = f.optional::<Value>("answers").unwrap_or_else(|| json!({}));
        let answers = match raw_answers {
            Value::Object(map) => {
                if Value::Object(map.clone()).to_string().len() > MAX_DRAFT_ANSWERS_BYTES {
                    f.reject("answers", "Dữ liệu bản nháp quá lớn");
                    Map::new()
                } else {
                    map
                }
            }
            _ => {
                f.reject("answers", "Danh sách đáp án không hợp lệ");
                Map::new()
            }
        };
        Self {
            limit,
            question_ids,
            subset_only,
            current_index,
            answers,
            checked_ids,
        }
    }
}

/// Auto-save the learner's in-progress review session on the server.
async fn save_draft(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([subject_id]): Ids<1>,
    Body(input): Body<DraftInput>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được lưu tiến độ ôn tập")?;
    let mut db = app.db.acquire().await?;
    ensure_no_timed_exam(&mut db, &user).await?;
    let exists: Option<Uuid> = sqlx::query_scalar("SELECT id FROM subjects WHERE id = $1")
        .bind(subject_id)
        .fetch_optional(&mut *db)
        .await?;
    if exists.is_none() {
        return Err(ApiError::coded(404, "SUBJECT_NOT_FOUND", "Không tìm thấy môn học"));
    }
    access::ensure_subject(&app, &mut db, &user, Some(subject_id)).await?;

    let mut seen_q = HashSet::new();
    let question_ids: Vec<String> = input
        .question_ids
        .into_iter()
        .filter(|id| seen_q.insert(*id))
        .map(|id| id.to_string())
        .collect();
    let valid_ids: HashSet<&str> = question_ids.iter().map(String::as_str).collect();

    let mut clean_answers = Map::new();
    for (k, v) in input.answers {
        if Uuid::parse_str(&k).is_ok() && (valid_ids.is_empty() || valid_ids.contains(k.as_str())) && !is_blank(&v) {
            clean_answers.insert(k, v);
        }
    }

    let mut seen_c = HashSet::new();
    let checked_ids: Vec<String> = input
        .checked_ids
        .into_iter()
        .filter(|id| seen_c.insert(*id))
        .map(|id| id.to_string())
        .filter(|id| clean_answers.contains_key(id))
        .collect();

    let answered_count = clean_answers.len() as i32;
    if answered_count == 0 && checked_ids.is_empty() {
        sqlx::query("DELETE FROM review_bank_drafts WHERE user_id = $1 AND subject_id = $2")
            .bind(user.id)
            .bind(subject_id)
            .execute(&mut *db)
            .await?;
        return Ok(Json(json!({"saved": false, "answered_count": 0})));
    }

    let total_count = (question_ids.len() as i32).max(answered_count);
    let current_index = input.current_index.clamp(0, total_count.saturating_sub(1));
    let updated_at: DateTime<Utc> = sqlx::query_scalar(
        "INSERT INTO review_bank_drafts (
             id, user_id, subject_id, question_limit, question_ids, subset_only,
             current_index, answers, checked_ids, answered_count, total_count, created_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now(), now())
         ON CONFLICT (user_id, subject_id) DO UPDATE SET
             question_limit = excluded.question_limit,
             question_ids = excluded.question_ids,
             subset_only = excluded.subset_only,
             current_index = excluded.current_index,
             answers = excluded.answers,
             checked_ids = excluded.checked_ids,
             answered_count = excluded.answered_count,
             total_count = excluded.total_count,
             updated_at = now()
         RETURNING updated_at",
    )
    .bind(user.id)
    .bind(subject_id)
    .bind(input.limit)
    .bind(json!(question_ids))
    .bind(input.subset_only)
    .bind(current_index)
    .bind(Value::Object(clean_answers))
    .bind(json!(checked_ids))
    .bind(answered_count)
    .bind(total_count)
    .fetch_one(&mut *db)
    .await?;

    Ok(Json(json!({
        "saved": true,
        "answered_count": answered_count,
        "total_count": total_count,
        "updated_at": zulu(updated_at),
    })))
}

/// Discard the learner's saved review session on the server so they can start over from question 1.
async fn delete_draft(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([subject_id]): Ids<1>,
) -> ApiResult<StatusCode> {
    students_only(&user, "Chỉ sinh viên mới được xóa bản nháp ôn tập")?;
    let mut db = app.db.acquire().await?;
    ensure_no_timed_exam(&mut db, &user).await?;
    access::ensure_subject(&app, &mut db, &user, Some(subject_id)).await?;
    sqlx::query("DELETE FROM review_bank_drafts WHERE user_id = $1 AND subject_id = $2")
        .bind(user.id)
        .bind(subject_id)
        .execute(&mut *db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

struct CheckItem {
    question_id: Uuid,
    answer: Value,
}

impl Payload for CheckItem {
    fn read(f: &mut Reader<'_>) -> Self {
        let question_id: Uuid = f.required("question_id");
        let answer: Value = f.optional("answer").unwrap_or(Value::Null);
        if answer.to_string().len() > MAX_ANSWER_BYTES {
            f.reject("answer", "Answer exceeds 64 KiB");
        }
        Self { question_id, answer }
    }
}

struct CheckRequest {
    answers: Vec<CheckItem>,
    clear_draft: bool,
}

impl Payload for CheckRequest {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            answers: f.objects("answers", 1, MAX_CHECK_ANSWERS),
            clear_draft: f.or("clear_draft", false),
        }
    }
}

/// Grade a student's retry answers for their missed or pinned questions in this subject.
async fn check_for_subject(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([subject_id]): Ids<1>,
    Body(payload): Body<CheckRequest>,
) -> ApiResult<Json<Value>> {
    students_only(&user, "Chỉ sinh viên mới được kiểm tra bài ôn tập")?;
    let mut db = app.db.acquire().await?;
    ensure_no_timed_exam(&mut db, &user).await?;
    let exists: Option<Uuid> = sqlx::query_scalar("SELECT id FROM subjects WHERE id = $1")
        .bind(subject_id)
        .fetch_optional(&mut *db)
        .await?;
    if exists.is_none() {
        return Err(ApiError::coded(404, "SUBJECT_NOT_FOUND", "Không tìm thấy môn học"));
    }
    access::ensure_subject(&app, &mut db, &user, Some(subject_id)).await?;

    let requested_ids: Vec<Uuid> = payload
        .answers
        .iter()
        .map(|item| item.question_id)
        .collect::<HashSet<_>>()
        .into_iter()
        .collect();

    // Only allow checking questions the student has actually missed OR pinned in a finished,
    // published, answer-visible quiz of this subject.
    let allowed: Vec<Question> = sqlx::query_as(
        "WITH attempt_activity AS (
             SELECT a.id AS attempt_id,
                    COUNT(*)::bigint AS total_q,
                    COUNT(*) FILTER (
                        WHERE aa.answer IS NOT NULL
                          AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}')
                    )::bigint AS answered_q
             FROM attempts a
             JOIN attempt_answers aa ON aa.attempt_id = a.id
             WHERE a.user_id = $2
               AND a.status IN ('SUBMITTED', 'GRADED')
             GROUP BY a.id
         )
         SELECT qn.*
         FROM questions qn
         WHERE qn.id = ANY($1)
           AND (
               EXISTS (
                   SELECT 1
                   FROM attempt_answers aa
                   JOIN attempts a ON a.id = aa.attempt_id
                   JOIN attempt_activity act ON act.attempt_id = a.id
                   JOIN quizzes qz ON qz.id = a.quiz_id
                   LEFT JOIN topics tp ON tp.id = qz.topic_id
                   WHERE aa.question_id = qn.id
                     AND a.user_id = $2
                     AND a.status IN ('SUBMITTED', 'GRADED')
                     AND qz.status = 'PUBLISHED'
                     AND qz.show_answer_after_submit = TRUE
                     AND COALESCE(qz.subject_id, tp.subject_id) = $3
                     AND aa.is_correct IN ('false', 'partial')
                     AND (
                         (aa.answer IS NOT NULL AND aa.answer::text NOT IN ('null', '\"\"', '[]', '{}'))
                         OR (act.total_q > 0 AND act.answered_q * 5 >= act.total_q)
                     )
               )
               OR EXISTS (
                   SELECT 1
                   FROM attempt_pins p
                   JOIN attempts a ON a.id = p.attempt_id
                   JOIN quizzes qz ON qz.id = a.quiz_id
                   LEFT JOIN topics tp ON tp.id = qz.topic_id
                   WHERE p.question_id = qn.id
                     AND a.user_id = $2
                     AND a.status IN ('SUBMITTED', 'GRADED')
                     AND qz.status = 'PUBLISHED'
                     AND qz.show_answer_after_submit = TRUE
                     AND COALESCE(qz.subject_id, tp.subject_id) = $3
               )
           )",
    )
    .bind(&requested_ids)
    .bind(user.id)
    .bind(subject_id)
    .fetch_all(&mut *db)
    .await?;

    let by_id: HashMap<Uuid, Question> = allowed.into_iter().map(|q| (q.id, q)).collect();

    let mut total_score = 0.0;
    let mut max_score = 0.0;
    let mut correct_count = 0usize;
    let mut incorrect_count = 0usize;
    let mut unanswered_count = 0usize;
    let mut results = Vec::with_capacity(payload.answers.len());

    for (index, item) in payload.answers.into_iter().enumerate() {
        let Some(question) = by_id.get(&item.question_id) else {
            continue;
        };
        let points = question.points;
        max_score += points;

        let (verdict, earned) = if is_blank(&item.answer) {
            unanswered_count += 1;
            ("false", 0.0)
        } else {
            let graded = score(question.kind, &question.config(), &item.answer, points);
            let verdict = graded.verdict();
            if graded.correct {
                correct_count += 1;
            } else {
                incorrect_count += 1;
            }
            (verdict, graded.score)
        };
        total_score += earned;

        results.push(json!({
            "question_id": question.id,
            "user_answer": item.answer,
            "is_correct": verdict,
            "score": earned,
            "max_score": points,
            "question": question.full_view(points, index as i32),
        }));
    }

    if payload.clear_draft {
        sqlx::query("DELETE FROM review_bank_drafts WHERE user_id = $1 AND subject_id = $2")
            .bind(user.id)
            .bind(subject_id)
            .execute(&mut *db)
            .await?;
    }

    let pct = percentage(total_score, max_score);
    Ok(Json(json!({
        "subject_id": subject_id,
        "score": (total_score * 100.0).round() / 100.0,
        "max_score": (max_score * 100.0).round() / 100.0,
        "percentage": pct,
        "correct_count": correct_count,
        "incorrect_count": incorrect_count,
        "unanswered_count": unanswered_count,
        "results": results,
    })))
}
