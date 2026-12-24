//! Which optional pages learners see. Hiding one keeps its data and its other endpoints.

use axum::extract::State;
use axum::routing::{get, put};
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Payload, Reader};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::features::admin::{audit, policy};
use crate::features::auth::session::{Admin, CurrentUser};

const KEY: &str = "learner_features";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct LearnerFeatures {
    classes: bool,
    exam_schedule: bool,
    chatbot: bool,
    tools: bool,
    answer_suggestions: bool,
    auto_subject_art: bool,
}

impl Default for LearnerFeatures {
    fn default() -> Self {
        Self {
            classes: false,
            exam_schedule: true,
            chatbot: true,
            tools: true,
            answer_suggestions: true,
            auto_subject_art: false,
        }
    }
}

impl Payload for LearnerFeatures {
    fn read(f: &mut Reader<'_>) -> Self {
        let usual = Self::default();
        Self {
            classes: f.or("classes", usual.classes),
            exam_schedule: f.or("exam_schedule", usual.exam_schedule),
            chatbot: f.or("chatbot", usual.chatbot),
            tools: f.or("tools", usual.tools),
            answer_suggestions: f.or("answer_suggestions", usual.answer_suggestions),
            auto_subject_art: f.or("auto_subject_art", usual.auto_subject_art),
        }
    }
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/features", get(read))
        .route("/admin/features", put(save))
}

async fn read(State(app): State<App>, _: CurrentUser) -> ApiResult<Json<LearnerFeatures>> {
    let stored = policy::setting(&mut *app.db.acquire().await?, KEY).await?;
    let features = stored.map(serde_json::from_value).transpose();
    Ok(Json(features.map_err(ApiError::internal)?.unwrap_or_default()))
}

async fn save(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(features): Body<LearnerFeatures>,
) -> ApiResult<Json<LearnerFeatures>> {
    let mut tx = app.db.begin().await?;
    policy::save_setting(&mut tx, KEY, &json!(features)).await?;
    audit::record(&mut tx, &admin, "features_updated").await?;
    tx.commit().await?;
    Ok(Json(features))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_choices_override_the_usual_ones() {
        let read = |value| serde_json::from_value::<LearnerFeatures>(value).expect("known shape");
        assert_eq!(read(json!({})), LearnerFeatures::default());
        assert!(!read(json!({})).classes);
        let changed = read(json!({"classes": true, "removed_feature": true}));
        assert!(changed.classes && changed.chatbot);
        assert!(!changed.auto_subject_art);
        assert!(read(json!({"auto_subject_art": true})).auto_subject_art);
    }
}
