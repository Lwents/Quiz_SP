//! Exam calendar rules: dates, urgency, reminder days, subject matching and reading the AI's reply.

use chrono::{DateTime, Datelike, FixedOffset, NaiveDate, TimeDelta, Utc};
use regex::Regex;
use serde_json::Value;
use std::collections::BTreeSet;
use std::sync::LazyLock;
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

use crate::python::{text, truthy};

pub const DEFAULT_REMIND_DAYS: [i64; 3] = [7, 3, 1];
const MAX_REMIND_DAYS: usize = 5;
const MAX_OFFSET: i64 = 60;
/// A reminder offset of -1 means "every day" during the last `DAILY_WINDOW` days.
pub const DAILY: i64 = -1;
const DAILY_WINDOW: i64 = 14;

#[allow(clippy::expect_used)]
fn regex(pattern: &str) -> Regex {
    Regex::new(pattern).expect("valid pattern")
}

macro_rules! pattern {
    ($name:ident, $pattern:literal) => {
        static $name: LazyLock<Regex> = LazyLock::new(|| regex($pattern));
    };
}

/// Exams happen in Vietnam, so "today" and the reminder hour use this fixed offset.
pub fn vietnam_time(now: DateTime<Utc>) -> DateTime<FixedOffset> {
    #[allow(clippy::expect_used)]
    let offset = FixedOffset::east_opt(7 * 3600).expect("valid offset");
    now.with_timezone(&offset)
}

pub fn urgency(days: i64, studied: bool) -> &'static str {
    match days {
        _ if studied => "done",
        ..0 => "past",
        0 => "today",
        1..=3 => "urgent",
        4..=7 => "soon",
        _ => "later",
    }
}

/// Unique offsets, largest first, at most five; the default when none is usable.
pub fn clean_remind_days(values: &[i64]) -> Vec<i64> {
    let mut days: Vec<i64> = values
        .iter()
        .copied()
        .filter(|d| (0..=MAX_OFFSET).contains(d) || *d == DAILY)
        .collect();
    days.sort_unstable_by(|a, b| b.cmp(a));
    days.dedup();
    days.truncate(MAX_REMIND_DAYS);
    if days.is_empty() {
        DEFAULT_REMIND_DAYS.to_vec()
    } else {
        days
    }
}

/// Offsets that were reached and not emailed yet. With `DAILY`, each of the last days is one more offset.
pub fn due_offsets(chosen: &[i64], sent: &[i64], days: i64) -> Vec<i64> {
    if days < 0 {
        return Vec::new();
    }
    let mut due: BTreeSet<i64> = chosen
        .iter()
        .copied()
        .filter(|o| *o >= 0 && days <= *o && !sent.contains(o))
        .collect();
    if chosen.contains(&DAILY) && days <= DAILY_WINDOW && !sent.contains(&days) {
        due.insert(days);
    }
    due.into_iter().rev().collect()
}

/// Questions to revise per day so the whole bank is covered before the exam.
pub fn per_day(total: i64, days: i64) -> i64 {
    if total <= 0 {
        0
    } else {
        (total + days.max(1) - 1) / days.max(1)
    }
}

/// "7h", "7:30" or "Ca 1 (13h15)" become "HH:MM".
pub fn parse_time(value: &str) -> Option<String> {
    pattern!(TIME, r"(\d{1,2})\s*[:hH]\s*(\d{2})?");
    let found = TIME.captures(value)?;
    let hour: u32 = found[1].parse().ok()?;
    let minute: u32 = found.get(2).map_or(Ok(0), |m| m.as_str().parse()).ok()?;
    (hour <= 23 && minute <= 59).then(|| format!("{hour:02}:{minute:02}"))
}

