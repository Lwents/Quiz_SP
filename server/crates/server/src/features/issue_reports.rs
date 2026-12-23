//! User-submitted bug and content issue reports, plus the admin triage queue.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Query, Reader};
use serde_json::{Value, json};
use sqlx::FromRow;
use uuid::Uuid;

use crate::features::auth::session::{Admin, CurrentUser};

const CATEGORIES: [&str; 4] = ["wrong_answer", "display", "broken_action", "other"];
const STATUSES: [&str; 2] = ["OPEN", "RESOLVED"];
const MAX_SCREENSHOT_CHARS: usize = 700_000;
const ALLOWED_SCREENSHOT_PREFIXES: [&str; 3] = [
    "data:image/jpeg;base64,",
    "data:image/png;base64,",
    "data:image/webp;base64,",
];

pub fn routes() -> Router<App> {
    Router::new()
        .route("/issue-reports", post(create))
        .route("/admin/issue-reports", get(list))
        .route("/admin/issue-reports/{id}", patch(update).delete(remove))
}

fn clean_opt(value: Option<String>, max_chars: usize) -> Option<String> {
    value
        .map(|v| v.trim().chars().take(max_chars).collect::<String>())
        .filter(|v| !v.is_empty())
}

fn clean_screenshot(value: Option<String>) -> ApiResult<Option<String>> {
    let Some(raw) = value else { return Ok(None) };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.len() > MAX_SCREENSHOT_CHARS
        || !ALLOWED_SCREENSHOT_PREFIXES
            .iter()
            .any(|prefix| trimmed.starts_with(prefix))
    {
        return Err(ApiError::new(
            422,
            "Ảnh đính kèm không hợp lệ hoặc quá lớn (tối đa ~500 KB).",
        ));
    }
    Ok(Some(trimmed.to_owned()))
}

struct CreateReport {
    category: String,
    message: String,
    page_path: String,
    context_label: Option<String>,
    question_id: Option<Uuid>,
    lesson_id: Option<Uuid>,
    quiz_id: Option<Uuid>,
    device_info: Option<String>,
    screenshot_data: Option<String>,
}

impl Payload for CreateReport {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            category: f.choice("category", Some("other"), &CATEGORIES),
            message: f.text("message", 3, 2000),
            page_path: if f.has("page_path") {
                f.text("page_path", 0, 300)
            } else {
                String::new()
            },
            context_label: clean_opt(f.optional("context_label"), 255),
            question_id: f.optional("question_id"),
            lesson_id: f.optional("lesson_id"),
            quiz_id: f.optional("quiz_id"),
            device_info: clean_opt(f.optional("device_info"), 200),
            screenshot_data: f.optional("screenshot_data"),
        }
    }
}

struct ListFilter {
    status: Option<String>,
    limit: i64,
}

impl Payload for ListFilter {
    fn read(f: &mut Reader<'_>) -> Self {
        let status = f
            .optional::<String>("status")
            .filter(|s| STATUSES.contains(&s.as_str()));
        let limit = f.or::<i64>("limit", 100).clamp(1, 200);
        Self { status, limit }
    }
}

struct UpdateReport {
    status: String,
    admin_note: Option<String>,
}

impl Payload for UpdateReport {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            status: f.choice("status", None, &STATUSES),
            admin_note: clean_opt(f.optional("admin_note"), 1000),
        }
    }
}

