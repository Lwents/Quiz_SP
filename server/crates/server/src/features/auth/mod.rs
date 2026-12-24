//! Sign-up, sign-in, sessions and email confirmation.

pub mod session;
pub mod verification;

use axum::extract::{FromRequestParts, State};
use axum::http::StatusCode;
use axum::http::header::RETRY_AFTER;
use axum::http::request::Parts;
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{TimeDelta, Utc};
use quiz_domain::email_policy::is_disposable;
use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Body, Email, Payload, Reader};
use quiz_platform::request::Client;
use quiz_platform::security::{
    MAX_PASSWORD_BYTES, TokenOwner, create_token, decode_token, hash_password, verify_password,
};
use quiz_platform::turnstile::Human;
use serde_json::{Value, json};
use sqlx::PgConnection;
use uuid::Uuid;

use self::session::{CurrentUser, SignedIn, token_matches, validate};
use crate::features::accounts::user::{self, NewUser, User};
use crate::features::admin::{audit, policy};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/auth/turnstile", get(turnstile))
        .route("/auth/register", post(register))
        .route("/auth/login", post(login))
        .route("/auth/refresh", post(refresh))
        .route("/auth/me", get(me))
        .route("/auth/logout", post(logout))
        .route("/auth/verify-email", post(verify_email))
        .route("/auth/resend-verification", post(resend_verification))
}

/// At most 30 sign-in requests a minute per client and address.
struct Limited;

impl FromRequestParts<App> for Limited {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let Ok(Client(client)) = Client::from_request_parts(parts, app).await;
        app.limiter
            .check(format!("auth:{client}:{}", parts.uri.path()), 30, 60)?;
        Ok(Self)
    }
}

/// Reads a password and refuses what bcrypt would silently cut off.
pub fn read_password(f: &mut Reader<'_>, name: &str, min: usize) -> String {
    let password = f.text(name, min, MAX_PASSWORD_BYTES);
    if password.chars().count() <= MAX_PASSWORD_BYTES && password.len() > MAX_PASSWORD_BYTES {
        f.reject(name, "Mật khẩu không được vượt quá 72 byte UTF-8");
    }
    password
}

async fn turnstile(State(app): State<App>) -> Json<Value> {
    let key = app
        .settings
        .turnstile_enabled()
        .then_some(&app.settings.turnstile_site_key);
    Json(json!({"site_key": key}))
}

struct Registration {
    email: String,
    full_name: String,
    password: String,
}

impl Payload for Registration {
    fn read(f: &mut Reader<'_>) -> Self {
        // A role in the request is accepted for old clients but never used.
        f.optional::<Role>("role");
        Self {
            email: f.required::<Email>("email").0.to_lowercase(),
            full_name: f.text("full_name", 1, 255),
            password: read_password(f, "password", 6),
        }
    }
}

async fn register(
    State(app): State<App>,
    _: Limited,
    _: Human,
    Body(form): Body<Registration>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut tx = app.db.begin().await?;
    if !policy::load(&mut tx).await?.registration_enabled {
        return Err(ApiError::new(403, "Hệ thống đang tạm đóng đăng ký"));
    }
    if is_disposable(&form.email, &app.settings.extra_blocked_email_domains) {
        audit::write(&mut tx, None, &form.email, "register_blocked_disposable").await?;
        tx.commit().await?;
        return Err(ApiError::coded(
            400,
            "EMAIL_DISPOSABLE",
            "Không dùng được email tạm thời (email ảo) để đăng ký. Hãy dùng email thật của bạn, ví dụ Gmail hoặc email của trường.",
        ));
    }
    let existing: Option<User> = sqlx::query_as("SELECT * FROM users WHERE lower(email) = $1 FOR UPDATE")
        .bind(&form.email)
        .fetch_optional(&mut *tx)
        .await?;
    let trimmed_name = form.full_name.trim();
    let full_name = if trimmed_name.is_empty() {
        form.full_name.as_str()
    } else {
        trimmed_name
    };
    let user = if let Some(existing) = existing {
        let pending: Option<bool> =
            sqlx::query_scalar("SELECT verified_at IS NULL FROM email_verifications WHERE user_id = $1 FOR UPDATE")
                .bind(existing.id)
                .fetch_optional(&mut *tx)
                .await?;
        if existing.role == Role::Student && existing.is_active && pending == Some(true) {
            let hashed = hash_password(form.password).await?;
            sqlx::query_as::<_, User>(
                "UPDATE users SET full_name = $1, hashed_password = $2, updated_at = now()
                 WHERE id = $3 RETURNING *",
            )
            .bind(full_name)
            .bind(&hashed)
            .bind(existing.id)
            .fetch_one(&mut *tx)
            .await?
        } else {
            return Err(ApiError::coded(
                400,
                "EMAIL_EXISTS",
                "Email đã được đăng ký. Vui lòng đăng nhập.",
            ));
        }
    } else {
        let new = NewUser {
            email: &form.email,
            full_name,
            role: Role::Student,
            hashed_password: &hash_password(form.password).await?,
        };
        user::insert(&mut tx, new)
            .await
            .map_err(|e| conflict(e, ApiError::new(409, "Email đã được đăng ký")))?
    };
    verification::send(&app, &mut tx, &user).await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(user.public())))
}

