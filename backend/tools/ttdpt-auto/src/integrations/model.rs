use crate::storage::{App, list, text};
use anyhow::{Result, bail};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::time::Duration;

const DEFAULT_RETRY_AFTER: Duration = Duration::from_secs(60);
const COMPLETION_TIMEOUT: Duration = Duration::from_secs(120);
const DEEPSEEK_TIMEOUT: Duration = Duration::from_secs(75);

#[derive(Clone, Copy)]
pub enum RequestMode {
    Structured,
    Prompted,
    Extended,
    Compatible,
}

impl RequestMode {
    pub fn next(self, truncated: bool) -> Self {
        match (self, truncated) {
            (Self::Structured | Self::Prompted, true) => Self::Extended,
            (Self::Structured, false) => Self::Prompted,
            _ => Self::Compatible,
        }
    }
}

#[derive(Debug)]
pub struct TruncatedAnswer;

impl std::fmt::Display for TruncatedAnswer {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Model chạm giới hạn token trước khi trả đủ JSON.")
    }
}

impl std::error::Error for TruncatedAnswer {}

#[derive(Debug)]
pub struct RateLimited(pub Duration);

impl std::fmt::Display for RateLimited {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "API model trả HTTP 429. Thử lại sau {} giây.",
            self.0.as_secs()
        )
    }
}

impl std::error::Error for RateLimited {}

#[derive(Debug)]
pub struct EndpointError(pub reqwest::StatusCode);

impl std::fmt::Display for EndpointError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "Cấu hình API model bị từ chối (HTTP {})", self.0)
    }
}

impl std::error::Error for EndpointError {}

fn retry_after(headers: &reqwest::header::HeaderMap) -> Duration {
    headers
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            let value = value.trim();
            value.parse::<u64>().ok().or_else(|| {
                let date = chrono::DateTime::parse_from_rfc2822(value).ok()?;
                u64::try_from(date.timestamp() - chrono::Utc::now().timestamp()).ok()
            })
        })
        .filter(|&seconds| seconds > 0)
        .map(Duration::from_secs)
        .unwrap_or(DEFAULT_RETRY_AFTER)
}

pub fn question_content(
    client: &reqwest::blocking::Client,
    q: &Value,
    history: &[Value],
) -> Result<Value> {
    let response_shape = match text(&q["kind"]) {
        "choice" => r#"{"selected":["nguyên văn lựa chọn"]}"#,
        "fill_blank" => r#"{"value":"chỉ nội dung điền vào ô trống"}"#,
        "matching" => r#"{"selects":["số bên phải cho ô 1","số cho ô 2"]}"#,
        "ordering" => r#"{"order":["nguyên văn mục đầu","nguyên văn mục sau"]}"#,
        _ => bail!("Chưa hỗ trợ dạng câu này."),
    };
    let mut rejected = Vec::new();
    let mut rejected_bytes = 0;
    for previous in history.iter().rev() {
        let key = match text(&previous["kind"]) {
            "fill_blank" => "value",
            "choice" => "selected",
            "ordering" => "order",
            "matching_pairs" => "pairs",
            _ => continue,
        };
        let value = &previous[key];
        rejected_bytes += value.to_string().len() + 1;
        if rejected_bytes > 4000 {
            break;
        }
        rejected.push(value);
    }
    let question = json!({
        "id": q["id"], "prompt": q["prompt"], "options": q["options"],
        "matchRows": q["matchRows"], "selects": q["selects"], "items": q["items"],
    });
    let prompt = format!(
        "Giải câu luyện tập. Chỉ trả JSON dạng {response_shape}. Không giải thích. Tránh các đáp án đã bị web chấm sai: {}. Câu hỏi: {}",
        json!(rejected),
        question
    );
    let mut parts = vec![json!({"type":"text","text":prompt})];
    let mut seen = std::collections::BTreeSet::new();
    for image in list(&q["images"])
        .iter()
        .filter(|image| seen.insert(text(&image["url"])))
        .take(2)
    {
        let url = text(&image["url"]);
        if !(url.starts_with("https://") || url.starts_with("http://")) {
            continue;
        }
        let Ok(response) = client.get(url).timeout(Duration::from_secs(12)).send() else {
            continue;
        };
        if !response.status().is_success() {
            continue;
        }
        let mime = response
            .headers()
            .get("content-type")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("image/png")
            .split(';')
            .next()
            .unwrap_or("image/png")
            .to_owned();
        let Ok(bytes) = response.bytes() else {
            continue;
        };
        if bytes.len() > 1_500_000 || !mime.starts_with("image/") {
            continue;
        }
        parts.push(json!({"type":"image_url","image_url":{"url":format!("data:{mime};base64,{}",STANDARD.encode(bytes))}}));
    }
    Ok(if parts.len() == 1 {
        json!(prompt)
    } else {
        json!(parts)
    })
}

