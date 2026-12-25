//! Infrastructure shared by every feature. Nothing here knows about quizzes or courses.

pub mod ai;
pub mod config;
pub mod database;
pub mod email_layout;
pub mod error;
pub mod input;
pub mod mailer;
pub mod media_signing;
pub mod rate_limit;
pub mod request;
pub mod secrets;
pub mod security;
pub mod time;
pub mod turnstile;

use std::sync::Arc;
use std::time::Instant;

/// What every request handler can reach.
pub struct Platform {
    pub settings: config::Settings,
    pub db: sqlx::PgPool,
    pub http: reqwest::Client,
    pub limiter: rate_limit::Limiter,
    pub started: Instant,
}

pub type App = Arc<Platform>;

impl Platform {
    pub fn new(settings: config::Settings, db: sqlx::PgPool) -> anyhow::Result<App> {
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Arc::new(Self {
            settings,
            db,
            http,
            limiter: rate_limit::Limiter::default(),
            started: Instant::now(),
        }))
    }
}
