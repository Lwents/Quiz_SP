//! Readable addresses for quizzes.

/// Lower-case words joined by dashes; `None` when nothing readable is left.
pub fn slugify(title: &str) -> Option<String> {
    let lowered = title.to_lowercase();
    let kept: String = lowered
        .trim()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace() || matches!(c, '_' | '-'))
        .collect();
    let slug = kept
        .split(|c: char| c.is_whitespace() || matches!(c, '_' | '-'))
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    (!slug.is_empty()).then_some(slug)
}

#[cfg(test)]
mod tests {
    use super::slugify;

    #[test]
    fn keeps_vietnamese_letters() {
        assert_eq!(
            slugify("  Đề ôn: Mạng_máy tính (89 câu)! ").as_deref(),
            Some("đề-ôn-mạng-máy-tính-89-câu")
        );
        assert_eq!(slugify("?!"), None);
    }
}
