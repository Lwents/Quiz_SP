//! Minimal, zero-extra-dependency S3 / Cloudflare R2 client using AWS Signature V4.

use anyhow::{Context, Result, bail};
use chrono::{DateTime, NaiveDate, Utc};
use hmac::{Hmac, Mac};
use regex::Regex;
use reqwest::Method;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::sync::LazyLock;
use std::time::Duration;
use url::Url;

type HmacSha256 = Hmac<Sha256>;

const REGION: &str = "auto";
const SERVICE: &str = "s3";
const TIMEOUT: Duration = Duration::from_secs(90);

#[derive(Debug, Clone)]
pub struct R2Target {
    pub endpoint: String,
    pub bucket: String,
    pub prefix: String,
    pub access_key_id: String,
    pub secret_access_key: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct R2Object {
    pub key: String,
    pub size: u64,
    pub last_modified: Option<DateTime<Utc>>,
}

/// Normalizes an R2 prefix to either empty or `folder/sub/` without leading slash or traversal.
pub fn normalize_prefix(raw: &str) -> Result<String, &'static str> {
    let trimmed = raw.trim().trim_matches('/');
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    if trimmed.len() > 120
        || trimmed.contains("..")
        || trimmed.contains('\\')
        || trimmed.bytes().any(|b| b.is_ascii_control() || b == b' ')
    {
        return Err("Thư mục lưu (prefix) không hợp lệ");
    }
    Ok(format!("{trimmed}/"))
}

pub fn validate_endpoint(raw: &str) -> Result<String, &'static str> {
    let trimmed = raw.trim().trim_end_matches('/');
    let url = Url::parse(trimmed).map_err(|_| "Endpoint R2 không hợp lệ")?;
    let host = url.host_str().unwrap_or_default();
    if url.scheme() != "https"
        || host.is_empty()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("Endpoint R2 phải là URL HTTPS hợp lệ (ví dụ https://<account-id>.r2.cloudflarestorage.com)");
    }
    Ok(trimmed.to_owned())
}

pub fn validate_bucket(raw: &str) -> Result<String, &'static str> {
    let trimmed = raw.trim();
    let ok = (3..=63).contains(&trimmed.len())
        && trimmed
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.')
        && !trimmed.starts_with(['-', '.'])
        && !trimmed.ends_with(['-', '.'])
        && !trimmed.contains("..");
    if !ok {
        return Err("Tên bucket R2 chỉ gồm chữ thường, số và dấu gạch ngang (3–63 ký tự)");
    }
    Ok(trimmed.to_owned())
}

/// Only files created by this backup job (`<prefix>quiz-sp-backup-YYYY-MM-DD*.json`) are managed.
pub fn backup_date_from_key(prefix: &str, key: &str) -> Option<NaiveDate> {
    let rest = key.strip_prefix(prefix)?;
    if rest.contains('/') {
        return None;
    }
    #[allow(clippy::expect_used)]
    static RE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^quiz-sp-backup-(\d{4}-\d{2}-\d{2})(?:-[\d]{6})?\.json$").expect("valid backup regex")
    });
    let cap = RE.captures(rest)?;
    NaiveDate::parse_from_str(cap.get(1)?.as_str(), "%Y-%m-%d").ok()
}

/// Returns keys strictly older than `retention_days` (keeping a rolling window of the latest `retention_days`).
pub fn objects_to_prune(
    objects: &[R2Object],
    prefix: &str,
    today_vn: NaiveDate,
    retention_days: i64,
    keep_key: Option<&str>,
) -> Vec<String> {
    let keep_days = retention_days.max(1);
    let cutoff = today_vn - chrono::Duration::days(keep_days);
    let mut prune = Vec::new();
    for obj in objects {
        if keep_key.is_some_and(|k| k == obj.key) {
            continue;
        }
        let Some(file_date) = backup_date_from_key(prefix, &obj.key) else {
            continue;
        };
        if file_date <= cutoff {
            prune.push(obj.key.clone());
        }
    }
    prune
}

