//! Emails exam reminders, once for every day offset the learner chose.

use chrono::{Datelike, NaiveDate, Timelike, Utc};
use quiz_domain::exam::{due_offsets, per_day, vietnam_time};
use quiz_platform::App;
use quiz_platform::email_layout::{BRAND, Layout, button, escape};
use quiz_platform::error::ApiResult;
use quiz_platform::mailer::{Mail, MailServer};
use sqlx::FromRow;
use std::time::Duration;
use uuid::Uuid;

use super::event::{ExamEvent, QuestionTotals};
use crate::features::integrations::config::mail_server;

const POLL_EVERY: Duration = Duration::from_secs(900);
/// Vietnam time: reminders arrive in the morning, not at midnight.
const SEND_FROM_HOUR: u32 = 7;

fn written(date: NaiveDate) -> String {
    const WEEKDAYS: [&str; 7] = [
        "Thứ Hai",
        "Thứ Ba",
        "Thứ Tư",
        "Thứ Năm",
        "Thứ Sáu",
        "Thứ Bảy",
        "Chủ Nhật",
    ];
    format!(
        "{}, {}",
        WEEKDAYS[date.weekday().num_days_from_monday() as usize],
        date.format("%d/%m/%Y")
    )
}

pub fn reminder(app: &App, event: &ExamEvent, days: i64, question_total: i64) -> Mail {
    let base = app.settings.public_app_url.trim_end_matches('/');
    let link = event.subject_id.map_or_else(
        || format!("{base}/exam-schedule"),
        |id| format!("{base}/practice?subject={id}"),
    );
    let name = &event.subject_name;
    let when = match days {
        0 => "hôm nay".to_owned(),
        1 => "ngày mai".to_owned(),
        _ => format!("còn {days} ngày"),
    };
    let date = written(event.exam_date);
    let mut rows = vec![("Môn", name.as_str()), ("Ngày thi", date.as_str())];
    for (label, value) in [
        ("Giờ thi", &event.start_time),
        ("Phòng", &event.room),
        ("Hình thức", &event.exam_form),
    ] {
        rows.extend(value.as_deref().filter(|v| !v.is_empty()).map(|v| (label, v)));
    }
    let per_day = per_day(question_total, days);
    let tip = (per_day > 0).then(|| {
        format!("Gợi ý: ôn khoảng {per_day} câu mỗi ngày để làm hết {question_total} câu trong ngân hàng đề của môn.")
    });
    let lines: Vec<String> = rows
        .iter()
        .map(|(label, value)| format!("- {label}: {value}"))
        .collect();
    let text = format!(
        "Chào bạn,\n\nMôn {name} {when} sẽ thi.\n{}{}\n\nMở lịch thi và ôn luyện: {link}\n\nĐánh dấu \"Đã ôn xong\" trong trang Lịch thi để dừng nhắc môn này.",
        lines.join("\n"),
        tip.as_ref().map(|t| format!("\n\n{t}")).unwrap_or_default(),
    );
    let table: String = rows
        .iter()
        .map(|(label, value)| {
            format!(
                r#"<tr><td style="padding:8px 12px;color:#64748b;font-size:14px;width:110px;">{}</td><td style="padding:8px 12px;color:#0f172a;font-size:15px;font-weight:700;">{}</td></tr>"#,
                escape(label),
                escape(value)
            )
        })
        .collect();
    let tip = tip.map_or(String::new(), |t| {
        format!(r#"<p style="margin:16px 0 0;padding:14px 16px;border-radius:10px;background:#eff6ff;color:#334155;font-size:14px;line-height:1.6;">{}</p>"#, escape(&t))
    });
    let content = format!(
        r#"
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 0;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;">{table}</table>
                {tip}
                <p style="margin:22px 0 0;text-align:center;">{}</p>"#,
        button(&link, "Mở lịch thi và ôn luyện")
    );
    Mail {
        subject: format!("Nhắc lịch thi: {name} {when}"),
        text,
        html: Layout {
            preheader: &format!("{name} {when}. Đừng quên ôn tập."),
            title: &format!("{name}: {when} thi"),
            intro: &format!("Đây là lời nhắc lịch thi bạn đã đặt trên {BRAND}."),
            content: &content,
            footer: "Bạn nhận thư này vì đã bật nhắc qua email. Đánh dấu \"Đã ôn xong\" hoặc tắt nhắc trong trang Lịch thi để dừng.",
        }
        .render(),
    }
}

/// Exams that may still need a reminder. The row lock keeps two servers from sending the same one.
const WAITING: &str = "FROM exam_events e JOIN users u ON u.id = e.user_id
     WHERE e.email_reminder AND NOT e.studied AND e.exam_date >= $1 AND u.is_active";

async fn remind(app: &App, server: &MailServer, today: NaiveDate, id: Uuid) -> ApiResult<()> {
    #[derive(FromRow)]
    struct Waiting {
        #[sqlx(flatten)]
        event: ExamEvent,
        email: String,
    }
    let mut tx = app.db.begin().await?;
    let row: Option<Waiting> = sqlx::query_as(&format!(
        "SELECT e.*, u.email {WAITING} AND e.id = $2 FOR UPDATE OF e SKIP LOCKED"
    ))
    .bind(today)
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(Waiting { mut event, email }) = row else {
        return Ok(());
    };
    let days = event.days_left(today);
    let due = due_offsets(&event.remind_days, &event.reminders_sent, days);
    if due.is_empty() {
        return Ok(());
    }
    let total = QuestionTotals::load(&mut tx, std::slice::from_ref(&event))
        .await?
        .of(event.subject_id);
    if let Err(error) = server.send(&email, reminder(app, &event, days, total)).await {
        // The mail server is down: try again at the next poll.
        tracing::warn!("Không gửi được email nhắc lịch thi {id}: {error:#}");
        return Ok(());
    }
    let sent = &mut event.reminders_sent.0;
    sent.extend(due);
    sent.sort_unstable_by(|a, b| b.cmp(a));
    sent.dedup();
    event.save(&mut tx).await?;
    tx.commit().await?;
    Ok(())
}

async fn run_once(app: &App) -> ApiResult<()> {
    let now = vietnam_time(Utc::now());
    if now.hour() < SEND_FROM_HOUR {
        return Ok(());
    }
    let today = now.date_naive();
    let mut db = app.db.acquire().await?;
    let server = mail_server(app, &mut db).await?;
    if !server.is_ready() {
        return Ok(());
    }
    let waiting: Vec<Uuid> = sqlx::query_scalar(&format!("SELECT e.id {WAITING} ORDER BY e.exam_date"))
        .bind(today)
        .fetch_all(&mut *db)
        .await?;
    drop(db);
    for id in waiting {
        remind(app, &server, today, id).await?;
    }
    Ok(())
}

pub async fn reminder_worker(app: App) {
    loop {
        if let Err(error) = run_once(&app).await {
            tracing::error!("Tiến trình nhắc lịch thi gặp lỗi: {error}");
        }
        tokio::time::sleep(POLL_EVERY).await;
    }
}
