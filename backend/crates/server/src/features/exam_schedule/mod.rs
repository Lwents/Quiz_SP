//! Learner exam calendar: manual entry, AI reading of a timetable photo, "studied" marks and email reminders.
//! Every row belongs to the signed-in learner; nobody reads or changes another calendar.

mod event;
mod extract;
pub mod reminders;

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, patch, post};
use axum::{Json, Router};
use chrono::{NaiveDate, Utc};
use quiz_domain::exam::{DEFAULT_REMIND_DAYS, clean_remind_days, parse_time, subject_key};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Ids, Payload, Reader};
use serde_json::{Value, json};
use sqlx::PgConnection;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use self::event::{ExamEvent, QuestionTotals, today};
use crate::features::accounts::user::User;
use crate::features::auth::session::CurrentUser;
use crate::features::courses::Subject;
use crate::features::integrations::config::{ai_key_is_set, mail_is_ready, mail_server};

const MAX_EVENTS: usize = 60;
const MAX_BULK: usize = 30;
const BAD_DATE: &str = "Ngày thi không hợp lệ.";
const BAD_TIME: &str = "Giờ thi không hợp lệ (ví dụ 07:30).";

pub fn routes() -> Router<App> {
    Router::new()
        .route("/exam-events", get(list).post(create))
        .route("/exam-events/bulk", post(create_many))
        .route("/exam-events/extract", post(extract::extract))
        .route("/exam-events/{id}", patch(update).delete(remove))
        .route("/exam-events/{id}/test-email", post(test_email))
}

fn sane_date(date: NaiveDate) -> bool {
    (-366..=800).contains(&(date - today()).num_days())
}

fn tidy(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

fn single_spaced(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

struct NewEvent {
    subject_name: String,
    subject_id: Option<Uuid>,
    exam_date: NaiveDate,
    start_time: Option<String>,
    room: Option<String>,
    exam_form: Option<String>,
    note: Option<String>,
    email_reminder: bool,
    remind_days: Vec<i64>,
    source: String,
}

impl Payload for NewEvent {
    fn read(f: &mut Reader<'_>) -> Self {
        let name = f.text("subject_name", 1, 200);
        let subject_name = single_spaced(&name);
        if !name.is_empty() && subject_name.is_empty() {
            f.reject("subject_name", "Hãy nhập tên môn thi.");
        }
        let exam_date = f.required("exam_date");
        if exam_date != NaiveDate::default() && !sane_date(exam_date) {
            f.reject("exam_date", BAD_DATE);
        }
        let given_time = tidy(f.optional("start_time"));
        let start_time = given_time.as_deref().and_then(parse_time);
        if given_time.is_some() && start_time.is_none() {
            f.reject("start_time", BAD_TIME);
        }
        let days = if f.has("remind_days") {
            f.list("remind_days", 0, 10)
        } else {
            DEFAULT_REMIND_DAYS.to_vec()
        };
        Self {
            subject_name,
            subject_id: f.optional("subject_id"),
            exam_date,
            start_time,
            room: tidy(f.optional_text("room", 0, 100)),
            exam_form: tidy(f.optional_text("exam_form", 0, 100)),
            note: tidy(f.optional_text("note", 0, 500)),
            email_reminder: f.or("email_reminder", false),
            remind_days: clean_remind_days(&days),
            source: f.choice("source", Some("manual"), &["manual", "ai"]),
        }
    }
}

impl NewEvent {
    fn into_event(self, user: &User) -> ExamEvent {
        ExamEvent {
            id: Uuid::new_v4(),
            user_id: user.id,
            subject_name: self.subject_name,
            subject_id: self.subject_id,
            exam_date: self.exam_date,
            start_time: self.start_time,
            room: self.room,
            exam_form: self.exam_form,
            note: self.note,
            studied: false,
            studied_at: None,
            email_reminder: self.email_reminder,
            remind_days: self.remind_days.into(),
            reminders_sent: Vec::new().into(),
            source: self.source,
        }
    }
}

async fn check_subject(db: &mut PgConnection, id: Option<Uuid>) -> ApiResult<()> {
    if let Some(id) = id
        && Subject::find(db, id).await?.is_none()
    {
        return Err(ApiError::coded(422, "SUBJECT_NOT_FOUND", "Môn học không tồn tại."));
    }
    Ok(())
}

fn too_many() -> ApiError {
    ApiError::coded(
        409,
        "TOO_MANY",
        format!("Mỗi tài khoản lưu tối đa {MAX_EVENTS} lịch thi."),
    )
}

async fn view(db: &mut PgConnection, event: ExamEvent) -> sqlx::Result<Value> {
    let totals = QuestionTotals::load(db, std::slice::from_ref(&event)).await?;
    Ok(event.view(today(), &totals))
}

async fn list(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let today = today();
    let events = ExamEvent::of_user(&mut db, user.id).await?;
    let totals = QuestionTotals::load(&mut db, &events).await?;
    let upcoming: Vec<&ExamEvent> = events.iter().filter(|e| e.days_left(today) >= 0).collect();
    Ok(Json(json!({
        "today": today,
        "events": events.iter().map(|e| e.view(today, &totals)).collect::<Vec<_>>(),
        "summary": {
            "total": events.len(),
            "upcoming": upcoming.len(),
            "studied": upcoming.iter().filter(|e| e.studied).count(),
            "next": upcoming.iter().find(|e| !e.studied).map(|e| e.view(today, &totals)),
        },
        "email_available": mail_is_ready(&app, &mut db).await?,
        "ai_available": ai_key_is_set(&app.settings),
        "account_email": user.email,
    })))
}

async fn create(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(input): Body<NewEvent>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    app.limiter.check(format!("exam-create:{}", user.id), 60, 60)?;
    let mut db = app.db.acquire().await?;
    if ExamEvent::of_user(&mut db, user.id).await?.len() >= MAX_EVENTS {
        return Err(too_many());
    }
    check_subject(&mut db, input.subject_id).await?;
    let event = input.into_event(&user);
    event.save(&mut db).await?;
    Ok((StatusCode::CREATED, Json(view(&mut db, event).await?)))
}

struct NewEvents(Vec<NewEvent>);

impl Payload for NewEvents {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.objects("events", 1, MAX_BULK))
    }
}

