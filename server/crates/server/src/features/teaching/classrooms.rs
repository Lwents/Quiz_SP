//! Classes: teachers run them, students join them and see the work given to them.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use quiz_domain::types::{QuizStatus, Role};
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult, conflict};
use quiz_platform::input::{Body, Email, Ids, Payload, Reader};
use quiz_platform::time::iso;
use rand::seq::IndexedRandom;
use serde_json::{Map, Value, json};
use sqlx::{FromRow, PgConnection};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use super::access::{ensure_manages_subject, own_class, scope};
use super::classwork::{Assignment, Results};
use crate::features::accounts::user::User;
use crate::features::admin::audit;
use crate::features::auth::session::{CurrentUser, Staff};
use crate::features::courses::Subject;

const MAX_MEMBERS: usize = 500;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/classrooms", get(list).post(create))
        .route("/classrooms/mine", get(mine))
        .route("/classrooms/join", post(join))
        .route("/classrooms/{id}", get(detail).patch(update).delete(remove))
        .route("/classrooms/{id}/membership", delete(leave))
        .route("/classrooms/{id}/join-code", post(rotate_code))
        .route("/classrooms/{id}/members", post(add_members))
        .route("/classrooms/{id}/members/{sub}", delete(remove_member))
}

/// No 0/O or 1/I/L: students often copy the code from a projector.
fn new_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let mut rng = rand::rng();
    (0..8)
        .filter_map(|_| ALPHABET.choose(&mut rng))
        .map(|b| char::from(*b))
        .collect()
}

#[derive(Debug, FromRow)]
pub struct Classroom {
    pub name: String,
    description: Option<String>,
    pub subject_id: Uuid,
    teacher_id: Option<Uuid>,
    pub is_archived: bool,
}

impl Classroom {
    /// The class, or 404 when it does not exist or is not this teacher's. The row stays
    /// locked until the caller's transaction ends.
    pub async fn managed(db: &mut PgConnection, user: &User, id: Uuid) -> ApiResult<Self> {
        let sql = format!(
            "SELECT c.* FROM classrooms c WHERE c.id = $1 AND {} FOR UPDATE OF c",
            own_class(2)
        );
        let found: Option<Self> = sqlx::query_as(&sql)
            .bind(id)
            .bind(scope(user))
            .fetch_optional(db)
            .await?;
        found.ok_or_else(|| ApiError::new(404, "Không tìm thấy lớp học."))
    }

    pub fn ensure_open(&self) -> ApiResult<()> {
        if self.is_archived {
            return Err(ApiError::new(409, "Lớp đã lưu trữ. Hãy mở lại lớp trước khi thay đổi."));
        }
        Ok(())
    }
}

#[derive(FromRow)]
struct Card {
    id: Uuid,
    name: String,
    description: Option<String>,
    is_archived: bool,
    join_code: String,
    created_at: DateTime<Utc>,
    subject_id: Uuid,
    subject_name: String,
    teacher_id: Option<Uuid>,
    teacher_name: Option<String>,
    member_count: i64,
    assignment_count: i64,
}

impl Card {
    fn view(&self) -> Value {
        json!({
            "id": self.id, "name": self.name, "description": self.description, "is_archived": self.is_archived,
            "join_code": self.join_code, "created_at": iso(self.created_at),
            "subject": {"id": self.subject_id, "name": self.subject_name},
            "teacher": self.teacher_id.map(|id| json!({"id": id, "full_name": self.teacher_name})),
            "member_count": self.member_count, "assignment_count": self.assignment_count,
        })
    }
}