pub fn query(
    app: &App,
    client: &reqwest::blocking::Client,
    content: &Value,
    mode: RequestMode,
) -> Result<Value> {
    if app.ai_url.is_empty() || app.ai_key.is_empty() || app.ai_model.is_empty() {
        bail!("Thiếu cấu hình model.");
    }
    let deepseek = app.ai_model.to_ascii_lowercase().starts_with("deepseek-");
    let (max_tokens, timeout) = match (deepseek, mode) {
        (true, RequestMode::Structured) => (2048, DEEPSEEK_TIMEOUT),
        (true, RequestMode::Extended) => (12000, COMPLETION_TIMEOUT),
        (true, _) => (4096, DEEPSEEK_TIMEOUT),
        (false, _) => (6500, COMPLETION_TIMEOUT),
    };
    let mut request = json!({
        "model": app.ai_model,
        "messages": [{"role":"user","content":content}],
        "temperature": 0.1,
        "max_tokens": max_tokens,
    });
    match mode {
        RequestMode::Structured => {
            request["response_format"] = json!({"type":"json_object"});
            if deepseek {
                request["reasoning_effort"] = json!("none");
            }
        }
        RequestMode::Prompted if deepseek => request["reasoning_effort"] = json!("none"),
        RequestMode::Extended if deepseek => request["reasoning_effort"] = json!("low"),
        _ => {}
    }
    let response = client
        .post(format!(
            "{}/chat/completions",
            app.ai_url.trim_end_matches('/')
        ))
        .timeout(timeout)
        .bearer_auth(&app.ai_key)
        .json(&request)
        .send()
        .map_err(request_error)?;
    if response.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Err(RateLimited(retry_after(response.headers())).into());
    }
    if matches!(response.status().as_u16(), 401 | 403 | 404) {
        return Err(EndpointError(response.status()).into());
    }
    if !response.status().is_success() {
        bail!("Model trả HTTP {}", response.status());
    }
    let payload: Value = response.json().map_err(request_error)?;
    let choice = &payload["choices"][0];
    let message = &choice["message"]["content"];
    let parts;
    let content = if let Some(text) = message.as_str() {
        text
    } else {
        parts = list(message)
            .iter()
            .filter_map(|part| part["text"].as_str())
            .collect::<Vec<_>>()
            .join("\n");
        parts.as_str()
    };
    let parsed: Value = match content.find('{').zip(content.rfind('}')) {
        Some((start, end)) if end >= start => match serde_json::from_str(&content[start..=end]) {
            Ok(value) => value,
            Err(_) if choice["finish_reason"] == "length" => return Err(TruncatedAnswer.into()),
            Err(_) => bail!("Model trả JSON không hợp lệ."),
        },
        _ if choice["finish_reason"] == "length" => return Err(TruncatedAnswer.into()),
        _ => bail!(
            "Model không trả JSON (finish_reason: {}).",
            choice["finish_reason"]
        ),
    };
    let answer = if parsed["answers"].is_array() {
        &parsed["answers"][0]
    } else {
        &parsed
    };
    Ok(answer.clone())
}

fn request_error(error: reqwest::Error) -> anyhow::Error {
    let reason = if error.is_timeout() {
        "hết thời gian chờ"
    } else if error.is_decode() {
        "proxy trả dữ liệu không đọc được"
    } else {
        "lỗi kết nối"
    };
    anyhow::anyhow!("Không nhận được phản hồi model: {reason}.")
}
