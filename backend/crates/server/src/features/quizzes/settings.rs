//! What a quiz may look like, checked when it is created, changed or published.

use quiz_domain::python::truthy;
use quiz_domain::slug::slugify;
use quiz_domain::types::{Difficulty, QuestionType, QuizStatus};
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Payload, Reader};
use sqlx::PgConnection;
use std::collections::HashSet;
use uuid::Uuid;

use super::model::Placed;
use crate::features::courses::{Subject, Topic};

pub struct NewQuiz {
    pub title: String,
    pub description: Option<String>,
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
    pub difficulty: Difficulty,
    pub duration_minutes: i64,
    pub pass_score: f64,
    pub max_attempts: i64,
    pub shuffle_questions: bool,
    pub shuffle_answers: bool,
    pub show_answer_after_submit: bool,
    pub allow_restart: bool,
    pub status: QuizStatus,
}

impl Payload for NewQuiz {
    fn read(f: &mut Reader<'_>) -> Self {
        // The slug always comes from the title.
        f.optional::<String>("slug");
        let duration_minutes = f.or("duration_minutes", 30);
        let max_attempts = f.or("max_attempts", 0);
        Self {
            title: f.required("title"),
            description: f.optional("description"),
            subject_id: f.optional("subject_id"),
            topic_id: f.optional("topic_id"),
            difficulty: f.or("difficulty", Difficulty::Medium),
            duration_minutes,
            pass_score: f.or("pass_score", 5.0),
            max_attempts,
            shuffle_questions: f.or("shuffle_questions", false),
            shuffle_answers: f.or("shuffle_answers", false),
            show_answer_after_submit: f.or("show_answer_after_submit", true),
            allow_restart: f
                .optional("allow_restart")
                .unwrap_or(duration_minutes == 0 && max_attempts == 0),
            status: f.or("status", QuizStatus::Draft),
        }
    }
}

/// Fields that were not sent stay as they are; optional ones can be cleared with `null`.
pub struct QuizChanges {
    pub title: Option<String>,
    pub slug: Option<String>,
    pub description: Option<Option<String>>,
    pub subject_id: Option<Option<Uuid>>,
    pub topic_id: Option<Option<Uuid>>,
    pub difficulty: Option<Difficulty>,
    pub duration_minutes: Option<i64>,
    pub pass_score: Option<f64>,
    pub max_attempts: Option<i64>,
    pub shuffle_questions: Option<bool>,
    pub shuffle_answers: Option<bool>,
    pub show_answer_after_submit: Option<bool>,
    pub allow_restart: Option<bool>,
    pub status: Option<QuizStatus>,
}

impl Payload for QuizChanges {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            title: f.optional("title"),
            slug: f.optional("slug"),
            description: f.patch("description"),
            subject_id: f.patch("subject_id"),
            topic_id: f.patch("topic_id"),
            difficulty: f.optional("difficulty"),
            duration_minutes: f.optional("duration_minutes"),
            pass_score: f.optional("pass_score"),
            max_attempts: f.optional("max_attempts"),
            shuffle_questions: f.optional("shuffle_questions"),
            shuffle_answers: f.optional("shuffle_answers"),
            show_answer_after_submit: f.optional("show_answer_after_submit"),
            allow_restart: f.optional("allow_restart"),
            status: f.optional("status"),
        }
    }
}

pub struct Rules<'a> {
    pub title: &'a str,
    pub subject_id: Option<Uuid>,
    pub topic_id: Option<Uuid>,
    pub duration_minutes: i64,
    pub pass_score: f64,
    pub max_attempts: i64,
}