/// Saves a batch. A subject the learner already has gets the new date, time and room
/// instead of a second entry.
async fn create_many(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(NewEvents(inputs)): Body<NewEvents>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    app.limiter.check(format!("exam-create:{}", user.id), 60, 60)?;
    let mut tx = app.db.begin().await?;
    for input in &inputs {
        check_subject(&mut tx, input.subject_id).await?;
    }
    let mut events = ExamEvent::of_user(&mut tx, user.id).await?;
    let mut by_key: HashMap<String, usize> = HashMap::new();
    for (index, event) in events.iter().enumerate() {
        by_key.entry(subject_key(&event.subject_name)).or_insert(index);
    }
    let fresh: HashSet<String> = inputs
        .iter()
        .map(|i| subject_key(&i.subject_name))
        .filter(|key| !by_key.contains_key(key))
        .collect();
    if events.len() + fresh.len() > MAX_EVENTS {
        return Err(too_many());
    }
    let (mut created, mut changed, mut touched) = (0, HashSet::new(), Vec::new());
    for input in inputs {
        let key = subject_key(&input.subject_name);
        let index = match by_key.get(&key).filter(|_| !key.is_empty()) {
            None => {
                events.push(input.into_event(&user));
                created += 1;
                by_key.insert(key, events.len() - 1);
                events.len() - 1
            }
            Some(&index) => {
                let event = &mut events[index];
                if event.exam_date != input.exam_date {
                    // A new date needs its own reminders.
                    event.reminders_sent.0.clear();
                }
                event.exam_date = input.exam_date;
                event.start_time = input.start_time.or(event.start_time.take());
                event.room = input.room.or(event.room.take());
                event.exam_form = input.exam_form.or(event.exam_form.take());
                event.note = input.note.or(event.note.take());
                event.subject_id = event.subject_id.or(input.subject_id);
                changed.insert(index);
                index
            }
        };
        if !touched.contains(&index) {
            touched.push(index);
        }
    }
    for &index in &touched {
        events[index].save(&mut tx).await?;
    }
    let totals = QuestionTotals::load(&mut tx, &events).await?;
    tx.commit().await?;
    let today = today();
    let views: Vec<Value> = touched
        .iter()
        .map(|&index| events[index].view(today, &totals))
        .collect();
    Ok((
        StatusCode::CREATED,
        Json(json!({"created": created, "updated": changed.len(), "events": views})),
    ))
}

async fn own(db: &mut PgConnection, user: &User, id: Uuid) -> ApiResult<ExamEvent> {
    let event: Option<ExamEvent> = sqlx::query_as("SELECT * FROM exam_events WHERE id = $1 AND user_id = $2")
        .bind(id)
        .bind(user.id)
        .fetch_optional(db)
        .await?;
    event.ok_or_else(|| ApiError::coded(404, "NOT_FOUND", "Không tìm thấy lịch thi."))
}

