//! Reads JSON bodies and query strings, collecting every problem before answering.
//!
//! The rules follow the first version of the API: numbers may arrive as text, unknown
//! fields are ignored unless a payload refuses them, and a rejected request answers 422
//! with one entry per problem.

use axum::extract::{FromRequest, FromRequestParts, Path, Request};
use axum::http::request::Parts;
use chrono::{DateTime, NaiveDate, NaiveDateTime, Utc};
use quiz_domain::types::{AttemptStatus, Difficulty, QuestionType, QuizStatus, Role, SuggestionStatus};
use serde_json::{Map, Value, json};
use uuid::Uuid;

use crate::error::ApiError;

pub struct Issue {
    kind: &'static str,
    message: String,
    context: Option<Value>,
}

impl Issue {
    fn new(kind: &'static str, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
            context: None,
        }
    }

    fn with(mut self, context: Value) -> Self {
        self.context = Some(context);
        self
    }

    /// A rule of ours, explained to the user in Vietnamese.
    pub fn rule(message: impl Into<String>) -> Self {
        Self::new("value_error", format!("Value error, {}", message.into()))
    }
}

/// A value that can be read from JSON. `Default` only fills the gap while problems are collected.
pub trait FromInput: Default {
    fn from_input(value: &Value) -> Result<Self, Issue>;
}

/// A whole request body or query string.
pub trait Payload: Sized {
    /// Names of the accepted fields when unknown ones are an error.
    const ONLY: Option<&'static [&'static str]> = None;

    fn read(fields: &mut Reader<'_>) -> Self;
}

pub struct Reader<'a> {
    map: &'a Map<String, Value>,
    path: Vec<Value>,
    issues: Vec<Value>,
}

impl<'a> Reader<'a> {
    fn new(map: &'a Map<String, Value>, path: Vec<Value>) -> Self {
        Self {
            map,
            path,
            issues: Vec::new(),
        }
    }

    fn report(&mut self, name: &str, issue: Issue) {
        let mut location = self.path.clone();
        location.push(json!(name));
        let input = self
            .map
            .get(name)
            .cloned()
            .unwrap_or_else(|| Value::Object(self.map.clone()));
        let mut entry = json!({"type": issue.kind, "loc": location, "msg": issue.message, "input": input});
        if let Some(context) = issue.context {
            entry["ctx"] = context;
        }
        self.issues.push(entry);
    }

    /// Reports a broken rule for `name`.
    pub fn reject(&mut self, name: &str, message: impl Into<String>) {
        self.report(name, Issue::rule(message));
    }

    pub fn has(&self, name: &str) -> bool {
        self.map.contains_key(name)
    }

    fn convert<T: FromInput>(&mut self, name: &str, value: &Value) -> Option<T> {
        match T::from_input(value) {
            Ok(value) => Some(value),
            Err(issue) => {
                self.report(name, issue);
                None
            }
        }
    }

    pub fn required<T: FromInput>(&mut self, name: &str) -> T {
        match self.map.get(name) {
            Some(value) => self.convert(name, value).unwrap_or_default(),
            None => {
                self.report(name, Issue::new("missing", "Field required"));
                T::default()
            }
        }
    }

    /// Missing or `null` gives `None`.
    pub fn optional<T: FromInput>(&mut self, name: &str) -> Option<T> {
        match self.map.get(name) {
            None | Some(Value::Null) => None,
            Some(value) => self.convert(name, value),
        }
    }

    /// Missing gives the default; `null` is an error.
    pub fn or<T: FromInput>(&mut self, name: &str, default: T) -> T {
        match self.map.get(name) {
            None => default,
            Some(value) => self.convert(name, value).unwrap_or_default(),
        }
    }

    /// Tells "not sent" (`None`) apart from an explicit `null` (`Some(None)`).
    pub fn patch<T: FromInput>(&mut self, name: &str) -> Option<Option<T>> {
        self.map.contains_key(name).then(|| self.optional(name))
    }

    fn bounded(&mut self, name: &str, value: String, min: usize, max: usize) -> String {
        let length = value.chars().count();
        let plural = |n: usize| if n == 1 { "" } else { "s" };
        if length < min {
            let message = format!("String should have at least {min} character{}", plural(min));
            self.report(
                name,
                Issue::new("string_too_short", message).with(json!({"min_length": min})),
            );
        } else if length > max {
            let message = format!("String should have at most {max} character{}", plural(max));
            self.report(
                name,
                Issue::new("string_too_long", message).with(json!({"max_length": max})),
            );
        }
        value
    }

