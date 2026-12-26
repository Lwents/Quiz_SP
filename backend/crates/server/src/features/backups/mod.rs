//! Portable snapshots of the application data, for administrators only.
//!
//! A snapshot contains database rows, including password hashes and personal data. It
//! leaves out environment variables and files that are only referenced by a link.

mod catalog;
mod r2;
pub mod schedule;
mod snapshot;

use axum::extract::{Multipart, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Body, Payload, Query, Reader};
use quiz_platform::time::iso;
use serde_json::{Map, Value, json};
use sqlx::{Postgres, Transaction};

use self::catalog::Table;
use self::schedule::R2ConfigInput;
use self::snapshot::{Backup, MAX_BYTES};
use crate::features::auth::session::Admin;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/backups/export", get(export))
        .route("/backups/status", get(status))
        .route("/backups/preview", post(preview))
        .route("/backups/restore", post(restore))
        .route("/backups/r2", get(read_r2).put(save_r2))
        .route("/backups/r2/run", post(run_r2))
        .route("/backups/r2/download", get(download_r2))
}

/// A read-only view of one moment, with the tables found in it.
async fn moment(app: &App) -> ApiResult<(Transaction<'static, Postgres>, Vec<Table>)> {
    let mut tx = app.db.begin().await?;
    sqlx::query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        .execute(&mut *tx)
        .await?;
    let tables = catalog::tables(&mut tx).await.map_err(ApiError::internal)?;
    Ok((tx, tables))
}

