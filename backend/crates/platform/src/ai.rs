//! Client for an OpenAI-compatible chat completion API.

use serde_json::{Value, json};
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct AiServer {
    pub base_url: String,
    pub model: String,
    pub vision_model: String,
    pub key: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiError {
    Timeout,
    Unreachable,
    PayloadTooLarge,
    Rejected,
    RateLimited,
    Temporary,
    Empty,
    /// The server answered with an error or with nothing usable.
    Failed,
}

#[derive(Clone)]
pub struct Ask {
    pub model: String,
    pub messages: Value,
    pub temperature: Option<f64>,
    pub max_tokens: Option<u32>,
    pub seconds: u64,
}

impl AiServer {
    /// The text of the reply. Provider errors are never passed on, they may contain secrets.
    pub async fn chat(&self, http: &reqwest::Client, ask: Ask) -> Result<String, AiError> {
        let mut body = json!({"model": ask.model, "messages": ask.messages, "stream": false});
        if let Some(temperature) = ask.temperature {
            body["temperature"] = json!(temperature);
        }
        if let Some(max_tokens) = ask.max_tokens {
            body["max_tokens"] = json!(max_tokens);
        }
        let network = |e: reqwest::Error| {
            if e.is_timeout() {
                AiError::Timeout
            } else {
                AiError::Unreachable
            }
        };
        let response = http
            .post(format!("{}/chat/completions", self.base_url))
            .bearer_auth(&self.key)
            .json(&body)
            .timeout(Duration::from_secs(ask.seconds))
            .send()
            .await
            .map_err(network)?;
        if !response.status().is_success() {
            let status = response.status();
            tracing::warn!("AI server answered {status}");
            return Err(match status.as_u16() {
                401 | 403 => AiError::Rejected,
                413 => AiError::PayloadTooLarge,
                429 => AiError::RateLimited,
                408 | 500 | 502..=504 => AiError::Temporary,
                _ => AiError::Failed,
            });
        }
        let text = response.text().await.map_err(network)?;
        reply_text(&text)
            .filter(|reply| !reply.trim().is_empty())
            .ok_or_else(|| {
                tracing::warn!("AI reply missing text ({} bytes)", text.len());
                AiError::Empty
            })
    }
}

/// Some servers stream even when asked not to, so both forms are read.
fn reply_text(body: &str) -> Option<String> {
    if let Ok(whole) = serde_json::from_str::<Value>(body) {
        return whole["choices"][0]["message"]["content"].as_str().map(str::to_owned);
    }
    let pieces = body
        .lines()
        .filter_map(|line| line.trim().strip_prefix("data:"))
        .filter_map(|data| {
            let event: Value = serde_json::from_str(data).ok()?;
            event["choices"][0]["delta"]["content"].as_str().map(str::to_owned)
        });
    Some(pieces.collect())
}

#[cfg(test)]
mod tests {
    use super::reply_text;

    #[test]
    fn reads_whole_and_streamed_replies() {
        assert_eq!(
            reply_text(r#"{"choices":[{"message":{"content":"chào"}}]}"#).as_deref(),
            Some("chào")
        );
        let stream = "data: {\"choices\":[{\"delta\":{\"content\":\"xin \"}}]}\n\ndata: {\"choices\":[]}\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"chào\"}}]}\n\ndata: [DONE]\n";
        assert_eq!(reply_text(stream).as_deref(), Some("xin chào"));
        assert_eq!(reply_text(r#"{"error":"x"}"#), None);
    }
}