    pub fn text(&mut self, name: &str, min: usize, max: usize) -> String {
        let present = matches!(self.map.get(name), Some(Value::String(_)));
        let value = self.required(name);
        if present {
            self.bounded(name, value, min, max)
        } else {
            value
        }
    }

    pub fn optional_text(&mut self, name: &str, min: usize, max: usize) -> Option<String> {
        self.optional(name).map(|value| self.bounded(name, value, min, max))
    }

    fn within(&mut self, name: &str, value: i64, min: i64, max: i64) -> i64 {
        if value < min {
            let message = format!("Input should be greater than or equal to {min}");
            self.report(name, Issue::new("greater_than_equal", message).with(json!({"ge": min})));
        } else if value > max {
            let message = format!("Input should be less than or equal to {max}");
            self.report(name, Issue::new("less_than_equal", message).with(json!({"le": max})));
        }
        value
    }

    /// An integer with a default, inside `min..=max`.
    pub fn int(&mut self, name: &str, default: i64, min: i64, max: i64) -> i64 {
        let before = self.issues.len();
        let value = self.or(name, default);
        if self.issues.len() == before {
            self.within(name, value, min, max)
        } else {
            value
        }
    }

    pub fn optional_int(&mut self, name: &str, min: i64, max: i64) -> Option<i64> {
        self.optional(name).map(|value| self.within(name, value, min, max))
    }

    /// A JSON integer; text and fractions are refused.
    pub fn strict_int(&mut self, name: &str, min: i64, max: i64) -> i64 {
        match self.map.get(name) {
            Some(Value::Number(n)) if n.is_i64() => self.within(name, n.as_i64().unwrap_or_default(), min, max),
            None => self.required(name),
            Some(_) => {
                self.report(name, Issue::new("int_type", "Input should be a valid integer"));
                0
            }
        }
    }

    /// One of the listed words.
    pub fn choice(&mut self, name: &str, default: Option<&str>, allowed: &[&str]) -> String {
        match (self.map.get(name), default) {
            (None, Some(default)) => default.to_owned(),
            (None, None) => self.required(name),
            (Some(Value::String(value)), _) if allowed.contains(&value.as_str()) => value.clone(),
            _ => {
                self.report(name, one_of("literal_error", allowed));
                String::new()
            }
        }
    }

    /// A list with a size limit.
    pub fn list<T: FromInput>(&mut self, name: &str, min: usize, max: usize) -> Vec<T> {
        // Count what was sent: items that could not be read are reported on their own.
        let length = self.map.get(name).and_then(Value::as_array).map(Vec::len);
        let items = self.required(name);
        self.sized(name, length.is_some(), length.unwrap_or(0), min, max);
        items
    }

    fn sized(&mut self, name: &str, present: bool, length: usize, min: usize, max: usize) {
        if present && length > max {
            let message = format!("List should have at most {max} items after validation, not {length}");
            self.report(
                name,
                Issue::new("too_long", message).with(json!({"max_length": max, "actual_length": length})),
            );
        } else if present && length < min {
            let message = format!("List should have at least {min} item after validation, not {length}");
            self.report(
                name,
                Issue::new("too_short", message).with(json!({"min_length": min, "actual_length": length})),
            );
        }
    }

    /// A list of nested objects.
    pub fn objects<T: Payload>(&mut self, name: &str, min: usize, max: usize) -> Vec<T> {
        let Some(value) = self.map.get(name) else {
            self.report(name, Issue::new("missing", "Field required"));
            return Vec::new();
        };
        let Some(items) = value.as_array() else {
            self.report(name, Issue::new("list_type", "Input should be a valid list"));
            return Vec::new();
        };
        self.sized(name, true, items.len(), min, max);
        let mut out = Vec::with_capacity(items.len());
        for (index, item) in items.iter().enumerate() {
            let mut path = self.path.clone();
            path.extend([json!(name), json!(index)]);
            match read::<T>(item, path) {
                Ok(item) => out.push(item),
                Err(issues) => self.issues.extend(issues),
            }
        }
        out
    }

    /// A nested object, or `None` when it is missing or `null`.
    pub fn optional_object<T: Payload>(&mut self, name: &str) -> Option<T> {
        let value = self.map.get(name).filter(|v| !v.is_null())?;
        let mut path = self.path.clone();
        path.push(json!(name));
        match read::<T>(value, path) {
            Ok(item) => Some(item),
            Err(issues) => {
                self.issues.extend(issues);
                None
            }
        }
    }
}