fn hex_lower(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

fn sha256_hex(data: &[u8]) -> String {
    hex_lower(&Sha256::digest(data))
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> Vec<u8> {
    #[allow(clippy::expect_used)]
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC accepts any key size");
    mac.update(data);
    mac.finalize().into_bytes().to_vec()
}

fn encode_uri_segment(segment: &str) -> String {
    let mut out = String::with_capacity(segment.len());
    for b in segment.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn encode_uri_path(path: &str) -> String {
    let mut encoded = String::with_capacity(path.len() + 8);
    for (i, seg) in path.split('/').enumerate() {
        if i > 0 {
            encoded.push('/');
        }
        encoded.push_str(&encode_uri_segment(seg));
    }
    if encoded.starts_with('/') {
        encoded
    } else {
        format!("/{encoded}")
    }
}

fn build_canonical_query(params: &[(&str, &str)]) -> String {
    let mut encoded: Vec<(String, String)> = params
        .iter()
        .map(|(k, v)| (encode_uri_segment(k), encode_uri_segment(v)))
        .collect();
    encoded.sort();
    encoded
        .into_iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("&")
}

struct SigV4Request<'a> {
    method: &'a str,
    host: &'a str,
    canonical_uri: &'a str,
    canonical_query: &'a str,
    payload_hash: &'a str,
    amz_date: &'a str,
    date_stamp: &'a str,
}

fn authorization_header(req: &SigV4Request<'_>, target: &R2Target) -> String {
    let canonical_headers = format!(
        "host:{}\nx-amz-content-sha256:{}\nx-amz-date:{}\n",
        req.host, req.payload_hash, req.amz_date
    );
    let signed_headers = "host;x-amz-content-sha256;x-amz-date";
    let canonical_request = format!(
        "{}\n{}\n{}\n{canonical_headers}\n{signed_headers}\n{}",
        req.method, req.canonical_uri, req.canonical_query, req.payload_hash
    );
    let credential_scope = format!("{}/{REGION}/{SERVICE}/aws4_request", req.date_stamp);
    let string_to_sign = format!(
        "AWS4-HMAC-SHA256\n{}\n{credential_scope}\n{}",
        req.amz_date,
        sha256_hex(canonical_request.as_bytes())
    );
    let k_date = hmac_sha256(
        format!("AWS4{}", target.secret_access_key).as_bytes(),
        req.date_stamp.as_bytes(),
    );
    let k_region = hmac_sha256(&k_date, REGION.as_bytes());
    let k_service = hmac_sha256(&k_region, SERVICE.as_bytes());
    let k_signing = hmac_sha256(&k_service, b"aws4_request");
    let signature = hex_lower(&hmac_sha256(&k_signing, string_to_sign.as_bytes()));
    format!(
        "AWS4-HMAC-SHA256 Credential={}/{credential_scope}, SignedHeaders={signed_headers}, Signature={signature}",
        target.access_key_id
    )
}

async fn signed_request(
    http: &reqwest::Client,
    target: &R2Target,
    method: Method,
    object_key: Option<&str>,
    query: &[(&str, &str)],
    body: Vec<u8>,
    content_type: Option<&str>,
) -> Result<reqwest::Response> {
    let endpoint = Url::parse(&target.endpoint).context("Invalid R2 endpoint URL")?;
    let host = match endpoint.port() {
        Some(port) => format!("{}:{port}", endpoint.host_str().unwrap_or_default()),
        None => endpoint.host_str().unwrap_or_default().to_owned(),
    };
    let base_path = endpoint.path().trim_end_matches('/');
    let raw_path = match object_key {
        Some(key) => format!("{base_path}/{}/{}", target.bucket, key.trim_start_matches('/')),
        None => format!("{base_path}/{}", target.bucket),
    };
    let canonical_uri = encode_uri_path(&raw_path);
    let canonical_query = build_canonical_query(query);
    let full_url = if canonical_query.is_empty() {
        format!("{}://{}{}", endpoint.scheme(), host, canonical_uri)
    } else {
        format!("{}://{}{}?{}", endpoint.scheme(), host, canonical_uri, canonical_query)
    };

    let now = Utc::now();
    let amz_date = now.format("%Y%m%dT%H%M%SZ").to_string();
    let date_stamp = now.format("%Y%m%d").to_string();
    let payload_hash = sha256_hex(&body);
    let auth = authorization_header(
        &SigV4Request {
            method: method.as_str(),
            host: &host,
            canonical_uri: &canonical_uri,
            canonical_query: &canonical_query,
            payload_hash: &payload_hash,
            amz_date: &amz_date,
            date_stamp: &date_stamp,
        },
        target,
    );

    let mut req = http
        .request(method, &full_url)
        .timeout(TIMEOUT)
        .header("Host", &host)
        .header("x-amz-date", &amz_date)
        .header("x-amz-content-sha256", &payload_hash)
        .header("Authorization", auth);
    if let Some(ct) = content_type {
        req = req.header("Content-Type", ct);
    }
    let response = req
        .body(body)
        .send()
        .await
        .context("Không kết nối được Cloudflare R2")?;
    if !response.status().is_success() {
        let status = response.status();
        let text = response.text().await.unwrap_or_default();
        let snippet: String = text.chars().take(240).collect();
        bail!("Cloudflare R2 trả về HTTP {status}: {snippet}");
    }
    Ok(response)
}

pub async fn put_object(
    http: &reqwest::Client,
    target: &R2Target,
    key: &str,
    data: Vec<u8>,
    content_type: &str,
) -> Result<()> {
    signed_request(http, target, Method::PUT, Some(key), &[], data, Some(content_type)).await?;
    Ok(())
}

pub async fn get_object(http: &reqwest::Client, target: &R2Target, key: &str) -> Result<Vec<u8>> {
    let resp = signed_request(http, target, Method::GET, Some(key), &[], Vec::new(), None).await?;
    let bytes = resp.bytes().await.context("Không đọc được tệp sao lưu từ R2")?;
    Ok(bytes.to_vec())
}

pub async fn delete_object(http: &reqwest::Client, target: &R2Target, key: &str) -> Result<()> {
    signed_request(http, target, Method::DELETE, Some(key), &[], Vec::new(), None).await?;
    Ok(())
}

pub async fn list_objects(http: &reqwest::Client, target: &R2Target, prefix: &str) -> Result<Vec<R2Object>> {
    let mut query = vec![("list-type", "2"), ("max-keys", "1000")];
    if !prefix.is_empty() {
        query.push(("prefix", prefix));
    }
    let resp = signed_request(http, target, Method::GET, None, &query, Vec::new(), None).await?;
    let xml = resp.text().await.context("Không đọc được danh sách đối tượng R2")?;
    Ok(parse_list_xml(&xml))
}

fn unescape_xml(raw: &str) -> String {
    raw.replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
}

fn tag_value<'a>(chunk: &'a str, tag: &str) -> Option<&'a str> {
    let open = format!("<{tag}>");
    let close = format!("</{tag}>");
    let start = chunk.find(&open)? + open.len();
    let end = chunk[start..].find(&close)? + start;
    Some(&chunk[start..end])
}

