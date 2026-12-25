//! Connection pool, schema migrations and the first administrator.

use sqlx::postgres::{PgPool, PgPoolOptions};
use std::time::Duration;

use crate::config::Settings;
use crate::security;

pub async fn connect(url: &str) -> anyhow::Result<PgPool> {
    Ok(PgPoolOptions::new()
        .max_connections(15)
        .acquire_timeout(Duration::from_secs(30))
        .connect(url)
        .await?)
}

pub async fn migrate(db: &PgPool) -> anyhow::Result<()> {
    Ok(sqlx::migrate!("../../migrations").run(db).await?)
}

/// Creates the first administrator in an empty database; existing data is never touched.
pub async fn seed_admin(db: &PgPool, settings: &Settings) -> anyhow::Result<()> {
    if sqlx::query("SELECT 1 FROM users LIMIT 1")
        .fetch_optional(db)
        .await?
        .is_some()
    {
        return Ok(());
    }
    anyhow::ensure!(
        !settings.admin_bootstrap_password.is_empty(),
        "Set ADMIN_BOOTSTRAP_PASSWORD before initializing a new database"
    );
    let hash = security::hash_password(settings.admin_bootstrap_password.clone()).await?;
    sqlx::query(
        "INSERT INTO users (id, email, hashed_password, full_name, role, is_active, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, 'Quản trị viên', 'ADMIN', true, now(), now())",
    )
    .bind(&settings.admin_bootstrap_email)
    .bind(hash)
    .execute(db)
    .await?;
    tracing::info!("Created the initial administrator. No sample quizzes or courses were loaded.");
    Ok(())
}
