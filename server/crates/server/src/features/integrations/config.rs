//! The AI and mail servers in use: what an administrator saved, or the server's own settings.

use quiz_platform::ai::AiServer;
use quiz_platform::config::Settings;
use quiz_platform::error::ApiResult;
use quiz_platform::input::{Payload, Reader, normalize_email};
use quiz_platform::mailer::MailServer;
use quiz_platform::{App, secrets};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgConnection;
use std::net::IpAddr;
use url::Url;

use crate::features::admin::policy::setting;

pub const AI: &str = "ai_integration";
pub const MAIL: &str = "mail_integration";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiConfig {
    pub base_url: String,
    pub model: String,
    /// Used when a request carries an image; empty means `model`.
    #[serde(default)]
    pub vision_model: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MailConfig {
    pub host: String,
    pub port: i64,
    pub tls_mode: String,
    pub username: String,
    pub from_email: String,
    pub from_name: String,
}

fn check_ai_url(value: &str, operator_url: &str) -> Result<(), &'static str> {
    let invalid = "URL API không hợp lệ; không nhúng khóa vào URL";
    let url = Url::parse(value).map_err(|_| invalid)?;
    let host = url.host_str().unwrap_or_default().trim_matches(['[', ']']).to_owned();
    if !matches!(url.scheme(), "http" | "https")
        || host.is_empty()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(invalid);
    }
    // Plain HTTP only inside our own network, or to the address the operator configured.
    let private = match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_private() || ip.is_loopback(),
        Ok(IpAddr::V6(ip)) => ip.is_unique_local() || ip.is_loopback(),
        Err(_) => host == "localhost",
    };
    if url.scheme() == "http" && !private && value != operator_url.trim_end_matches('/') {
        return Err("API ngoài máy chủ phải dùng HTTPS");
    }
    Ok(())
}

pub struct AiInput {
    pub config: AiConfig,
    pub api_key: Option<String>,
}

impl AiInput {
    /// The rule needs the server's settings, which a payload cannot see.
    pub fn check(&self, settings: &Settings) -> Result<(), &'static str> {
        check_ai_url(&self.config.base_url, &settings.ai_base_url)
    }
}

const LINE_BREAKS: [char; 2] = ['\r', '\n'];

impl Payload for AiInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let base_url = f.text("base_url", 1, 1000).trim().trim_end_matches('/').to_owned();
        let model = f.text("model", 1, 200);
        if !model.is_empty() && (model.trim().is_empty() || model.contains(LINE_BREAKS)) {
            f.reject("model", "Model không hợp lệ");
        }
        let vision_model = f.optional_text("vision_model", 0, 200).unwrap_or_default();
        if vision_model.contains(LINE_BREAKS) {
            f.reject("vision_model", "Model không hợp lệ");
        }
        Self {
            config: AiConfig {
                base_url,
                model: model.trim().into(),
                vision_model: vision_model.trim().into(),
            },
            api_key: f.optional("api_key"),
        }
    }
}

pub struct MailInput {
    pub config: MailConfig,
    pub password: Option<String>,
}

fn line(f: &mut Reader<'_>, name: &str, default: &str, max: usize) -> String {
    let value = f.optional_text(name, 0, max).unwrap_or_else(|| default.to_owned());
    if value.contains(LINE_BREAKS) {
        f.reject(name, "Không cho phép ký tự xuống dòng");
    }
    value.trim().to_owned()
}

impl Payload for MailInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let host = line(f, "host", "", 255);
        if host.contains(['/', ':', '@', '?', '#', ' ']) {
            f.reject("host", "Chỉ nhập tên máy chủ SMTP");
        }
        let from_email = line(f, "from_email", "", 255);
        if !from_email.is_empty() && normalize_email(&from_email).is_none() {
            f.reject("from_email", "Email gửi không hợp lệ");
        }
        let from_name = line(f, "from_name", "Lwent Pro", 120);
        if from_name.is_empty() {
            f.reject("from_name", "Hãy nhập tên người gửi");
        }
        Self {
            config: MailConfig {
                host,
                port: f.int("port", 465, 1, 65535),
                tls_mode: f.choice("tls_mode", Some("ssl"), &["ssl", "starttls"]),
                username: line(f, "username", "", 255),
                from_email,
                from_name,
            },
            password: f.optional("password"),
        }
    }
}