pub fn parse_list_xml(xml: &str) -> Vec<R2Object> {
    let mut items = Vec::new();
    let mut rest = xml;
    while let Some(start) = rest.find("<Contents>") {
        let after = &rest[start + "<Contents>".len()..];
        let Some(end) = after.find("</Contents>") else {
            break;
        };
        let block = &after[..end];
        if let Some(raw_key) = tag_value(block, "Key") {
            let key = unescape_xml(raw_key.trim());
            let size = tag_value(block, "Size")
                .and_then(|s| s.trim().parse::<u64>().ok())
                .unwrap_or(0);
            let last_modified = tag_value(block, "LastModified")
                .and_then(|s| DateTime::parse_from_rfc3339(s.trim()).ok())
                .map(|dt| dt.with_timezone(&Utc));
            items.push(R2Object {
                key,
                size,
                last_modified,
            });
        }
        rest = &after[end + "</Contents>".len()..];
    }
    items
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_r2_list_xml_and_prunes_strictly_older_than_7_days() {
        let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
        <ListBucketResult>
          <Contents><Key>daily/quiz-sp-backup-2026-12-18-030001.json</Key><LastModified>2026-12-18T03:00:01Z</LastModified><Size>100</Size></Contents>
          <Contents><Key>daily/quiz-sp-backup-2026-12-19-030001.json</Key><LastModified>2026-12-19T03:00:01Z</LastModified><Size>120</Size></Contents>
          <Contents><Key>daily/quiz-sp-backup-2026-12-20-030001.json</Key><LastModified>2026-12-20T03:00:01Z</LastModified><Size>130</Size></Contents>
          <Contents><Key>daily/quiz-sp-backup-2026-12-26-030001.json</Key><LastModified>2026-12-26T03:00:01Z</LastModified><Size>150</Size></Contents>
          <Contents><Key>daily/other-manual-file.json</Key><LastModified>2025-01-01T00:00:00Z</LastModified><Size>50</Size></Contents>
        </ListBucketResult>"#;
        let items = parse_list_xml(xml);
        assert_eq!(items.len(), 5);
        assert_eq!(items[0].size, 100);

        let today = NaiveDate::from_ymd_opt(2026, 12, 26).expect("valid date");
        let prune = objects_to_prune(
            &items,
            "daily/",
            today,
            7,
            Some("daily/quiz-sp-backup-2026-12-26-030001.json"),
        );
        // 7-day rolling window keeps Dec 20..26 (7 days) and deletes Dec 18 & Dec 19, never touching other-manual-file.json.
        assert_eq!(
            prune,
            vec![
                "daily/quiz-sp-backup-2026-12-18-030001.json",
                "daily/quiz-sp-backup-2026-12-19-030001.json",
            ]
        );
    }

    #[test]
    fn validates_endpoint_bucket_and_prefix() {
        assert!(validate_endpoint("https://abc123.r2.cloudflarestorage.com/").is_ok());
        assert!(validate_endpoint("http://abc123.r2.cloudflarestorage.com").is_err());
        assert!(validate_bucket("lwent-backups").is_ok());
        assert!(validate_bucket("Bad_Bucket").is_err());
        assert_eq!(normalize_prefix("daily").expect("ok"), "daily/");
        assert_eq!(normalize_prefix("/backups/daily/").expect("ok"), "backups/daily/");
        assert!(normalize_prefix("../escape").is_err());
    }
}
