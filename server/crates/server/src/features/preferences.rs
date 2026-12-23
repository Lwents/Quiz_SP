//! The welcome banner each person chose. It follows the account to every device.

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use quiz_platform::App;
use quiz_platform::error::ApiResult;
use quiz_platform::input::{Body, Payload, Reader};
use serde::Serialize;

use crate::features::auth::session::CurrentUser;

/// The pictures themselves live in `frontend/src/features/banners`.
const BANNERS: [&str; 21] = [
    "garden",
    "stars",
    "mountain",
    "treasure",
    "bookshelf",
    "train",
    "planets",
    "ocean",
    "lanterns",
    "piano",
    "blossom",
    "balloons",
    "puzzle",
    "number",
    "blocks",
    "rings",
    "terraces",
    "bridge",
    "desk",
    "aurora",
    "city",
];
const USUAL: &str = "garden";

#[derive(Debug, PartialEq, Serialize)]
struct Preferences {
    banner: String,
}

impl Preferences {
    /// A banner that was taken away since it was chosen must not break the page.
    fn stored(banner: Option<String>) -> Self {
        let known = banner.filter(|b| BANNERS.contains(&b.as_str()));
        Self {
            banner: known.unwrap_or_else(|| USUAL.to_owned()),
        }
    }
}

impl Payload for Preferences {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            banner: f.choice("banner", None, &BANNERS),
        }
    }
}

pub fn routes() -> Router<App> {
    Router::new().route("/preferences", get(read).put(save))
}

async fn read(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Preferences>> {
    let banner = sqlx::query_scalar("SELECT banner FROM user_preferences WHERE user_id = $1")
        .bind(user.id)
        .fetch_optional(&app.db)
        .await?;
    Ok(Json(Preferences::stored(banner)))
}

async fn save(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(chosen): Body<Preferences>,
) -> ApiResult<Json<Preferences>> {
    sqlx::query(
        "INSERT INTO user_preferences (id, user_id, banner, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, now(), now())
         ON CONFLICT (user_id) DO UPDATE SET banner = excluded.banner, updated_at = now()",
    )
    .bind(user.id)
    .bind(&chosen.banner)
    .execute(&app.db)
    .await?;
    Ok(Json(chosen))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_garden_is_shown_until_another_known_banner_is_chosen() {
        let shown = |stored: Option<&str>| Preferences::stored(stored.map(str::to_owned)).banner;
        assert_eq!(shown(None), "garden");
        assert_eq!(shown(Some("train")), "train");
        assert_eq!(shown(Some("removed_banner")), "garden");
    }
}
