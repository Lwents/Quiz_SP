//! Who is signed in. Handlers name the extractor they need: `CurrentUser`, `Teacher`, `Admin`,
//! or `Staff` for the few things teachers and administrators share.

use axum::extract::FromRequestParts;
use axum::http::header::{AUTHORIZATION, WWW_AUTHENTICATE};
use axum::http::request::Parts;
use chrono::{DateTime, TimeDelta, Utc};
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::security::{Claims, decode_token, password_fingerprint, same};
use sqlx::PgConnection;
use uuid::Uuid;

use super::verification;
use crate::features::accounts::user::{self, User};
use crate::features::admin::policy;

/// Requests that repeat on their own do not count as activity.
const QUIET_PATHS: [&str; 4] = ["/notifications", "/admin/sessions", "/presence", "/presence/stream"];

/// A signed-in user together with the token of this request.
pub struct SignedIn {
    pub user: User,
    pub claims: Claims,
}

pub struct CurrentUser(pub User);
/// Teachers and administrators.
pub struct Staff(pub User);
/// Being a teacher says nothing about a course: use `teaching::access`.
pub struct Teacher(pub User);
pub struct Admin(pub User);

pub(crate) fn bearer(parts: &Parts) -> Option<&str> {
    let (scheme, token) = parts.headers.get(AUTHORIZATION)?.to_str().ok()?.split_once(' ')?;
    scheme
        .eq_ignore_ascii_case("bearer")
        .then(|| token.trim())
        .filter(|t| !t.is_empty())
}

pub fn token_matches(secret_key: &str, claims: &Claims, user: &User) -> bool {
    let expected = password_fingerprint(secret_key, &user.hashed_password);
    user.is_active && claims.pwd.as_deref().is_some_and(|given| same(given, &expected))
}

/// Checks the stored session behind a token and, when `touch` is set, notes the activity.
pub async fn validate(db: &mut PgConnection, claims: &Claims, user_id: Uuid, touch: bool) -> ApiResult<()> {
    // Tokens from before session tracking stay valid until they expire.
    let Some(sid) = claims.sid.as_deref().filter(|s| !s.is_empty()) else {
        return Ok(());
    };
    let sid = Uuid::parse_str(sid).map_err(|_| ApiError::new(401, "Phiên đăng nhập không hợp lệ"))?;
    let session: Option<(bool, DateTime<Utc>, DateTime<Utc>)> =
        sqlx::query_as("SELECT revoked, expires_at, last_seen_at FROM login_sessions WHERE id = $1 AND user_id = $2")
            .bind(sid)
            .bind(user_id)
            .fetch_optional(&mut *db)
            .await?;
    let idle = TimeDelta::minutes(policy::load(db).await?.idle_minutes);
    let now = Utc::now();
    let last_seen = match session {
        Some((false, expires_at, last_seen)) if expires_at > now && last_seen >= now - idle => last_seen,
        _ => return Err(ApiError::new(401, "Phiên đã hết hạn hoặc bị thu hồi")),
    };
    if touch && last_seen < now - TimeDelta::seconds(60) {
        sqlx::query("UPDATE login_sessions SET last_seen_at = $2 WHERE id = $1")
            .bind(sid)
            .bind(now)
            .execute(db)
            .await?;
    }
    Ok(())
}

impl FromRequestParts<App> for SignedIn {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let refuse = |message: &str| ApiError::new(401, message).header(WWW_AUTHENTICATE, "Bearer");
        let token = bearer(parts).ok_or_else(|| refuse("Not authenticated"))?;
        let claims = decode_token(&app.settings.secret_key, token)
            .filter(|c| c.kind == "access")
            .ok_or_else(|| refuse("Could not validate credentials"))?;
        let user_id = Uuid::parse_str(&claims.sub).map_err(|_| refuse("Could not validate credentials"))?;
        let mut db = app.db.acquire().await?;
        let user = user::find(&mut db, user_id)
            .await?
            .filter(|user| token_matches(&app.settings.secret_key, &claims, user))
            .ok_or_else(|| ApiError::new(401, "Inactive or deleted user"))?;
        verification::require(&mut db, user.id).await?;
        let touch = !QUIET_PATHS.iter().any(|path| parts.uri.path().ends_with(path));
        validate(&mut db, &claims, user.id, touch).await?;
        Ok(Self { user, claims })
    }
}

impl FromRequestParts<App> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        SignedIn::from_request_parts(parts, app).await.map(|s| Self(s.user))
    }
}

impl FromRequestParts<App> for Staff {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let CurrentUser(user) = CurrentUser::from_request_parts(parts, app).await?;
        match user.role {
            Role::Teacher | Role::Admin => Ok(Self(user)),
            Role::Student => Err(ApiError::new(
                403,
                "Permission denied. Required role: ['TEACHER', 'ADMIN']",
            )),
        }
    }
}

impl FromRequestParts<App> for Teacher {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let CurrentUser(user) = CurrentUser::from_request_parts(parts, app).await?;
        if user.role == Role::Teacher {
            Ok(Self(user))
        } else {
            Err(ApiError::new(403, "Permission denied. Required role: ['TEACHER']"))
        }
    }
}

impl FromRequestParts<App> for Admin {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let CurrentUser(user) = CurrentUser::from_request_parts(parts, app).await?;
        if user.is_admin() {
            Ok(Self(user))
        } else {
            Err(ApiError::new(403, "Permission denied. Required role: ['ADMIN']"))
        }
    }
}
