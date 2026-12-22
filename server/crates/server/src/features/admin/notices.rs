//! Announcements: written by administrators, read from the bell or shown once as a popup.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use quiz_platform::time::iso;
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use uuid::Uuid;

use super::audit;
use crate::features::accounts::user::User;
use crate::features::auth::session::{Admin, CurrentUser};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/admin/announcements", get(list).post(publish))
        .route("/admin/announcements/{id}", put(update).delete(remove))
        .route("/notifications", get(inbox))
        .route("/notifications/popup", get(popups))
        .route("/notifications/{id}/popup-dismiss", post(dismiss_popup))
        .route("/notifications/{id}/read", post(mark_read))
}

struct NoticeInput {
    title: String,
    message: String,
    audience: String,
    popup: bool,
    image_url: Option<String>,
    link_url: Option<String>,
    link_label: Option<String>,
    /// Show the popup again even to people who ticked "Không hiển thị lại".
    show_again: bool,
}

fn filled(f: &mut Reader<'_>, name: &str, max: usize) -> String {
    let value = f.text(name, 1, max);
    if !value.is_empty() && value.trim().is_empty() {
        f.reject(name, "Nội dung không được để trống");
    }
    value.trim().to_owned()
}

fn trimmed(f: &mut Reader<'_>, name: &str, max: usize) -> Option<String> {
    f.optional_text(name, 0, max)
        .map(|v| v.trim().to_owned())
        .filter(|v| !v.is_empty())
}

impl Payload for NoticeInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let image_url = trimmed(f, "image_url", 500);
        if image_url
            .as_deref()
            .is_some_and(|u| !["https://", "http://", "/media/"].iter().any(|p| u.starts_with(p)))
        {
            f.reject("image_url", "Đường dẫn ảnh không hợp lệ");
        }
        // Only pages of this site: a popup must not send learners to another website.
        let link_url = trimmed(f, "link_url", 300);
        let internal = |u: &str| {
            u.starts_with('/') && !u.starts_with("//") && !u.contains('\\') && !u.contains(char::is_whitespace)
        };
        if link_url.as_deref().is_some_and(|u| !internal(u)) {
            f.reject(
                "link_url",
                "Nút bấm chỉ được dẫn tới trang trong web, ví dụ /exam-schedule",
            );
        }
        Self {
            title: filled(f, "title", 160),
            message: filled(f, "message", 4000),
            audience: f.choice("audience", Some("ALL"), &["ALL", "STUDENT", "TEACHER", "ADMIN"]),
            popup: f.or("popup", false),
            image_url,
            link_url,
            link_label: trimmed(f, "link_label", 60),
            show_again: f.or("show_again", false),
        }
    }
}

async fn save_popup(db: &mut PgConnection, id: Uuid, notice: &NoticeInput) -> sqlx::Result<()> {
    if !notice.popup {
        sqlx::query("DELETE FROM announcement_popups WHERE announcement_id = $1")
            .bind(id)
            .execute(db)
            .await?;
        return Ok(());
    }
    sqlx::query(
        "INSERT INTO announcement_popups (announcement_id, image_url, link_url, link_label) VALUES ($1, $2, $3, $4)
         ON CONFLICT (announcement_id) DO UPDATE
         SET image_url = excluded.image_url, link_url = excluded.link_url, link_label = excluded.link_label",
    )
    .bind(id)
    .bind(&notice.image_url)
    .bind(&notice.link_url)
    .bind(&notice.link_label)
    .execute(db)
    .await?;
    Ok(())
}

async fn publish(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(notice): Body<NoticeInput>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut tx = app.db.begin().await?;
    let id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO announcements (id, title, message, audience, author_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, now(), now())",
    )
    .bind(id)
    .bind(&notice.title)
    .bind(&notice.message)
    .bind(&notice.audience)
    .bind(admin.id)
    .execute(&mut *tx)
    .await?;
    save_popup(&mut tx, id, &notice).await?;
    audit::record(&mut tx, &admin, "notification_published").await?;
    tx.commit().await?;
    Ok((
        StatusCode::CREATED,
        Json(json!({"message": "Đã đăng thông báo trong ứng dụng"})),
    ))
}

fn no_notice() -> ApiError {
    ApiError::new(404, "Không tìm thấy thông báo")
}

async fn update(
    State(app): State<App>,
    Admin(admin): Admin,
    Ids([id]): Ids<1>,
    Body(notice): Body<NoticeInput>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let done = sqlx::query(
        "UPDATE announcements SET title = $2, message = $3, audience = $4, updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(&notice.title)
    .bind(&notice.message)
    .bind(&notice.audience)
    .execute(&mut *tx)
    .await?;
    if done.rows_affected() == 0 {
        return Err(no_notice());
    }
    save_popup(&mut tx, id, &notice).await?;
    if notice.show_again {
        sqlx::query("DELETE FROM popup_dismissals WHERE announcement_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM announcement_reads WHERE announcement_id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
    }
    audit::record(&mut tx, &admin, "notification_updated").await?;
    tx.commit().await?;
    Ok(Json(
        json!({"message": "Đã lưu thay đổi", "show_again": notice.show_again}),
    ))
}

#[derive(FromRow)]
struct Notice {
    id: Uuid,
    title: String,
    message: String,
    audience: String,
    created_at: DateTime<Utc>,
    popup: bool,
    image_url: Option<String>,
    link_url: Option<String>,
    link_label: Option<String>,
    #[sqlx(default)]
    read: bool,
}

async fn list(State(app): State<App>, _: Admin) -> ApiResult<Json<Vec<Value>>> {
    let rows: Vec<Notice> = sqlx::query_as(
        "SELECT n.*, p.announcement_id IS NOT NULL AS popup, p.image_url, p.link_url, p.link_label
         FROM announcements n LEFT JOIN announcement_popups p ON p.announcement_id = n.id
         ORDER BY n.created_at DESC LIMIT 100",
    )
    .fetch_all(&app.db)
    .await?;
    let view = |n: Notice| {
        json!({"id": n.id, "title": n.title, "message": n.message, "audience": n.audience, "created_at": iso(n.created_at),
            "popup": n.popup, "image_url": n.image_url, "link_url": n.link_url, "link_label": n.link_label})
    };
    Ok(Json(rows.into_iter().map(view).collect()))
}

async fn remove(State(app): State<App>, Admin(admin): Admin, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    // Reads, popups and dismissals go with it.
    sqlx::query("DELETE FROM announcements WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut tx, &admin, "notification_removed").await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Đã gỡ thông báo"})))
}

