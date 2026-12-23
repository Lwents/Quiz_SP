//! Numbers for the three home pages.

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, NaiveDate, Utc};
use quiz_domain::classwork::percentage;
use quiz_platform::App;
use quiz_platform::error::ApiResult;
use quiz_platform::input::{Payload, Query, Reader};
use quiz_platform::time::iso_or_null;
use serde_json::{Value, json};
use sqlx::FromRow;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::features::admin::first_day;
use crate::features::auth::session::{Admin, CurrentUser, Teacher};
use crate::features::teaching::access::{
    QUIZ_SUBJECT, managed_quiz, reviewable_attempt, taught_student, visible_question,
};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/stats/admin/overview", get(admin))
        .route("/stats/student/dashboard", get(student))
        .route("/stats/teacher/overview", get(teacher))
}

struct Period(i64);

impl Payload for Period {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.or("days", 14).clamp(7, 90))
    }
}

#[derive(FromRow)]
struct Accounts {
    total: i64,
    locked: i64,
    pending: i64,
    students: i64,
    admins: i64,
}

/// Count student submissions just as in /admin/reports. Keep unassigned quizzes in daily totals.
async fn learning(db: &mut sqlx::PgConnection, period: &[NaiveDate]) -> sqlx::Result<Value> {
    let total: i64 = sqlx::query_scalar("SELECT count(*) FROM quizzes")
        .fetch_one(&mut *db)
        .await?;
    let created: Vec<(NaiveDate, i64)> = sqlx::query_as(
        "SELECT (created_at AT TIME ZONE 'UTC')::date, count(*) FROM quizzes
         WHERE created_at >= $1::timestamp AT TIME ZONE 'UTC' GROUP BY 1",
    )
    .bind(period[0])
    .fetch_all(&mut *db)
    .await?;
    let created: HashMap<_, _> = created.into_iter().collect();
    let submissions: Vec<(NaiveDate, Option<String>, i64)> = sqlx::query_as(&format!(
        "SELECT (a.submitted_at AT TIME ZONE 'UTC')::date, s.name, count(*)
         FROM attempts a JOIN users u ON u.id = a.user_id
         LEFT JOIN quizzes q ON q.id = a.quiz_id LEFT JOIN subjects s ON s.id = {QUIZ_SUBJECT}
         WHERE u.role = 'STUDENT' AND a.status IN ('SUBMITTED', 'GRADED')
           AND a.submitted_at >= $1::timestamp AT TIME ZONE 'UTC' GROUP BY 1, 2"
    ))
    .bind(period[0])
    .fetch_all(db)
    .await?;
    let mut by_day = HashMap::<NaiveDate, i64>::new();
    let mut by_subject = HashMap::<String, i64>::new();
    for (day, subject, count) in submissions {
        *by_day.entry(day).or_default() += count;
        if let Some(name) = subject {
            *by_subject.entry(name).or_default() += count;
        }
    }
    let mut subjects: Vec<_> = by_subject.into_iter().collect();
    subjects.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    let subjects: Vec<_> = subjects
        .into_iter()
        .take(5)
        .map(|(name, count)| json!({"name":name,"count":count}))
        .collect();
    let daily: Vec<_> = period.iter().map(|day| json!({
        "date":day,"new_quizzes":created.get(day).copied().unwrap_or(0),"submissions":by_day.get(day).copied().unwrap_or(0)
    })).collect();
    Ok(json!({"total_quizzes":total,"daily":daily,"subjects":subjects}))
}

