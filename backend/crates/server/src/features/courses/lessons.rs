//! Lessons: the curriculum of a course, reading a lesson and marking it as done.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use quiz_domain::python::round;
use quiz_domain::types::{Difficulty, Role};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use quiz_platform::media_signing::{signed, unsigned};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::HashSet;
use uuid::Uuid;

use super::{Subject, Topic, access, no_subject};
use crate::features::accounts::user::User;
use crate::features::auth::session::{CurrentUser, Teacher};
use crate::features::teaching::access::{ensure_manages_quiz, ensure_manages_subject};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/lessons/subject/{id}", get(curriculum))
        .route("/lessons/topic/{id}", post(create))
        .route("/lessons/topic/{id}/reorder", put(reorder))
        .route("/lessons/{id}", get(detail).put(update).patch(update).delete(remove))
        .route("/lessons/{id}/toggle-complete", post(toggle_complete))
        .route("/lessons/{id}/view", post(record_view))
}

#[derive(Debug, Clone, FromRow)]
struct Lesson {
    id: Uuid,
    topic_id: Uuid,
    title: String,
    description: Option<String>,
    content: String,
    video_url: Option<String>,
    slide_url: Option<String>,
    duration_minutes: i32,
    order: i32,
    quiz_id: Option<Uuid>,
    view_count: i32,
}

