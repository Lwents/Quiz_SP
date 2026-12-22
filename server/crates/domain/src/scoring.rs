//! Grading one answer against the stored answer key.

use serde_json::{Map, Value};
use std::collections::HashSet;
use unicode_normalization::UnicodeNormalization;

use crate::python::{folded, round, text, to_float, truthy};
use crate::types::QuestionType;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Score {
    pub correct: bool,
    pub score: f64,
    /// Essays, images and code are graded by a person.
    pub pending: bool,
}

impl Score {
    fn all_or_nothing(correct: bool, max: f64) -> Self {
        Self {
            correct,
            score: if correct { max } else { 0.0 },
            pending: false,
        }
    }

    /// The word stored in `attempt_answers.is_correct`.
    pub fn verdict(self) -> &'static str {
        if self.correct {
            "true"
        } else if self.score > 0.0 {
            "partial"
        } else {
            "false"
        }
    }
}

/// Nothing was answered: missing, empty text, empty list or empty map.
pub fn is_blank(answer: &Value) -> bool {
    match answer {
        Value::Null => true,
        Value::String(s) => s.is_empty(),
        Value::Array(a) => a.is_empty(),
        Value::Object(o) => o.is_empty(),
        _ => false,
    }
}

pub fn score(kind: QuestionType, config: &Value, answer: &Value, max: f64) -> Score {
    use QuestionType as Q;
    match kind {
        Q::SingleChoice | Q::Dropdown => single_choice(config, answer, max),
        Q::MultipleChoice => multiple_choice(config, answer, max),
        Q::TrueFalse => true_false(config, answer, max),
        Q::FillBlank | Q::MultipleBlank | Q::ShortAnswer => typed_text(config, answer, max),
        Q::Numeric => numeric(config, answer, max),
        Q::Matching | Q::DragDrop => matching(config, answer, max),
        Q::Ordering => ordering(config, answer, max),
        Q::Essay | Q::Image | Q::Code => Score {
            correct: false,
            score: 0.0,
            pending: true,
        },
    }
}

fn single_choice(config: &Value, answer: &Value, max: f64) -> Score {
    let correct = match &config["correct"] {
        Value::Array(list) if !list.is_empty() => folded(&list[0]),
        Value::Null => String::new(),
        other => folded(other),
    };
    let given = if answer.is_null() {
        String::new()
    } else {
        folded(answer)
    };
    Score::all_or_nothing(!given.is_empty() && given == correct, max)
}

fn folded_set(value: &Value) -> HashSet<String> {
    match value {
        Value::Array(list) => list.iter().filter(|v| !v.is_null()).map(folded).collect(),
        Value::Null => HashSet::new(),
        single => HashSet::from([folded(single)]),
    }
}

fn multiple_choice(config: &Value, answer: &Value, max: f64) -> Score {
    let correct = folded_set(&config["correct"]);
    let given = folded_set(answer);
    if correct.is_empty() {
        return Score::all_or_nothing(false, max);
    }
    if given == correct {
        return Score::all_or_nothing(true, max);
    }
    let mut earned = 0.0;
    if truthy(&config["allow_partial"]) {
        let hits = given.intersection(&correct).count() as f64;
        let extra = given.difference(&correct).count() as f64;
        earned = round(((hits - extra) / correct.len() as f64).max(0.0) * max, 2);
    }
    Score {
        correct: false,
        score: earned,
        pending: false,
    }
}

fn true_false(config: &Value, answer: &Value, max: f64) -> Score {
    let is_true = |v: &Value| matches!(folded(v).as_str(), "true" | "1" | "yes" | "đúng" | "t");
    if answer.is_null() || text(answer).trim().is_empty() {
        return Score::all_or_nothing(false, max);
    }
    Score::all_or_nothing(is_true(&config["correct"]) == is_true(answer), max)
}

