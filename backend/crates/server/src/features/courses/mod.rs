//! Courses ("subjects"), their topics and lessons, and course passwords.

pub mod access;
mod lessons;
mod subjects;
mod topics;

use axum::Router;
use quiz_platform::App;
use quiz_platform::error::ApiError;
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .merge(subjects::routes())
        .merge(topics::routes())
        .merge(lessons::routes())
}

#[derive(Debug, Clone, FromRow)]
pub struct Subject {
    pub id: Uuid,
    pub name: String,
    pub code: String,
    pub description: Option<String>,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

impl Subject {
    pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM subjects WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    /// The password itself is never shown, only whether there is one and whether it is behind this user.
    pub fn view(&self, access: access::Access) -> Value {
        json!({
            "name": self.name, "code": self.code, "description": self.description, "id": self.id,
            "created_at": quiz_platform::time::zulu(self.created_at),
            "is_locked": access.locked, "has_access": access.open,
        })
    }
}

#[derive(Debug, Clone, FromRow)]
pub struct Topic {
    pub id: Uuid,
    pub subject_id: Uuid,
    pub name: String,
    pub description: Option<String>,
    pub slide_url: Option<String>,
    pub order: i32,
    pub created_at: chrono::DateTime<chrono::Utc>,
}

impl Topic {
    pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM topics WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    pub async fn of_subject(db: &mut PgConnection, subject_id: Uuid) -> sqlx::Result<Vec<Self>> {
        sqlx::query_as(r#"SELECT * FROM topics WHERE subject_id = $1 ORDER BY "order", created_at"#)
            .bind(subject_id)
            .fetch_all(db)
            .await
    }

    pub fn view(&self) -> Value {
        json!({
            "name": self.name, "description": self.description, "subject_id": self.subject_id, "order": self.order,
            "id": self.id, "created_at": quiz_platform::time::zulu(self.created_at),
        })
    }
}

fn no_subject(message: &str) -> ApiError {
    ApiError::coded(404, "SUBJECT_NOT_FOUND", message)
}

/// A course or topic with student work can only be archived, so results are never lost.
fn has_attempts(code: &str, what: &str, count: i64, advice: &str) -> ApiError {
    let message = format!(
        "Không thể xóa {what} này vì các đề thi bên trong đã có {count} lượt làm bài của học sinh. Hãy lưu trữ (Archive) đề thi {advice}."
    );
    ApiError::coded(400, code, message)
}
