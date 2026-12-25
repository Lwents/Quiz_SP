//! Work given to classes, and how far each student got.

use chrono::{DateTime, Utc};
use quiz_domain::classwork::{Progress, Work, summarize};
use quiz_domain::types::{AttemptStatus, QuizStatus};
use quiz_platform::time::{iso, iso_or_null};
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(Debug, Clone, FromRow)]
pub struct Assignment {
    pub id: Uuid,
    pub classroom_id: Uuid,
    pub quiz_id: Uuid,
    pub created_at: DateTime<Utc>,
    pub due_at: Option<DateTime<Utc>>,
    title: String,
    pub status: QuizStatus,
    duration_minutes: i32,
    max_attempts: i32,
}

impl Assignment {
    pub async fn of_classes(db: &mut PgConnection, classrooms: &[Uuid]) -> sqlx::Result<Vec<Self>> {
        sqlx::query_as(
            "SELECT a.id, a.classroom_id, a.quiz_id, a.created_at, a.due_at, q.title, q.status, q.duration_minutes, q.max_attempts
             FROM classroom_assignments a JOIN quizzes q ON q.id = a.quiz_id
             WHERE a.classroom_id = ANY($1) ORDER BY a.created_at, a.id",
        )
        .bind(classrooms)
        .fetch_all(db)
        .await
    }

    pub fn view(&self) -> Value {
        json!({
            "id": self.id, "quiz_id": self.quiz_id, "quiz_title": self.title, "quiz_status": self.status,
            "duration_minutes": self.duration_minutes, "max_attempts": self.max_attempts,
            "assigned_at": iso(self.created_at), "due_at": iso_or_null(self.due_at),
        })
    }
}

/// Attempts grouped by student and quiz.
pub struct Results(HashMap<(Uuid, Uuid), Vec<Work>>);

impl Results {
    pub async fn load(db: &mut PgConnection, students: &[Uuid], assignments: &[Assignment]) -> sqlx::Result<Self> {
        #[derive(FromRow)]
        struct Row {
            id: Uuid,
            user_id: Uuid,
            quiz_id: Uuid,
            status: AttemptStatus,
            started_at: DateTime<Utc>,
            submitted_at: Option<DateTime<Utc>>,
            score: f64,
            max_score: f64,
        }
        let quizzes: Vec<Uuid> = assignments.iter().map(|a| a.quiz_id).collect();
        let rows: Vec<Row> =
            sqlx::query_as("SELECT * FROM attempts WHERE user_id = ANY($1) AND quiz_id = ANY($2) ORDER BY started_at")
                .bind(students)
                .bind(quizzes)
                .fetch_all(db)
                .await?;
        let mut grouped: HashMap<_, Vec<Work>> = HashMap::new();
        for r in rows {
            grouped.entry((r.user_id, r.quiz_id)).or_default().push(Work {
                id: r.id,
                status: r.status,
                started_at: r.started_at,
                submitted_at: r.submitted_at,
                score: r.score,
                max_score: r.max_score,
            });
        }
        Ok(Self(grouped))
    }

    pub fn of(&self, student: Uuid, assignment: &Assignment) -> Value {
        let attempts = self
            .0
            .get(&(student, assignment.quiz_id))
            .map_or(&[][..], Vec::as_slice);
        let open = |status: &str| {
            json!({"status": status, "attempts": 0, "percentage": null, "best_attempt_id": null,
                "first_submitted_at": null, "late": false})
        };
        match summarize(assignment.created_at, assignment.due_at, attempts) {
            Progress::NotStarted => open("NOT_STARTED"),
            Progress::InProgress => open("IN_PROGRESS"),
            Progress::Done {
                attempts,
                percentage,
                best,
                first_submitted_at,
                late,
            } => {
                json!({"status": "DONE", "attempts": attempts, "percentage": percentage, "best_attempt_id": best,
                    "first_submitted_at": iso(first_submitted_at), "late": late})
            }
        }
    }
}
