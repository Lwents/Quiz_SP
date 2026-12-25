//! The account row and how it is shown.

use chrono::{DateTime, Utc};
use quiz_domain::types::Role;
use serde_json::{Value, json};
use sqlx::{FromRow, PgConnection};
use uuid::Uuid;

#[derive(Debug, Clone, FromRow)]
pub struct User {
    pub id: Uuid,
    pub email: String,
    pub hashed_password: String,
    pub full_name: String,
    pub role: Role,
    pub is_active: bool,
    pub avatar_url: Option<String>,
    pub created_at: DateTime<Utc>,
}

impl User {
    pub fn is_admin(&self) -> bool {
        self.role == Role::Admin
    }

    pub fn is_student(&self) -> bool {
        self.role == Role::Student
    }

    pub fn public(&self) -> Value {
        json!({
            "email": self.email, "full_name": self.full_name, "role": self.role,
            "avatar_url": self.avatar_url, "id": self.id, "is_active": self.is_active,
        })
    }
}

pub async fn find(db: &mut PgConnection, id: Uuid) -> sqlx::Result<Option<User>> {
    sqlx::query_as("SELECT * FROM users WHERE id = $1")
        .bind(id)
        .fetch_optional(db)
        .await
}

pub struct NewUser<'a> {
    pub email: &'a str,
    pub full_name: &'a str,
    pub role: Role,
    pub hashed_password: &'a str,
}

pub async fn insert(db: &mut PgConnection, new: NewUser<'_>) -> sqlx::Result<User> {
    sqlx::query_as(
        "INSERT INTO users (id, email, hashed_password, full_name, role, is_active, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, true, now(), now()) RETURNING *",
    )
    .bind(new.email)
    .bind(new.hashed_password)
    .bind(new.full_name)
    .bind(new.role)
    .fetch_one(db)
    .await
}
