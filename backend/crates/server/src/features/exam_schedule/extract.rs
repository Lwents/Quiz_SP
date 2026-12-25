//! Reads an exam timetable from a photo or pasted text. Nothing is saved: the learner reviews the draft first.

use axum::Json;
use axum::extract::State;
use quiz_domain::exam::{Draft, match_subject, parse_ai_exams};
use quiz_platform::App;
use quiz_platform::ai::{AiError, Ask};
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Payload, Reader};
use serde_json::{Value, json};
use uuid::Uuid;

use super::event::today;
use crate::features::auth::session::CurrentUser;
use crate::features::integrations::config::ai_server;

const MAX_IMAGE_CHARS: usize = 3_000_000;
const MAX_TEXT_CHARS: usize = 6_000;
const PROMPT: &str = include_str!("extract_prompt.txt");

pub struct Timetable {
    /// `data:image/...;base64,...`
    image: Option<String>,
    text: Option<String>,
}

impl Payload for Timetable {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            image: f.optional::<String>("image").filter(|i| !i.is_empty()),
            text: f.optional::<String>("text").filter(|t| !t.trim().is_empty()),
        }
    }
}

fn is_image(data: &str) -> bool {
    let base64 = ["png", "jpeg", "jpg", "webp"]
        .iter()
        .find_map(|kind| data.strip_prefix(&format!("data:image/{kind};base64,")));
    data.len() <= MAX_IMAGE_CHARS
        && base64.is_some_and(|b| !b.is_empty() && b.bytes().all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c)))
}

pub async fn extract(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(input): Body<Timetable>,
) -> ApiResult<Json<Value>> {
    app.limiter.check(format!("exam-extract:{}", user.id), 6, 60)?;
    let refuse = |message: String| Err(ApiError::new(400, message));
    if input.image.is_none() && input.text.is_none() {
        return refuse("Hãy tải ảnh lịch thi hoặc dán nội dung lịch thi.".into());
    }
    if input.image.as_deref().is_some_and(|image| !is_image(image)) {
        return refuse("Ảnh không hợp lệ hoặc quá lớn. Hãy dùng ảnh PNG, JPG hoặc WebP nhỏ hơn 2 MB.".into());
    }
    if input
        .text
        .as_deref()
        .is_some_and(|text| text.chars().count() > MAX_TEXT_CHARS)
    {
        return refuse(format!("Nội dung dài tối đa {MAX_TEXT_CHARS} ký tự."));
    }
    let server = ai_server(&app, &mut *app.db.acquire().await?).await?;
    let server = server.ok_or_else(|| {
        ApiError::new(
            503,
            "Chức năng AI chưa được cấu hình. Bạn vẫn có thể nhập lịch thi bằng tay.",
        )
    })?;
    let today = today();
    let mut content = vec![json!({"type": "text", "text": PROMPT.replace("{today}", &today.to_string())})];
    if let Some(text) = &input.text {
        content.push(json!({"type": "text", "text": format!("Nội dung lịch thi:\n{}", text.trim())}));
    }
    if let Some(image) = &input.image {
        content.push(json!({"type": "image_url", "image_url": {"url": image}}));
    }
    let vision = input.image.is_some() && !server.vision_model.is_empty();
    let ask = Ask {
        model: if vision {
            server.vision_model.clone()
        } else {
            server.model.clone()
        },
        messages: json!([{"role": "user", "content": content}]),
        temperature: Some(0.0),
        max_tokens: Some(2500),
        seconds: 90,
    };
    let reply = server.chat(&app.http, ask).await.map_err(|error| match error {
        AiError::Timeout => ApiError::new(504, "AI phản hồi quá lâu. Hãy thử lại hoặc nhập tay."),
        _ => ApiError::new(502, "Không gọi được AI để đọc lịch thi. Hãy thử lại hoặc nhập tay."),
    })?;
    let subjects: Vec<(Uuid, String)> = sqlx::query_as("SELECT id, name FROM subjects")
        .fetch_all(&app.db)
        .await?;
    let view = |draft: &Draft| {
        json!({"subject_name": draft.subject_name, "exam_date": draft.exam_date, "start_time": draft.start_time,
            "room": draft.room, "exam_form": draft.exam_form, "subject_id": match_subject(&draft.subject_name, &subjects)})
    };
    Ok(Json(
        json!({"exams": parse_ai_exams(&reply, today).iter().map(view).collect::<Vec<_>>()}),
    ))
}

#[cfg(test)]
mod tests {
    use super::is_image;

    #[test]
    fn only_inline_images_are_sent_to_the_model() {
        assert!(is_image("data:image/png;base64,iVBORw0KGgo="));
        for bad in [
            "https://example.com/a.png",
            "data:image/svg+xml;base64,AAAA",
            "data:image/png;base64,",
            "data:image/png;base64,<>",
        ] {
            assert!(!is_image(bad), "{bad}");
        }
    }
}
