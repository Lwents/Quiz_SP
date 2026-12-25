//! Which addresses may register. Disposable inboxes need no sign-in, so a confirmation
//! link sent to one proves nothing. Operators can add domains through
//! `EXTRA_BLOCKED_EMAIL_DOMAINS`. Subdomains of a listed domain are blocked too.

use std::collections::HashSet;
use std::sync::LazyLock;

static DISPOSABLE: LazyLock<HashSet<&str>> = LazyLock::new(|| include_str!("disposable_domains.txt").lines().collect());

pub fn is_disposable(email: &str, extra_domains: &str) -> bool {
    let domain = email
        .rsplit('@')
        .next()
        .unwrap_or_default()
        .trim()
        .trim_end_matches('.')
        .to_lowercase();
    let extra: HashSet<String> = extra_domains
        .split([',', '\n'])
        .map(|part| {
            part.trim()
                .to_lowercase()
                .trim_start_matches('@')
                .trim_end_matches('.')
                .to_owned()
        })
        .filter(|part| !part.is_empty())
        .collect();
    let mut rest = domain.as_str();
    while rest.contains('.') {
        if DISPOSABLE.contains(rest) || extra.contains(rest) {
            return true;
        }
        rest = rest.split_once('.').map_or("", |(_, parent)| parent);
    }
    false
}

#[cfg(test)]
mod tests {
    use super::is_disposable;

    #[test]
    fn blocks_listed_domains_and_their_subdomains() {
        assert!(is_disposable("a@Mailinator.com", ""));
        assert!(is_disposable("a@x.y.yopmail.com.", ""));
        assert!(!is_disposable("a@gmail.com", ""));
        assert!(!is_disposable("a@notyopmail.com", ""));
        assert!(is_disposable("a@inbox.example.org", " @Example.org, other.net"));
    }
}
