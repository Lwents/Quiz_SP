//! Answers proposed by learners: which questions accept them, checking, describing and applying one.

use serde_json::{Map, Value, json};
use std::collections::HashSet;

use crate::python::{text, truthy};
use crate::types::QuestionType;

pub const UNVERIFIED: &str = "unverified";
const REVIEWED: &str = "learner_suggestion_reviewed";
const MAX_TEXT: usize = 300;
const UNVERIFIED_NOTE: &str = "Chưa có đáp án đã xác nhận.";
const ACCEPTED_NOTE: &str = "Đáp án do học viên đề xuất và đã được giáo viên kiểm tra.";

/// A question accepts suggestions while its answer key is unverified.
pub fn is_open(config: &Value) -> bool {
    config["answer_source"] == UNVERIFIED
}

pub fn matching_sides(config: &Value) -> (Vec<Value>, Vec<Value>) {
    let side = |stored: &str, key: &str| match &config[stored] {
        Value::Array(items) if !items.is_empty() => items.clone(),
        _ => config["pairs"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|p| p.get(key).cloned())
            .collect(),
    };
    (side("left_items", "left"), side("right_items", "right"))
}

fn options(config: &Value) -> impl Iterator<Item = &Map<String, Value>> {
    config["options"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_object)
}

fn option_ids(config: &Value) -> Vec<&str> {
    options(config)
        .filter_map(|o| o.get("id").and_then(Value::as_str))
        .collect()
}

/// A clean answer, or a message for the learner.
pub fn normalize(kind: QuestionType, config: &Value, answer: &Value) -> Result<Value, String> {
    use QuestionType as Q;
    let ids = option_ids(config);
    match kind {
        Q::MultipleChoice => {
            let values = match answer {
                Value::Array(list) => list.as_slice(),
                single => std::slice::from_ref(single),
            };
            let chosen: Vec<String> = values.iter().filter(|v| !v.is_null()).map(text).collect();
            if chosen.is_empty() {
                return Err("Hãy chọn ít nhất một phương án.".into());
            }
            let distinct: HashSet<&str> = chosen.iter().map(String::as_str).collect();
            if distinct.len() != chosen.len() || distinct.iter().any(|v| !ids.contains(v)) {
                return Err("Phương án không hợp lệ.".into());
            }
            Ok(json!(
                ids.into_iter().filter(|id| distinct.contains(id)).collect::<Vec<_>>()
            ))
        }
        Q::SingleChoice | Q::TrueFalse | Q::Dropdown => {
            let value = match answer {
                Value::Array(list) if list.len() == 1 => &list[0],
                other => other,
            };
            let value = text(value);
            if !ids.contains(&value.as_str()) {
                return Err("Hãy chọn một phương án.".into());
            }
            Ok(json!(value))
        }
        Q::FillBlank | Q::ShortAnswer => {
            let value = if truthy(answer) { text(answer) } else { String::new() };
            let value = value.trim();
            if value.is_empty() {
                return Err("Hãy nhập đáp án.".into());
            }
            if value.chars().count() > MAX_TEXT {
                return Err(format!("Đáp án dài tối đa {MAX_TEXT} ký tự."));
            }
            Ok(json!(value))
        }
        Q::Matching => {
            let (left, right) = matching_sides(config);
            let left: Vec<&str> = left.iter().filter_map(Value::as_str).collect();
            let Some(given) = answer.as_object().filter(|a| {
                a.keys().map(String::as_str).collect::<HashSet<_>>() == left.iter().copied().collect::<HashSet<_>>()
            }) else {
                return Err("Hãy ghép đủ mọi mục.".into());
            };
            if given.values().any(|v| !right.contains(v)) {
                return Err("Mục ghép không hợp lệ.".into());
            }
            Ok(Value::Object(
                left.iter().map(|k| (k.to_string(), given[*k].clone())).collect(),
            ))
        }
        _ => Err("Loại câu này chưa hỗ trợ đề xuất đáp án.".into()),
    }
}

/// The answer as a sentence for people.
pub fn describe(kind: QuestionType, config: &Value, answer: &Value) -> String {
    use QuestionType as Q;
    let label = |id: &Value| {
        options(config)
            .find(|o| o.get("id") == Some(id))
            .map_or_else(|| text(id), |o| text(&o.get("text").cloned().unwrap_or_default()))
    };
    match (kind, answer) {
        (Q::MultipleChoice, Value::Array(ids)) => ids.iter().map(label).collect::<Vec<_>>().join(" | "),
        (Q::MultipleChoice, Value::Null) => String::new(),
        (Q::SingleChoice | Q::TrueFalse | Q::Dropdown, id) => label(id),
        (Q::Matching, Value::Object(pairs)) => pairs
            .iter()
            .map(|(k, v)| format!("{k} → {}", text(v)))
            .collect::<Vec<_>>()
            .join(" ; "),
        (_, other) => text(other),
    }
}

