//! Quizzes and questions as they are stored and shown.

use chrono::{DateTime, Utc};
use quiz_domain::scoring::config_or_empty;
use quiz_domain::types::{Difficulty, QuestionType, QuizStatus};
use quiz_platform::time::zulu;
use serde_json::{Map, Value, json};
use sqlx::{FromRow, PgConnection};
use uuid::Uuid;

#[derive(Debug, Clone, FromRow)]
pub struct Quiz {
    pub id: Uuid,
    pub title: String,
    pub slug: String,
    pub description: Option<String>,
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
    pub difficulty: Difficulty,
    /// 0 means no time limit.
    pub duration_minutes: i32,
    pub pass_score: f64,
    /// 0 means any number of attempts.
    pub max_attempts: i32,
    pub shuffle_questions: bool,
    pub shuffle_answers: bool,
    pub show_answer_after_submit: bool,
    pub allow_restart: bool,
    pub status: QuizStatus,
    pub created_by: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

impl Quiz {
    pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM quizzes WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    /// What everybody may know about the quiz.
    pub fn view(&self) -> Value {
        json!({
            "title": self.title, "slug": self.slug, "description": self.description, "subject_id": self.subject_id,
            "topic_id": self.topic_id, "difficulty": self.difficulty, "duration_minutes": self.duration_minutes,
            "pass_score": self.pass_score, "max_attempts": self.max_attempts,
            "shuffle_questions": self.shuffle_questions, "shuffle_answers": self.shuffle_answers,
            "show_answer_after_submit": self.show_answer_after_submit, "allow_restart": self.allow_restart,
            "status": self.status, "id": self.id,
        })
    }

    pub fn staff_view(&self) -> Value {
        let mut out = self.view();
        out["created_by"] = json!(self.created_by);
        out["created_at"] = zulu(self.created_at).into();
        out
    }
}

#[derive(Debug, Clone, FromRow)]
pub struct Question {
    pub id: Uuid,
    #[sqlx(rename = "type")]
    pub kind: QuestionType,
    pub title: Option<String>,
    pub content: String,
    pub points: f64,
    pub difficulty: Difficulty,
    config: Value,
    pub explanation: Option<String>,
    pub created_by: Option<Uuid>,
}

impl Question {
    pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM questions WHERE id = $1")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    /// The same, holding the row until the transaction ends.
    pub async fn lock(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<Self>> {
        sqlx::query_as("SELECT * FROM questions WHERE id = $1 FOR UPDATE")
            .bind(id)
            .fetch_optional(db)
            .await
    }

    pub fn config(&self) -> Value {
        config_or_empty(self.config.clone())
    }

    /// Everything, answer key included: only for staff and for reviewing a finished attempt.
    pub fn full_view(&self, points: f64, order: i32) -> Value {
        json!({
            "type": self.kind, "title": self.title, "content": self.content, "points": points,
            "difficulty": self.difficulty, "config": self.config(), "explanation": self.explanation,
            "id": self.id, "created_by": self.created_by, "order": order,
        })
    }

    /// The question while it is being answered; `config` comes from `student_view::learner_config`.
    pub fn learner_view(&self, config: Map<String, Value>, points: f64, order: i32) -> Value {
        json!({
            "id": self.id, "type": self.kind, "title": self.title, "content": self.content, "points": points,
            "difficulty": self.difficulty, "config": config, "order": order,
        })
    }
}

/// A question at its place in one quiz.
#[derive(Debug, Clone, FromRow)]
pub struct Placed {
    #[sqlx(flatten)]
    pub question: Question,
    pub position: i32,
    points_override: Option<f64>,
}

impl Placed {
    pub async fn of_quiz(db: &mut PgConnection, quiz_id: Uuid) -> sqlx::Result<Vec<Self>> {
        sqlx::query_as(
            r#"SELECT qn.*, qq."order" AS position, qq.points_override
               FROM quiz_questions qq JOIN questions qn ON qn.id = qq.question_id
               WHERE qq.quiz_id = $1 ORDER BY qq."order", qq.created_at, qq.id"#,
        )
        .bind(quiz_id)
        .fetch_all(db)
        .await
    }

    pub fn points(&self) -> f64 {
        self.points_override.unwrap_or(self.question.points)
    }

    pub fn full_view(&self) -> Value {
        self.question.full_view(self.points(), self.position)
    }
}