pub async fn email_taken(db: &mut PgConnection, email: &str) -> sqlx::Result<bool> {
    sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE lower(email) = $1)")
        .bind(email.to_lowercase())
        .fetch_one(db)
        .await
}

struct Credentials {
    email: String,
    password: String,
}

impl Payload for Credentials {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            email: f.text("email", 1, 254),
            password: read_password(f, "password", 1),
        }
    }
}

/// How often `action` happened to this account in the last `minutes`, ignoring what came
/// before the latest successful sign-in or unlock.
async fn recent_events(db: &mut PgConnection, email: &str, action: &str, minutes: i64) -> sqlx::Result<i64> {
    sqlx::query_scalar(
        "SELECT count(*) FROM audit_logs
         WHERE email = $1 AND action = $2 AND occurred_at > greatest($3, (
             SELECT max(r.occurred_at) FROM audit_logs r
             WHERE lower(trim(r.email)) = $1 AND r.action IN ('login_unlocked', 'login_success')))",
    )
    .bind(email)
    .bind(action)
    .bind(Utc::now() - TimeDelta::minutes(minutes))
    .fetch_one(db)
    .await
}

async fn login(State(app): State<App>, _: Limited, Body(form): Body<Credentials>) -> ApiResult<Json<Value>> {
    let settings = &app.settings;
    let mut identifier = form.email.trim().to_lowercase();
    if !settings.admin_login_username.is_empty() && identifier == settings.admin_login_username.to_lowercase() {
        identifier = settings.admin_bootstrap_email.trim().to_lowercase();
    }
    let mut db = app.db.acquire().await?;
    let user: Option<User> = sqlx::query_as("SELECT * FROM users WHERE lower(trim(email)) = $1")
        .bind(&identifier)
        .fetch_optional(&mut *db)
        .await?;
    let policy = policy::load(&mut db).await?;
    if recent_events(&mut db, &identifier, "login_locked", policy.lockout_minutes).await? > 0 {
        return Err(
            ApiError::new(429, "Tài khoản đang bị tạm khóa do đăng nhập sai nhiều lần")
                .header(RETRY_AFTER, policy.lockout_minutes * 60),
        );
    }
    let valid = match &user {
        Some(user) => verify_password(&form.password, &user.hashed_password).await,
        None => false,
    };
    let Some(user) = user.filter(|_| valid) else {
        audit::write(&mut db, None, &identifier, "login_failed").await?;
        let failures = recent_events(&mut db, &identifier, "login_failed", policy.failure_window_minutes).await?;
        if failures >= policy.failed_attempts {
            audit::write(&mut db, None, &identifier, "login_locked").await?;
        }
        return Err(ApiError::coded(
            401,
            "INVALID_CREDENTIALS",
            "Email hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.",
        ));
    };
    verification::require(&mut db, user.id).await?;
    if !user.is_active {
        audit::record(&mut db, &user, "login_blocked").await?;
        return Err(ApiError::coded(
            400,
            "INACTIVE_USER",
            "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
        ));
    }
    let seconds = policy.session_hours * 3600;
    let session_id = open_session(&mut db, user.id, seconds).await?;
    audit::record(&mut db, &user, "login_success").await?;
    tokens(&app, &user, session_id, seconds).map(Json)
}

