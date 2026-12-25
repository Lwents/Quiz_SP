//! Topics inside a course.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, put};
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use serde_json::Value;
use sqlx::PgConnection;
use uuid::Uuid;

use super::{Subject, Topic, access, has_attempts, no_subject};
use crate::features::auth::session::{CurrentUser, Teacher};
use crate::features::teaching::access::ensure_manages_subject;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/subjects/{id}/topics", get(list).post(create))
        .route("/subjects/{id}/topics/reorder", put(reorder))
        .route("/subjects/{id}/topics/{sub}", put(update).patch(update).delete(remove))
}

async fn list(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([subject_id]): Ids<1>,
) -> ApiResult<Json<Vec<Value>>> {
    let mut db = app.db.acquire().await?;
    access::ensure_subject(&app, &mut db, &user, Some(subject_id)).await?;
    Ok(Json(
        Topic::of_subject(&mut db, subject_id)
            .await?
            .iter()
            .map(Topic::view)
            .collect(),
    ))
}

struct NewTopic {
    name: String,
    description: Option<String>,
    order: Option<i64>,
}

impl Payload for NewTopic {
    fn read(f: &mut Reader<'_>) -> Self {
        // The course in the address decides; the copy in the body is only checked for form.
        f.required::<Uuid>("subject_id");
        Self {
            name: f.required("name"),
            description: f.optional("description"),
            order: f.optional("order"),
        }
    }
}

async fn create(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([subject_id]): Ids<1>,
    Body(input): Body<NewTopic>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut db = app.db.acquire().await?;
    Subject::find(&mut db, subject_id)
        .await?
        .ok_or_else(|| no_subject("Môn học không tồn tại"))?;
    ensure_manages_subject(&mut db, &user, Some(subject_id)).await?;
    let topic: Topic = sqlx::query_as(
        r#"INSERT INTO topics (id, subject_id, name, description, "order", created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3,
                   coalesce($4, (SELECT coalesce(max("order"), -1) + 1 FROM topics WHERE subject_id = $1)), now(), now())
           RETURNING *"#,
    )
    .bind(subject_id)
    .bind(input.name.trim())
    .bind(input.description)
    .bind(input.order.map(|o| o as i32))
    .fetch_one(&mut *db)
    .await?;
    Ok((StatusCode::CREATED, Json(topic.view())))
}

struct Order(Vec<Uuid>);

impl Payload for Order {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.required("topic_ids"))
    }
}

async fn reorder(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([subject_id]): Ids<1>,
    Body(Order(ids)): Body<Order>,
) -> ApiResult<Json<Vec<Value>>> {
    let mut tx = app.db.begin().await?;
    Subject::find(&mut tx, subject_id)
        .await?
        .ok_or_else(|| no_subject("Không tìm thấy môn học"))?;
    ensure_manages_subject(&mut tx, &user, Some(subject_id)).await?;
    sqlx::query(
        r#"UPDATE topics t SET "order" = o.position - 1, updated_at = now()
           FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position) WHERE t.id = o.id AND t.subject_id = $1"#,
    )
    .bind(subject_id)
    .bind(ids)
    .execute(&mut *tx)
    .await?;
    let topics = Topic::of_subject(&mut tx, subject_id).await?;
    tx.commit().await?;
    Ok(Json(topics.iter().map(Topic::view).collect()))
}

struct TopicChanges {
    name: Option<String>,
    description: Option<String>,
    order: Option<i64>,
}

impl Payload for TopicChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            name: f.optional("name"),
            description: f.optional("description"),
            order: f.optional("order"),
        }
    }
}

async fn topic_in(db: &mut PgConnection, subject_id: Uuid, topic_id: Uuid) -> ApiResult<Topic> {
    Topic::find(db, topic_id)
        .await?
        .filter(|topic| topic.subject_id == subject_id)
        .ok_or_else(|| ApiError::coded(404, "TOPIC_NOT_FOUND", "Chủ đề không tồn tại"))
}

async fn update(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([subject_id, topic_id]): Ids<2>,
    Body(changes): Body<TopicChanges>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let topic = topic_in(&mut db, subject_id, topic_id).await?;
    ensure_manages_subject(&mut db, &user, Some(subject_id)).await?;
    let name = changes.name.map_or(topic.name, |n| n.trim().to_owned());
    if name.is_empty() {
        return Err(ApiError::coded(400, "INVALID_NAME", "Tên chủ đề không được để trống"));
    }
    let description = match changes.description {
        Some(text) => Some(text.trim().to_owned()).filter(|t| !t.is_empty()),
        None => topic.description,
    };
    let topic: Topic = sqlx::query_as(
        r#"UPDATE topics SET name = $2, description = $3, "order" = $4, updated_at = now() WHERE id = $1 RETURNING *"#,
    )
    .bind(topic_id)
    .bind(name)
    .bind(description)
    .bind(changes.order.map_or(topic.order, |o| o as i32))
    .fetch_one(&mut *db)
    .await?;
    Ok(Json(topic.view()))
}

async fn remove(
    State(app): State<App>,
    Teacher(user): Teacher,
    Ids([subject_id, topic_id]): Ids<2>,
) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    topic_in(&mut tx, subject_id, topic_id).await?;
    ensure_manages_subject(&mut tx, &user, Some(subject_id)).await?;
    let attempts: i64 =
        sqlx::query_scalar("SELECT count(*) FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.topic_id = $1")
            .bind(topic_id)
            .fetch_one(&mut *tx)
            .await?;
    if attempts > 0 {
        return Err(has_attempts("TOPIC_HAS_ATTEMPTS", "chủ đề", attempts, "trước"));
    }
    sqlx::query("DELETE FROM topics WHERE id = $1")
        .bind(topic_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