/// Builds a consistent full-database snapshot in JSON bytes along with total row count.
pub(crate) async fn build_snapshot_bytes(app: &App) -> ApiResult<(Vec<u8>, usize)> {
    let (mut tx, tables) = moment(app).await?;
    let mut contents = Map::new();
    let mut total_rows = 0usize;
    for table in &tables {
        let order: Vec<String> = table.primary.iter().map(|c| format!(r#"t."{c}""#)).collect();
        let sql = format!(
            r#"SELECT to_jsonb(t) FROM "{}" t ORDER BY {}"#,
            table.name,
            order.join(", ")
        );
        let mut rows: Vec<Value> = sqlx::query_scalar(&sql).fetch_all(&mut *tx).await?;
        total_rows += rows.len();
        for row in &mut rows {
            for column in &table.columns {
                row[&column.name] = snapshot::encode(column, row[&column.name].take());
            }
        }
        contents.insert(table.name.clone(), rows.into());
    }
    drop(tx);
    let created_at = Utc::now();
    let content = snapshot::build(created_at, contents);
    if content.len() > MAX_BYTES {
        return Err(ApiError::new(413, "Backup exceeds the 50 MB download limit"));
    }
    Ok((content.into_bytes(), total_rows))
}

async fn export(State(app): State<App>, _: Admin) -> ApiResult<Response> {
    let created_at = Utc::now();
    let (content, _) = build_snapshot_bytes(&app).await?;
    let filename = format!(
        "attachment; filename=\"quiz-sp-backup-{}.json\"",
        created_at.format("%Y%m%d-%H%M%S")
    );
    let headers = [
        (CONTENT_TYPE, "application/json".to_owned()),
        (CONTENT_DISPOSITION, filename),
        (CACHE_CONTROL, "no-store".to_owned()),
    ];
    Ok((headers, content).into_response())
}

async fn read_r2(State(app): State<App>, _: Admin) -> ApiResult<Json<Value>> {
    schedule::read_overview(&app).await.map(Json)
}

async fn save_r2(
    State(app): State<App>,
    Admin(admin): Admin,
    Body(input): Body<R2ConfigInput>,
) -> ApiResult<Json<Value>> {
    schedule::save_config(&app, &admin, input).await.map(Json)
}

async fn run_r2(State(app): State<App>, Admin(admin): Admin) -> ApiResult<Json<Value>> {
    schedule::run_now(&app, Some(&admin)).await.map(Json)
}

struct DownloadKey {
    key: String,
}

impl Payload for DownloadKey {
    fn read(f: &mut Reader<'_>) -> Self {
        Self {
            key: f.text("key", 1, 260).trim().to_owned(),
        }
    }
}

async fn download_r2(State(app): State<App>, _: Admin, Query(query): Query<DownloadKey>) -> ApiResult<Response> {
    let mut db = app.db.acquire().await?;
    let config = schedule::load_config(&app, &mut db).await?;
    drop(db);
    let target =
        schedule::resolve_target(&app, &config)?.ok_or_else(|| ApiError::new(400, "Chưa cấu hình Cloudflare R2."))?;
    if r2::backup_date_from_key(&target.prefix, &query.key).is_none() {
        return Err(ApiError::new(400, "Tên tệp sao lưu không hợp lệ."));
    }
    let bytes = r2::get_object(&app.http, &target, &query.key)
        .await
        .map_err(|e| ApiError::new(502, format!("Không tải được tệp từ R2: {e}")))?;
    let filename = query.key.rsplit('/').next().unwrap_or("quiz-sp-backup.json");
    let headers = [
        (CONTENT_TYPE, "application/json".to_owned()),
        (CONTENT_DISPOSITION, format!("attachment; filename=\"{filename}\"")),
        (CACHE_CONTROL, "no-store".to_owned()),
    ];
    Ok((headers, bytes).into_response())
}

/// Shows exactly what a backup made now would contain.
async fn status(State(app): State<App>, _: Admin) -> ApiResult<Json<Value>> {
    let (mut tx, tables) = moment(&app).await?;
    let mut counts = Vec::new();
    for table in &tables {
        let count: i64 = sqlx::query_scalar(&format!(r#"SELECT count(*) FROM "{}""#, table.name))
            .fetch_one(&mut *tx)
            .await?;
        counts.push((table.name.clone(), count as usize));
    }
    Ok(Json(snapshot::summary(&tables, &iso(Utc::now()), "", &counts)))
}

struct Upload {
    file: Vec<u8>,
    confirmation: String,
}

async fn read_upload(mut form: Multipart) -> ApiResult<Upload> {
    let unreadable = |_| ApiError::new(400, "There was an error parsing the body");
    let (mut file, mut confirmation) = (None, String::new());
    while let Some(field) = form.next_field().await.map_err(unreadable)? {
        match field.name() {
            Some("file") => file = Some(field.bytes().await.map_err(unreadable)?.to_vec()),
            Some("confirmation") => confirmation = field.text().await.map_err(unreadable)?,
            _ => {}
        }
    }
    let file = file.ok_or_else(|| ApiError::new(422, "Hãy chọn tệp sao lưu."))?;
    Ok(Upload { file, confirmation })
}

/// Checking a large file takes a while, so it runs outside the threads that answer requests.
async fn check(tables: Vec<Table>, file: Vec<u8>) -> ApiResult<(Vec<Table>, Backup)> {
    let work = move || snapshot::parse(&tables, &file).map(|backup| (tables, backup));
    let result = tokio::task::spawn_blocking(work).await.map_err(ApiError::internal)?;
    result.map_err(|message| ApiError::new(400, message))
}

async fn current_tables(app: &App) -> ApiResult<Vec<Table>> {
    catalog::tables(&mut *app.db.acquire().await?)
        .await
        .map_err(ApiError::internal)
}

async fn preview(State(app): State<App>, _: Admin, form: Multipart) -> ApiResult<Json<Value>> {
    let upload = read_upload(form).await?;
    let (_, backup) = check(current_tables(&app).await?, upload.file).await?;
    Ok(Json(backup.summary))
}

/// Replaces everything in one transaction: either the whole backup is in place or nothing changed.
async fn restore(State(app): State<App>, _: Admin, form: Multipart) -> ApiResult<Json<Value>> {
    let upload = read_upload(form).await?;
    if upload.confirmation != "REPLACE" {
        return Err(ApiError::new(400, "Explicit REPLACE confirmation is required"));
    }
    let (tables, backup) = check(current_tables(&app).await?, upload.file).await?;
    replace(&app, &tables, &backup.rows).await.map_err(|error| {
        tracing::warn!("Backup not restored: {error}");
        ApiError::new(409, "Could not restore backup; database was not changed")
    })?;
    let mut out = json!({"message": "Backup restored"});
    if let (Some(out), Value::Object(summary)) = (out.as_object_mut(), backup.summary) {
        out.extend(summary);
    }
    Ok(Json(out))
}

async fn replace(app: &App, tables: &[Table], rows: &[Vec<Value>]) -> sqlx::Result<()> {
    let names: Vec<String> = tables.iter().map(|t| format!(r#""{}""#, t.name)).collect();
    let mut tx = app.db.begin().await?;
    sqlx::query("SET LOCAL lock_timeout = '10s'").execute(&mut *tx).await?;
    sqlx::query(&format!("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE", names.join(", ")))
        .execute(&mut *tx)
        .await?;
    for name in names.iter().rev() {
        sqlx::query(&format!("DELETE FROM {name}")).execute(&mut *tx).await?;
    }
    for (name, rows) in names.iter().zip(rows) {
        let insert = format!("INSERT INTO {name} SELECT * FROM jsonb_populate_recordset(NULL::{name}, $1)");
        for chunk in rows.chunks(1000) {
            sqlx::query(&insert).bind(json!(chunk)).execute(&mut *tx).await?;
        }
    }
    tx.commit().await
}
