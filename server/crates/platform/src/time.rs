//! The two date-time spellings of the API. Both are ISO 8601 in UTC with microseconds.

use chrono::{DateTime, SecondsFormat, Timelike, Utc};
use serde_json::Value;

fn precision(at: DateTime<Utc>) -> SecondsFormat {
    if at.nanosecond() / 1000 == 0 {
        SecondsFormat::Secs
    } else {
        SecondsFormat::Micros
    }
}

/// `2026-12-22T01:02:03.000004Z`
pub fn zulu(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(precision(at), true)
}

/// `2026-12-22T01:02:03.000004+00:00`
pub fn iso(at: DateTime<Utc>) -> String {
    at.to_rfc3339_opts(precision(at), false)
}

pub fn zulu_or_null(at: Option<DateTime<Utc>>) -> Value {
    at.map_or(Value::Null, |at| zulu(at).into())
}

pub fn iso_or_null(at: Option<DateTime<Utc>>) -> Value {
    at.map_or(Value::Null, |at| iso(at).into())
}
