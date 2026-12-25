//! The one place that decides what a teacher may manage.
//!
//! A teacher manages the courses an administrator assigned to them, and sees work only
//! from students in their own classes of those courses. Administrators run accounts and
//! the system: they create and assign courses, but have no part in what is taught, so
//! these helpers treat them like a teacher without any course.
//!
//! The SQL conditions take the id of the teacher as `$n`.

use quiz_domain::types::Role;
use quiz_platform::error::{ApiError, ApiResult};
use sqlx::PgConnection;
use std::collections::HashSet;
use uuid::Uuid;

use crate::features::accounts::user::User;

/// The course of quiz `q`: its own, or the course of its topic when only that is set.
pub const QUIZ_SUBJECT: &str = "coalesce(q.subject_id, (SELECT qt.subject_id FROM topics qt WHERE qt.id = q.topic_id))";

/// Quizzes (`q`) in the teacher's courses.
pub fn managed_quiz(n: usize) -> String {
    format!("{QUIZ_SUBJECT} IN (SELECT st.subject_id FROM subject_teachers st WHERE st.user_id = ${n})")
}

/// Questions (`qn`) the user may read: their own, and those used in their courses.
pub fn visible_question(n: usize) -> String {
    format!(
        "(qn.created_by = ${n} OR EXISTS (
            SELECT 1 FROM quiz_questions vq JOIN quizzes q ON q.id = vq.quiz_id
            JOIN subject_teachers st ON st.user_id = ${n} AND st.subject_id = {QUIZ_SUBJECT}
            WHERE vq.question_id = qn.id))"
    )
}

/// The teacher's classes (`c`) in a course still assigned to them.
///
/// When a class loses its teacher (moved off the course or no longer a teacher), the
/// remaining teachers of the course look after it until one of them takes it over.
pub fn own_class(n: usize) -> String {
    format!(
        "(c.subject_id IN (SELECT st.subject_id FROM subject_teachers st WHERE st.user_id = ${n})
          AND (c.teacher_id = ${n} OR NOT EXISTS (
            SELECT 1 FROM subject_teachers ct WHERE ct.user_id = c.teacher_id AND ct.subject_id = c.subject_id)))"
    )
}

/// Students (`u`) in the teacher's classes, only of the course in `$subject` unless that is `NULL`.
pub fn taught_student(n: usize, subject: usize) -> String {
    format!(
        "u.id IN (SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
            WHERE {} AND (${subject}::uuid IS NULL OR c.subject_id = ${subject}))",
        own_class(n)
    )
}

/// Attempts (`a`) at quiz (`q`) by a student of the teacher's class of that course.
pub fn reviewable_attempt(n: usize) -> String {
    format!(
        "EXISTS (SELECT 1 FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id
            WHERE m.user_id = a.user_id AND c.subject_id = {QUIZ_SUBJECT} AND {})",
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
        .bind(user.id)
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

/// Whether the user may read somebody else's attempt (teacher of the student or inspecting admin).
pub async fn can_review_attempt(db: &mut PgConnection, user: &User, attempt_id: Uuid) -> sqlx::Result<bool> {
    if user.role == Role::Admin {
        return Ok(true);
    }
    if user.role != Role::Teacher {
        return Ok(false);
    }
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
