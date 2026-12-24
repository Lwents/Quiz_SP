//! Single-use email confirmation links for new accounts. Only a hash of the token is stored.

use chrono::{DateTime, TimeDelta, Utc};
use quiz_platform::App;
use quiz_platform::email_layout::{BRAND, Layout, button, escape};
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::mailer::Mail;
use quiz_platform::security::{random_token, sha256_hex};
use sqlx::PgConnection;
use url::Url;
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::integrations::config::mail_server;

const RESEND_AFTER: TimeDelta = TimeDelta::seconds(60);
const TOKEN_TTL: TimeDelta = TimeDelta::minutes(30);

/// Only pending challenges block login. Legacy and admin-approved accounts have no challenge.
pub async fn require(db: &mut PgConnection, user_id: Uuid) -> ApiResult<()> {
    let waiting: Option<bool> =
        sqlx::query_scalar("SELECT verified_at IS NULL FROM email_verifications WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(db)
            .await?;
    if waiting == Some(true) {
        return Err(ApiError::coded(
            403,
            "EMAIL_NOT_VERIFIED",
            "Hãy xác minh email trước khi đăng nhập. Bạn có thể yêu cầu gửi lại link.",
        ));
    }
    Ok(())
}

fn confirmation_url(app: &App, token: &str) -> ApiResult<String> {
    let base = app.settings.public_app_url.trim_end_matches('/');
    let valid = Url::parse(base).is_ok_and(|url| {
        let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
        url.has_host()
            && url.username().is_empty()
            && url.password().is_none()
            && url.query().is_none()
            && url.fragment().is_none()
            && (url.scheme() == "https" || (url.scheme() == "http" && local))
    });
    if !valid {
        return Err(ApiError::new(
            503,
            "Chưa cấu hình địa chỉ website xác minh email hợp lệ",
        ));
    }
    Ok(format!("{base}/verify-email?token={token}"))
}

/// Sends a new link and stores its hash in the caller's transaction, so a failed mail leaves nothing behind.
pub async fn send(app: &App, db: &mut PgConnection, user: &User) -> ApiResult<()> {
    let server = mail_server(app, db).await?;
    if !server.is_ready() {
        return Err(ApiError::new(
            503,
            "Chưa cấu hình gửi email. Vui lòng liên hệ quản trị viên.",
        ));
    }
    let token = random_token();
    let link = confirmation_url(app, &token)?;
    let now = Utc::now();
    let row: Option<(Option<DateTime<Utc>>, DateTime<Utc>)> =
        sqlx::query_as("SELECT verified_at, sent_at FROM email_verifications WHERE user_id = $1 FOR UPDATE")
            .bind(user.id)
            .fetch_optional(&mut *db)
            .await?;
    match row {
        Some((Some(_), _)) => return Ok(()),
        Some((None, sent_at)) if sent_at > now - RESEND_AFTER => {
            return Err(ApiError::new(429, "Vui lòng chờ 60 giây trước khi gửi lại link"));
        }
        _ => {}
    }
    sqlx::query(
        "INSERT INTO email_verifications (user_id, token_hash, sent_at, expires_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) DO UPDATE
         SET token_hash = excluded.token_hash, sent_at = excluded.sent_at, expires_at = excluded.expires_at",
    )
    .bind(user.id)
    .bind(sha256_hex(token.as_bytes()))
    .bind(now)
    .bind(now + TOKEN_TTL)
    .execute(&mut *db)
    .await?;
    server.send(&user.email, confirmation_mail(&link)).await.map_err(|e| {
        tracing::warn!("Could not send a confirmation email: {e:#}");
        ApiError::new(502, "Không gửi được email xác minh. Vui lòng thử lại sau.")
    })
}

/// Sends another link when an unconfirmed account asks for it. The caller answers the same in every case.
pub async fn resend(app: &App, email: &str) -> ApiResult<()> {
    let mut tx = app.db.begin().await?;
    let user: Option<User> = sqlx::query_as("SELECT * FROM users WHERE lower(email) = $1 FOR UPDATE")
        .bind(email.to_lowercase())
        .fetch_optional(&mut *tx)
        .await?;
    let Some(user) = user else { return Ok(()) };
    let due: Option<bool> =
        sqlx::query_scalar("SELECT sent_at <= $2 FROM email_verifications WHERE user_id = $1 AND verified_at IS NULL")
            .bind(user.id)
            .bind(Utc::now() - RESEND_AFTER)
            .fetch_optional(&mut *tx)
            .await?;
    if due == Some(true) {
        send(app, &mut tx, &user).await?;
        tx.commit().await?;
    }
    Ok(())
}

pub async fn confirm(app: &App, token: &str) -> ApiResult<&'static str> {
    let invalid = || {
        ApiError::new(
            400,
            "Link không hợp lệ, đã dùng hoặc đã hết hạn. Hãy yêu cầu gửi lại link.",
        )
    };
    let mut tx = app.db.begin().await?;
    let row: Option<(Uuid, Option<DateTime<Utc>>, DateTime<Utc>)> = sqlx::query_as(
        "SELECT user_id, verified_at, expires_at FROM email_verifications WHERE token_hash = $1 FOR UPDATE",
    )
    .bind(sha256_hex(token.as_bytes()))
    .fetch_optional(&mut *tx)
    .await?;
    let (user_id, verified_at, expires_at) = row.ok_or_else(invalid)?;
    if verified_at.is_some() {
        return Ok("Email đã được xác minh. Bạn có thể đăng nhập.");
    }
    if expires_at <= Utc::now() {
        return Err(invalid());
    }
    sqlx::query("UPDATE email_verifications SET verified_at = now() WHERE user_id = $1")
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok("Đã xác minh email. Bạn có thể đăng nhập.")
}

fn confirmation_mail(link: &str) -> Mail {
    let button = button(link, "Xác minh email");
    let shown = escape(link);
    let content = format!(
        r#"
                <p style="margin:22px 0 18px;text-align:center;">{button}</p>
                <p style="margin:0 0 8px;color:#64748b;font-size:13px;line-height:1.6;">Nếu nút không hoạt động, hãy sao chép liên kết này vào trình duyệt:</p>
                <p style="margin:0;overflow-wrap:anywhere;color:#245bff;font-size:13px;line-height:1.6;"><a href="{shown}" style="color:#245bff;">{shown}</a></p>
                <p style="margin:20px 0 0;padding:14px 16px;border-radius:10px;background:#eff6ff;color:#334155;font-size:13px;line-height:1.6;">Liên kết có hiệu lực <strong>30 phút</strong> và chỉ dùng được một lần. Nếu bạn không tạo tài khoản, hãy bỏ qua thư này.</p>"#
    );
    Mail {
        subject: format!("Xác minh tài khoản {BRAND}"),
        text: format!(
            "Chào bạn,\n\nCảm ơn bạn đã đăng ký {BRAND}. Hãy mở liên kết sau để xác minh email và kích hoạt tài khoản:\n\n{link}\n\nLiên kết có hiệu lực trong 30 phút và chỉ dùng được một lần. Nếu bạn không tạo tài khoản, hãy bỏ qua thư này."
        ),
        html: Layout {
            preheader: &format!("Xác minh email để kích hoạt tài khoản {BRAND}."),
            title: "Xác minh email của bạn",
            intro: &format!("Cảm ơn bạn đã đăng ký {BRAND}. Xác minh địa chỉ email để kích hoạt tài khoản."),
            content: &content,
            footer: &format!("Yêu cầu này được thực hiện từ trang đăng ký {BRAND}."),
        }
        .render(),
    }
}