/// The classes this person runs, or only the one with this id.
async fn cards(db: &mut PgConnection, user: &User, id: Option<Uuid>) -> sqlx::Result<Vec<Card>> {
    let sql = format!(
        "SELECT c.*, s.name AS subject_name, t.full_name AS teacher_name,
                (SELECT count(*) FROM classroom_members m WHERE m.classroom_id = c.id) AS member_count,
                (SELECT count(*) FROM classroom_assignments a WHERE a.classroom_id = c.id) AS assignment_count
         FROM classrooms c JOIN subjects s ON s.id = c.subject_id LEFT JOIN users t ON t.id = c.teacher_id
         WHERE {} AND ($2::uuid IS NULL OR c.id = $2) ORDER BY c.is_archived, s.name, c.name",
        own_class(1)
    );
    sqlx::query_as(&sql).bind(scope(user)).bind(id).fetch_all(db).await
}

async fn card(db: &mut PgConnection, user: &User, id: Uuid) -> ApiResult<Value> {
    let cards = cards(db, user, Some(id)).await?;
    cards
        .first()
        .map(Card::view)
        .ok_or_else(|| ApiError::new(404, "Không tìm thấy lớp học."))
}

// ---- Students --------------------------------------------------------------

/// The student's active classes with their work and how far they got.
async fn mine(State(app): State<App>, CurrentUser(user): CurrentUser) -> ApiResult<Json<Vec<Value>>> {
    type Row = (Uuid, String, Option<String>, Uuid, String, Option<String>);
    if !user.is_student() {
        return Ok(Json(Vec::new()));
    }
    let mut db = app.db.acquire().await?;
    let classes: Vec<Row> = sqlx::query_as(
        "SELECT c.id, c.name, c.description, s.id, s.name, t.full_name
         FROM classrooms c JOIN classroom_members m ON m.classroom_id = c.id JOIN subjects s ON s.id = c.subject_id
         LEFT JOIN users t ON t.id = c.teacher_id
         WHERE m.user_id = $1 AND NOT c.is_archived ORDER BY c.name",
    )
    .bind(user.id)
    .fetch_all(&mut *db)
    .await?;
    let ids: Vec<Uuid> = classes.iter().map(|c| c.0).collect();
    let mut assignments = Assignment::of_classes(&mut db, &ids).await?;
    assignments.retain(|a| a.status == QuizStatus::Published);
    let results = Results::load(&mut db, &[user.id], &assignments).await?;
    let view = |(id, name, description, subject_id, subject, teacher): Row| {
        let work = assignments.iter().filter(|a| a.classroom_id == id).map(|a| {
            let mut out = a.view();
            out["result"] = results.of(user.id, a);
            out
        });
        json!({"id": id, "name": name, "description": description, "subject": {"id": subject_id, "name": subject},
            "teacher_name": teacher, "assignments": work.collect::<Vec<_>>()})
    };
    Ok(Json(classes.into_iter().map(view).collect()))
}

struct JoinCode(String);

impl Payload for JoinCode {
    fn read(f: &mut Reader<'_>) -> Self {
        Self(
            f.text("code", 4, 32)
                .split_whitespace()
                .collect::<String>()
                .to_uppercase(),
        )
    }
}

async fn join(
    State(app): State<App>,
    CurrentUser(user): CurrentUser,
    Body(JoinCode(code)): Body<JoinCode>,
) -> ApiResult<Json<Value>> {
    if !user.is_student() {
        return Err(ApiError::new(403, "Chỉ học viên mới tham gia lớp."));
    }
    app.limiter.check(format!("class-join:{}", user.id), 10, 600)?;
    let mut tx = app.db.begin().await?;
    let class: Option<(Uuid, String)> =
        sqlx::query_as("SELECT id, name FROM classrooms WHERE join_code = $1 AND NOT is_archived FOR UPDATE")
            .bind(code)
            .fetch_optional(&mut *tx)
            .await?;
    let (id, name) = class.ok_or_else(|| ApiError::new(404, "Mã lớp không đúng hoặc lớp đã đóng."))?;
    let members = member_ids(&mut tx, id).await?;
    if !members.contains(&user.id) {
        if members.len() >= MAX_MEMBERS {
            return Err(ApiError::new(409, "Lớp đã đủ số học viên tối đa."));
        }
        enroll(&mut tx, id, &[user.id]).await?;
        tx.commit().await?;
    }
    Ok(Json(json!({"id": id, "name": name})))
}

