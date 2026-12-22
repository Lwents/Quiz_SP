//! The one place that decides what a teacher may manage.
//!
//! Administrators manage everything. A teacher manages the courses an administrator
//! assigned to them, and sees work only from students in their own classes of those
//! courses. Other features call these helpers and never compare roles on their own.

use quiz_domain::types::Role;
use quiz_platform::error::{ApiError, ApiResult};
use sqlx::PgConnection;
use std::collections::HashSet;
use uuid::Uuid;

use crate::features::accounts::user::User;

/// The value bound to the `$n` of the SQL conditions below: `NULL` means "no restriction".
pub fn scope(user: &User) -> Option<Uuid> {
    (!user.is_admin()).then_some(user.id)
}

/// The course of quiz `q`: its own, or the course of its topic when only that is set.
pub const QUIZ_SUBJECT: &str = "coalesce(q.subject_id, (SELECT qt.subject_id FROM topics qt WHERE qt.id = q.topic_id))";

/// Quizzes (`q`) in the user's courses.
pub fn managed_quiz(n: usize) -> String {
    format!(
        "(${n}::uuid IS NULL OR {QUIZ_SUBJECT} IN (SELECT st.subject_id FROM subject_teachers st WHERE st.user_id = ${n}))"
    )
}

/// Questions (`qn`) the user may read: their own, and those used in their courses.
pub fn visible_question(n: usize) -> String {
    format!(
        "(${n}::uuid IS NULL OR qn.created_by = ${n} OR EXISTS (
            SELECT 1 FROM quiz_questions vq JOIN quizzes q ON q.id = vq.quiz_id
            JOIN subject_teachers st ON st.user_id = ${n} AND st.subject_id = {QUIZ_SUBJECT}
            WHERE vq.question_id = qn.id))"
    )
}

/// Classes (`c`) this teacher runs in a course still assigned to them.
pub fn own_class(n: usize) -> String {
    format!(
        "(${n}::uuid IS NULL OR (c.teacher_id = ${n}
            AND c.subject_id IN (SELECT st.subject_id FROM subject_teachers st WHERE st.user_id = ${n})))"
    )
}

/// Students (`u`) in the teacher's classes, only of the course in `$subject` unless that is `NULL`.
pub fn taught_student(n: usize, subject: usize) -> String {
    format!(
        "(${n}::uuid IS NULL OR u.id IN (SELECT m.user_id FROM classroom_members m
            JOIN classrooms c ON c.id = m.classroom_id
            WHERE {} AND (${subject}::uuid IS NULL OR c.subject_id = ${subject})))",
        own_class(n)
    )
}

/// Attempts (`a`) at quiz (`q`) by a student of the teacher's class of that course.
pub fn reviewable_attempt(n: usize) -> String {
    format!(
        "(${n}::uuid IS NULL OR EXISTS (SELECT 1 FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
            WHERE m.user_id = a.user_id AND c.subject_id = {QUIZ_SUBJECT} AND {}))",
        own_class(n)
    )
}

fn forbidden(code: &str, message: &str) -> ApiError {
    ApiError::coded(403, code, message)
}

/// Courses assigned to a teacher; empty for everyone else.
pub async fn managed_subjects(db: &mut PgConnection, user: &User) -> sqlx::Result<HashSet<Uuid>> {
    if user.role != Role::Teacher {
        return Ok(HashSet::new());
    }
    let ids: Vec<Uuid> = sqlx::query_scalar("SELECT subject_id FROM subject_teachers WHERE user_id = $1")
        .bind(user.id)
        .fetch_all(db)
        .await?;
    Ok(ids.into_iter().collect())
}

pub async fn ensure_manages_subject(db: &mut PgConnection, user: &User, subject_id: Option<Uuid>) -> ApiResult<()> {
    let allowed = match subject_id {
        _ if user.is_admin() => true,
        Some(id) => managed_subjects(db, user).await?.contains(&id),
        None => false,
    };
    if allowed {
        Ok(())
    } else {
        Err(forbidden(
            "SUBJECT_NOT_ASSIGNED",
            "Bạn chưa được giao phụ trách môn học này.",
        ))
    }
}