impl Lesson {
    async fn find(db: &mut PgConnection, id: Uuid) -> ApiResult<Self> {
        let lesson: Option<Self> = sqlx::query_as("SELECT * FROM lessons WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await?;
        lesson.ok_or_else(|| ApiError::coded(404, "LESSON_NOT_FOUND", "Không tìm thấy bài học"))
    }

    fn brief(&self, app: &App, completed: bool) -> Value {
        json!({
            "id": self.id, "topic_id": self.topic_id, "title": self.title, "description": self.description,
            "duration_minutes": self.duration_minutes, "order": self.order, "video_url": self.video_url,
            "slide_url": slide(app, self.slide_url.as_deref()), "quiz_id": self.quiz_id, "is_completed": completed,
            "view_count": self.view_count,
        })
    }
}

/// Slides of a course are protected files: whoever passed the access check gets a signed link.
fn slide(app: &App, url: Option<&str>) -> Option<String> {
    url.map(|url| signed(&app.settings.secret_key, url))
}

#[derive(FromRow)]
struct QuizCard {
    id: Uuid,
    title: String,
    difficulty: Difficulty,
    duration_minutes: i32,
    pass_score: f64,
    topic_id: Option<Uuid>,
}

async fn curriculum(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let subject = Subject::find(&mut db, id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy môn học"))?;
    access::ensure_subject(&app, &mut db, &user, Some(id)).await?;
    let topics = Topic::of_subject(&mut db, id).await?;
    let lessons: Vec<Lesson> = sqlx::query_as(
        r#"SELECT l.* FROM lessons l JOIN topics t ON t.id = l.topic_id WHERE t.subject_id = $1 ORDER BY l."order", l.created_at"#,
    )
    .bind(id)
    .fetch_all(&mut *db)
    .await?;
    let quizzes: Vec<QuizCard> = sqlx::query_as(
        "SELECT q.* FROM quizzes q JOIN topics t ON t.id = q.topic_id
         WHERE t.subject_id = $1 AND q.status = 'PUBLISHED' ORDER BY q.created_at",
    )
    .bind(id)
    .fetch_all(&mut *db)
    .await?;
    let done: HashSet<Uuid> = sqlx::query_scalar::<_, Uuid>(
        "SELECT p.lesson_id FROM user_lesson_progress p JOIN lessons l ON l.id = p.lesson_id
         JOIN topics t ON t.id = l.topic_id WHERE p.user_id = $1 AND p.completed AND t.subject_id = $2",
    )
    .bind(user.id)
    .bind(id)
    .fetch_all(&mut *db)
    .await?
    .into_iter()
    .collect();
    let topics: Vec<Value> = topics
        .iter()
        .map(|topic| {
            let lessons: Vec<Value> =
                lessons.iter().filter(|l| l.topic_id == topic.id).map(|l| l.brief(&app, done.contains(&l.id))).collect();
            let quizzes: Vec<Value> = quizzes
                .iter()
                .filter(|q| q.topic_id == Some(topic.id))
                .map(|q| {
                    json!({"id": q.id, "title": q.title, "difficulty": q.difficulty, "duration_minutes": q.duration_minutes,
                        "pass_score": q.pass_score, "topic_id": topic.id})
                })
                .collect();
            json!({
                "id": topic.id, "subject_id": topic.subject_id, "name": topic.name, "description": topic.description,
                "slide_url": slide(&app, topic.slide_url.as_deref()), "order": topic.order,
                "lessons": lessons, "quizzes": quizzes,
            })
        })
        .collect();
    let percent = if lessons.is_empty() {
        0.0
    } else {
        round(done.len() as f64 / lessons.len() as f64 * 100.0, 1)
    };
    Ok(Json(json!({
        "subject_id": subject.id, "subject_name": subject.name, "subject_code": subject.code,
        "subject_description": subject.description, "total_lessons": lessons.len(), "completed_lessons": done.len(),
        "progress_percent": percent, "total_quizzes": quizzes.len(), "topics": topics,
    })))
}

async fn detail(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let lesson = Lesson::find(&mut db, id).await?;
    let (subject_id, subject_name, topic_name, topic_slide): (Uuid, String, String, Option<String>) = sqlx::query_as(
        "SELECT s.id, s.name, t.name, t.slide_url FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE t.id = $1",
    )
    .bind(lesson.topic_id)
    .fetch_one(&mut *db)
    .await?;
    access::ensure_subject(&app, &mut db, &user, Some(subject_id)).await?;
    let completed: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM user_lesson_progress WHERE user_id = $1 AND lesson_id = $2 AND completed)",
    )
    .bind(user.id)
    .bind(id)
    .fetch_one(&mut *db)
    .await?;
    let ordered: Vec<(Uuid, String, String)> = sqlx::query_as(
        r#"SELECT l.id, l.title, t.name FROM lessons l JOIN topics t ON t.id = l.topic_id
           WHERE t.subject_id = $1 ORDER BY t."order", l."order", l.created_at"#,
    )
    .bind(subject_id)
    .fetch_all(&mut *db)
    .await?;
    let here = ordered.iter().position(|(other, ..)| *other == id);
    let neighbour = |index: Option<usize>| {
        index
            .and_then(|i| ordered.get(i))
            .map(|(id, title, topic)| json!({"id": id, "title": title, "topic_name": topic}))
    };
    let quiz: Option<QuizCard> = sqlx::query_as("SELECT * FROM quizzes WHERE id = $1")
        .bind(lesson.quiz_id)
        .fetch_optional(&mut *db)
        .await?;
    let quiz_info = quiz.map(|q| {
        json!({"id": q.id, "title": q.title, "duration_minutes": q.duration_minutes, "difficulty": q.difficulty,
            "pass_score": q.pass_score})
    });
    let slide_url = lesson
        .slide_url
        .as_deref()
        .filter(|u| !u.is_empty())
        .or(topic_slide.as_deref());
    Ok(Json(json!({
        "id": lesson.id, "topic_id": lesson.topic_id, "topic_name": topic_name, "subject_id": subject_id,
        "subject_name": subject_name, "title": lesson.title, "description": lesson.description, "content": lesson.content,
        "video_url": lesson.video_url, "slide_url": slide(&app, slide_url), "duration_minutes": lesson.duration_minutes,
        "order": lesson.order, "quiz_id": lesson.quiz_id, "quiz_info": quiz_info, "is_completed": completed,
        "view_count": lesson.view_count,
        "prev_lesson": neighbour(here.and_then(|i| i.checked_sub(1))), "next_lesson": neighbour(here.map(|i| i + 1)),
    })))
}

async fn record_view(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let lesson = Lesson::find(&mut db, id).await?;
    let topic = Topic::find(&mut db, lesson.topic_id).await?;
    access::ensure_subject(&app, &mut db, &user, topic.map(|t| t.subject_id)).await?;
    if user.role == Role::Admin {
        return Ok(Json(json!({"lesson_id": id, "view_count": lesson.view_count})));
    }
    let view_count: i32 =
        sqlx::query_scalar("UPDATE lessons SET view_count = view_count + 1 WHERE id = $1 RETURNING view_count")
            .bind(id)
            .fetch_one(&mut *db)
            .await?;
    Ok(Json(json!({"lesson_id": id, "view_count": view_count})))
}

