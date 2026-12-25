//! Verified educational image lookup (Wikipedia & Wikimedia Commons) for the AI study assistant.

use regex::Regex;
use serde::Serialize;
use serde_json::{Map, Value, json};
use std::collections::HashSet;
use std::sync::LazyLock;
use std::time::Duration;

const USER_AGENT: &str = "LwentStudyAssistant/1.0 (https://www.lwent.cloud; educational-tutor)";
const LOOKUP_TIMEOUT: Duration = Duration::from_secs(6);
const MAX_BLOCKS_PER_REPLY: usize = 3;

const ALLOWED_IMAGE_PREFIXES: [&str; 2] = ["https://upload.wikimedia.org/", "https://thumb.wikimedia.org/"];

const ALLOWED_MIMES: [&str; 5] = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"];

const NOISE_TOKENS: [&str; 10] = [
    "flag_of_",
    "coat_of_arms",
    "commons-logo",
    "wiki_letter",
    "question_book",
    "ambox",
    "disambig",
    "stub",
    "crystal_clear",
    "nuvola_",
];

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImageHit {
    pub url: String,
    pub title: String,
    pub source_url: String,
    pub source_label: String,
    pub width: u32,
    pub height: u32,
}

pub fn is_trusted_image_url(url: &str) -> bool {
    let trimmed = url.trim();
    if trimmed.is_empty() || trimmed.len() > 2048 {
        return false;
    }
    if trimmed.starts_with("/kho/") || trimmed.starts_with("/media/") {
        return !trimmed.contains("..");
    }
    ALLOWED_IMAGE_PREFIXES.iter().any(|prefix| trimmed.starts_with(prefix))
}

fn clean_query(raw: &str) -> String {
    raw.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(120)
        .collect()
}

fn dedup_key(url: &str) -> String {
    let base = url.split('?').next().unwrap_or(url);
    base.rsplit('/').next().unwrap_or(base).to_lowercase()
}

fn is_noisy_name(title: &str, url: &str) -> bool {
    let hay = format!("{} {}", title.to_lowercase(), url.to_lowercase());
    NOISE_TOKENS.iter().any(|token| hay.contains(token))
}

fn clean_file_title(raw: &str) -> String {
    let stripped = raw.strip_prefix("File:").unwrap_or(raw);
    let without_ext = stripped.rsplit_once('.').map_or(stripped, |(stem, _)| stem);
    without_ext.replace('_', " ").trim().to_owned()
}

async fn query_wikipedia(http: &reqwest::Client, lang: &str, query: &str) -> Vec<ImageHit> {
    let endpoint = format!("https://{lang}.wikipedia.org/w/api.php");
    let response = match http
        .get(&endpoint)
        .header(reqwest::header::USER_AGENT, USER_AGENT)
        .query(&[
            ("action", "query"),
            ("generator", "search"),
            ("gsrsearch", query),
            ("gsrlimit", "5"),
            ("prop", "pageimages|info"),
            ("inprop", "url"),
            ("piprop", "thumbnail"),
            ("pithumbsize", "960"),
            ("format", "json"),
        ])
        .timeout(LOOKUP_TIMEOUT)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => resp,
        _ => return Vec::new(),
    };
    let Ok(body) = response.json::<Value>().await else {
        return Vec::new();
    };
    let Some(pages_obj) = body
        .get("query")
        .and_then(|q| q.get("pages"))
        .and_then(Value::as_object)
    else {
        return Vec::new();
    };
    let mut pages: Vec<&Value> = pages_obj.values().collect();
    pages.sort_by_key(|p| p.get("index").and_then(Value::as_u64).unwrap_or(999));

    let label = if lang == "vi" { "Wikipedia (VI)" } else { "Wikipedia" };
    let mut hits = Vec::new();
    for page in pages {
        let Some(thumb) = page.get("thumbnail") else {
            continue;
        };
        let url = thumb.get("source").and_then(Value::as_str).unwrap_or_default();
        let width = thumb.get("width").and_then(Value::as_u64).unwrap_or(0) as u32;
        let height = thumb.get("height").and_then(Value::as_u64).unwrap_or(0) as u32;
        if width < 180 || height < 120 || !ALLOWED_IMAGE_PREFIXES.iter().any(|p| url.starts_with(p)) {
            continue;
        }
        let title = page.get("title").and_then(Value::as_str).unwrap_or_default().trim();
        if title.is_empty() || is_noisy_name(title, url) {
            continue;
        }
        let source_url = page
            .get("fullurl")
            .and_then(Value::as_str)
            .filter(|u| u.starts_with("https://"))
            .unwrap_or_default()
            .to_owned();
        hits.push(ImageHit {
            url: url.to_owned(),
            title: title.to_owned(),
            source_url,
            source_label: label.to_owned(),
            width,
            height,
        });
    }
    hits
}