async fn member_ids(db: &mut PgConnection, class_id: Uuid) -> sqlx::Result<HashSet<Uuid>> {
    let ids: Vec<Uuid> = sqlx::query_scalar("SELECT user_id FROM classroom_members WHERE classroom_id = $1")
        .bind(class_id)
        .fetch_all(db)
        .await?;
    Ok(ids.into_iter().collect())
}

async fn enroll(db: &mut PgConnection, class_id: Uuid, users: &[Uuid]) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO classroom_members (id, classroom_id, user_id, created_at, updated_at)
         SELECT gen_random_uuid(), $1, u.id, now(), now() FROM unnest($2::uuid[]) AS u(id) ON CONFLICT DO NOTHING",
    )
    .bind(class_id)
    .bind(users)
    .execute(db)
    .await?;
    Ok(())
}

async fn drop_member(db: &mut PgConnection, class_id: Uuid, user_id: Uuid) -> sqlx::Result<()> {
    sqlx::query("DELETE FROM classroom_members WHERE classroom_id = $1 AND user_id = $2")
        .bind(class_id)
        .bind(user_id)
        .execute(db)
        .await?;
    Ok(())
}

async fn leave(State(app): State<App>, CurrentUser(user): CurrentUser, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    drop_member(&mut *app.db.acquire().await?, id, user.id).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---- Teachers --------------------------------------------------------------

async fn list(State(app): State<App>, Staff(user): Staff) -> ApiResult<Json<Vec<Value>>> {
    let cards = cards(&mut *app.db.acquire().await?, &user, None).await?;
    Ok(Json(cards.iter().map(Card::view).collect()))
}

/// Trimmed text; an empty one becomes `None`.
fn tidy(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

fn class_name(f: &mut Reader<'_>, name: Option<String>) -> Option<String> {
    let trimmed = name.as_deref().map(str::trim);
    if trimmed == Some("") && name.as_deref() != Some("") {
        f.reject("name", "Tên lớp không được để trống");
    }
    trimmed.map(str::to_owned)
}

struct NewClass {
    name: String,
    subject_id: Uuid,
    description: Option<String>,
    teacher_id: Option<Uuid>,
}

impl Payload for NewClass {
    const ONLY: Option<&'static [&'static str]> = Some(&["name", "subject_id", "description", "teacher_id"]);

    fn read(f: &mut Reader<'_>) -> Self {
        let name = f.text("name", 1, 160);
        Self {
            name: class_name(f, Some(name)).unwrap_or_default(),
            subject_id: f.required("subject_id"),
            description: tidy(f.optional_text("description", 0, 2000)),
            teacher_id: f.optional("teacher_id"),
        }
    }
}

async fn valid_teacher(db: &mut PgConnection, teacher_id: Uuid, subject_id: Uuid) -> ApiResult<Uuid> {
    let found: Option<Uuid> = sqlx::query_scalar(
        "SELECT u.id FROM users u JOIN subject_teachers st ON st.user_id = u.id
         WHERE u.id = $1 AND u.role = 'TEACHER' AND u.is_active AND st.subject_id = $2",
    )
    .bind(teacher_id)
    .bind(subject_id)
    .fetch_optional(db)
    .await?;
    found.ok_or_else(|| ApiError::new(400, "Giáo viên này chưa được giao môn của lớp."))
}

async fn create(
    State(app): State<App>,
    Staff(user): Staff,
    Body(input): Body<NewClass>,
) -> ApiResult<(StatusCode, Json<Value>)> {
    let mut tx = app.db.begin().await?;
    if Subject::find(&mut tx, input.subject_id).await?.is_none() {
        return Err(ApiError::new(404, "Không tìm thấy môn học."));
    }
    ensure_manages_subject(&mut tx, &user, Some(input.subject_id)).await?;
    let teacher_id = match input.teacher_id {
        _ if user.role == Role::Teacher => user.id,
        Some(id) => valid_teacher(&mut tx, id, input.subject_id).await?,
        None => return Err(ApiError::new(400, "Hãy chọn giáo viên phụ trách lớp.")),
    };
    for _ in 0..5 {
        let id: Option<Uuid> = sqlx::query_scalar(
            "INSERT INTO classrooms (id, name, description, subject_id, teacher_id, join_code, is_archived, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, false, now(), now())
             ON CONFLICT (join_code) DO NOTHING RETURNING id",
        )
        .bind(&input.name)
        .bind(&input.description)
        .bind(input.subject_id)
        .bind(teacher_id)
        .bind(new_code())
        .fetch_optional(&mut *tx)
        .await?;
        // No row: the random code was already taken.
        if let Some(id) = id {
            audit::record(&mut tx, &user, "classroom_created").await?;
            let card = card(&mut tx, &user, id).await?;
            tx.commit().await?;
            return Ok((StatusCode::CREATED, Json(card)));
        }
    }
    Err(ApiError::new(503, "Chưa tạo được mã lớp. Hãy thử lại."))
}

/// Members, assignments and the result of every member for every assignment.
async fn detail(State(app): State<App>, Staff(user): Staff, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    #[derive(FromRow)]
    struct Member {
        #[sqlx(flatten)]
        user: User,
        joined_at: DateTime<Utc>,
    }
    let mut db = app.db.acquire().await?;
    let mut out = card(&mut db, &user, id).await?;
    let members: Vec<Member> = sqlx::query_as(
        "SELECT u.*, m.created_at AS joined_at FROM users u JOIN classroom_members m ON m.user_id = u.id
         WHERE m.classroom_id = $1 AND u.role = 'STUDENT' ORDER BY u.full_name, u.email",
    )
    .bind(id)
    .fetch_all(&mut *db)
    .await?;
    let assignments = Assignment::of_classes(&mut db, &[id]).await?;
    let students: Vec<Uuid> = members.iter().map(|m| m.user.id).collect();
    let results = Results::load(&mut db, &students, &assignments).await?;
    let member = |Member { user, joined_at }: &Member| {
        let results: Map<String, Value> = assignments
            .iter()
            .map(|a| (a.id.to_string(), results.of(user.id, a)))
            .collect();
        json!({"id": user.id, "full_name": user.full_name, "email": user.email, "is_active": user.is_active,
            "joined_at": iso(*joined_at), "results": results})
    };
    out["assignments"] = assignments.iter().map(Assignment::view).collect();
    out["members"] = members.iter().map(member).collect();
    Ok(Json(out))
}

struct ClassChanges {
    name: Option<String>,
    description: Option<Option<String>>,
    is_archived: Option<bool>,
    teacher_id: Option<Uuid>,
}

impl Payload for ClassChanges {
    const ONLY: Option<&'static [&'static str]> = Some(&["name", "description", "is_archived", "teacher_id"]);

    fn read(f: &mut Reader<'_>) -> Self {
        let name = f.optional_text("name", 1, 160);
        Self {
            name: class_name(f, name),
            description: f
                .has("description")
                .then(|| tidy(f.optional_text("description", 0, 2000))),
            is_archived: f.optional("is_archived"),
            teacher_id: f.optional("teacher_id"),
        }
    }
}