async fn toggle_complete(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let lesson = Lesson::find(&mut db, id).await?;
    let topic = Topic::find(&mut db, lesson.topic_id).await?;
    access::ensure_subject(&app, &mut db, &user, topic.map(|t| t.subject_id)).await?;
    let completed: bool = sqlx::query_scalar(
        "INSERT INTO user_lesson_progress (id, user_id, lesson_id, completed, completed_at, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, true, now(), now(), now())
         ON CONFLICT ON CONSTRAINT uq_user_lesson_progress DO UPDATE
         SET completed = NOT user_lesson_progress.completed, updated_at = now(),
             completed_at = CASE WHEN user_lesson_progress.completed THEN NULL ELSE now() END
         RETURNING completed",
    )
    .bind(user.id)
    .bind(id)
    .fetch_one(&mut *db)
    .await?;
    Ok(Json(json!({"lesson_id": id, "completed": completed})))
}

struct NewLesson {
    title: String,
    description: Option<String>,
    content: String,
    video_url: Option<String>,
    slide_url: Option<String>,
    duration_minutes: i64,
    order: Option<i64>,
    quiz_id: Option<Uuid>,
}

impl Payload for NewLesson {
    fn read(f: &mut Reader<'_>) -> Self {
        let mut line = |name| {
            f.optional::<String>(name)
                .filter(|v| !v.is_empty())
                .map(|v| v.trim().to_owned())
        };
        Self {
            description: line("description"),
            video_url: line("video_url"),
            slide_url: line("slide_url").map(|url| unsigned(&url)),
            title: f.required::<String>("title").trim().to_owned(),
            content: f.required("content"),
            duration_minutes: f.or("duration_minutes", 15),
            order: f.optional("order"),
            quiz_id: f.optional("quiz_id"),
        }
    }
}

/// A linked quiz must exist, be manageable by this person and belong to the lesson's course.
async fn check_quiz(db: &mut PgConnection, user: &User, quiz_id: Option<Uuid>, subject_id: Uuid) -> ApiResult<()> {
    let Some(quiz_id) = quiz_id else { return Ok(()) };
    let subject: Option<Option<Uuid>> = sqlx::query_scalar("SELECT subject_id FROM quizzes WHERE id = $1")
        .bind(quiz_id)
        .fetch_optional(&mut *db)
        .await?;
    let subject = subject.ok_or_else(|| ApiError::coded(400, "QUIZ_NOT_FOUND", "Đề thi liên kết không tồn tại"))?;
    ensure_manages_quiz(db, user, quiz_id).await?;
    if subject.is_some_and(|id| id != subject_id) {
        return Err(ApiError::coded(
            400,
            "SUBJECT_MISMATCH",
            "Đề thi không thuộc môn học của bài giảng này",
        ));
    }
    Ok(())
}

fn no_topic() -> ApiError {
    ApiError::coded(404, "TOPIC_NOT_FOUND", "Không tìm thấy chủ đề")
}

async fn create(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([topic_id]): Ids<1>,
    Body(input): Body<NewLesson>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut db = app.db.acquire().await?;
    let topic = Topic::find(&mut db, topic_id).await?.ok_or_else(no_topic)?;
    ensure_manages_subject(&mut db, &user, Some(topic.subject_id)).await?;
    check_quiz(&mut db, &user, input.quiz_id, topic.subject_id).await?;
    let lesson: Lesson = sqlx::query_as(
        r#"INSERT INTO lessons (id, topic_id, title, description, content, video_url, slide_url, duration_minutes, quiz_id,
                                "order", created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8,
                   coalesce($9, (SELECT coalesce(max("order"), -1) + 1 FROM lessons WHERE topic_id = $1)), now(), now())
           RETURNING *"#,
    )
    .bind(topic_id)
    .bind(input.title)
    .bind(input.description)
    .bind(input.content)
    .bind(input.video_url)
    .bind(input.slide_url)
    .bind(input.duration_minutes as i32)
    .bind(input.quiz_id)
    .bind(input.order.map(|o| o as i32))
    .fetch_one(&mut *db)
    .await?;
    Ok((StatusCode::CREATED, Json(lesson.brief(&app, false))))
}

