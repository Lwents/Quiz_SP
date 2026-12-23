//! The backup file: its format, checksum and every check made before anything is restored.

use chrono::{DateTime, NaiveDate, Utc};
use quiz_domain::python::dumps;
use quiz_platform::security::{same, sha256_hex};
use quiz_platform::time::iso;
use serde_json::{Map, Value, json};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use super::catalog::{Column, Table};

const FORMAT: &str = "quiz-sp-backup";
const VERSION: i64 = 1;
pub const MAX_BYTES: usize = 50 * 1024 * 1024;
const MAX_ROWS: usize = 200_000;
/// Present in every backup ever made. Tables added later start empty when a backup lacks them.
const ORIGINAL_TABLES: [&str; 10] = [
    "users",
    "subjects",
    "topics",
    "lessons",
    "questions",
    "quizzes",
    "quiz_questions",
    "attempts",
    "attempt_answers",
    "user_lesson_progress",
];

/// The text the checksum is made of: compact JSON with sorted keys.
fn canonical(value: &Value) -> String {
    dumps(value, true, true)
}

pub fn summary(tables: &[Table], created_at: &str, checksum: &str, counts: &[(String, usize)]) -> Value {
    let names: Vec<&str> = counts.iter().map(|(name, _)| name.as_str()).collect();
    let included: HashSet<_> = names.iter().copied().collect();
    let complete = tables.len() == included.len() && tables.iter().all(|t| included.contains(t.name.as_str()));
    json!({
        "format": FORMAT, "version": VERSION, "created_at": created_at, "checksum": checksum,
        "counts": counts.iter().map(|(name, n)| (name.clone(), json!(n))).collect::<Map<_, _>>(),
        "total_rows": counts.iter().map(|(_, n)| n).sum::<usize>(),
        "included_tables": names, "database_complete": complete,
        "content_groups": {
            "accounts": ["users", "user_preferences"],
            "curriculum": ["subjects", "subject_access", "topics", "lessons"],
            "teaching": ["subject_teachers", "classrooms", "classroom_members", "classroom_assignments"],
            "assessment": ["questions", "quizzes", "quiz_questions"],
            "learning_records": ["attempts", "attempt_answers", "user_lesson_progress", "subject_unlocks", "attempt_pins", "quiz_answer_access"],
            "operations": ["audit_logs", "admin_settings", "login_sessions", "announcements", "announcement_reads", "answer_verifications"],
        },
        // Lessons keep their text in the database. Media fields are links: the link is saved, the file is not.
        "external_files_included": false,
    })
}

/// Question types are the only enum whose stored label differs from the API's word.
fn is_lower_case_enum(column: &Column) -> bool {
    column.kind == "questiontype"
}

/// One value as `to_jsonb` wrote it, in the spelling of the backup format.
pub fn encode(column: &Column, value: Value) -> Value {
    match (column.kind.as_str(), &value) {
        ("timestamptz", Value::String(text)) => match DateTime::parse_from_rfc3339(text) {
            Ok(at) => iso(at.with_timezone(&Utc)).into(),
            Err(_) => value,
        },
        ("float8", Value::Number(number)) => json!(number.as_f64()),
        (_, Value::String(text)) if is_lower_case_enum(column) => text.to_lowercase().into(),
        _ => value,
    }
}

pub fn build(created_at: DateTime<Utc>, tables: Map<String, Value>) -> String {
    let tables = Value::Object(tables);
    let checksum = sha256_hex(canonical(&tables).as_bytes());
    canonical(&json!({
        "format": FORMAT, "version": VERSION, "created_at": iso(created_at), "checksum": checksum, "tables": tables,
    }))
}