/// Fields that were not sent stay as they are; optional ones can be cleared with `null`.
struct EventChanges {
    subject_name: Option<String>,
    subject_id: Option<Option<Uuid>>,
    exam_date: Option<NaiveDate>,
    start_time: Option<Option<String>>,
    room: Option<Option<String>>,
    exam_form: Option<Option<String>>,
    note: Option<Option<String>>,
    email_reminder: Option<bool>,
    remind_days: Option<Vec<i64>>,
    studied: Option<bool>,
}

impl Payload for EventChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        let mut line = |name, max| f.has(name).then(|| tidy(f.optional_text(name, 0, max)));
        Self {
            start_time: line("start_time", usize::MAX),
            room: line("room", 100),
            exam_form: line("exam_form", 100),
            note: line("note", 500),
            subject_name: f.optional_text("subject_name", 1, 200),
            subject_id: f.patch("subject_id"),
            exam_date: f.optional("exam_date"),
            email_reminder: f.optional("email_reminder"),
            remind_days: f
                .optional::<Vec<i64>>("remind_days")
                .map(|_| f.list("remind_days", 0, 10)),
            studied: f.optional("studied"),
        }
    }
}

async fn update(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
    Body(changes): Body<EventChanges>,
) -> ApiResult<Json<Value>> {
    let mut db = app.db.acquire().await?;
    let mut event = own(&mut db, &user, id).await?;
    let mut remind_again = false;
    if let Some(name) = changes.subject_name {
        event.subject_name = single_spaced(&name);
    }
    if let Some(subject_id) = changes.subject_id {
        check_subject(&mut db, subject_id).await?;
        event.subject_id = subject_id;
    }
    if let Some(date) = changes.exam_date {
        if !sane_date(date) {
            return Err(ApiError::coded(422, "BAD_DATE", BAD_DATE));
        }
        remind_again |= date != event.exam_date;
        event.exam_date = date;
    }
    if let Some(time) = changes.start_time {
        let bad = || ApiError::coded(422, "BAD_TIME", BAD_TIME);
        event.start_time = time.map(|t| parse_time(&t).ok_or_else(bad)).transpose()?;
    }
    event.room = changes.room.unwrap_or(event.room);
    event.exam_form = changes.exam_form.unwrap_or(event.exam_form);
    event.note = changes.note.unwrap_or(event.note);
    if let Some(days) = changes.remind_days {
        let days = clean_remind_days(&days);
        remind_again |= days != event.remind_days.0;
        event.remind_days = days.into();
    }
    if let Some(wanted) = changes.email_reminder {
        remind_again |= wanted && !event.email_reminder;
        event.email_reminder = wanted;
    }
    if let Some(studied) = changes.studied {
        event.studied = studied;
        event.studied_at = studied.then(Utc::now);
    }
    if remind_again {
        event.reminders_sent.0.clear();
    }
    event.save(&mut db).await?;
    Ok(Json(view(&mut db, event).await?))
}

async fn remove(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut db = app.db.acquire().await?;
    own(&mut db, &user, id).await?;
    sqlx::query("DELETE FROM exam_events WHERE id = $1")
        .bind(id)
        .execute(&mut *db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Sends this exam's reminder to the learner's own address right now.
async fn test_email(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Ids([id]): Ids<1>,
) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("exam-test-email:{}", user.id), 3, 60)?;
    let mut db = app.db.acquire().await?;
    let event = own(&mut db, &user, id).await?;
    let server = mail_server(&app, &mut db).await?;
    if !server.is_ready() {
        return Err(ApiError::coded(
            503,
            "MAIL_OFF",
            "Hệ thống chưa cấu hình gửi email. Hãy nhờ quản trị viên.",
        ));
    }
    let days = event.days_left(today()).max(0);
    let total = QuestionTotals::load(&mut db, std::slice::from_ref(&event))
        .await?
        .of(event.subject_id);
    drop(db);
    server
        .send(&user.email, reminders::reminder(&app, &event, days, total))
        .await
        .map_err(|error| {
            tracing::warn!("Exam test email failed: {error:#}");
            ApiError::coded(502, "MAIL_FAILED", "Không gửi được email. Hãy thử lại sau.")
        })?;
    Ok(Json(
        json!({"message": format!("Đã gửi email thử tới {}. Hãy kiểm tra cả thư rác.", user.email)}),
    ))
}