fn overlay(defaults: Value, saved: Option<Value>) -> Value {
    let mut merged = defaults;
    if let (Some(target), Some(Value::Object(saved))) = (merged.as_object_mut(), saved) {
        target.extend(saved);
    }
    merged
}

pub async fn ai_config(app: &App, db: &mut PgConnection) -> ApiResult<AiConfig> {
    let defaults =
        serde_json::json!({"base_url": app.settings.ai_base_url.trim_end_matches('/'), "model": app.settings.ai_model});
    let merged = overlay(defaults, setting(db, AI).await?);
    serde_json::from_value(merged).map_err(quiz_platform::error::ApiError::internal)
}

pub async fn mail_config(app: &App, db: &mut PgConnection) -> ApiResult<MailConfig> {
    let smtp = &app.settings.smtp;
    let defaults = serde_json::json!({"host": smtp.host, "port": smtp.port, "tls_mode": smtp.tls_mode,
        "username": smtp.username, "from_email": smtp.from_email, "from_name": smtp.from_name});
    let merged = overlay(defaults, setting(db, MAIL).await?);
    let mut config: MailConfig = serde_json::from_value(merged).map_err(quiz_platform::error::ApiError::internal)?;
    // Installations from before the rename may still hold the old default sender.
    if matches!(config.from_name.trim().to_lowercase().as_str(), "hnue" | "hnue pro") {
        config.from_name = "Lwent Pro".into();
    }
    Ok(config)
}

pub fn ai_key_is_set(settings: &Settings) -> bool {
    secrets::is_stored(settings, "ai") || !settings.ai_api_key.is_empty()
}

pub fn mail_password_is_set(settings: &Settings) -> bool {
    secrets::is_stored(settings, "smtp") || !settings.smtp.password.is_empty()
}

/// `None` when no API key is configured.
pub async fn ai_server(app: &App, db: &mut PgConnection) -> ApiResult<Option<AiServer>> {
    let config = ai_config(app, db).await?;
    let key = secrets::read(&app.settings, "ai")?.unwrap_or_else(|| app.settings.ai_api_key.clone());
    Ok((!key.is_empty()).then_some(AiServer {
        base_url: config.base_url,
        model: config.model,
        vision_model: config.vision_model,
        key,
    }))
}

pub async fn mail_server(app: &App, db: &mut PgConnection) -> ApiResult<MailServer> {
    let config = mail_config(app, db).await?;
    let password = secrets::read(&app.settings, "smtp")?.unwrap_or_else(|| app.settings.smtp.password.clone());
    Ok(to_server(config, password))
}

/// Whether mail could be sent, without decrypting the password.
pub async fn mail_is_ready(app: &App, db: &mut PgConnection) -> ApiResult<bool> {
    let password = if mail_password_is_set(&app.settings) { "set" } else { "" };
    Ok(to_server(mail_config(app, db).await?, password.into()).is_ready())
}

fn to_server(config: MailConfig, password: String) -> MailServer {
    MailServer {
        host: config.host,
        port: u16::try_from(config.port).unwrap_or(465),
        starttls: config.tls_mode == "starttls",
        username: config.username,
        password,
        from_email: config.from_email,
        from_name: config.from_name,
    }
}

#[cfg(test)]
mod tests {
    use super::check_ai_url;

    #[test]
    fn plain_http_only_inside_our_network() {
        let operator = "http://ai-proxy:8317/v1";
        for good in [
            "https://api.example.com/v1",
            "http://localhost:8000/v1",
            "http://10.0.0.5/v1",
            "http://[::1]/v1",
            operator,
        ] {
            assert_eq!(check_ai_url(good, operator), Ok(()), "{good}");
        }
        for bad in [
            "http://api.example.com/v1",
            "http://169.254.169.254/",
            "https://key@host/v1",
            "https://h/v1?key=1",
            "ftp://h",
            "h",
        ] {
            assert!(check_ai_url(bad, operator).is_err(), "{bad}");
        }
    }
}