/// Checks one value and returns it the way PostgreSQL reads it back.
fn decode(table: &str, column: &Column, value: Value) -> Result<Value, String> {
    let name = &column.name;
    if value.is_null() {
        return if column.required {
            Err(format!("Missing required field {name}"))
        } else {
            Ok(value)
        };
    }
    let wrong = |what: &str| Err(format!("Invalid {what} in {table}.{name}"));
    let text = value.as_str();
    if let Some(labels) = &column.labels {
        let label = text.map(|t| {
            if is_lower_case_enum(column) {
                t.to_uppercase()
            } else {
                t.to_owned()
            }
        });
        let known = |label: &String| {
            labels.contains(label) && (!is_lower_case_enum(column) || text == Some(&label.to_lowercase()))
        };
        return label
            .filter(known)
            .map_or_else(|| wrong("enum"), |label| Ok(label.into()));
    }
    match column.kind.as_str() {
        "uuid" if text.is_none_or(|t| Uuid::parse_str(t).is_err()) => wrong("UUID"),
        "timestamptz" if text.is_none_or(|t| DateTime::parse_from_rfc3339(t).is_err()) => wrong("date"),
        "date" if text.is_none_or(|t| t.parse::<NaiveDate>().is_err()) => wrong("date"),
        "bool" if !value.is_boolean() => wrong("boolean"),
        "int4" if value.as_i64().is_none_or(|n| i32::try_from(n).is_err()) => wrong("integer"),
        "float8" if !value.is_number() => wrong("number"),
        "varchar" | "text" if text.is_none_or(|t| column.max_length.is_some_and(|max| t.chars().count() > max)) => {
            wrong("text")
        }
        "uuid" | "timestamptz" | "date" | "bool" | "int4" | "float8" | "varchar" | "text" | "jsonb" => Ok(value),
        _ => Err(format!("Unsupported column {table}.{name}")),
    }
}

/// Rows ready to insert, per table in the order of `tables`.
pub struct Backup {
    pub rows: Vec<Vec<Value>>,
    pub summary: Value,
}

pub fn parse(tables: &[Table], raw: &[u8]) -> Result<Backup, String> {
    if raw.is_empty() || raw.len() > MAX_BYTES {
        return Err("Backup file is empty or exceeds 50 MB".into());
    }
    let mut data: Map<String, Value> = match serde_json::from_slice(raw) {
        Ok(Value::Object(data)) => data,
        Ok(_) => return Err("Invalid backup format".into()),
        Err(_) => return Err("Invalid backup file".into()),
    };
    let fields: HashSet<&str> = data.keys().map(String::as_str).collect();
    if fields != HashSet::from(["format", "version", "created_at", "checksum", "tables"]) {
        return Err("Invalid backup format".into());
    }
    if data["format"] != FORMAT || data["version"] != VERSION {
        return Err("Unsupported backup version".into());
    }
    let contents = data.remove("tables").unwrap_or_default();
    let (Some(created_at), Some(checksum)) = (data["created_at"].as_str(), data["checksum"].as_str()) else {
        return Err("Invalid backup contents".into());
    };
    if DateTime::parse_from_rfc3339(created_at).is_err() {
        return Err("Invalid backup date".into());
    }
    if !same(checksum, &sha256_hex(canonical(&contents).as_bytes())) {
        return Err("Backup checksum does not match".into());
    }
    let Value::Object(contents) = contents else {
        return Err("Invalid backup contents".into());
    };
    let mut missing: Vec<&str> = tables
        .iter()
        .map(|t| t.name.as_str())
        .filter(|name| !contents.contains_key(*name))
        .collect();
    missing.sort_unstable();
    // Count only tables in the file. Restore initializes missing legacy tables separately.
    let counts: Vec<_> = tables
        .iter()
        .filter_map(|t| Some((t.name.clone(), contents.get(&t.name)?.as_array()?.len())))
        .collect();
    let rows = check_rows(tables, contents)?;
    let mut summary = summary(tables, created_at, checksum, &counts);
    summary["initialized_missing_tables"] = json!(missing);
    Ok(Backup { rows, summary })
}

