//! One folder per feature. A feature owns its routes, SQL and rules; shared
//! infrastructure lives in the `quiz-platform` crate and pure rules in `quiz-domain`.

pub mod accounts;
pub mod admin;
pub mod ai;
pub mod answer_access;
pub mod answer_suggestions;
pub mod attempts;
pub mod auth;
pub mod backups;
pub mod courses;
pub mod exam_schedule;
pub mod integrations;
pub mod issue_reports;
pub mod media;
pub mod pins;
pub mod preferences;
pub mod presence;
pub mod quizzes;
pub mod stats;
pub mod switches;
pub mod teaching;
pub mod tools;

use axum::Router;
use quiz_platform::App;

/// Every endpoint under `/api/v1`.
pub fn routes() -> Router<App> {
    Router::new()
        .merge(auth::routes())
        .merge(accounts::routes())
        .merge(courses::routes())
        .merge(quizzes::routes())
        .merge(attempts::routes())
        .merge(stats::routes())
        .merge(ai::routes())
        .merge(backups::routes())
        .merge(media::routes())
        .merge(admin::routes())
        .merge(presence::routes())
        .merge(integrations::routes())
        .merge(issue_reports::routes())
        .merge(answer_suggestions::routes())
        .merge(exam_schedule::routes())
        .merge(pins::routes())
        .merge(answer_access::routes())
        .merge(teaching::routes())
        .merge(tools::routes())
        .merge(switches::routes())
        .merge(preferences::routes())
}
