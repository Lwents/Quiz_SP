//! Sliding-window limits kept in this process; the deployment runs a single server.

use axum::http::header::RETRY_AFTER;
use std::collections::{HashMap, VecDeque};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use crate::error::{ApiError, ApiResult};

const MAX_KEYS: usize = 10_000;

#[derive(Default)]
pub struct Limiter {
    windows: Mutex<HashMap<String, VecDeque<Instant>>>,
}

impl Limiter {
    /// Counts one hit for `key`; refuses when `limit` hits already happened within `seconds`.
    pub fn check(&self, key: String, limit: usize, seconds: u64) -> ApiResult<()> {
        let now = Instant::now();
        let window = Duration::from_secs(seconds);
        let mut windows = self.windows.lock().unwrap_or_else(PoisonError::into_inner);
        if windows.len() >= MAX_KEYS && !windows.contains_key(&key) {
            // Drop the key that has been quiet the longest, so memory stays bounded.
            if let Some(oldest) = windows
                .iter()
                .min_by_key(|(_, hits)| hits.back().copied())
                .map(|(k, _)| k.clone())
            {
                windows.remove(&oldest);
            }
        }
        let hits = windows.entry(key).or_default();
        while hits.front().is_some_and(|hit| now.duration_since(*hit) >= window) {
            hits.pop_front();
        }
        if hits.len() >= limit {
            let waited = hits.front().map_or(Duration::ZERO, |hit| now.duration_since(*hit));
            let retry = window.saturating_sub(waited).as_secs() + 1;
            return Err(ApiError::new(429, "Quá nhiều yêu cầu. Hãy thử lại sau.").header(RETRY_AFTER, retry));
        }
        hits.push_back(now);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::Limiter;

    #[test]
    fn refuses_after_the_limit_and_keeps_keys_apart() {
        let limiter = Limiter::default();
        assert!(limiter.check("a".into(), 2, 60).is_ok());
        assert!(limiter.check("a".into(), 2, 60).is_ok());
        assert_eq!(
            limiter.check("a".into(), 2, 60).err().map(|e| e.status.as_u16()),
            Some(429)
        );
        assert!(limiter.check("b".into(), 2, 60).is_ok());
    }
}