pub async fn check_settings(db: &mut PgConnection, rules: &Rules<'_>) -> ApiResult<()> {
    let refuse = |code: &str, message: &str| Err(ApiError::coded(400, code, message));
    if rules.title.trim().is_empty() {
        return refuse("INVALID_TITLE", "Tiêu đề đề thi không được để trống");
    }
    if rules.duration_minutes < 0 {
        return refuse("INVALID_DURATION", "Thời gian làm bài không được là số âm");
    }
    if !(0.0..=10.0).contains(&rules.pass_score) {
        return refuse("INVALID_PASS_SCORE", "Điểm đạt phải nằm trong khoảng từ 0.0 đến 10.0");
    }
    if rules.max_attempts < 0 {
        return refuse("INVALID_MAX_ATTEMPTS", "Số lần làm bài tối đa không được là số âm");
    }
    if let Some(id) = rules.subject_id
        && Subject::find(db, id).await?.is_none()
    {
        return refuse("SUBJECT_NOT_FOUND", "Môn học không tồn tại");
    }
    if let Some(id) = rules.topic_id {
        let Some(topic) = Topic::find(db, id).await? else {
            return refuse("TOPIC_NOT_FOUND", "Chủ đề không tồn tại");
        };
        if rules.subject_id.is_some_and(|subject| subject != topic.subject_id) {
            return refuse("TOPIC_SUBJECT_MISMATCH", "Chủ đề được chọn không thuộc môn học đã chọn");
        }
    }
    Ok(())
}

/// A published quiz has questions, and each of them an answer key to grade with.
pub async fn check_publishable(db: &mut PgConnection, quiz_id: Uuid) -> ApiResult<()> {
    let placed = Placed::of_quiz(db, quiz_id).await?;
    if placed.is_empty() {
        return Err(ApiError::coded(
            400,
            "EMPTY_QUIZ_PUBLISH",
            "Không thể xuất bản đề thi chưa có câu hỏi nào. Vui lòng thêm ít nhất một câu hỏi hợp lệ.",
        ));
    }
    for Placed { question, .. } in &placed {
        let (key, problem) = match question.kind {
            QuestionType::SingleChoice => ("correct", "loại trắc nghiệm đơn chưa chọn đáp án đúng"),
            QuestionType::MultipleChoice => ("correct", "loại nhiều lựa chọn chưa có đáp án đúng"),
            QuestionType::FillBlank => ("accepted_answers", "loại điền từ chưa thiết lập từ khóa chấp nhận"),
            QuestionType::Matching => ("pairs", "loại ghép nối chưa thiết lập cặp ghép"),
            QuestionType::Ordering => ("correct_order", "loại sắp xếp chưa thiết lập thứ tự đúng"),
            _ => continue,
        };
        if !truthy(&question.config()[key]) {
            let name = match question.title.as_deref().filter(|t| !t.is_empty()) {
                Some(title) => title.to_owned(),
                None => question.content.chars().take(30).collect(),
            };
            return Err(ApiError::coded(
                400,
                "INVALID_QUESTION_CONFIG",
                format!("Câu hỏi '{name}' {problem}."),
            ));
        }
    }
    Ok(())
}

/// The title as a slug, with a number when another quiz already uses it.
pub async fn free_slug(db: &mut PgConnection, title: &str, except: Option<Uuid>) -> sqlx::Result<String> {
    let base = slugify(title).unwrap_or_else(|| Uuid::new_v4().to_string()[..8].to_owned());
    let taken: Vec<String> = sqlx::query_scalar(
        "SELECT slug FROM quizzes WHERE (slug = $1 OR starts_with(slug, $1 || '-')) AND id IS DISTINCT FROM $2",
    )
    .bind(&base)
    .bind(except)
    .fetch_all(db)
    .await?;
    let taken: HashSet<String> = taken.into_iter().collect();
    let mut slug = base.clone();
    let mut counter = 1;
    while taken.contains(&slug) {
        slug = format!("{base}-{counter}");
        counter += 1;
    }
    Ok(slug)
}

pub fn slug_taken(error: sqlx::Error) -> ApiError {
    conflict(
        error,
        ApiError::coded(
            409,
            "SLUG_EXISTS",
            "Đường dẫn của đề thi vừa được dùng. Hãy lưu lại lần nữa.",
        ),
    )
}