/// Accepts YYYY-MM-DD, DD/MM/YYYY, or DD/MM (the next such date from today).
pub fn parse_date(value: &str, today: NaiveDate) -> Option<NaiveDate> {
    pattern!(ISO, r"^(\d{4})-(\d{1,2})-(\d{1,2})$");
    pattern!(DMY, r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$");
    pattern!(SHORT, r"^(\d{1,2})[/.\-](\d{1,2})$");
    let value = value.trim();
    let number = |c: &regex::Captures, i: usize| c[i].parse::<u32>().ok();
    if let Some(c) = ISO.captures(value) {
        return NaiveDate::from_ymd_opt(number(&c, 1)? as i32, number(&c, 2)?, number(&c, 3)?);
    }
    if let Some(c) = DMY.captures(value) {
        let year = number(&c, 3)? as i32;
        return NaiveDate::from_ymd_opt(
            if year < 100 { year + 2000 } else { year },
            number(&c, 2)?,
            number(&c, 1)?,
        );
    }
    let c = SHORT.captures(value)?;
    let (day, month) = (number(&c, 1)?, number(&c, 2)?);
    let candidate = NaiveDate::from_ymd_opt(today.year(), month, day)?;
    if candidate >= today - TimeDelta::days(30) {
        Some(candidate)
    } else {
        NaiveDate::from_ymd_opt(today.year() + 1, month, day)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Draft {
    pub subject_name: String,
    pub exam_date: NaiveDate,
    pub start_time: Option<String>,
    pub room: Option<String>,
    pub exam_form: Option<String>,
}

fn json_block(reply: &str) -> Option<Value> {
    pattern!(FENCE, r"(?i)^```(?:json)?\s*|\s*```$");
    pattern!(BLOCK, r"(?s)(\{.*\}|\[.*\])");
    let cleaned = FENCE.replace_all(reply.trim(), "").into_owned();
    std::iter::once(cleaned.as_str())
        .chain(BLOCK.find_iter(&cleaned).map(|m| m.as_str()))
        .find_map(|candidate| serde_json::from_str(candidate).ok())
}

fn first(row: &Value, keys: [&str; 2]) -> String {
    keys.iter()
        .map(|k| &row[*k])
        .find(|v| truthy(v))
        .map(text)
        .unwrap_or_default()
}

/// Clean drafts from the model's JSON. Rows without a subject or a valid date are dropped.
pub fn parse_ai_exams(reply: &str, today: NaiveDate) -> Vec<Draft> {
    let Some(data) = json_block(reply) else {
        return Vec::new();
    };
    let rows = if data.is_object() { data["exams"].clone() } else { data };
    let short = |value: String| Some(value.trim().chars().take(100).collect::<String>()).filter(|v| !v.is_empty());
    rows.as_array()
        .into_iter()
        .flatten()
        .filter(|row| row.is_object())
        .filter_map(|row| {
            let name = first(row, ["subject", "subject_name"])
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            let subject_name: String = name.chars().take(200).collect();
            let exam_date = parse_date(&first(row, ["date", "date"]), today)?;
            (!subject_name.is_empty()).then(|| Draft {
                subject_name,
                exam_date,
                start_time: parse_time(&first(row, ["time", "start_time"])),
                room: short(first(row, ["room", "room"])),
                exam_form: short(first(row, ["form", "exam_form"])),
            })
        })
        .take(40)
        .collect()
}

fn plain(value: &str) -> String {
    let folded: String = value
        .to_lowercase()
        .replace('đ', "d")
        .nfd()
        .filter(|c| !is_combining_mark(*c))
        .collect();
    folded
        .split(|c: char| !(c.is_ascii_lowercase() || c.is_ascii_digit()))
        .filter(|w| !w.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

/// The same subject written with or without class code, brackets, accents or capitals gives the same key.
pub fn subject_key(name: &str) -> String {
    // Timetables prefix the class code, e.g. "2611_COMP366_01-Truyền thông đa phương tiện".
    pattern!(
        CLASS_CODE,
        r"^\s*\d{2,4}[_-]?[A-Za-z]{2,6}\d{2,4}[_-]\d{1,3}\s*[-–:]\s*"
    );
    pattern!(BRACKETS, r"\([^)]*\)");
    plain(&BRACKETS.replace_all(&CLASS_CODE.replace(name, ""), " "))
}

/// The platform subject that best matches an exam's name.
pub fn match_subject<'a, T>(name: &str, subjects: &'a [(T, String)]) -> Option<&'a T> {
    let target = Some(subject_key(name))
        .filter(|k| !k.is_empty())
        .unwrap_or_else(|| plain(name));
    if target.is_empty() {
        return None;
    }
    let mut best: (Option<&T>, f64) = (None, 0.0);
    for (id, subject) in subjects {
        let candidate = plain(subject);
        if candidate.is_empty() {
            continue;
        }
        if candidate == target {
            return Some(id);
        }
        let mut score = similarity(&target, &candidate);
        if target.contains(&candidate) || candidate.contains(&target) {
            score = score.max(0.9);
        }
        if score > best.1 {
            best = (Some(id), score);
        }
    }
    best.0.filter(|_| best.1 >= 0.8)
}

/// Ratcliff/Obershelp similarity of two short ASCII texts.
fn similarity(a: &str, b: &str) -> f64 {
    fn matched(a: &[u8], b: &[u8]) -> usize {
        let (mut start_a, mut start_b, mut size) = (0, 0, 0);
        let mut previous = vec![0usize; b.len() + 1];
        for (i, x) in a.iter().enumerate() {
            let mut current = vec![0usize; b.len() + 1];
            for (j, y) in b.iter().enumerate() {
                if x == y {
                    let run = previous[j] + 1;
                    current[j + 1] = run;
                    if run > size {
                        (start_a, start_b, size) = (i + 1 - run, j + 1 - run, run);
                    }
                }
            }
            previous = current;
        }
        if size == 0 {
            return 0;
        }
        size + matched(&a[..start_a], &b[..start_b]) + matched(&a[start_a + size..], &b[start_b + size..])
    }
    let total = a.len() + b.len();
    if total == 0 {
        1.0
    } else {
        2.0 * matched(a.as_bytes(), b.as_bytes()) as f64 / total as f64
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(value: &str) -> NaiveDate {
        value.parse().expect("date")
    }

    #[test]
    fn reminder_days() {
        assert_eq!(clean_remind_days(&[1, 7, 7, 99, -1]), [7, 1, -1]);
        assert_eq!(clean_remind_days(&[]), DEFAULT_REMIND_DAYS);
        assert_eq!(due_offsets(&[7, 3, 1], &[7], 2), [3]);
        assert_eq!(due_offsets(&[DAILY], &[5], 4), [4]);
        assert_eq!(due_offsets(&[DAILY], &[4], 4), [0i64; 0]);
        assert_eq!(due_offsets(&[7], &[], -1), [0i64; 0]);
        assert_eq!((per_day(10, 3), per_day(10, 0), per_day(0, 3)), (4, 10, 0));
    }

    #[test]
    fn dates_and_times() {
        let today = day("2026-12-22");
        assert_eq!(parse_date("05/01/2027", today), Some(day("2027-01-05")));
        assert_eq!(parse_date("5/1", today), Some(day("2027-01-05")));
        assert_eq!(parse_date("2026-12-30", today), Some(day("2026-12-30")));
        assert_eq!(parse_date("31/02/2027", today), None);
        assert_eq!(parse_time("Ca 1 - 7h"), Some("07:00".into()));
        assert_eq!(parse_time("13:15"), Some("13:15".into()));
        assert_eq!(parse_time("25:00"), None);
    }

    #[test]
    fn subjects_match_despite_codes_and_accents() {
        assert_eq!(
            subject_key("2611_COMP366_01-Truyền thông đa phương tiện (N1)"),
            "truyen thong da phuong tien"
        );
        let subjects = [
            (1, "Toán rời rạc".to_owned()),
            (2, "Truyền thông đa phương tiện".to_owned()),
        ];
        assert_eq!(match_subject("TRUYEN THONG DA PHUONG TIEN", &subjects), Some(&2));
        assert_eq!(match_subject("Toan roi rac 1", &subjects), Some(&1));
        assert_eq!(match_subject("Giải tích", &subjects), None);
    }

    #[test]
    fn reads_the_reply_of_the_model() {
        let reply = "```json\n{\"exams\":[{\"subject\":\"Toán  rời rạc\",\"date\":\"05/01/2027\",\"time\":\"7h30\",\"room\":null},{\"subject\":\"\",\"date\":\"x\"}]}\n```";
        let drafts = parse_ai_exams(reply, day("2026-12-22"));
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].subject_name, "Toán rời rạc");
        assert_eq!(drafts[0].start_time.as_deref(), Some("07:30"));
        assert_eq!(drafts[0].room, None);
        assert!(parse_ai_exams("không có lịch", day("2026-12-22")).is_empty());
    }
}
