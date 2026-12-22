//! Portable snapshots of the application data, for administrators only.
//!
//! A snapshot contains database rows, including password hashes and personal data. It
//! leaves out environment variables and files that are only referenced by a link.

mod catalog;
mod snapshot;

use axum::extract::{Multipart, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_DISPOSITION, CONTENT_TYPE};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::Utc;
use quiz_platform::App;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::time::iso;
use serde_json::{Map, Value, json};
use sqlx::{Postgres, Transaction};

use self::catalog::Table;
use self::snapshot::{Backup, MAX_BYTES};
use crate::features::auth::session::Admin;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/backups/export", get(export))
        .route("/backups/status", get(status))
        .route("/backups/preview", post(preview))
        .route("/backups/restore", post(restore))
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

async fn export(State(app): State<App>, _: Admin) -> ApiResult<Response> {
    let (mut tx, tables) = moment(&app).await?;
    let mut contents = Map::new();
    for table in &tables {
        let order: Vec<String> = table.primary.iter().map(|c| format!(r#"t."{c}""#)).collect();
        let sql = format!(
            r#"SELECT to_jsonb(t) FROM "{}" t ORDER BY {}"#,
            table.name,
            order.join(", ")
        );
        let mut rows: Vec<Value> = sqlx::query_scalar(&sql).fetch_all(&mut *tx).await?;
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