async fn open_session(db: &mut PgConnection, user_id: Uuid, seconds: i64) -> sqlx::Result<Uuid> {
    let id = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO login_sessions (id, user_id, created_at, last_seen_at, expires_at, revoked)
         VALUES ($1, $2, now(), now(), now() + make_interval(secs => $3), false)",
    )
    .bind(id)
    .bind(user_id)
    .bind(seconds as f64)
    .execute(db)
    .await?;
    Ok(id)
}

fn tokens(app: &App, user: &User, session_id: Uuid, seconds: i64) -> ApiResult<Value> {
    let owner = TokenOwner {
        user_id: user.id,
        password_hash: &user.hashed_password,
        session_id,
    };
    let create = |kind| create_token(&app.settings.secret_key, kind, &owner, seconds);
    Ok(json!({
        "access_token": create("access")?, "refresh_token": create("refresh")?,
        "token_type": "bearer", "user": user.public(),
    }))
}

struct RefreshToken(String);

impl Payload for RefreshToken {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.text("refresh_token", 1, 4096))
    }
}

async fn refresh(State(app): State<App>, _: Limited, Body(form): Body<RefreshToken>) -> ApiResult<Json<Value>> {
    let secret_key = &app.settings.secret_key;
    let claims = decode_token(secret_key, &form.0)
        .filter(|c| c.kind == "refresh")
        .ok_or_else(|| {
            ApiError::coded(
                401,
                "INVALID_REFRESH_TOKEN",
                "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
            )
        })?;
    let user_id = Uuid::parse_str(&claims.sub)
        .map_err(|_| ApiError::new(401, "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại."))?;
    let mut db = app.db.acquire().await?;
    let user = user::find(&mut db, user_id)
        .await?
        .filter(|user| token_matches(secret_key, &claims, user))
        .ok_or_else(|| ApiError::coded(401, "USER_NOT_FOUND", "Tài khoản không tồn tại hoặc đã bị khóa."))?;
    verification::require(&mut db, user.id).await?;
    validate(&mut db, &claims, user.id, true).await?;
    let policy = policy::load(&mut db).await?;
    let seconds = (claims.exp - Utc::now().timestamp())
        .min(policy.session_hours * 3600)
        .max(1);
    let session_id = match claims.sid.as_deref().and_then(|s| Uuid::parse_str(s).ok()) {
        Some(id) => id,
        // Move an old untracked token into a session that can be revoked.
        None => open_session(&mut db, user.id, seconds).await?,
    };
    tokens(&app, &user, session_id, seconds).map(Json)
}

async fn me(CurrentUser(user): CurrentUser) -> Json<Value> {
    Json(user.public())
}

async fn logout(State(app): State<App>, SignedIn { user, claims }: SignedIn) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    if let Some(sid) = claims.sid.as_deref().and_then(|s| Uuid::parse_str(s).ok()) {
        sqlx::query("UPDATE login_sessions SET revoked = true WHERE id = $1 AND user_id = $2")
            .bind(sid)
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
    }
    audit::record(&mut tx, &user, "logout").await?;
    tx.commit().await?;
    Ok(Json(json!({"message": "Đã đăng xuất"})))
}

struct VerificationToken(String);

impl Payload for VerificationToken {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.text("token", 32, 128))
    }
}

async fn verify_email(
    State(app): State<App>,
    _: Limited,
    Body(form): Body<VerificationToken>,
) -> ApiResult<Json<Value>> {
    Ok(Json(json!({"message": verification::confirm(&app, &form.0).await?})))
}

struct Address(String);

impl Payload for Address {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(f.required::<Email>("email").0)
    }
}

async fn resend_verification(State(app): State<App>, _: Limited, Body(form): Body<Address>) -> ApiResult<Json<Value>> {
    verification::resend(&app, &form.0).await?;
    // The same answer in every case, so nobody learns which addresses have an account.
    Ok(Json(
        json!({"message": "Nếu email có tài khoản chưa xác minh, hệ thống sẽ gửi link. Kiểm tra cả thư rác; chờ 60 giây trước khi gửi lại."}),
    ))
}
