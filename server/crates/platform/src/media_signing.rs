//! Short-lived signed links for protected media (course slide PDFs).
//!
//! Slide files have predictable names, so knowing the path is not enough: handlers that
//! already checked course access return the URL with `exp` and `sig`. Question images
//! keep their unguessable names and stay unsigned.

use chrono::Utc;
use url::{Url, form_urlencoded};

use crate::security::{same, sign};

const PROTECTED: &str = "course-slides/";
const LINK_SECONDS: i64 = 6 * 60 * 60;

pub fn is_protected(media_path: &str) -> bool {
    media_path.starts_with(PROTECTED)
}

pub fn percent_decode(path: &str) -> String {
    // Decoding "a%20b" as a form value would also turn "+" into a space, so protect it first.
    let key = path.replace('+', "%2B").replace('&', "%26").replace('=', "%3D");
    form_urlencoded::parse(key.as_bytes())
        .next()
        .map(|(k, _)| k.into_owned())
        .unwrap_or_default()
}

fn signature(secret_key: &str, media_path: &str, expires: i64) -> String {
    sign(secret_key, &format!("media:{media_path}:{expires}"))
}

/// Splits `url` into everything before `?`, the query without our parameters, and the fragment.
fn split(url: &str) -> (String, Vec<(String, String)>, String) {
    let (rest, fragment) = url
        .split_once('#')
        .map_or((url, String::new()), |(r, f)| (r, format!("#{f}")));
    let (base, query) = rest.split_once('?').unwrap_or((rest, ""));
    let kept = form_urlencoded::parse(query.as_bytes())
        .filter(|(k, _)| k != "exp" && k != "sig")
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    (base.to_owned(), kept, fragment)
}

fn join((base, query, fragment): (String, Vec<(String, String)>, String)) -> String {
    if query.is_empty() {
        return base + &fragment;
    }
    let query: String = form_urlencoded::Serializer::new(String::new())
        .extend_pairs(query)
        .finish();
    format!("{base}?{query}{fragment}")
}

/// Removes our parameters, so a signed link is never stored.
pub fn unsigned(url: &str) -> String {
    join(split(url))
}

/// Adds a fresh signature to a protected media URL; other URLs are returned unchanged.
pub fn signed(secret_key: &str, url: &str) -> String {
    let mut parts = split(url);
    let path = Url::parse(&parts.0).map_or_else(|_| parts.0.clone(), |u| u.path().to_owned());
    let Some(media_path) = path
        .split_once("/media/")
        .map(|(_, p)| percent_decode(p))
        .filter(|p| is_protected(p))
    else {
        return url.to_owned();
    };
    let expires = Utc::now().timestamp() + LINK_SECONDS;
    parts.1.push(("exp".into(), expires.to_string()));
    parts
        .1
        .push(("sig".into(), signature(secret_key, &media_path, expires)));
    join(parts)
}

/// Whether a request for `media_path` carries a valid, unexpired signature.
pub fn allows(secret_key: &str, media_path: &str, query: &str) -> bool {
    let value = |name: &str| {
        form_urlencoded::parse(query.as_bytes())
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.into_owned())
    };
    let (Some(expires), Some(given)) = (value("exp").and_then(|e| e.parse::<i64>().ok()), value("sig")) else {
        return false;
    };
    expires >= Utc::now().timestamp() && same(&given, &signature(secret_key, media_path, expires))
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "test-only-secret-key-0123456789abcdef";

    #[test]
    fn slides_need_a_signature_for_their_own_path() {
        let link = signed(KEY, "https://h/quiz/media/course-slides/bai%201.pdf?v=2&exp=1&sig=old");
        let (base, query) = link.split_once('?').expect("query");
        assert_eq!(base, "https://h/quiz/media/course-slides/bai%201.pdf");
        assert!(query.starts_with("v=2&exp="));
        assert!(allows(KEY, "course-slides/bai 1.pdf", query));
        assert!(!allows(KEY, "course-slides/bai 2.pdf", query));
        assert!(!allows(KEY, "course-slides/bai 1.pdf", "exp=1&sig=x"));
        assert_eq!(unsigned(&link), "https://h/quiz/media/course-slides/bai%201.pdf?v=2");
    }

    #[test]
    fn other_links_are_left_alone() {
        for url in [
            "/media/question-images/a.png",
            "https://youtu.be/x?t=1",
            "/slides/a.pdf",
        ] {
            assert_eq!(signed(KEY, url), url);
        }
    }
}