pub async fn quiz_subject(db: &mut PgConnection, quiz_id: Uuid) -> sqlx::Result<Option<Uuid>> {
    let subject: Option<Option<Uuid>> =
        sqlx::query_scalar(&format!("SELECT {QUIZ_SUBJECT} FROM quizzes q WHERE q.id = $1"))
            .bind(quiz_id)
            .fetch_optional(db)
            .await?;
    Ok(subject.flatten())
}

pub async fn ensure_manages_quiz(db: &mut PgConnection, user: &User, quiz_id: Uuid) -> ApiResult<()> {
    if user.is_admin() {
        return Ok(());
    }
    let subject = quiz_subject(db, quiz_id).await?;
    ensure_manages_subject(db, user, subject).await
}

pub async fn ensure_reads_question(db: &mut PgConnection, user: &User, question_id: Uuid) -> ApiResult<()> {
    let sql = format!(
        "SELECT EXISTS (SELECT 1 FROM questions qn WHERE qn.id = $1 AND {})",
        visible_question(2)
    );
    let visible: bool = sqlx::query_scalar(&sql)
        .bind(question_id)
        .bind(scope(user))
        .fetch_one(db)
        .await?;
    if visible {
        Ok(())
    } else {
        Err(forbidden(
            "QUESTION_NOT_ASSIGNED",
            "Câu hỏi này không thuộc môn bạn phụ trách.",
        ))
    }
}

/// Editing changes the question everywhere, so every quiz using it must be the teacher's.
pub async fn ensure_edits_question(
    db: &mut PgConnection,
    user: &User,
    question_id: Uuid,
    created_by: Option<Uuid>,
) -> ApiResult<()> {
    if user.is_admin() {
        return Ok(());
    }
    let used_in: Vec<Option<Uuid>> = sqlx::query_scalar(&format!(
        "SELECT DISTINCT {QUIZ_SUBJECT} FROM quiz_questions qq JOIN quizzes q ON q.id = qq.quiz_id WHERE qq.question_id = $1"
    ))
    .bind(question_id)
    .fetch_all(&mut *db)
    .await?;
    let allowed = if used_in.is_empty() {
        created_by == Some(user.id)
    } else {
        let managed = managed_subjects(db, user).await?;
        used_in
            .iter()
            .all(|subject| subject.is_some_and(|id| managed.contains(&id)))
    };
    if allowed {
        Ok(())
    } else {
        Err(forbidden(
            "QUESTION_NOT_ASSIGNED",
            "Câu hỏi này đang thuộc môn bạn không phụ trách nên không sửa được.",
        ))
    }
}

/// Whether the user may read somebody else's attempt as its teacher or as administrator.
pub async fn can_review_attempt(db: &mut PgConnection, user: &User, attempt_id: Uuid) -> sqlx::Result<bool> {
    match user.role {
        Role::Admin => Ok(true),
        Role::Student => Ok(false),
        Role::Teacher => {
            let sql = format!(
                "SELECT EXISTS (SELECT 1 FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = $1 AND {})",
                reviewable_attempt(2)
            );
            sqlx::query_scalar(&sql)
                .bind(attempt_id)
                .bind(user.id)
                .fetch_one(db)
                .await
        }
    }
}

/// Courses a student reaches through an active class, without the course password.
pub async fn class_subjects(db: &mut PgConnection, user: &User) -> sqlx::Result<HashSet<Uuid>> {
    let ids: Vec<Uuid> = sqlx::query_scalar(
        "SELECT c.subject_id FROM classrooms c JOIN classroom_members m ON m.classroom_id = c.id
         WHERE m.user_id = $1 AND NOT c.is_archived",
    )
    .bind(user.id)
    .fetch_all(db)
    .await?;
    Ok(ids.into_iter().collect())
}