fn read<T: Payload>(value: &Value, path: Vec<Value>) -> Result<T, Vec<Value>> {
    let Some(map) = value.as_object() else {
        return Err(vec![
            json!({"type": "model_attributes_type", "loc": path, "input": value,
            "msg": "Input should be a valid dictionary or object to extract fields from"}),
        ]);
    };
    let mut reader = Reader::new(map, path);
    let payload = T::read(&mut reader);
    if let Some(known) = T::ONLY {
        for name in map.keys().filter(|name| !known.contains(&name.as_str())) {
            reader.report(name, Issue::new("extra_forbidden", "Extra inputs are not permitted"));
        }
    }
    if reader.issues.is_empty() {
        Ok(payload)
    } else {
        Err(reader.issues)
    }
}

fn refused(issues: Vec<Value>) -> ApiError {
    ApiError::with_detail(422, Value::Array(issues))
}

/// Parses a payload outside an extractor, for handlers that answer invalid input in their own words.
pub fn parse<T: Payload>(body: &[u8]) -> Result<T, ApiError> {
    if body.is_empty() {
        return Err(refused(vec![
            json!({"type": "missing", "loc": ["body"], "msg": "Field required", "input": null}),
        ]));
    }
    let value: Value = serde_json::from_slice(body).map_err(|e| {
        refused(vec![
            json!({"type": "json_invalid", "loc": ["body", e.column()], "msg": "JSON decode error",
            "input": {}, "ctx": {"error": e.to_string()}}),
        ])
    })?;
    read(&value, vec![json!("body")]).map_err(refused)
}

/// The JSON body of a request. Must be the last argument of a handler, after the signed-in user.
pub struct Body<T>(pub T);

impl<S: Send + Sync, T: Payload> FromRequest<S> for Body<T> {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, ApiError> {
        let bytes = axum::body::Bytes::from_request(request, state)
            .await
            .map_err(|_| ApiError::new(400, "There was an error parsing the body"))?;
        parse(&bytes).map(Self)
    }
}

/// The query string of a request.
pub struct Query<T>(pub T);

impl<S: Send + Sync, T: Payload> FromRequestParts<S> for Query<T> {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, ApiError> {
        let query = parts.uri.query().unwrap_or_default();
        let map =
            url::form_urlencoded::parse(query.as_bytes()).map(|(k, v)| (k.into_owned(), Value::String(v.into_owned())));
        read(&Value::Object(map.collect()), vec![json!("query")])
            .map(Self)
            .map_err(refused)
    }
}

/// The ids in a path, e.g. `/quizzes/{id}/questions/{sub}`.
pub struct Ids<const N: usize>(pub [Uuid; N]);

impl<S: Send + Sync, const N: usize> FromRequestParts<S> for Ids<N> {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, ApiError> {
        let Path(raw) = Path::<Vec<(String, String)>>::from_request_parts(parts, state)
            .await
            .map_err(ApiError::internal)?;
        let mut ids = [Uuid::nil(); N];
        let mut issues = Vec::new();
        for (slot, (name, text)) in ids.iter_mut().zip(&raw) {
            match Uuid::from_input(&json!(text)) {
                Ok(id) => *slot = id,
                Err(issue) => {
                    issues
                        .push(json!({"type": issue.kind, "loc": ["path", name], "msg": issue.message, "input": text}));
                }
            }
        }
        if issues.is_empty() {
            Ok(Self(ids))
        } else {
            Err(refused(issues))
        }
    }
}

// ---- Values ----------------------------------------------------------------

fn one_of(kind: &'static str, allowed: &[&str]) -> Issue {
    let quoted: Vec<String> = allowed.iter().map(|v| format!("'{v}'")).collect();
    let expected = match quoted.split_last() {
        Some((last, rest)) if !rest.is_empty() => format!("{} or {last}", rest.join(", ")),
        _ => quoted.join(""),
    };
    Issue::new(kind, format!("Input should be {expected}")).with(json!({"expected": expected}))
}

impl FromInput for String {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        value
            .as_str()
            .map(str::to_owned)
            .ok_or_else(|| Issue::new("string_type", "Input should be a valid string"))
    }
}

impl FromInput for Value {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        Ok(value.clone())
    }
}

impl FromInput for Map<String, Value> {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        value
            .as_object()
            .cloned()
            .ok_or_else(|| Issue::new("dict_type", "Input should be a valid dictionary"))
    }
}

