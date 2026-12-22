//! Enumerations stored in PostgreSQL and sent to the browser.

use serde::{Deserialize, Serialize};

macro_rules! stored_enum {
    ($(#[$doc:meta])* $name:ident, $pg:literal, $case:literal, { $($variant:ident => $api:literal),+ $(,)? }, default $default:ident) => {
        $(#[$doc])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
        #[serde(rename_all = $case)]
        #[cfg_attr(feature = "sqlx", derive(sqlx::Type))]
        #[cfg_attr(feature = "sqlx", sqlx(type_name = $pg, rename_all = "SCREAMING_SNAKE_CASE"))]
        pub enum $name { $($variant),+ }

        impl $name {
            /// Every value as the API writes it.
            pub const API_VALUES: &'static [&'static str] = &[$($api),+];

            pub fn as_str(self) -> &'static str {
                match self { $(Self::$variant => $api),+ }
            }

            pub fn parse(value: &str) -> Option<Self> {
                match value { $($api => Some(Self::$variant),)+ _ => None }
            }
        }

        impl Default for $name {
            fn default() -> Self { Self::$default }
        }
    };
}

stored_enum!(Role, "userrole", "SCREAMING_SNAKE_CASE",
    { Student => "STUDENT", Teacher => "TEACHER", Admin => "ADMIN" }, default Student);

stored_enum!(QuizStatus, "quizstatus", "SCREAMING_SNAKE_CASE",
    { Draft => "DRAFT", Published => "PUBLISHED", Archived => "ARCHIVED" }, default Draft);

stored_enum!(Difficulty, "difficultylevel", "SCREAMING_SNAKE_CASE",
    { Easy => "EASY", Medium => "MEDIUM", Hard => "HARD" }, default Medium);

stored_enum!(AttemptStatus, "attemptstatus", "SCREAMING_SNAKE_CASE",
    { InProgress => "IN_PROGRESS", Submitted => "SUBMITTED", Graded => "GRADED" }, default InProgress);

stored_enum!(SuggestionStatus, "suggestionstatus", "SCREAMING_SNAKE_CASE",
    { Pending => "PENDING", Accepted => "ACCEPTED", Rejected => "REJECTED" }, default Pending);

stored_enum!(
    /// PostgreSQL keeps upper-case labels; the API uses the lower-case form.
    QuestionType, "questiontype", "snake_case", {
        SingleChoice => "single_choice", MultipleChoice => "multiple_choice", TrueFalse => "true_false",
        FillBlank => "fill_blank", MultipleBlank => "multiple_blank", Matching => "matching",
        DragDrop => "drag_drop", Ordering => "ordering", Dropdown => "dropdown",
        ShortAnswer => "short_answer", Essay => "essay", Numeric => "numeric", Image => "image", Code => "code",
    }, default SingleChoice);

impl AttemptStatus {
    pub fn is_closed(self) -> bool {
        self != Self::InProgress
    }
}
