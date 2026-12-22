//! One learner's attempt at a quiz and its answers.

use chrono::{DateTime, TimeDelta, Utc};
use quiz_domain::types::AttemptStatus;
use quiz_platform::error::ApiError;
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use uuid::Uuid;

use crate::features::quizzes::model::Quiz;

#[derive(Debug, Clone, FromRow)]
pub struct Attempt {
    pub id: Uuid,
    pub user_id: Uuid,
    pub quiz_id: Uuid,
    pub started_at: DateTime<Utc>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub status: AttemptStatus,
    pub score: f64,
    pub max_score: f64,
    pub duration_seconds: i32,
    /// Extra time given by an administrator.
    pub extra_minutes: i32,
}

impl Attempt {
    pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM attempts WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    /// The same, holding the row so that grading and saving answers take turns.
    pub async fn lock(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM attempts WHERE id = $1 FOR UPDATE")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    /// The learner's own attempt, or `None`.
    pub async fn own(db: &mut PgConnection, id: Uuid, user_id: Uuid) -> sqlx::Result<Option<Self>> {
        Ok(Self::find(db, id).await?.filter(|attempt| attempt.user_id == user_id))
    }

    pub fn is_running(&self) -> bool {
        self.status == AttemptStatus::InProgress
    }

    /// `None` when the quiz has no time limit.
    pub fn deadline(&self, quiz: &Quiz) -> Option<DateTime<Utc>> {
        let minutes = i64::from(quiz.duration_minutes) + i64::from(self.extra_minutes);
        (quiz.duration_minutes > 0).then(|| self.started_at + TimeDelta::minutes(minutes))
    }

    pub fn is_overdue(&self, quiz: &Quiz) -> bool {
        self.is_running() && self.deadline(quiz).is_some_and(|at| Utc::now() >= at)
    }

    /// The time limit of this attempt in minutes, 0 without one.
    pub fn minutes(&self, quiz: &Quiz) -> i32 {
        if quiz.duration_minutes > 0 {
            quiz.duration_minutes + self.extra_minutes
        } else {
            0
        }
    }
}

pub fn not_found() -> ApiError {
    ApiError::coded(404, "ATTEMPT_NOT_FOUND", "Attempt not found")
}

#[derive(Debug, Clone, FromRow)]
pub struct Answer {
    id: Uuid,
    pub question_id: Uuid,
    answer: Option<Value>,
    pub is_correct: Option<String>,
    pub score: f64,
    pub max_score: f64,
    feedback: Option<String>,
}

impl Answer {
    pub async fn of_attempt(db: &mut PgConnection, attempt_id: Uuid) -> sqlx::Result<Vec<Self>> {
        sqlx::query_as("SELECT * FROM attempt_answers WHERE attempt_id = $1 ORDER BY created_at, id")
            .bind(attempt_id)
            .fetch_all(db)
            .await
    }

    pub fn value(&self) -> &Value {
        self.answer.as_ref().unwrap_or(&Value::Null)
    }

    pub fn view(&self) -> Value {
        json!({
            "id": self.id, "question_id": self.question_id, "answer": self.answer, "is_correct": self.is_correct,
            "score": self.score, "max_score": self.max_score, "feedback": self.feedback,
        })
    }
}