impl FromInput for bool {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        let word = match value {
            Value::Bool(b) => return Ok(*b),
            Value::Number(n) if n.as_f64() == Some(1.0) => return Ok(true),
            Value::Number(n) if n.as_f64() == Some(0.0) => return Ok(false),
            Value::String(s) => s.to_lowercase(),
            _ => return Err(Issue::new("bool_type", "Input should be a valid boolean")),
        };
        match word.as_str() {
            "true" | "1" | "yes" | "on" | "t" | "y" => Ok(true),
            "false" | "0" | "no" | "off" | "f" | "n" => Ok(false),
            _ => Err(Issue::new(
                "bool_parsing",
                "Input should be a valid boolean, unable to interpret input",
            )),
        }
    }
}

impl FromInput for i64 {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        // Every integer column is 32 bits wide.
        let fits = |n: i64| {
            i32::try_from(n)
                .map(i64::from)
                .map_err(|_| Issue::new("int_parsing_size", "Input integer is out of range"))
        };
        match value {
            Value::Bool(b) => Ok(i64::from(*b)),
            Value::Number(n) => match (n.as_i64(), n.as_f64()) {
                (Some(n), _) => fits(n),
                (None, Some(f)) if f.fract() == 0.0 && f.abs() < 9e15 => fits(f as i64),
                _ => Err(Issue::new(
                    "int_from_float",
                    "Input should be a valid integer, got a number with a fractional part",
                )),
            },
            Value::String(s) => s.trim().parse().ok().map_or_else(
                || {
                    Err(Issue::new(
                        "int_parsing",
                        "Input should be a valid integer, unable to parse string as an integer",
                    ))
                },
                fits,
            ),
            _ => Err(Issue::new("int_type", "Input should be a valid integer")),
        }
    }
}

impl FromInput for f64 {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        match value {
            Value::Number(_) | Value::Bool(_) | Value::String(_) => quiz_domain::python::to_float(value)
                .filter(|f| f.is_finite())
                .ok_or_else(|| {
                    Issue::new(
                        "float_parsing",
                        "Input should be a valid number, unable to parse string as a number",
                    )
                }),
            _ => Err(Issue::new("float_type", "Input should be a valid number")),
        }
    }
}

impl FromInput for Uuid {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        let Some(text) = value.as_str() else {
            return Err(Issue::new(
                "uuid_type",
                "UUID input should be a string, bytes or UUID object",
            ));
        };
        Uuid::parse_str(text).map_err(|e| Issue::new("uuid_parsing", format!("Input should be a valid UUID, {e}")))
    }
}

impl FromInput for NaiveDate {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        value
            .as_str()
            .and_then(|s| s.parse().ok())
            .ok_or_else(|| Issue::new("date_from_datetime_parsing", "Input should be a valid date or datetime"))
    }
}

/// A moment with its time zone; a time without one is refused by the payload's own rule.
#[derive(Default, Clone, Copy, PartialEq)]
pub enum Moment {
    #[default]
    Unzoned,
    At(DateTime<Utc>),
}

impl FromInput for Moment {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        let text = value.as_str().unwrap_or_default().trim().replacen(' ', "T", 1);
        // chrono wants seconds; browsers may leave them out.
        let with_seconds = match text.get(10..16) {
            Some(clock) if clock.starts_with('T') && !text[16..].starts_with(':') => {
                format!("{}:00{}", &text[..16], &text[16..])
            }
            _ => text.clone(),
        };
        if let Ok(at) = DateTime::parse_from_rfc3339(&with_seconds) {
            return Ok(Self::At(at.with_timezone(&Utc)));
        }
        if with_seconds.parse::<NaiveDateTime>().is_ok() || text.parse::<NaiveDate>().is_ok() {
            return Ok(Self::Unzoned);
        }
        Err(Issue::new(
            "datetime_from_date_parsing",
            "Input should be a valid datetime or date",
        ))
    }
}

impl<T: FromInput> FromInput for Vec<T> {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        let items = value
            .as_array()
            .ok_or_else(|| Issue::new("list_type", "Input should be a valid list"))?;
        items.iter().map(T::from_input).collect()
    }
}

macro_rules! enum_input {
    ($($name:ident),+) => {$(
        impl FromInput for $name {
            fn from_input(value: &Value) -> Result<Self, Issue> {
                value.as_str().and_then(Self::parse).ok_or_else(|| one_of("enum", Self::API_VALUES))
            }
        }
    )+};
}
enum_input!(
    Role,
    QuizStatus,
    Difficulty,
    QuestionType,
    AttemptStatus,
    SuggestionStatus
);