/// Fields that were not sent stay as they are; optional ones can be cleared with `null`.
struct LessonChanges {
    title: Option<String>,
    description: Option<Option<String>>,
    content: Option<String>,
    video_url: Option<Option<String>>,
    slide_url: Option<Option<String>>,
    duration_minutes: Option<i64>,
    order: Option<i64>,
    quiz_id: Option<Option<Uuid>>,
}

impl Payload for LessonChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            title: f.optional("title"),
            description: f.patch("description"),
            content: f.optional("content"),
            video_url: f.patch("video_url"),
            slide_url: f.patch::<String>("slide_url").map(|url| url.map(|u| unsigned(&u))),
            duration_minutes: f.optional("duration_minutes"),
            order: f.optional("order"),
            quiz_id: f.patch("quiz_id"),
        }
    }
}

async fn manage(db: &mut PgConnection, user: &User, lesson_id: Uuid) -> ApiResult<(Lesson, Topic)> {
    let lesson = Lesson::find(db, lesson_id).await?;
    let topic = Topic::find(db, lesson.topic_id).await?.ok_or_else(no_topic)?;
    ensure_manages_subject(db, user, Some(topic.subject_id)).await?;
    Ok((lesson, topic))
}

async fn update(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([id]): Ids<1>,
    Body(changes): Body<LessonChanges>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let (lesson, topic) = manage(&mut db, &user, id).await?;
    check_quiz(&mut db, &user, changes.quiz_id.flatten(), topic.subject_id).await?;
    let lesson: Lesson = sqlx::query_as(
        r#"UPDATE lessons SET title = $2, description = $3, content = $4, video_url = $5, slide_url = $6,
                  duration_minutes = $7, "order" = $8, quiz_id = $9, updated_at = now() WHERE id = $1 RETURNING *"#,
    )
    .bind(id)
    .bind(changes.title.unwrap_or(lesson.title))
    .bind(changes.description.unwrap_or(lesson.description))
    .bind(changes.content.unwrap_or(lesson.content))
    .bind(changes.video_url.unwrap_or(lesson.video_url))
    .bind(changes.slide_url.unwrap_or(lesson.slide_url))
    .bind(changes.duration_minutes.map_or(lesson.duration_minutes, |m| m as i32))
    .bind(changes.order.map_or(lesson.order, |o| o as i32))
    .bind(changes.quiz_id.unwrap_or(lesson.quiz_id))
    .fetch_one(&mut *db)
    .await?;
    Ok(Json(lesson.brief(&app, false)))
}

async fn remove(State(app): State<App>, Teacher(user): Teacher, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut db = app.db.acquire().await?;
    manage(&mut db, &user, id).await?;
    sqlx::query("DELETE FROM lessons WHERE id = $1")
        .bind(id)
        .execute(&mut *db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

struct Order(Vec<Uuid>);

impl Payload for Order {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.required("lesson_ids"))
    }
}

async fn reorder(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([topic_id]): Ids<1>,
    Body(Order(ids)): Body<Order>,
) -> ApiResult<Json<Vec<Value>>> {
    let mut tx = app.db.begin().await?;
    let topic = Topic::find(&mut tx, topic_id).await?.ok_or_else(no_topic)?;
    ensure_manages_subject(&mut tx, &user, Some(topic.subject_id)).await?;
    sqlx::query(
        r#"UPDATE lessons l SET "order" = o.position - 1, updated_at = now()
           FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position) WHERE l.id = o.id AND l.topic_id = $1"#,
    )
    .bind(topic_id)
    .bind(ids)
    .execute(&mut *tx)
    .await?;
    let lessons: Vec<Lesson> =
        sqlx::query_as(r#"SELECT * FROM lessons WHERE topic_id = $1 ORDER BY "order", created_at"#)
            .bind(topic_id)
            .fetch_all(&mut *tx)
            .await?;
    tx.commit().await?;
    Ok(Json(lessons.iter().map(|l| l.brief(&app, false)).collect()))
}
