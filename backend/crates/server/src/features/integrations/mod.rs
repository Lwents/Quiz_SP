//! Administrator settings for AI and mail. Secrets can be written but never read back,
//! and provider errors are replaced by our own words.

pub mod config;

use axum::extract::State;
use axum::routing::{get, post};
use axum::{Json, Router};
use quiz_platform::ai::Ask;
use quiz_platform::email_layout::{BRAND, Layout};
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Email, Payload, Reader};
use quiz_platform::mailer::Mail;
use quiz_platform::{App, secrets};
use serde_json::{Value, json};

use self::config::{AI, AiInput, MAIL, MailInput};
use crate::features::accounts::user::User;
use crate::features::admin::{audit, policy};
use crate::features::auth::session::Admin;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/admin/integrations/ai", get(read_ai).put(save_ai))
        .route("/admin/integrations/ai/test", post(test_ai))
        .route("/admin/integrations/email", get(read_mail).put(save_mail))
        .route("/admin/integrations/email/test", post(test_mail))
}

async fn save(
    app: &App,
    admin: &User,
    key: &str,
    config: Value,
    context: &str,
    secret: Option<String>,
) -> ApiResult<()> {
    if let Some(secret) = secret.filter(|s| !s.is_empty()) {
        if secret.chars().count() > 4096 || secret.contains(['\r', '\n']) {
            return Err(ApiError::new(422, "Khóa/mật khẩu không hợp lệ"));
        }
        secrets::write(&app.settings, context, &secret)?;
    }
    let mut tx = app.db.begin().await?;
    policy::save_setting(&mut tx, key, &config).await?;
    audit::record(&mut tx, admin, &format!("{context}_config_updated")).await?;
    tx.commit().await?;
    Ok(())
}

async fn read_ai(State(app): State<App>, _: Admin) -> ApiResult<Json<Value>> {
    let mut out = json!(config::ai_config(&app, &mut *app.db.acquire().await?).await?);
    out["key_configured"] = json!(config::ai_key_is_set(&app.settings));
    Ok(Json(out))
}

async fn save_ai(State(app): State<App>, Admin(admin): Admin, Body(input): Body<AiInput>) -> ApiResult<Json<Value>> {
    input
        .check(&app.settings)
        .map_err(|message| ApiError::new(422, message))?;
    save(&app, &admin, AI, json!(input.config), "ai", input.api_key).await?;
    Ok(Json(json!({"message": "Đã lưu cấu hình AI"})))
}

async fn test_ai(State(app): State<App>, Admin(admin): Admin) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("admin-ai-test:{}", admin.id), 5, 60)?;
    let server = config::ai_server(&app, &mut *app.db.acquire().await?).await?;
    let server = server.ok_or_else(|| ApiError::new(400, "Chưa cấu hình API key"))?;
    let ask = Ask {
        model: server.model.clone(),
        messages: json!([{"role": "user", "content": "Reply with OK."}]),
        temperature: None,
        max_tokens: Some(900),
        seconds: 45,
    };
    server.chat(&app.http, ask).await.map_err(|_| {
        ApiError::new(
            502,
            "Kiểm tra AI thất bại. Kiểm tra URL, API key, model và chứng chỉ HTTPS.",
        )
    })?;
    Ok(Json(json!({"message": "Kết nối và gọi model AI thành công"})))
}

async fn read_mail(State(app): State<App>, _: Admin) -> ApiResult<Json<Value>> {
    let mut out = json!(config::mail_config(&app, &mut *app.db.acquire().await?).await?);
    out["password_configured"] = json!(config::mail_password_is_set(&app.settings));
    Ok(Json(out))
}

async fn save_mail(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(input): Body<MailInput>,
) -> ApiResult<Json<Value>> {
    save(&app, &admin, MAIL, json!(input.config), "smtp", input.password).await?;
    Ok(Json(json!({"message": "Đã lưu cấu hình email"})))
}

struct Recipient(String);

impl Payload for Recipient {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.required::<Email>("recipient").0)
    }
}

async fn test_mail(State(app): State<App>, Admin(admin): Admin, Body(to): Body<Recipient>) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("admin-smtp-test:{}", admin.id), 3, 60)?;
    let mut db = app.db.acquire().await?;
    let server = config::mail_server(&app, &mut db).await?;
    if !server.is_ready() {
        return Err(ApiError::new(
            400,
            "Điền máy chủ SMTP, email gửi và thông tin đăng nhập trước khi gửi thử",
        ));
    }
    server.send(&to.0, test_message()).await.map_err(|e| {
        tracing::warn!("Test email failed: {e:#}");
        ApiError::new(
            502,
            "Không gửi được email. Kiểm tra máy chủ, cổng, chế độ TLS và tài khoản SMTP.",
        )
    })?;
    audit::record(&mut db, &admin, "smtp_test_sent").await?;
    Ok(Json(
        json!({"message": "Máy chủ SMTP đã nhận email kiểm tra. Hãy kiểm tra hộp thư và thư rác."}),
    ))
}

fn test_message() -> Mail {
    let content = format!(
        r#"
                <p style="margin:20px 0 0;padding:16px;border-radius:10px;background:#ecfdf5;color:#166534;font-size:15px;line-height:1.7;">Email thử đã được gửi từ <strong>{BRAND}</strong>. Nếu bạn nhận được thư này, cấu hình SMTP đang hoạt động.</p>
                <p style="margin:18px 0 0;color:#64748b;font-size:13px;line-height:1.6;">Bạn có thể đóng email này. Không cần trả lời.</p>"#
    );
    Mail {
        subject: format!("Email kiểm tra {BRAND}"),
        text: format!(
            "Đây là email kiểm tra từ {BRAND}. Nếu bạn nhận được thư này, cấu hình SMTP đã gửi thư đến hộp thư của bạn."
        ),
        html: Layout {
            preheader: &format!("Email thử từ {BRAND}."),
            title: "Kiểm tra gửi email thành công",
            intro: &format!("Đây là thư kiểm tra cấu hình email của {BRAND}."),
            content: &content,
            footer: "Bạn nhận được email này do quản trị viên yêu cầu gửi thử.",
        }
        .render(),
    }
}