/// Announcements for the user's group and the outcome of their own answer suggestions, newest first.
async fn inbox(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Vec<Value>>> {
    let mut db = app.db.acquire().await?;
    let notices: Vec<Notice> = sqlx::query_as(
        "SELECT n.*, p.announcement_id IS NOT NULL AS popup, p.image_url, p.link_url, p.link_label,
                EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = n.id AND r.user_id = $1) AS read
         FROM announcements n LEFT JOIN announcement_popups p ON p.announcement_id = n.id
         WHERE n.audience IN ('ALL', $2) ORDER BY n.created_at DESC LIMIT 50",
    )
    .bind(user.id)
    .bind(user.role.as_str())
    .fetch_all(&mut *db)
    .await?;
    let accepted: Vec<(Uuid, Option<String>, DateTime<Utc>, bool)> = sqlx::query_as(
        "SELECT id, message, finished_at, notice_read_at IS NOT NULL FROM answer_verifications
         WHERE user_id = $1 AND status = 'accepted' AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 50",
    )
    .bind(user.id)
    .fetch_all(&mut *db)
    .await?;
    let mut messages: Vec<(DateTime<Utc>, Value)> = Vec::new();
    for n in notices {
        // The picture and button stay in the list, so a closed popup can be opened again from the bell.
        messages.push((
            n.created_at,
            json!({
                "id": n.id, "title": n.title, "message": n.message, "created_at": iso(n.created_at), "read": n.read,
                "image_url": n.image_url, "link_url": n.link_url, "link_label": n.link_label,
            }),
        ));
    }
    for (id, message, at, read) in accepted {
        messages.push((at, json!({
            "id": id, "title": "Đáp án đóng góp đã được xác nhận", "message": message, "created_at": iso(at), "read": read,
        })));
    }
    messages.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    Ok(Json(
        messages.into_iter().take(50).map(|(_, message)| message).collect(),
    ))
}

async fn popups(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Vec<Value>>> {
    let rows: Vec<Notice> = sqlx::query_as(
        "SELECT n.*, true AS popup, p.image_url, p.link_url, p.link_label
         FROM announcements n JOIN announcement_popups p ON p.announcement_id = n.id
         WHERE n.audience IN ('ALL', $2)
           AND NOT EXISTS (SELECT 1 FROM popup_dismissals d WHERE d.announcement_id = n.id AND d.user_id = $1)
         ORDER BY n.created_at DESC LIMIT 5",
    )
    .bind(user.id)
    .bind(user.role.as_str())
    .fetch_all(&app.db)
    .await?;
    let view = |n: Notice| {
        json!({"id": n.id, "title": n.title, "message": n.message, "image_url": n.image_url,
            "link_url": n.link_url, "link_label": n.link_label})
    };
    Ok(Json(rows.into_iter().map(view).collect()))
}

async fn is_addressed_to(db: &mut PgConnection, id: Uuid, user: &User) -> sqlx::Result<bool> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM announcements WHERE id = $1 AND audience IN ('ALL', $2))")
        .bind(id)
        .bind(user.role.as_str())
        .fetch_one(db)
        .await
}

async fn dismiss_popup(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    if !is_addressed_to(&mut db, id, &user).await? {
        return Err(no_notice());
    }
    sqlx::query(
        "INSERT INTO popup_dismissals (id, announcement_id, user_id, dismissed_at)
         VALUES (gen_random_uuid(), $1, $2, now()) ON CONFLICT DO NOTHING",
    )
    .bind(id)
    .bind(user.id)
    .execute(&mut *db)
    .await?;
    Ok(Json(json!({"message": "Sẽ không hiển thị lại thông báo này"})))
}

async fn mark_read(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    if is_addressed_to(&mut db, id, &user).await? {
        sqlx::query(
            "INSERT INTO announcement_reads (id, announcement_id, user_id, read_at)
             VALUES (gen_random_uuid(), $1, $2, now()) ON CONFLICT DO NOTHING",
        )
        .bind(id)
        .bind(user.id)
        .execute(&mut *db)
        .await?;
    } else {
        let personal = sqlx::query(
            "UPDATE answer_verifications SET notice_read_at = coalesce(notice_read_at, now())
             WHERE id = $1 AND user_id = $2 AND status = 'accepted'",
        )
        .bind(id)
        .bind(user.id)
        .execute(&mut *db)
        .await?;
        if personal.rows_affected() == 0 {
            return Err(no_notice());
        }
    }
    Ok(Json(json!({"message": "Đã đọc"})))
}
