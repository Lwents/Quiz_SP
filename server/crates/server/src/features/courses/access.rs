//! Course passwords, enforced on the server.
//!
//! A course with a password is locked. A student unlocks it once; the unlock is bound to
//! the password of that moment, so changing it locks the course again. A student in an
//! active class of the course needs no password. Administrators open everything, teachers
//! only their assigned courses. Every content endpoint calls these helpers.

use quiz_domain::types::Role;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::security::{MAX_PASSWORD_BYTES, password_fingerprint, same};
use serde_json::json;
use sqlx::PgConnection;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::features::accounts::user::User;
use crate::features::teaching::access::{class_subjects, ensure_manages_subject, managed_subjects, quiz_subject};

const MIN_PASSWORD: usize = 6;

#[derive(Debug, Clone, Copy)]
pub struct Access {
    pub locked: bool,
    pub open: bool,
}

pub async fn states(
    app: &App,
    db: &mut PgConnection,
    user: &User,
    subjects: &[Uuid],
) -> sqlx::Result<HashMap<Uuid, Access>> {
    let rows: Vec<(Uuid, String, Option<String>)> = sqlx::query_as(
        "SELECT a.subject_id, a.password_hash, u.password_fp FROM subject_access a
         LEFT JOIN subject_unlocks u ON u.subject_id = a.subject_id AND u.user_id = $2
         WHERE a.subject_id = ANY($1)",
    )
    .bind(subjects)
    .bind(user.id)
    .fetch_all(&mut *db)
    .await?;
    let unlocked: HashMap<Uuid, bool> = rows
        .into_iter()
        .map(|(id, hash, given)| {
            let expected = password_fingerprint(&app.settings.secret_key, &hash);
            (id, given.is_some_and(|given| same(&given, &expected)))
        })
        .collect();
    // Teachers reach their own courses, students the courses of their classes.
    let reachable = match user.role {
        Role::Admin => HashSet::new(),
        Role::Teacher => managed_subjects(db, user).await?,
        Role::Student if unlocked.is_empty() => HashSet::new(),
        Role::Student => class_subjects(db, user).await?,
    };
    let state = |id: &Uuid| {
        let open = match user.role {
            Role::Admin => true,
            Role::Teacher => reachable.contains(id),
            Role::Student => reachable.contains(id) || unlocked.get(id).copied().unwrap_or(true),
        };
        (
            *id,
            Access {
                locked: unlocked.contains_key(id),
                open,
            },
        )
    };
    Ok(subjects.iter().map(state).collect())
}

/// Courses whose content this user may not open.
pub async fn blocked(app: &App, db: &mut PgConnection, user: &User) -> sqlx::Result<HashSet<Uuid>> {
    if user.is_admin() {
        return Ok(HashSet::new());
    }
    // Only a password closes a course for students; teachers see nothing but their own courses.
    let candidates = if user.role == Role::Teacher {
        "SELECT id FROM subjects"
    } else {
        "SELECT subject_id FROM subject_access"
    };
    let ids: Vec<Uuid> = sqlx::query_scalar(candidates).fetch_all(&mut *db).await?;
    Ok(states(app, db, user, &ids)
        .await?
        .into_iter()
        .filter(|(_, a)| !a.open)
        .map(|(id, _)| id)
        .collect())
}

pub async fn ensure_subject(app: &App, db: &mut PgConnection, user: &User, subject_id: Option<Uuid>) -> ApiResult<()> {
    match user.role {
        Role::Admin => return Ok(()),
        Role::Teacher => return ensure_manages_subject(db, user, subject_id).await,
        Role::Student => {}
    }
    let Some(id) = subject_id else { return Ok(()) };
    if states(app, db, user, &[id])
        .await?
        .get(&id)
        .is_none_or(|access| access.open)
    {
        return Ok(());
    }
    let name: Option<String> = sqlx::query_scalar("SELECT name FROM subjects WHERE id = $1")
        .bind(id)
        .fetch_optional(db)
        .await?;
    Err(ApiError::with_detail(
        403,
        json!({"error": {
            "code": "COURSE_LOCKED", "message": "Khóa học này đã được khóa. Hãy nhập mật khẩu để vào học.",
            "subject_id": id, "subject_name": name,
        }}),
    ))
}

pub async fn ensure_quiz(app: &App, db: &mut PgConnection, user: &User, quiz_id: Uuid) -> ApiResult<()> {
    if user.is_admin() {
        return Ok(());
    }
    let subject = quiz_subject(db, quiz_id).await?;
    ensure_subject(app, db, user, subject).await
}

pub fn check_new_password(password: &str) -> ApiResult<()> {
    let refuse = |code: &str, message: String| Err(ApiError::coded(400, code, message));
    if password.chars().count() < MIN_PASSWORD {
        return refuse(
            "COURSE_PASSWORD_TOO_SHORT",
            format!("Mật khẩu khóa học phải có ít nhất {MIN_PASSWORD} ký tự"),
        );
    }
    if password.len() > MAX_PASSWORD_BYTES {
        return refuse(
            "COURSE_PASSWORD_TOO_LONG",
            format!("Mật khẩu khóa học quá dài (tối đa {MAX_PASSWORD_BYTES} byte)"),
        );
    }
    if password.trim() != password {
        return refuse(
            "COURSE_PASSWORD_WHITESPACE",
            "Mật khẩu khóa học không được bắt đầu hoặc kết thúc bằng khoảng trắng".into(),
        );
    }
    Ok(())
}