fn check_rows(tables: &[Table], mut contents: Map<String, Value>) -> Result<Vec<Vec<Value>>, String> {
    let known: HashSet<&str> = tables.iter().map(|t| t.name.as_str()).collect();
    if contents.keys().any(|name| !known.contains(name.as_str()))
        || ORIGINAL_TABLES.iter().any(|name| !contents.contains_key(*name))
    {
        return Err("Backup tables do not match this application version".into());
    }
    let mut total = 0;
    let mut parsed: Vec<Vec<Value>> = Vec::with_capacity(tables.len());
    for table in tables {
        let name = &table.name;
        let rows = match contents.remove(name) {
            None => Vec::new(),
            Some(Value::Array(rows)) => rows,
            Some(_) => return Err(format!("Invalid rows in {name}")),
        };
        total += rows.len();
        if total > MAX_ROWS {
            return Err("Backup contains too many rows".into());
        }
        let mut checked = Vec::with_capacity(rows.len());
        for row in rows {
            let Value::Object(mut row) = row else {
                return Err(format!("Invalid columns in {name}"));
            };
            if row.len() != table.columns.len() || table.columns.iter().any(|c| !row.contains_key(&c.name)) {
                return Err(format!("Invalid columns in {name}"));
            }
            for column in &table.columns {
                if let Some(value) = row.get_mut(&column.name) {
                    *value = decode(name, column, value.take())?;
                }
            }
            checked.push(Value::Object(row));
        }
        for keys in &table.uniques {
            let mut seen = HashSet::new();
            for row in &checked {
                let key: Vec<&Value> = keys.iter().map(|k| &row[k]).collect();
                if !key.iter().any(|v| v.is_null()) && !seen.insert(key) {
                    return Err(format!("Duplicate value in {name}: {}", keys.join(", ")));
                }
            }
        }
        parsed.push(checked);
    }
    let ids: HashMap<&str, HashSet<&Value>> = tables
        .iter()
        .zip(&parsed)
        .filter_map(|(t, rows)| Some((t.name.as_str(), (t.primary.first()?, rows))))
        .map(|(name, (key, rows))| (name, rows.iter().map(|row| &row[key]).collect()))
        .collect();
    for (table, rows) in tables.iter().zip(&parsed) {
        for (column, parent) in &table.references {
            let parents = ids
                .get(parent.as_str())
                .ok_or_else(|| format!("Unsupported reference in {}", table.name))?;
            if rows
                .iter()
                .map(|row| &row[column])
                .any(|value| !value.is_null() && !parents.contains(value))
            {
                return Err(format!("Broken reference in {}.{column}", table.name));
            }
        }
    }
    let users = tables
        .iter()
        .position(|t| t.name == "users")
        .map_or(&[][..], |index| parsed[index].as_slice());
    if !users
        .iter()
        .any(|user| user["role"] == "ADMIN" && user["is_active"] == true)
    {
        return Err("Backup must contain an active administrator".into());
    }
    Ok(parsed)
}

#[cfg(test)]
mod tests {
    use super::super::catalog::tests::{column, table};
    use super::*;

    const ADMIN: &str = "11111111-1111-4111-8111-111111111111";

    fn tables() -> Vec<Table> {
        let mut role = column("role", "userrole", true);
        role.labels = Some(vec!["STUDENT".into(), "ADMIN".into()]);
        let mut kind = column("type", "questiontype", true);
        kind.labels = Some(vec!["FILL_BLANK".into()]);
        let mut all = vec![
            table(
                "users",
                vec![column("id", "uuid", true), role, column("is_active", "bool", true)],
                &[],
            ),
            table(
                "questions",
                vec![column("id", "uuid", true), kind, column("points", "float8", true)],
                &[],
            ),
            table(
                "exam_events",
                vec![
                    column("id", "uuid", true),
                    column("user_id", "uuid", true),
                    column("exam_date", "date", true),
                ],
                &[("user_id", "users")],
            ),
        ];
        all.extend(
            ORIGINAL_TABLES
                .iter()
                .filter(|n| !["users", "questions"].contains(n))
                .map(|n| table(n, vec![column("id", "uuid", true)], &[])),
        );
        all
    }