/// Typed and stored text compare equal when only invisible differences exist: Vietnamese can
/// be encoded two ways, and a pasted answer or an extra space is not a different answer.
fn clean_text(value: &Value) -> String {
    if value.is_null() {
        return String::new();
    }
    text(value)
        .nfc()
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn typed_text(config: &Value, answer: &Value, max: f64) -> Score {
    let as_list = |v: &Value| match v {
        Value::String(_) => vec![v.clone()],
        Value::Array(list) => list.clone(),
        _ => Vec::new(),
    };
    let mut accepted = as_list(&config["accepted_answers"]);
    if accepted.is_empty() {
        accepted = as_list(&config["correct"]);
    }
    let given = clean_text(answer);
    if given.is_empty() {
        return Score::all_or_nothing(false, max);
    }
    let correct = if truthy(&config["case_sensitive"]) {
        accepted.iter().any(|a| clean_text(a) == given)
    } else {
        let given = caseless::default_case_fold_str(&given);
        accepted
            .iter()
            .any(|a| caseless::default_case_fold_str(&clean_text(a)) == given)
    };
    Score::all_or_nothing(correct, max)
}

fn numeric(config: &Value, answer: &Value, max: f64) -> Score {
    let setting = |key: &str| config.get(key).map_or(Some(0.0), to_float);
    let (Some(correct), Some(tolerance), Some(given)) = (setting("correct"), setting("tolerance"), to_float(answer))
    else {
        return Score::all_or_nothing(false, max);
    };
    let diff = (given - correct).abs();
    // 3.14 - 3.13 is 0.010000000000000231, so equality with the tolerance needs a margin.
    let close = (diff - tolerance).abs() <= (1e-7 * diff.abs().max(tolerance.abs())).max(1e-7);
    Score::all_or_nothing(diff <= tolerance || (close && diff.is_finite()), max)
}

fn side(pair: &Value, key: &str) -> String {
    pair.get(key).map(folded).unwrap_or_default()
}

fn matching(config: &Value, answer: &Value, max: f64) -> Score {
    let target: std::collections::HashMap<String, String> = config["pairs"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|p| (side(p, "left"), side(p, "right")))
        .collect();
    if target.is_empty() {
        return Score::all_or_nothing(false, max);
    }
    let given: std::collections::HashMap<String, String> = match answer {
        Value::Object(map) => map.iter().map(|(k, v)| (k.trim().to_lowercase(), folded(v))).collect(),
        Value::Array(list) => list
            .iter()
            .filter(|p| p.is_object())
            .map(|p| (side(p, "left"), side(p, "right")))
            .collect(),
        _ => Default::default(),
    };
    let hits = target
        .iter()
        .filter(|(left, right)| given.get(*left) == Some(right))
        .count();
    Score {
        correct: hits == target.len(),
        score: round(hits as f64 / target.len() as f64 * max, 2),
        pending: false,
    }
}

fn ordering(config: &Value, answer: &Value, max: f64) -> Score {
    let Value::Array(given) = answer else {
        return Score::all_or_nothing(false, max);
    };
    let correct = config["correct_order"]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_default();
    Score::all_or_nothing(correct.iter().map(folded).eq(given.iter().map(folded)), max)
}

/// Convenience for callers that keep the configuration as a map.
pub fn config_or_empty(config: Value) -> Value {
    if config.is_object() {
        config
    } else {
        Value::Object(Map::new())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn check(kind: QuestionType, config: Value, answer: Value) -> (bool, f64) {
        let result = score(kind, &config, &answer, 2.0);
        (result.correct, result.score)
    }

    #[test]
    fn choices_ignore_case_and_spaces() {
        let key = json!({"correct": ["A"]});
        assert_eq!(
            check(QuestionType::SingleChoice, key.clone(), json!(" a ")),
            (true, 2.0)
        );
        assert_eq!(check(QuestionType::SingleChoice, key, json!(null)), (false, 0.0));
        assert_eq!(check(QuestionType::SingleChoice, json!({}), json!("")), (false, 0.0));
    }

    #[test]
    fn multiple_choice_gives_partial_credit_only_when_allowed() {
        let key = json!({"correct": ["a", "b", "c"]});
        assert_eq!(
            check(QuestionType::MultipleChoice, key, json!(["a", "b"])),
            (false, 0.0)
        );
        let partial = json!({"correct": ["a", "b", "c"], "allow_partial": true});
        assert_eq!(
            check(QuestionType::MultipleChoice, partial.clone(), json!(["a", "b"])),
            (false, 1.33)
        );
        assert_eq!(
            check(QuestionType::MultipleChoice, partial.clone(), json!(["a", "x", "y"])),
            (false, 0.0)
        );
        assert_eq!(
            check(QuestionType::MultipleChoice, partial, json!(["c", "B", "a"])),
            (true, 2.0)
        );
    }

    #[test]
    fn typed_answers_ignore_invisible_differences() {
        let key = json!({"accepted_answers": ["Tiếng Việt"]});
        assert_eq!(
            check(QuestionType::FillBlank, key.clone(), json!("  tiếng   VIỆT ")),
            (true, 2.0)
        );
        assert_eq!(check(QuestionType::ShortAnswer, key, json!("tieng viet")), (false, 0.0));
        let strict = json!({"accepted_answers": ["ICMP"], "case_sensitive": true});
        assert_eq!(check(QuestionType::FillBlank, strict, json!("icmp")), (false, 0.0));
    }

    #[test]
    fn numbers_use_the_tolerance() {
        let key = json!({"correct": 3.13, "tolerance": 0.01});
        assert_eq!(check(QuestionType::Numeric, key.clone(), json!("3.14")), (true, 2.0));
        assert_eq!(check(QuestionType::Numeric, key.clone(), json!(3.15)), (false, 0.0));
        assert_eq!(check(QuestionType::Numeric, key, json!("ba")), (false, 0.0));
    }

    #[test]
    fn matching_and_ordering() {
        let key =
            json!({"pairs": [{"left": "a", "right": "1"}, {"left": "b", "right": "2"}, {"left": "c", "right": "3"}]});
        assert_eq!(
            check(
                QuestionType::Matching,
                key.clone(),
                json!({"A": "1", "b": "2", "c": "x"})
            ),
            (false, 1.33)
        );
        assert_eq!(
            check(
                QuestionType::DragDrop,
                key,
                json!([{"left": "a", "right": 1}, {"left": "b", "right": "2"}, {"left": "c", "right": "3"}])
            ),
            (true, 2.0)
        );
        let order = json!({"correct_order": ["x", "y"]});
        assert_eq!(
            check(QuestionType::Ordering, order.clone(), json!(["X", "y"])),
            (true, 2.0)
        );
        assert_eq!(check(QuestionType::Ordering, order, json!("x")), (false, 0.0));
    }

    #[test]
    fn essays_wait_for_a_person() {
        assert!(score(QuestionType::Essay, &json!({}), &json!("bài làm"), 1.0).pending);
    }
}
