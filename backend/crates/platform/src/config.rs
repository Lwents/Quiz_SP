//! Settings read once from environment variables. Defaults are safe for local use only.

use anyhow::{Context, bail};
use std::env;
use std::str::FromStr;

pub struct Settings {
    pub project_name: String,
    pub listen: String,
    /// Path under which the reverse proxy publishes the API, e.g. `/quiz`.
    pub root_path: String,
    /// Take the client address and scheme from `X-Forwarded-*`. Only behind our own proxy.
    pub trust_proxy: bool,
    pub database_url: String,
    pub secret_key: String,
    pub access_token_minutes: i64,
    pub refresh_token_days: i64,
    pub admin_login_username: String,
    pub admin_bootstrap_email: String,
    pub admin_bootstrap_password: String,
    pub cors_origins: Vec<String>,
    pub media_dir: String,
    pub public_app_url: String,
    pub extra_blocked_email_domains: String,
    pub turnstile_site_key: String,
    pub turnstile_secret_key: String,
    pub turnstile_verify_url: String,
    pub ai_base_url: String,
    pub ai_api_key: String,
    pub ai_model: String,
    pub ttdpt_service_url: String,
    pub ttdpt_service_token: String,
    pub ttdpt_auth_upstream: String,
    pub smtp: SmtpDefaults,
    pub r2_backup: R2BackupDefaults,
    pub integrations_env_file: String,
}

pub struct R2BackupDefaults {
    pub enabled: bool,
    pub endpoint: String,
    pub bucket: String,
    pub prefix: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub retention_days: i64,
    pub schedule_hour_vn: u32,
}

pub struct SmtpDefaults {
    pub host: String,
    pub port: i64,
    pub tls_mode: String,
    pub username: String,
    pub password: String,
    pub from_email: String,
    pub from_name: String,
}

fn text(name: &str, default: &str) -> String {
    env::var(name).unwrap_or_else(|_| default.to_owned())
}

fn parsed<T: FromStr>(name: &str, default: T) -> anyhow::Result<T> {
    match env::var(name) {
        Ok(value) if !value.trim().is_empty() => value
            .trim()
            .parse()
            .ok()
            .with_context(|| format!("{name} has an invalid value")),
        _ => Ok(default),
    }
}

fn database_url() -> anyhow::Result<String> {
    if let Ok(value) = env::var("DATABASE_URL")
        && !value.is_empty()
    {
        return Ok(value.replacen("postgresql+asyncpg://", "postgresql://", 1));
    }
    let mut url = url::Url::parse("postgresql://db")?;
    let invalid = |_| anyhow::anyhow!("Invalid POSTGRES_* settings");
    url.set_host(Some(&text("POSTGRES_SERVER", "db")))?;
    url.set_port(Some(parsed("POSTGRES_PORT", 5432)?)).map_err(invalid)?;
    url.set_username(&text("POSTGRES_USER", "postgres")).map_err(invalid)?;
    url.set_password(Some(&text("POSTGRES_PASSWORD", "postgres")))
        .map_err(invalid)?;
    url.set_path(&text("POSTGRES_DB", "quiz_db"));
    Ok(url.into())
}

impl Settings {
    pub fn from_env() -> anyhow::Result<Self> {
        let secret_key = text("SECRET_KEY", "");
        let lowered = secret_key.to_lowercase();
        if secret_key.chars().count() < 32 || lowered.starts_with("change-this") || lowered.starts_with("change-me") {
            bail!("Set SECRET_KEY to a random secret of at least 32 characters via environment");
        }
        let algorithm = text("ALGORITHM", "HS256");
        if algorithm != "HS256" {
            bail!("Only the HS256 signing algorithm is supported");
        }
        let origins = text("CORS_ORIGINS", r#"["http://localhost:5173"]"#);
        Ok(Self {
            project_name: text("PROJECT_NAME", "Quiz_SP System"),
            listen: text("LISTEN", "0.0.0.0:8000"),
            root_path: text("ROOT_PATH", "").trim_end_matches('/').to_owned(),
            trust_proxy: parsed("TRUST_PROXY", false)?,
            database_url: database_url()?,
            secret_key,
            access_token_minutes: parsed("ACCESS_TOKEN_EXPIRE_MINUTES", 60 * 24)?,
            refresh_token_days: parsed("REFRESH_TOKEN_EXPIRE_DAYS", 7)?,
            admin_login_username: text("ADMIN_LOGIN_USERNAME", ""),
            admin_bootstrap_email: text("ADMIN_BOOTSTRAP_EMAIL", "admin@example.com"),
            admin_bootstrap_password: text("ADMIN_BOOTSTRAP_PASSWORD", ""),
            cors_origins: serde_json::from_str(&origins).context("CORS_ORIGINS must be a JSON list")?,
            media_dir: text("MEDIA_DIR", "media"),
            public_app_url: text("PUBLIC_APP_URL", "http://localhost:5173"),
            extra_blocked_email_domains: text("EXTRA_BLOCKED_EMAIL_DOMAINS", ""),
            turnstile_site_key: text("TURNSTILE_SITE_KEY", ""),
            turnstile_secret_key: text("TURNSTILE_SECRET_KEY", ""),
            turnstile_verify_url: "https://challenges.cloudflare.com/turnstile/v0/siteverify".to_owned(),
            ai_base_url: text("AI_BASE_URL", "http://localhost:8000/v1"),
            ai_api_key: text("AI_API_KEY", ""),
            ai_model: text("AI_MODEL", "ag/gemini-3.8-flash-high"),
            ttdpt_service_url: text("TTDPT_SERVICE_URL", "").trim_end_matches('/').to_owned(),
            ttdpt_service_token: text("TTDPT_SERVICE_TOKEN", ""),
            ttdpt_auth_upstream: text("TTDPT_AUTH_UPSTREAM", ""),
            smtp: SmtpDefaults {
                host: text("SMTP_HOST", ""),
                port: parsed("SMTP_PORT", 465)?,
                tls_mode: text("SMTP_TLS_MODE", "ssl"),
                username: text("SMTP_USERNAME", ""),
                password: text("SMTP_PASSWORD", ""),
                from_email: text("SMTP_FROM_EMAIL", ""),
                from_name: text("SMTP_FROM_NAME", "Lwent"),
            },
            r2_backup: R2BackupDefaults {
                enabled: parsed("R2_BACKUP_ENABLED", false)?,
                endpoint: text("R2_BACKUP_ENDPOINT", "").trim_end_matches('/').to_owned(),
                bucket: text("R2_BACKUP_BUCKET", "").trim().to_owned(),
                prefix: text("R2_BACKUP_PREFIX", "daily/").trim().to_owned(),
                access_key_id: text("R2_BACKUP_ACCESS_KEY_ID", "").trim().to_owned(),
                secret_access_key: text("R2_BACKUP_SECRET_ACCESS_KEY", "").trim().to_owned(),
                retention_days: parsed("R2_BACKUP_RETENTION_DAYS", 7i64)?.clamp(1, 90),
                schedule_hour_vn: parsed("R2_BACKUP_HOUR_VN", 3u32)?.min(23),
            },
            integrations_env_file: text("INTEGRATIONS_ENV_FILE", ".private/integrations.env"),
        })
    }

    pub fn turnstile_enabled(&self) -> bool {
        !self.turnstile_site_key.is_empty() && !self.turnstile_secret_key.is_empty()
    }
}