    fn contents() -> Map<String, Value> {
        let mut out: Map<String, Value> = ORIGINAL_TABLES.iter().map(|n| (n.to_string(), json!([]))).collect();
        out.insert(
            "users".into(),
            json!([{"id": ADMIN, "role": "ADMIN", "is_active": true}]),
        );
        out
    }

    fn check(contents: Map<String, Value>) -> Result<Backup, String> {
        parse(
            &tables(),
            build("2026-12-22T01:02:03.5Z".parse().expect("date"), contents).as_bytes(),
        )
    }

    #[test]
    fn round_trip_with_dates_and_question_types() {
        let mut data = contents();
        data.insert(
            "questions".into(),
            json!([{"id": ADMIN, "type": "fill_blank", "points": 1.0}]),
        );
        data.insert(
            "exam_events".into(),
            json!([{"id": ADMIN, "user_id": ADMIN, "exam_date": "2026-12-30"}]),
        );
        let backup = check(data).expect("valid");
        assert_eq!(backup.rows[1][0]["type"], "FILL_BLANK");
        assert_eq!(backup.rows[2][0]["exam_date"], "2026-12-30");
        assert_eq!(backup.summary["total_rows"], 3);
        assert_eq!(backup.summary["database_complete"], true);
        assert_eq!(backup.summary["created_at"], "2026-12-22T01:02:03.500000+00:00");
    }

    #[test]
    fn fractional_points_keep_their_checksum() {
        let mut data = contents();
        let points = 10.0 / 11.0;
        data.insert(
            "questions".into(),
            json!([{"id": ADMIN, "type": "fill_blank", "points": points}]),
        );
        let backup = check(data).expect("exported points must pass preview");
        assert_eq!(backup.rows[1][0]["points"].as_f64(), Some(points));
    }

    #[test]
    fn old_backups_start_new_tables_empty() {
        let backup = check(contents()).expect("valid");
        assert_eq!(backup.summary["initialized_missing_tables"], json!(["exam_events"]));
        assert!(backup.rows[2].is_empty());
        assert_eq!(backup.summary["database_complete"], false);
        assert!(backup.summary["counts"].get("exam_events").is_none());
        assert_eq!(
            backup.summary["included_tables"].as_array().expect("names").len(),
            ORIGINAL_TABLES.len()
        );
    }

    #[test]
    fn unsafe_backups_are_refused() {
        let with = |name: &str, rows: Value| {
            let mut data = contents();
            data.insert(name.into(), rows);
            check(data).err().unwrap_or_default()
        };
        let user = |role: &str| json!({"id": ADMIN, "role": role, "is_active": true});
        assert_eq!(
            with("users", json!([user("STUDENT")])),
            "Backup must contain an active administrator"
        );
        assert_eq!(with("users", json!([user("ROOT")])), "Invalid enum in users.role");
        assert_eq!(
            with("users", json!([user("ADMIN"), user("ADMIN")])),
            "Duplicate value in users: id"
        );
        assert_eq!(
            with("other", json!([])),
            "Backup tables do not match this application version"
        );
        assert_eq!(
            with("questions", json!([{"id": ADMIN}])),
            "Invalid columns in questions"
        );
        let orphan =
            json!([{"id": ADMIN, "user_id": "22222222-2222-4222-8222-222222222222", "exam_date": "2026-12-30"}]);
        assert_eq!(with("exam_events", orphan), "Broken reference in exam_events.user_id");
        let changed = build(Utc::now(), contents()).replace("true", "false");
        assert_eq!(
            parse(&tables(), changed.as_bytes()).err().unwrap_or_default(),
            "Backup checksum does not match"
        );
    }
}
