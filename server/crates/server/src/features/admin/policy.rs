//! Sign-in rules an administrator can change, and the password check before sensitive actions.

use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Payload, Reader};
use quiz_platform::security::{MAX_PASSWORD_BYTES, verify_password};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgConnection;

use crate::features::accounts::user::User;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Policy {
    pub registration_enabled: bool,
    pub session_hours: i64,
    pub idle_minutes: i64,
    pub failed_attempts: i64,
    pub failure_window_minutes: i64,
    pub lockout_minutes: i64,
}

impl Default for Policy {
    fn default() -> Self {
        Self {
            registration_enabled: true,
            session_hours: 24,
            idle_minutes: 120,
            failed_attempts: 10,
            failure_window_minutes: 15,
            lockout_minutes: 15,
        }
    }
}

impl Payload for Policy {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            registration_enabled: f.or("registration_enabled", true),
            session_hours: f.int("session_hours", 24, 1, 168),
            idle_minutes: f.int("idle_minutes", 120, 5, 1440),
            failed_attempts: f.int("failed_attempts", 10, 3, 30),
            failure_window_minutes: f.int("failure_window_minutes", 15, 1, 60),
            lockout_minutes: f.int("lockout_minutes", 15, 1, 120),
        }
    }
}

pub async fn load(db: &mut PgConnection) -> ApiResult<Policy> {
    match setting(db, "auth_policy").await? {
        Some(value) => serde_json::from_value(value).map_err(ApiError::internal),
        None => Ok(Policy::default()),
    }
}

pub async fn setting(db: &mut PgConnection, key: &str) -> sqlx::Result<Option<Value>> {
    sqlx::query_scalar("SELECT value FROM admin_settings WHERE key = $1")
        .bind(key)
        .fetch_optional(db)
        .await
}

pub async fn save_setting(db: &mut PgConnection, key: &str, value: &Value) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO admin_settings (key, value, created_at, updated_at) VALUES ($1, $2, now(), now())
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()",
    )
    .bind(key)
    .bind(value)
    .execute(db)
    .await?;
    Ok(())
}

/// Asks the signed-in administrator for their own password again.
pub async fn confirm_password(app: &App, admin: &User, password: Option<&str>) -> ApiResult<()> {
    app.limiter.check(format!("admin-confirmation:{}", admin.id), 10, 60)?;
    let given = password.unwrap_or_default();
    if given.is_empty() || given.len() > MAX_PASSWORD_BYTES || !verify_password(given, &admin.hashed_password).await {
        return Err(ApiError::new(
            403,
            "Mật khẩu quản trị viên chưa chính xác. Thao tác chưa được thực hiện.",
        ));
    }
    Ok(())
}
