//! Question illustrations uploaded by staff.

use axum::extract::{Multipart, State};
use axum::http::StatusCode;
use axum::routing::post;
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::request::BaseUrl;
use serde_json::{Value, json};
use std::path::Path;
use uuid::Uuid;

use crate::features::auth::session::Staff;

const MAX_BYTES: usize = 8 * 1024 * 1024;

pub fn routes() -> Router<App> {
    Router::new().route("/media/question-images", post(upload))
}

/// The extension that fits the file's own signature; the sent name and type are not trusted.
fn extension(data: &[u8]) -> Option<&'static str> {
    match data {
        [0xff, 0xd8, 0xff, ..] => Some("jpg"),
        [0x89, b'P', b'N', b'G', b'\r', b'\n', 0x1a, b'\n', ..] => Some("png"),
        _ if data.starts_with(b"GIF87a") || data.starts_with(b"GIF89a") => Some("gif"),
        _ if data.starts_with(b"RIFF") && data.get(8..12) == Some(b"WEBP") => Some("webp"),
        _ => None,
    }
}

async fn upload(
    State(app): State<App>,
    _: Staff,
    base: BaseUrl,
    mut form: Multipart,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let unreadable = |_| ApiError::new(400, "There was an error parsing the body");
    let file = loop {
        match form.next_field().await.map_err(unreadable)? {
            Some(field) if field.name() == Some("file") && field.file_name().is_some() => break field,
            Some(_) => {}
            None => return Err(ApiError::new(422, "Hãy chọn tệp ảnh.")),
        }
    };
    if !file.content_type().is_some_and(|kind| kind.starts_with("image/")) {
        return Err(ApiError::new(415, "Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, GIF hoặc WEBP)."));
    }
    let data = file.bytes().await.map_err(unreadable)?;
    if data.is_empty() {
        return Err(ApiError::new(400, "Tệp ảnh đang trống."));
    }
    if data.len() > MAX_BYTES {
        return Err(ApiError::new(413, "Ảnh không được vượt quá 8 MB."));
    }
    let extension = extension(&data).ok_or_else(|| ApiError::new(415, "Định dạng ảnh không hợp lệ."))?;
    let folder = Path::new(&app.settings.media_dir).join("question-images");
    let filename = format!("{}.{extension}", Uuid::new_v4().simple());
    tokio::fs::create_dir_all(&folder).await.map_err(ApiError::internal)?;
    tokio::fs::write(folder.join(&filename), data)
        .await
        .map_err(ApiError::internal)?;
    let url = format!("{}/media/question-images/{filename}", base.0);
    Ok((StatusCode::CREATED, Json(json!({"url": url, "filename": filename}))))
}

#[cfg(test)]
mod tests {
    use super::extension;

    #[test]
    fn only_real_images_are_recognized() {
        assert_eq!(extension(b"\x89PNG\r\n\x1a\nrest"), Some("png"));
        assert_eq!(extension(b"RIFF\0\0\0\0WEBPVP8 "), Some("webp"));
        assert_eq!(extension(b"RIFF\0\0\0\0WAVE"), None);
        assert_eq!(extension(b"<svg onload=alert(1)>"), None);
        assert_eq!(extension(b""), None);
    }
}