/// Replace the "no verified answer" note; keep any other explanation.
pub fn accepted_explanation(explanation: Option<&str>) -> String {
    let current = explanation.unwrap_or_default().trim();
    if current.is_empty() || current.starts_with(UNVERIFIED_NOTE) {
        ACCEPTED_NOTE.into()
    } else {
        format!("{current}\n\n{ACCEPTED_NOTE}")
    }
}

/// The question configuration with a normalized answer written into its key.
pub fn apply(kind: QuestionType, config: &Value, answer: &Value) -> Result<Value, String> {
    use QuestionType as Q;
    let mut updated = config.as_object().cloned().unwrap_or_default();
    match kind {
        Q::MultipleChoice | Q::SingleChoice | Q::TrueFalse | Q::Dropdown => {
            updated.insert("correct".into(), answer.clone());
        }
        Q::FillBlank | Q::ShortAnswer => {
            let mut accepted: Vec<String> = config["accepted_answers"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|a| a.as_str().map(str::to_owned))
                .collect();
            let answer = text(answer);
            if !accepted.iter().any(|a| a.to_lowercase() == answer.to_lowercase()) {
                accepted.push(answer);
            }
            updated.insert("accepted_answers".into(), json!(accepted));
        }
        Q::Matching => {
            let (left, right) = matching_sides(config);
            let pairs: Vec<Value> = answer
                .as_object()
                .into_iter()
                .flatten()
                .map(|(k, v)| json!({"left": k, "right": v}))
                .collect();
            updated.insert("left_items".into(), json!(left));
            updated.insert("right_items".into(), json!(right));
            updated.insert("pairs".into(), json!(pairs));
        }
        _ => return Err("Loại câu này chưa hỗ trợ.".into()),
    }
    updated.insert("answer_source".into(), json!(REVIEWED));
    Ok(Value::Object(updated))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn choices() -> Value {
        json!({"answer_source": "unverified", "options": [{"id": "A", "text": "TCP"}, {"id": "B", "text": "UDP"}]})
    }

    #[test]
    fn choices_are_checked_and_ordered() {
        let kind = QuestionType::MultipleChoice;
        assert_eq!(normalize(kind, &choices(), &json!(["B", "A"])), Ok(json!(["A", "B"])));
        assert!(normalize(kind, &choices(), &json!(["C"])).is_err());
        assert!(normalize(kind, &choices(), &json!(["A", "A"])).is_err());
        assert_eq!(
            normalize(QuestionType::SingleChoice, &choices(), &json!(["A"])),
            Ok(json!("A"))
        );
        assert_eq!(describe(kind, &choices(), &json!(["A", "B"])), "TCP | UDP");
    }

    #[test]
    fn accepting_text_adds_it_once() {
        let config = json!({"answer_source": "unverified", "accepted_answers": ["Ping"]});
        let same = apply(QuestionType::FillBlank, &config, &json!("ping")).expect("supported");
        assert_eq!(same["accepted_answers"], json!(["Ping"]));
        assert!(!is_open(&same));
    }

    #[test]
    fn matching_needs_every_item() {
        let config = json!({"left_items": ["a", "b"], "right_items": ["1", "2"]});
        assert!(normalize(QuestionType::Matching, &config, &json!({"a": "1"})).is_err());
        let answer = normalize(QuestionType::Matching, &config, &json!({"b": "2", "a": "1"})).expect("complete");
        let updated = apply(QuestionType::Matching, &config, &answer).expect("supported");
        assert_eq!(
            updated["pairs"],
            json!([{"left": "a", "right": "1"}, {"left": "b", "right": "2"}])
        );
    }

    #[test]
    fn the_unverified_note_is_replaced() {
        assert_eq!(
            accepted_explanation(Some("Chưa có đáp án đã xác nhận. A sai.")),
            ACCEPTED_NOTE
        );
        assert_eq!(
            accepted_explanation(Some("Xem slide 3")),
            format!("Xem slide 3\n\n{ACCEPTED_NOTE}")
        );
    }
}