#[derive(FromRow)]
struct ReportRow {
    id: Uuid,
    user_id: Uuid,
    reporter_name: String,
    reporter_email: String,
    reporter_role: Role,
    category: String,
    message: String,
    page_path: String,
    context_label: Option<String>,
    question_id: Option<Uuid>,
    lesson_id: Option<Uuid>,
    quiz_id: Option<Uuid>,
    device_info: Option<String>,
    screenshot_data: Option<String>,
    status: String,
    admin_note: Option<String>,
    resolved_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl ReportRow {
    fn json(&self) -> Value {
        json!({
            "id": self.id,
            "user_id": self.user_id,
            "reporter_name": self.reporter_name,
            "reporter_email": self.reporter_email,
            "reporter_role": self.reporter_role,
            "category": self.category,
            "message": self.message,
            "page_path": self.page_path,
            "context_label": self.context_label,
            "question_id": self.question_id,
            "lesson_id": self.lesson_id,
            "quiz_id": self.quiz_id,
            "device_info": self.device_info,
            "screenshot_data": self.screenshot_data,
            "status": self.status,
            "admin_note": self.admin_note,
            "resolved_at": self.resolved_at,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        })
    }
}

async fn create(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(input): Body<CreateReport>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let message = input.message.trim();
    if message.chars().count() < 3 {
        return Err(ApiError::new(422, "Hãy mô tả ngắn gọn lỗi bạn gặp phải."));
    }
    let screenshot_data = clean_screenshot(input.screenshot_data)?;
    app.limiter.check(format!("issue-report:{}", user.id), 5, 600)?;
    let (id, status, created_at): (Uuid, String, DateTime<Utc>) = sqlx::query_as(
        "INSERT INTO issue_reports (
            id, user_id, category, message, page_path, context_label,
            question_id, lesson_id, quiz_id, device_info, screenshot_data, status, created_at, updated_at
         )
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'OPEN', now(), now())
         RETURNING id, status, created_at",
    )
    .bind(user.id)
    .bind(&input.category)
    .bind(message)
    .bind(input.page_path.trim())
    .bind(&input.context_label)
    .bind(input.question_id)
    .bind(input.lesson_id)
    .bind(input.quiz_id)
    .bind(&input.device_info)
    .bind(&screenshot_data)
    .fetch_one(&app.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(json!({"id": id, "status": status, "created_at": created_at})),
    ))
}

async fn list(State(app): State<App>, _: Admin, Query(filter): Query<ListFilter>) -> ApiResult<Json<Value>> {
    let open_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM issue_reports WHERE status = 'OPEN'")
        .fetch_one(&app.db)
        .await?;
    let rows: Vec<ReportRow> = sqlx::query_as(
        "SELECT r.id, r.user_id, u.full_name AS reporter_name, u.email AS reporter_email, u.role AS reporter_role,
                r.category, r.message, r.page_path, r.context_label, r.question_id, r.lesson_id, r.quiz_id,
                r.device_info, r.screenshot_data, r.status, r.admin_note, r.resolved_at, r.created_at, r.updated_at
         FROM issue_reports r
         JOIN users u ON u.id = r.user_id
         WHERE ($1::text IS NULL OR r.status = $1)
         ORDER BY CASE WHEN r.status = 'OPEN' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT $2",
    )
    .bind(&filter.status)
    .bind(filter.limit)
    .fetch_all(&app.db)
    .await?;
    let items: Vec<Value> = rows.iter().map(ReportRow::json).collect();
    Ok(Json(json!({"open_count": open_count, "items": items})))
}

async fn update(
    State(app): State<App>,
    _: Admin,
    Ids([id]): Ids<1>,
    Body(input): Body<UpdateReport>,
) -> ApiResult<Json<Value>> {
    let resolved = input.status == "RESOLVED";
    let row: Option<ReportRow> = sqlx::query_as(
        "WITH updated AS (
            UPDATE issue_reports
            SET status = $2,
                admin_note = $3,
                resolved_at = CASE WHEN $4 THEN now() ELSE NULL END,
                updated_at = now()
            WHERE id = $1
            RETURNING *
         )
         SELECT r.id, r.user_id, u.full_name AS reporter_name, u.email AS reporter_email, u.role AS reporter_role,
                r.category, r.message, r.page_path, r.context_label, r.question_id, r.lesson_id, r.quiz_id,
                r.device_info, r.screenshot_data, r.status, r.admin_note, r.resolved_at, r.created_at, r.updated_at
         FROM updated r
         JOIN users u ON u.id = r.user_id",
    )
    .bind(id)
    .bind(&input.status)
    .bind(&input.admin_note)
    .bind(resolved)
    .fetch_optional(&app.db)
    .await?;
    let row = row.ok_or_else(|| ApiError::new(404, "Không tìm thấy báo lỗi."))?;
    Ok(Json(row.json()))
}

async fn remove(State(app): State<App>, _: Admin, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let result = sqlx::query("DELETE FROM issue_reports WHERE id = $1")
        .bind(id)
        .execute(&app.db)
        .await?;
    if result.rows_affected() == 0 {
        return Err(ApiError::new(404, "Không tìm thấy báo lỗi."));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::clean_opt;

    #[test]
    fn clean_opt_trims_and_bounds_strings() {
        assert_eq!(clean_opt(Some("   ".into()), 10), None);
        assert_eq!(clean_opt(Some(" lỗi ".into()), 10), Some("lỗi".into()));
        assert_eq!(clean_opt(Some("abcdef".into()), 3), Some("abc".into()));
    }
}