async fn admin(State(app): State<App>, _: Admin, Query(Period(days)): Query<Period>) -> ApiResult<Json<Value>> {
    let start = first_day(days);
    let mut db = app.db.acquire().await?;
    // Disjoint groups: a locked account counts as locked even if it never confirmed its email.
    let accounts: Accounts = sqlx::query_as(
        "SELECT count(*) AS total, count(*) FILTER (WHERE NOT u.is_active) AS locked,
                count(*) FILTER (WHERE u.is_active AND v.user_id IS NOT NULL AND v.verified_at IS NULL) AS pending,
                count(*) FILTER (WHERE u.role = 'STUDENT') AS students, count(*) FILTER (WHERE u.role = 'ADMIN') AS admins
         FROM users u LEFT JOIN email_verifications v ON v.user_id = u.id",
    )
    .fetch_one(&mut *db)
    .await?;
    let registrations: Vec<(NaiveDate, i64)> = sqlx::query_as(
        "SELECT (created_at AT TIME ZONE 'UTC')::date, count(*) FROM users
         WHERE created_at >= $1::timestamp AT TIME ZONE 'UTC' GROUP BY 1",
    )
    .bind(start)
    .fetch_all(&mut *db)
    .await?;
    let registrations: HashMap<NaiveDate, i64> = registrations.into_iter().collect();
    let new_users: i64 = registrations.values().sum();
    let sign_ins: Vec<(NaiveDate, String, i64)> = sqlx::query_as(
        "SELECT (occurred_at AT TIME ZONE 'UTC')::date, action, count(*) FROM audit_logs
         WHERE occurred_at >= $1::timestamp AT TIME ZONE 'UTC'
           AND action IN ('login_success', 'login_failed', 'login_blocked', 'login_locked') GROUP BY 1, 2",
    )
    .bind(start)
    .fetch_all(&mut *db)
    .await?;
    let on = |day: Option<NaiveDate>, actions: &[&str]| -> i64 {
        let wanted = |(at, action, _): &&(NaiveDate, String, i64)| {
            day.is_none_or(|day| day == *at) && actions.contains(&action.as_str())
        };
        sign_ins.iter().filter(wanted).map(|(.., count)| count).sum()
    };
    const BLOCKED: [&str; 2] = ["login_blocked", "login_locked"];
    let period: Vec<NaiveDate> = start.iter_days().take(days as usize).collect();
    let login_chart: Vec<Value> = period
        .iter()
        .map(|day| {
            json!({"date": day, "success": on(Some(*day), &["login_success"]), "failed": on(Some(*day), &["login_failed"]),
                "blocked": on(Some(*day), &BLOCKED)})
        })
        .collect();
    // The growth chart starts from the accounts that existed before the period.
    let mut running = accounts.total - new_users;
    let user_chart: Vec<Value> = period
        .iter()
        .map(|day| {
            let new = registrations.get(day).copied().unwrap_or(0);
            running += new;
            json!({"date": day, "new_users": new, "total_users": running})
        })
        .collect();
    type Event = (
        Uuid,
        Option<Uuid>,
        Option<String>,
        Option<String>,
        String,
        Option<DateTime<Utc>>,
    );
    let recent: Vec<Event> = sqlx::query_as(
        "SELECT a.id, a.user_id, a.email, u.full_name, a.action, a.occurred_at
         FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
         WHERE a.action IN ('login_success', 'login_failed', 'login_blocked', 'login_locked')
         ORDER BY a.occurred_at DESC LIMIT 30",
    )
    .fetch_all(&mut *db)
    .await?;
    let event = |(id, user_id, email, name, action, at): Event| json!({"id": id, "user_id": user_id, "email": email, "full_name": name, "action": action, "occurred_at": iso_or_null(at)});
    let learning = learning(&mut db, &period).await?;
    let no_access = accounts.locked + accounts.pending;
    Ok(Json(json!({
        "period_days": days, "learning": learning,
        "users": {
            "total": accounts.total, "active": accounts.total - no_access, "inactive": accounts.locked,
            "pending_verification": accounts.pending, "no_access": no_access, "new_in_period": new_users,
            "by_role": {"students": accounts.students, "admins": accounts.admins,
                "teachers": accounts.total - accounts.students - accounts.admins},
        },
        "security": {
            "failed_logins_in_period": on(None, &["login_failed"]), "blocked_logins_in_period": on(None, &BLOCKED),
            "controls": [
                "Giới hạn yêu cầu đăng nhập đang bật",
                "Phiên đăng nhập bị thu hồi khi đổi mật khẩu hoặc khóa tài khoản",
                "Nhật ký chỉ lưu trạng thái đăng nhập, không lưu mật khẩu, token hay IP",
            ],
        },
        "login_chart": login_chart, "user_chart": user_chart,
        "recent_logins": recent.into_iter().map(event).collect::<Vec<_>>(),
    })))
}

