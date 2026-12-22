//! One exam in a learner's calendar.

use chrono::{DateTime, NaiveDate, Utc};
use quiz_domain::exam::{per_day, urgency, vietnam_time};
use serde_json::{Value, json};
use sqlx::types::Json;
use sqlx::{FromRow, PgConnection};
use std::collections::HashMap;
use uuid::Uuid;

pub fn today() -> NaiveDate {
    vietnam_time(Utc::now()).date_naive()
}

#[derive(Debug, Clone, FromRow)]
pub struct ExamEvent {
    pub id: Uuid,
    pub user_id: Uuid,
    pub subject_name: String,
    pub subject_id: Option<Uuid>,
    pub exam_date: NaiveDate,
    pub start_time: Option<String>,
    pub room: Option<String>,
    pub exam_form: Option<String>,
    pub note: Option<String>,
    pub studied: bool,
    pub studied_at: Option<DateTime<Utc>>,
    pub email_reminder: bool,
    pub remind_days: Json<Vec<i64>>,
    pub reminders_sent: Json<Vec<i64>>,
    pub source: String,
}

impl ExamEvent {
    pub async fn of_user(db: &mut PgConnection, user_id: Uuid) -> sqlx::Result<Vec<Self>> {
        sqlx::query_as("SELECT * FROM exam_events WHERE user_id = $1 ORDER BY exam_date, start_time")
            .bind(user_id)
            .fetch_all(db)
            .await
    }

    /// Writes the row, new or changed.
    pub async fn save(&self, db: &mut PgConnection) -> sqlx::Result<()> {
        sqlx::query(
            "INSERT INTO exam_events (id, user_id, subject_name, subject_id, exam_date, start_time, room, exam_form, note,
                 studied, studied_at, email_reminder, remind_days, reminders_sent, source, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now(), now())
             ON CONFLICT (id) DO UPDATE SET subject_name = excluded.subject_name, subject_id = excluded.subject_id,
                 exam_date = excluded.exam_date, start_time = excluded.start_time, room = excluded.room,
                 exam_form = excluded.exam_form, note = excluded.note, studied = excluded.studied,
                 studied_at = excluded.studied_at, email_reminder = excluded.email_reminder,
                 remind_days = excluded.remind_days, reminders_sent = excluded.reminders_sent, updated_at = now()",
        )
        .bind(self.id)
        .bind(self.user_id)
        .bind(&self.subject_name)
        .bind(self.subject_id)
        .bind(self.exam_date)
        .bind(&self.start_time)
        .bind(&self.room)
        .bind(&self.exam_form)
        .bind(&self.note)
        .bind(self.studied)
        .bind(self.studied_at)
        .bind(self.email_reminder)
        .bind(&self.remind_days)
        .bind(&self.reminders_sent)
        .bind(&self.source)
        .execute(db)
        .await?;
        Ok(())
    }

    pub fn days_left(&self, today: NaiveDate) -> i64 {
        (self.exam_date - today).num_days()
    }

    pub fn view(&self, today: NaiveDate, totals: &QuestionTotals) -> Value {
        let days = self.days_left(today);
        let total = totals.of(self.subject_id);
        json!({
            "id": self.id, "subject_name": self.subject_name, "subject_id": self.subject_id, "exam_date": self.exam_date,
            "start_time": self.start_time, "room": self.room, "exam_form": self.exam_form, "note": self.note,
            "studied": self.studied, "email_reminder": self.email_reminder, "remind_days": self.remind_days,
            "reminders_sent": self.reminders_sent, "source": self.source, "days_left": days,
            "urgency": urgency(days, self.studied), "question_total": total,
            "per_day": if days >= 0 && !self.studied { per_day(total, days) } else { 0 },
        })
    }
}

/// How many different questions the published quizzes of each course have.
pub struct QuestionTotals(HashMap<Uuid, i64>);

impl QuestionTotals {
    pub async fn load(db: &mut PgConnection, events: &[ExamEvent]) -> sqlx::Result<Self> {
        let subjects: Vec<Uuid> = events.iter().filter_map(|e| e.subject_id).collect();
        let rows: Vec<(Uuid, i64)> = sqlx::query_as(
            "SELECT q.subject_id, count(DISTINCT qq.question_id) FROM quizzes q JOIN quiz_questions qq ON qq.quiz_id = q.id
             WHERE q.subject_id = ANY($1) AND q.status = 'PUBLISHED' GROUP BY q.subject_id",
        )
        .bind(subjects)
        .fetch_all(db)
        .await?;
        Ok(Self(rows.into_iter().collect()))
    }

    pub fn of(&self, subject: Option<Uuid>) -> i64 {
        subject.and_then(|id| self.0.get(&id).copied()).unwrap_or(0)
    }
}