/// An email address with its domain in lower case.
#[derive(Default, Clone, Debug, PartialEq)]
pub struct Email(pub String);

impl FromInput for Email {
    fn from_input(value: &Value) -> Result<Self, Issue> {
        let text = String::from_input(value)?;
        normalize_email(&text)
            .map(Self)
            .ok_or_else(|| Issue::new("value_error", "value is not a valid email address"))
    }
}

/// Checks the form of an address; `None` when no mail server could accept it.
pub fn normalize_email(text: &str) -> Option<String> {
    // Names that never exist on the public Internet (RFC 2606, RFC 6761).
    const RESERVED: [&str; 8] = [
        "arpa",
        "invalid",
        "local",
        "localhost",
        "onion",
        "test",
        "example",
        "alt",
    ];
    let (local, domain) = text.trim().rsplit_once('@')?;
    let domain = domain.trim_end_matches('.').to_lowercase();
    let local_ok = !local.is_empty()
        && local.len() <= 64
        && local.split('.').all(|atom| {
            !atom.is_empty()
                && atom
                    .chars()
                    .all(|c| c.is_alphanumeric() || "!#$%&'*+-/=?^_`{|}~".contains(c))
        });
    let labels: Vec<&str> = domain.split('.').collect();
    let domain_ok = labels.len() >= 2
        && domain.len() <= 253
        && labels.iter().all(|label| {
            !label.is_empty()
                && label.chars().count() <= 63
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label.chars().all(|c| c.is_alphanumeric() || c == '-')
        })
        && labels
            .last()
            .is_some_and(|tld| !tld.chars().all(|c| c.is_ascii_digit()) && !RESERVED.contains(tld));
    (local_ok && domain_ok && text.len() <= 254).then(|| format!("{local}@{domain}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Sample {
        name: String,
        minutes: i64,
        note: Option<Option<String>>,
        due: Option<Moment>,
    }

    impl Payload for Sample {
        fn read(f: &mut Reader<'_>) -> Self {
            Self {
                name: f.text("name", 2, 5),
                minutes: f.int("minutes", 30, 0, 60),
                note: f.patch("note"),
                due: f.optional("due"),
            }
        }
    }

    fn issues(body: &str) -> Vec<(String, String)> {
        let detail = parse::<Sample>(body.as_bytes()).err().expect("refused").detail;
        let entries = detail.as_array().cloned().unwrap_or_default();
        entries
            .iter()
            .map(|e| (e["type"].as_str().unwrap_or_default().into(), e["loc"].to_string()))
            .collect()
    }

    #[test]
    fn accepts_lenient_numbers_and_tells_null_from_missing() {
        let sample: Sample =
            parse(br#"{"name": "abc", "minutes": "45", "note": null, "due": "2026-12-22T10:00+07:00"}"#)
                .expect("valid");
        assert_eq!(
            (sample.name.as_str(), sample.minutes, sample.note),
            ("abc", 45, Some(None))
        );
        assert!(sample.due == Some(Moment::At("2026-12-22T03:00:00Z".parse().expect("date"))));
        let sample: Sample = parse(br#"{"name": "abc", "due": "2026-12-22T10:00:00"}"#).expect("valid");
        assert_eq!((sample.minutes, sample.note), (30, None));
        assert!(sample.due == Some(Moment::Unzoned));
    }

    #[test]
    fn reports_every_problem_at_once() {
        let found = issues(r#"{"name": "abcdef", "minutes": 1.5}"#);
        assert_eq!(
            found,
            [
                ("string_too_long".into(), r#"["body","name"]"#.into()),
                ("int_from_float".into(), r#"["body","minutes"]"#.into()),
            ]
        );
        assert_eq!(issues("{}")[0].0, "missing");
        assert_eq!(issues("[]")[0].0, "model_attributes_type");
        assert_eq!(issues("{")[0].0, "json_invalid");
    }

    #[test]
    fn email_addresses() {
        assert_eq!(
            normalize_email("An.Nguyen+1@Gmail.COM").as_deref(),
            Some("An.Nguyen+1@gmail.com")
        );
        for bad in [
            "a",
            "a@b",
            "a..b@gmail.com",
            "a b@gmail.com",
            "a@localhost",
            "a@x.test",
            "@gmail.com",
            "a@-x.com",
        ] {
            assert_eq!(normalize_email(bad), None, "{bad}");
        }
    }
}