async fn query_commons(http: &reqwest::Client, query: &str) -> Vec<ImageHit> {
    let response = match http
        .get("https://commons.wikimedia.org/w/api.php")
        .header(reqwest::header::USER_AGENT, USER_AGENT)
        .query(&[
            ("action", "query"),
            ("generator", "search"),
            ("gsrnamespace", "6"),
            ("gsrsearch", query),
            ("gsrlimit", "8"),
            ("prop", "imageinfo"),
            ("iiprop", "url|mime|size"),
            ("iiurlwidth", "960"),
            ("format", "json"),
        ])
        .timeout(LOOKUP_TIMEOUT)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => resp,
        _ => return Vec::new(),
    };
    let Ok(body) = response.json::<Value>().await else {
        return Vec::new();
    };
    let Some(pages_obj) = body
        .get("query")
        .and_then(|q| q.get("pages"))
        .and_then(Value::as_object)
    else {
        return Vec::new();
    };
    let mut pages: Vec<&Value> = pages_obj.values().collect();
    pages.sort_by_key(|p| p.get("index").and_then(Value::as_u64).unwrap_or(999));

    let mut hits = Vec::new();
    for page in pages {
        let Some(info) = page.get("imageinfo").and_then(Value::as_array).and_then(|a| a.first()) else {
            continue;
        };
        let mime = info.get("mime").and_then(Value::as_str).unwrap_or_default();
        if !ALLOWED_MIMES.contains(&mime) {
            continue;
        }
        let width = info
            .get("thumbwidth")
            .or_else(|| info.get("width"))
            .and_then(Value::as_u64)
            .unwrap_or(0) as u32;
        let height = info
            .get("thumbheight")
            .or_else(|| info.get("height"))
            .and_then(Value::as_u64)
            .unwrap_or(0) as u32;
        let orig_w = info.get("width").and_then(Value::as_u64).unwrap_or(0) as u32;
        let orig_h = info.get("height").and_then(Value::as_u64).unwrap_or(0) as u32;
        if orig_w < 180 || orig_h < 120 {
            continue;
        }
        let url = info
            .get("thumburl")
            .or_else(|| info.get("url"))
            .and_then(Value::as_str)
            .unwrap_or_default();
        if !ALLOWED_IMAGE_PREFIXES.iter().any(|p| url.starts_with(p)) {
            continue;
        }
        let raw_title = page.get("title").and_then(Value::as_str).unwrap_or_default();
        let title = clean_file_title(raw_title);
        if title.is_empty() || is_noisy_name(&title, url) {
            continue;
        }
        let source_url = info
            .get("descriptionurl")
            .and_then(Value::as_str)
            .filter(|u| u.starts_with("https://"))
            .unwrap_or_default()
            .to_owned();
        hits.push(ImageHit {
            url: url.to_owned(),
            title,
            source_url,
            source_label: "Wikimedia Commons".to_owned(),
            width: width.max(orig_w),
            height: height.max(orig_h),
        });
    }
    hits
}

/// Searches Wikipedia and Wikimedia Commons for verified educational images/diagrams.
pub async fn search(http: &reqwest::Client, raw_query: &str, limit: usize) -> Vec<ImageHit> {
    let query = clean_query(raw_query);
    if query.is_empty() || limit == 0 {
        return Vec::new();
    }
    let has_non_ascii = !query.is_ascii();
    let (primary_wiki, commons, secondary_wiki) = if has_non_ascii {
        let (vi, commons, en) = tokio::join!(
            query_wikipedia(http, "vi", &query),
            query_commons(http, &query),
            query_wikipedia(http, "en", &query),
        );
        (vi, commons, en)
    } else {
        let (en, commons) = tokio::join!(query_wikipedia(http, "en", &query), query_commons(http, &query),);
        (en, commons, Vec::new())
    };

    let mut seen = HashSet::new();
    let mut merged = Vec::new();
    // Prioritize Wikipedia lead diagram first (usually highest signal), then Commons diagrams.
    for hit in primary_wiki.into_iter().take(2).chain(commons).chain(secondary_wiki) {
        let key = dedup_key(&hit.url);
        if seen.insert(key) {
            merged.push(hit);
            if merged.len() >= limit {
                break;
            }
        }
    }
    merged
}

