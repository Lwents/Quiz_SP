//! Only presentation data may cross the active-exam boundary.

use hmac::{Hmac, Mac};
use serde_json::{Map, Value, json};
use sha2::Sha256;

use crate::python::{Random, truthy};
use crate::types::QuestionType;

/// The configuration a learner may see while answering.
///
/// An allowlist also hides imported references, verification notes and any answer-key
/// field added later. `seed` keeps the shuffled order stable for one learner and question.
pub fn learner_config(kind: QuestionType, config: &Value, secret_key: &str, seed: &str) -> Map<String, Value> {
    let mut visible = Map::new();
    for key in ["image_url", "blank_count", "placeholder", "language", "starter_code"] {
        if let Some(value) = config.get(key) {
            visible.insert(key.into(), value.clone());
        }
    }
    if let Some(options) = config["options"].as_array() {
        let options = options.iter().filter_map(Value::as_object).map(|option| {
            let shown = ["id", "text"]
                .iter()
                .filter_map(|k| option.get(*k).map(|v| (k.to_string(), v.clone())));
            Value::Object(shown.collect())
        });
        visible.insert("options".into(), options.collect());
    }
    let mut rng = private_random(secret_key, seed);
    match kind {
        QuestionType::Ordering => {
            let source = if truthy(&config["items"]) {
                &config["items"]
            } else {
                &config["correct_order"]
            };
            let mut items = source.as_array().cloned().unwrap_or_default();
            rng.shuffle(&mut items);
            visible.insert("items".into(), json!(items));
        }
        QuestionType::Matching | QuestionType::DragDrop => {
            let side = |key: &str| -> Vec<Value> {
                config["pairs"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|p| p.get(key).cloned())
                    .collect()
            };
            let mut right = side("right");
            // Paired arrays in source order reveal the key even without `pairs`.
            rng.shuffle(&mut right);
            visible.insert("left_items".into(), json!(side("left")));
            visible.insert("right_items".into(), json!(right));
        }
        _ => {}
    }
    visible
}

fn private_random(secret_key: &str, seed: &str) -> Random {
    #[allow(clippy::expect_used)]
    let mut mac =
        <Hmac<Sha256> as Mac>::new_from_slice(secret_key.as_bytes()).expect("HMAC accepts keys of any length");
    mac.update(seed.as_bytes());
    Random::new(&mac.finalize().into_bytes())
}

/// Questions added to a published quiz later do not change attempts already started.
pub fn question_in_attempt(config: &Value, quiz_id: uuid::Uuid, started_at: chrono::DateTime<chrono::Utc>) -> bool {
    if config["learning_published_quiz"].as_str() != Some(quiz_id.to_string().as_str()) {
        return true;
    }
    match config["learning_published_at"]
        .as_str()
        .map(chrono::DateTime::parse_from_rfc3339)
    {
        Some(Ok(published)) => published <= started_at,
        _ => true,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn answer_keys_never_leave() {
        let config = json!({
            "options": [{"id": "A", "text": "x", "is_correct": true}], "correct": "A", "accepted_answers": ["x"],
            "answer_source": "import", "source_note": "đáp án A", "image_url": "/media/a.png",
        });
        let shown = learner_config(QuestionType::SingleChoice, &config, "k", "s");
        assert_eq!(
            Value::Object(shown),
            json!({"image_url": "/media/a.png", "options": [{"id": "A", "text": "x"}]})
        );
    }

    #[test]
    fn matching_order_is_stable_and_has_no_pairs() {
        let config =
            json!({"pairs": [{"left": 1, "right": "a"}, {"left": 2, "right": "b"}, {"left": 3, "right": "c"}]});
        let first = learner_config(QuestionType::Matching, &config, "k", "s");
        assert_eq!(first, learner_config(QuestionType::Matching, &config, "k", "s"));
        assert!(!first.contains_key("pairs"));
        assert_eq!(first["left_items"], json!([1, 2, 3]));
    }

    #[test]
    fn late_questions_stay_out_of_running_attempts() {
        let quiz = uuid::Uuid::nil();
        let started = "2026-12-01T00:00:00Z".parse().expect("date");
        let config = |at: &str| json!({"learning_published_quiz": quiz.to_string(), "learning_published_at": at});
        assert!(question_in_attempt(&json!({}), quiz, started));
        assert!(question_in_attempt(
            &config("2026-11-30T00:00:00.123456+00:00"),
            quiz,
            started
        ));
        assert!(!question_in_attempt(
            &config("2026-12-02T00:00:00+00:00"),
            quiz,
            started
        ));
    }
}
