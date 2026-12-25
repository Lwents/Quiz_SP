//! Facts given to the AI tutor, taken from the same answer key as grading.

use serde_json::Value;
use std::collections::{HashMap, HashSet};

use crate::python::{folded, text};
use crate::scoring::{is_blank, score};
use crate::types::QuestionType;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum State {
    Correct,
    Partial,
    Incorrect,
    Unanswered,
    Pending,
}

impl State {
    pub fn label(self) -> &'static str {
        match self {
            Self::Correct => "ĐÚNG",
            Self::Partial => "ĐÚNG MỘT PHẦN",
            Self::Incorrect => "CHƯA ĐÚNG",
            Self::Unanswered => "BỎ TRỐNG",
            Self::Pending => "CHƯA ĐƯỢC CHẤM",
        }
    }

    /// The value `attempt_answers.is_correct` must hold for this state.
    pub fn stored(self) -> &'static str {
        match self {
            Self::Correct => "true",
            Self::Partial => "partial",
            _ => "false",
        }
    }
}

pub struct Explanation {
    pub state: State,
    pub score: f64,
    pub user_answer: String,
    pub correct_answer: String,
    pub details: String,
    pub options: String,
}

fn list_of(value: &Value) -> Vec<Value> {
    match value {
        Value::Array(items) => items.clone(),
        single => vec![single.clone()],
    }
}

pub fn explain(kind: QuestionType, config: &Value, answer: &Value, max: f64) -> Explanation {
    use QuestionType as Q;
    let result = score(kind, config, answer, max);
    let state = match result {
        r if r.pending => State::Pending,
        r if r.correct => State::Correct,
        _ if is_blank(answer) => State::Unanswered,
        r if r.score > 0.0 => State::Partial,
        _ => State::Incorrect,
    };
    let options: Vec<&Value> = config["options"].as_array().into_iter().flatten().collect();
    let labels: HashMap<String, String> = options
        .iter()
        .map(|o| (folded(&o["id"]), plain(o.get("text"))))
        .collect();
    let selected = |value: &Value| match labels.get(&folded(value)) {
        Some(label) => format!("{}: {label}", text(value)),
        None => text(value),
    };
    let readable = |value: &Value| match value {
        v if is_blank(v) => "(Bỏ trống - chưa làm)".to_owned(),
        Value::Array(items) => items.iter().map(&selected).collect::<Vec<_>>().join("\n"),
        Value::Object(map) => map
            .iter()
            .map(|(k, v)| format!("{k} → {}", text(v)))
            .collect::<Vec<_>>()
            .join("\n"),
        v => selected(v),
    };

    let mut details = Vec::new();
    let mut shown_answer = answer.clone();
    let correct = match kind {
        Q::Matching | Q::DragDrop => {
            let pairs: Vec<&Value> = config["pairs"].as_array().into_iter().flatten().collect();
            if let Value::Array(items) = answer {
                let given = items.iter().filter(|p| p.is_object());
                shown_answer = Value::Object(
                    given
                        .map(|p| (plain(p.get("left")), p.get("right").cloned().unwrap_or_default()))
                        .collect(),
                );
            }
            let given: HashMap<String, String> = shown_answer
                .as_object()
                .into_iter()
                .flatten()
                .map(|(k, v)| (k.trim().to_lowercase(), folded(v)))
                .collect();
            for pair in &pairs {
                let status = match given.get(&folded(&pair["left"])) {
                    None => "Chưa ghép",
                    Some(right) if right.is_empty() => "Chưa ghép",
                    Some(right) if *right == folded(&pair["right"]) => "Đúng",
                    Some(_) => "Sai",
                };
                details.push(format!(
                    "{}: {status}; chuẩn là {}",
                    text(&pair["left"]),
                    text(&pair["right"])
                ));
            }
            Value::Object(pairs.iter().map(|p| (text(&p["left"]), p["right"].clone())).collect())
        }
        Q::Ordering => {
            let order = config["correct_order"].as_array().cloned().unwrap_or_default();
            if let Value::Array(given) = answer {
                for (i, item) in order.iter().enumerate() {
                    let placed = given.get(i).map_or_else(|| "(trống)".to_owned(), text);
                    details.push(format!("Vị trí {}: bạn đặt {placed}; chuẩn là {}", i + 1, text(item)));
                }
            }
            Value::Array(order)
        }
        Q::FillBlank | Q::ShortAnswer | Q::MultipleBlank if !is_blank(&config["accepted_answers"]) => {
            config["accepted_answers"].clone()
        }
        _ => config["correct"].clone(),
    };
    if kind == Q::MultipleChoice {
        let keys = list_of(&correct);
        let chosen = if answer.is_null() { Vec::new() } else { list_of(answer) };
        let wanted: HashSet<String> = keys.iter().map(folded).collect();
        let actual: HashSet<String> = chosen.iter().map(folded).collect();
        details.extend(
            keys.iter()
                .filter(|k| !actual.contains(&folded(k)))
                .map(|k| format!("Còn thiếu: {}", selected(k))),
        );
        details.extend(
            chosen
                .iter()
                .filter(|k| !wanted.contains(&folded(k)))
                .map(|k| format!("Chọn thừa: {}", selected(k))),
        );
    }
    Explanation {
        state,
        score: result.score,
        user_answer: readable(&shown_answer),
        correct_answer: readable(&correct),
        details: details.join("\n"),
        options: options
            .iter()
            .map(|o| format!("{}: {}", text(&o["id"]), plain(o.get("text"))))
            .collect::<Vec<_>>()
            .join("\n"),
    }
}

fn plain(value: Option<&Value>) -> String {
    value.map(text).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn multiple_choice_names_missing_and_extra_options() {
        let config = json!({"correct": ["A", "B"], "allow_partial": true,
            "options": [{"id": "A", "text": "một"}, {"id": "B", "text": "hai"}, {"id": "C", "text": "ba"}]});
        let facts = explain(QuestionType::MultipleChoice, &config, &json!(["A"]), 1.0);
        assert_eq!((facts.state, facts.score), (State::Partial, 0.5));
        assert_eq!(facts.details, "Còn thiếu: B: hai");
        assert_eq!(facts.correct_answer, "A: một\nB: hai");
        let extra = explain(QuestionType::MultipleChoice, &config, &json!(["A", "B", "C"]), 1.0);
        assert_eq!(extra.details, "Chọn thừa: C: ba");
    }

    #[test]
    fn matching_reports_each_pair() {
        let config = json!({"pairs": [{"left": "x", "right": "1"}, {"left": "y", "right": "2"}]});
        let facts = explain(
            QuestionType::Matching,
            &config,
            &json!([{"left": "x", "right": "2"}]),
            1.0,
        );
        assert_eq!(facts.state, State::Incorrect);
        assert_eq!(facts.details, "x: Sai; chuẩn là 1\ny: Chưa ghép; chuẩn là 2");
        assert_eq!(
            explain(QuestionType::Matching, &config, &Value::Null, 1.0).state,
            State::Unanswered
        );
    }
}