fn image_block_regex() -> &'static Regex {
    #[allow(clippy::expect_used)]
    static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"```image\s*\n([\s\S]*?)```").expect("valid regex"));
    &RE
}

/// Resolves ```image {"query": "..."} blocks in an assistant reply with verified Wikimedia URLs.
pub async fn enrich_image_blocks(http: &reqwest::Client, answer: &str) -> String {
    if !answer.contains("```image") {
        return answer.to_owned();
    }
    let re = image_block_regex();
    let matches: Vec<(usize, usize, String)> = re
        .captures_iter(answer)
        .take(MAX_BLOCKS_PER_REPLY)
        .filter_map(|cap| {
            let full = cap.get(0)?;
            let body = cap.get(1)?;
            Some((full.start(), full.end(), body.as_str().to_owned()))
        })
        .collect();
    if matches.is_empty() {
        return answer.to_owned();
    }

    let mut out = String::with_capacity(answer.len() + 512);
    let mut cursor = 0;
    for (start, end, body) in matches {
        out.push_str(&answer[cursor..start]);
        let replacement = enrich_single_block(http, &body).await;
        match replacement {
            Some(json_text) => {
                out.push_str("```image\n");
                out.push_str(&json_text);
                out.push_str("\n```");
            }
            None => out.push_str(&answer[start..end]),
        }
        cursor = end;
    }
    out.push_str(&answer[cursor..]);
    out
}

async fn enrich_single_block(http: &reqwest::Client, raw_body: &str) -> Option<String> {
    let mut obj: Map<String, Value> = serde_json::from_str::<Value>(raw_body.trim())
        .ok()?
        .as_object()?
        .clone();

    let existing_url = obj
        .get("url")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|u| is_trusted_image_url(u))
        .map(str::to_owned);

    if existing_url.is_none() {
        obj.remove("url");
    }

    if existing_url.is_none() {
        let query = obj
            .get("query")
            .and_then(Value::as_str)
            .or_else(|| obj.get("title").and_then(Value::as_str))
            .unwrap_or_default();
        let hits = search(http, query, 4).await;
        if let Some(first) = hits.first() {
            obj.insert("url".into(), json!(first.url));
            if !first.source_url.is_empty() {
                obj.insert("sourceUrl".into(), json!(first.source_url));
            }
            obj.insert("sourceLabel".into(), json!(first.source_label));
            if obj
                .get("title")
                .and_then(Value::as_str)
                .is_none_or(|t| t.trim().is_empty())
            {
                obj.insert("title".into(), json!(first.title));
            }
            let candidates: Vec<Value> = hits
                .iter()
                .map(|h| {
                    json!({
                        "url": h.url,
                        "title": h.title,
                        "sourceUrl": h.source_url,
                        "sourceLabel": h.source_label,
                    })
                })
                .collect();
            obj.insert("candidates".into(), Value::Array(candidates));
        }
    }

    serde_json::to_string(&Value::Object(obj)).ok()
}

#[cfg(test)]
mod tests {
    use super::{clean_file_title, dedup_key, is_noisy_name, is_trusted_image_url};

    #[test]
    fn trusts_only_local_media_and_wikimedia_hosts() {
        assert!(is_trusted_image_url("/kho/bai-hoc/huong-dan/test.webp"));
        assert!(is_trusted_image_url("/media/abc.png"));
        assert!(is_trusted_image_url(
            "https://upload.wikimedia.org/wikipedia/commons/a/a3/OSI_Model.jpg"
        ));
        assert!(is_trusted_image_url(
            "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/OSI.svg/960px-OSI.svg.png"
        ));
        for bad in [
            "",
            "javascript:alert(1)",
            "http://upload.wikimedia.org/x.png",
            "https://evil.example/tracker.png",
            "/media/../etc/passwd",
        ] {
            assert!(!is_trusted_image_url(bad), "{bad}");
        }
    }

    #[test]
    fn cleans_titles_and_filters_wiki_noise() {
        assert_eq!(
            clean_file_title("File:TCP_Three-Way_Handshake.svg"),
            "TCP Three-Way Handshake"
        );
        assert!(is_noisy_name(
            "Flag of Vietnam",
            "https://upload.wikimedia.org/flag_of_vn.svg"
        ));
        assert!(!is_noisy_name(
            "OSI Model",
            "https://upload.wikimedia.org/OSI_Model.jpg"
        ));
        assert_eq!(
            dedup_key("https://upload.wikimedia.org/a/OSI.png?utm_source=x"),
            dedup_key("https://thumb.wikimedia.org/b/OSI.png")
        );
    }
}