#[derive(FromRow)]
struct Finished {
    id: Uuid,
    user_id: Uuid,
    quiz_id: Uuid,
    title: String,
    score: f64,
    max_score: f64,
    duration_seconds: i32,
    submitted_at: Option<DateTime<Utc>>,
}

async fn student(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Value>> {
    let attempts: Vec<Finished> = sqlx::query_as(
        "SELECT a.*, q.title FROM attempts a JOIN quizzes q ON q.id = a.quiz_id
         WHERE a.user_id = $1 AND $2 AND a.status <> 'IN_PROGRESS' ORDER BY a.submitted_at DESC",
    )
    .bind(user.id)
    .bind(user.is_student())
    .fetch_all(&app.db)
    .await?;
    let recent = attempts.iter().take(10).map(|a| {
        json!({"attempt_id": a.id, "quiz_id": a.quiz_id, "quiz_title": a.title, "score": a.score, "max_score": a.max_score,
            "percentage": percentage(a.score, a.max_score), "submitted_at": iso_or_null(a.submitted_at),
            "duration_seconds": a.duration_seconds})
    });
    let (score, max): (f64, f64) = (
        attempts.iter().map(|a| a.score).sum(),
        attempts.iter().map(|a| a.max_score).sum(),
    );
    Ok(Json(json!({
        "total_attempts": attempts.len(),
        "unique_quizzes_completed": attempts.iter().map(|a| a.quiz_id).collect::<HashSet<_>>().len(),
        "average_percentage": percentage(score, max),
        "total_study_time_seconds": attempts.iter().map(|a| i64::from(a.duration_seconds)).sum::<i64>(),
        "recent_history": recent.collect::<Vec<_>>(),
    })))
}

/// Numbers for the teacher's own courses and classes.
async fn teacher(State(app): State<App>, Teacher(user): Teacher) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    // `$2` is the optional course of `taught_student`: always all of them here.
    let graded = format!(
        "FROM attempts a JOIN users u ON u.id = a.user_id JOIN quizzes q ON q.id = a.quiz_id
         WHERE a.status = 'GRADED' AND u.role = 'STUDENT' AND {}",
        reviewable_attempt(1)
    );
    let counts = format!(
        "SELECT (SELECT count(*) FROM quizzes q WHERE {quiz}), (SELECT count(*) FROM quizzes q WHERE q.status = 'PUBLISHED' AND {quiz}),
                (SELECT count(*) FROM questions qn WHERE {}), (SELECT count(*) FROM users u WHERE u.role = 'STUDENT' AND {}),
                (SELECT count(*) {graded})",
        visible_question(1),
        taught_student(1, 2),
        quiz = managed_quiz(1),
    );
    let (quizzes, published, questions, students, attempts): (i64, i64, i64, i64, i64) = sqlx::query_as(&counts)
        .bind(user.id)
        .bind(None::<Uuid>)
        .fetch_one(&mut *db)
        .await?;
    let recent: Vec<Finished> = sqlx::query_as(&format!(
        "SELECT a.*, q.title {graded} ORDER BY a.submitted_at DESC LIMIT 10"
    ))
    .bind(user.id)
    .fetch_all(&mut *db)
    .await?;
    let recent = recent.iter().map(|a| {
        json!({"attempt_id": a.id, "user_id": a.user_id, "quiz_id": a.quiz_id, "quiz_title": a.title, "score": a.score,
            "max_score": a.max_score, "percentage": percentage(a.score, a.max_score), "submitted_at": iso_or_null(a.submitted_at)})
    });
    Ok(Json(json!({
        "total_quizzes": quizzes, "published_quizzes": published, "total_questions": questions, "total_students": students,
        "total_attempts": attempts, "recent_attempts": recent.collect::<Vec<_>>(),
    })))
}
