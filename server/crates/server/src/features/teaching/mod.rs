//! Teachers: the courses given to them and the classes they run.

pub mod access;
mod assignments;
mod classrooms;
mod classwork;
pub mod staffing;

use axum::Router;
use quiz_platform::App;

pub fn routes() -> Router<App> {
    Router::new()
        .merge(staffing::routes())
        .merge(classrooms::routes())
        .merge(assignments::routes())
}
