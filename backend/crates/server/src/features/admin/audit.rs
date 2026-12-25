//! Minimal audit trail: who did what and when. Never a password, token or network address.

use sqlx::PgConnection;
use uuid::Uuid;

use crate::features::accounts::user::User;

pub async fn record(db: &mut PgConnection, user: &User, action: &str) -> sqlx::Result<()> {
    write(db, Some(user.id), &user.email, action).await
}

pub async fn write(db: &mut PgConnection, user_id: Option<Uuid>, email: &str, action: &str) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO audit_logs (id, user_id, email, action, occurred_at)
         VALUES (gen_random_uuid(), $1, left($2, 255), $3, clock_timestamp())",
    )
    .bind(user_id)
    .bind(email)
    .bind(action)
    .execute(db)
    .await?;
    Ok(())
}