async fn update(
    State(app): State<App>,
    Staff(user): Staff,
    Ids([id]): Ids<1>,
    Body(changes): Body<ClassChanges>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    let class = Classroom::managed(&mut tx, &user, id).await?;
    let mut teacher_id = class.teacher_id;
    if let Some(new) = changes.teacher_id.filter(|new| Some(*new) != teacher_id) {
        if !user.is_admin() {
            return Err(ApiError::new(
                403,
                "Chỉ quản trị viên được chuyển lớp cho giáo viên khác.",
            ));
        }
        teacher_id = Some(valid_teacher(&mut tx, new, class.subject_id).await?);
        audit::record(&mut tx, &user, "classroom_transferred").await?;
    }
    sqlx::query(
        "UPDATE classrooms SET name = $2, description = $3, is_archived = $4, teacher_id = $5, updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(changes.name.unwrap_or(class.name))
    .bind(changes.description.unwrap_or(class.description))
    .bind(changes.is_archived.unwrap_or(class.is_archived))
    .bind(teacher_id)
    .execute(&mut *tx)
    .await?;
    let card = card(&mut tx, &user, id).await?;
    tx.commit().await?;
    Ok(Json(card))
}

/// Removes the class only; the attempts of its students stay.
async fn remove(State(app): State<App>, Staff(user): Staff, Ids([id]): Ids<1>) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?;
    sqlx::query("DELETE FROM classrooms WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    audit::record(&mut tx, &user, "classroom_deleted").await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn rotate_code(State(app): State<App>, Staff(user): Staff, Ids([id]): Ids<1>) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?;
    let code = new_code();
    sqlx::query("UPDATE classrooms SET join_code = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(&code)
        .execute(&mut *tx)
        .await
        .map_err(|e| conflict(e, ApiError::new(503, "Chưa tạo được mã lớp. Hãy thử lại.")))?;
    tx.commit().await?;
    Ok(Json(json!({"join_code": code})))
}

struct NewMembers(Vec<String>);

impl Payload for NewMembers {
    fn read(f: &mut Reader<'_>) -> Self {
        let mut seen = HashSet::new();
        let emails = f
            .list::<Email>("emails", 1, 200)
            .into_iter()
            .map(|e| e.0.to_lowercase());
        Self(emails.filter(|e| seen.insert(e.clone())).collect())
    }
}

async fn add_members(
    State(app): State<App>,
    Staff(user): Staff,
    Ids([id]): Ids<1>,
    Body(NewMembers(wanted)): Body<NewMembers>,
) -> ApiResult<Json<Value>> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?.ensure_open()?;
    let students: Vec<(String, Uuid)> = sqlx::query_as(
        "SELECT lower(email), id FROM users WHERE lower(email) = ANY($1) AND role = 'STUDENT' AND is_active",
    )
    .bind(&wanted)
    .fetch_all(&mut *tx)
    .await?;
    let students: HashMap<String, Uuid> = students.into_iter().collect();
    let current = member_ids(&mut tx, id).await?;
    let (mut added, mut present, mut unknown, mut new) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for email in &wanted {
        match students.get(email) {
            None => unknown.push(email),
            Some(student) if current.contains(student) => present.push(email),
            Some(student) => {
                added.push(email);
                new.push(*student);
            }
        }
    }
    if current.len() + new.len() > MAX_MEMBERS {
        return Err(ApiError::new(409, format!("Mỗi lớp có tối đa {MAX_MEMBERS} học viên.")));
    }
    enroll(&mut tx, id, &new).await?;
    tx.commit().await?;
    Ok(Json(
        json!({"added": added, "already_in_class": present, "not_found": unknown}),
    ))
}

async fn remove_member(State(app): State<App>, Staff(user): Staff, Ids([id, member]): Ids<2>) -> ApiResult<StatusCode> {
    let mut tx = app.db.begin().await?;
    Classroom::managed(&mut tx, &user, id).await?;
    drop_member(&mut tx, id, member).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::new_code;

    #[test]
    fn codes_are_easy_to_copy() {
        for _ in 0..200 {
            let code = new_code();
            assert_eq!(code.len(), 8);
            assert!(!code.contains(['0', 'O', '1', 'I', 'L']), "{code}");
        }
    }
}
