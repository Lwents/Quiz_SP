//! Daily Cloudflare R2 backup scheduler with a 7-day rolling retention cycle.

use chrono::{Timelike, Utc};
use quiz_domain::exam::vietnam_time;
use quiz_platform::error::{ApiError, ApiResult};
use quiz_platform::input::{Payload, Reader};
use quiz_platform::time::iso;
use quiz_platform::{App, secrets};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgConnection;
use std::sync::LazyLock;
use std::time::Duration;
use tokio::sync::Mutex;

use super::r2::{
    R2Object, R2Target, backup_date_from_key, delete_object, list_objects, normalize_prefix, objects_to_prune,
    put_object, validate_bucket, validate_endpoint,
};
use crate::features::accounts::user::User;
use crate::features::admin::{audit, policy};

pub const CONFIG_KEY: &str = "r2_backup_config";
pub const STATE_KEY: &str = "r2_backup_state";
const SECRET_ACCESS_KEY_ID: &str = "r2_backup_access_key";
const SECRET_ACCESS_SECRET: &str = "r2_backup_secret_key";
const POLL_EVERY: Duration = Duration::from_secs(900);

static RUNNING: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct R2BackupConfig {
    pub enabled: bool,
    pub endpoint: String,
    pub bucket: String,
    pub prefix: String,
    pub retention_days: i64,
    pub schedule_hour_vn: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct R2BackupState {
    pub last_run_date_vn: Option<String>,
    pub last_run_at: Option<String>,
    pub last_status: Option<String>,
    pub last_key: Option<String>,
    pub last_size_bytes: Option<usize>,
    pub last_total_rows: Option<usize>,
    pub last_deleted_count: Option<usize>,
    pub last_error: Option<String>,
}

pub struct R2ConfigInput {
    pub config: R2BackupConfig,
    pub access_key_id: Option<String>,
    pub secret_access_key: Option<String>,
}

impl Payload for R2ConfigInput {
    fn read(f: &mut Reader<'_>) -> Self {
        let enabled = f.or("enabled", false);
        let endpoint = f
            .optional_text("endpoint", 0, 500)
            .unwrap_or_default()
            .trim()
            .to_owned();
        let bucket = f.optional_text("bucket", 0, 100).unwrap_or_default().trim().to_owned();
        let raw_prefix = f.optional_text("prefix", 0, 140).unwrap_or_else(|| "daily/".to_owned());
        let retention_days = f.int("retention_days", 7, 1, 90);
        let schedule_hour_vn = f.int("schedule_hour_vn", 3, 0, 23) as u32;

        let endpoint = if endpoint.is_empty() {
            if enabled {
                f.reject(
                    "endpoint",
                    "Hãy nhập Endpoint Cloudflare R2 trước khi bật sao lưu tự động",
                );
            }
            String::new()
        } else {
            match validate_endpoint(&endpoint) {
                Ok(v) => v,
                Err(msg) => {
                    f.reject("endpoint", msg);
                    String::new()
                }
            }
        };

        let bucket = if bucket.is_empty() {
            if enabled {
                f.reject("bucket", "Hãy nhập tên Bucket R2 trước khi bật sao lưu tự động");
            }
            String::new()
        } else {
            match validate_bucket(&bucket) {
                Ok(v) => v,
                Err(msg) => {
                    f.reject("bucket", msg);
                    String::new()
                }
            }
        };

        let prefix = match normalize_prefix(&raw_prefix) {
            Ok(v) => v,
            Err(msg) => {
                f.reject("prefix", msg);
                "daily/".to_owned()
            }
        };

        let access_key_id = f
            .optional_text("access_key_id", 0, 512)
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());
        let secret_access_key = f
            .optional_text("secret_access_key", 0, 1024)
            .map(|s| s.trim().to_owned())
            .filter(|s| !s.is_empty());

        Self {
            config: R2BackupConfig {
                enabled,
                endpoint,
                bucket,
                prefix,
                retention_days,
                schedule_hour_vn,
            },
            access_key_id,
            secret_access_key,
        }
    }
}

pub async fn load_config(app: &App, db: &mut PgConnection) -> sqlx::Result<R2BackupConfig> {
    if let Some(raw) = policy::setting(db, CONFIG_KEY).await?
        && let Ok(mut parsed) = serde_json::from_value::<R2BackupConfig>(raw)
    {
        parsed.retention_days = parsed.retention_days.clamp(1, 90);
        parsed.schedule_hour_vn = parsed.schedule_hour_vn.min(23);
        if let Ok(norm) = normalize_prefix(&parsed.prefix) {
            parsed.prefix = norm;
        }
        return Ok(parsed);
    }
    let d = &app.settings.r2_backup;
    Ok(R2BackupConfig {
        enabled: d.enabled,
        endpoint: d.endpoint.clone(),
        bucket: d.bucket.clone(),
        prefix: normalize_prefix(&d.prefix).unwrap_or_else(|_| "daily/".to_owned()),
        retention_days: d.retention_days.clamp(1, 90),
        schedule_hour_vn: d.schedule_hour_vn.min(23),
    })
}

pub async fn load_state(db: &mut PgConnection) -> sqlx::Result<R2BackupState> {
    if let Some(raw) = policy::setting(db, STATE_KEY).await?
        && let Ok(parsed) = serde_json::from_value::<R2BackupState>(raw)
    {
        return Ok(parsed);
    }
    Ok(R2BackupState::default())
}

async fn save_state(app: &App, state: &R2BackupState) -> sqlx::Result<()> {
    let mut tx = app.db.begin().await?;
    policy::save_setting(&mut tx, STATE_KEY, &json!(state)).await?;
    tx.commit().await
}

pub fn access_key_configured(app: &App) -> bool {
    secrets::is_stored(&app.settings, SECRET_ACCESS_KEY_ID) || !app.settings.r2_backup.access_key_id.is_empty()
}

pub fn secret_key_configured(app: &App) -> bool {
    secrets::is_stored(&app.settings, SECRET_ACCESS_SECRET) || !app.settings.r2_backup.secret_access_key.is_empty()
}

pub fn resolve_target(app: &App, config: &R2BackupConfig) -> ApiResult<Option<R2Target>> {
    if config.endpoint.is_empty() || config.bucket.is_empty() {
        return Ok(None);
    }
    let access_key_id = secrets::read(&app.settings, SECRET_ACCESS_KEY_ID)?
        .filter(|v| !v.is_empty())
        .or_else(|| {
            (!app.settings.r2_backup.access_key_id.is_empty()).then(|| app.settings.r2_backup.access_key_id.clone())
        });
    let secret_access_key = secrets::read(&app.settings, SECRET_ACCESS_SECRET)?
        .filter(|v| !v.is_empty())
        .or_else(|| {
            (!app.settings.r2_backup.secret_access_key.is_empty())
                .then(|| app.settings.r2_backup.secret_access_key.clone())
        });
    let (Some(access_key_id), Some(secret_access_key)) = (access_key_id, secret_access_key) else {
        return Ok(None);
    };
    Ok(Some(R2Target {
        endpoint: config.endpoint.clone(),
        bucket: config.bucket.clone(),
        prefix: normalize_prefix(&config.prefix).unwrap_or_else(|_| "daily/".to_owned()),
        access_key_id,
        secret_access_key,
    }))
}

pub async fn save_config(app: &App, admin: &User, input: R2ConfigInput) -> ApiResult<Value> {
    if let Some(key) = input.access_key_id.as_deref() {
        if key.contains(['\r', '\n']) {
            return Err(ApiError::new(422, "Access Key ID không hợp lệ"));
        }
        secrets::write(&app.settings, SECRET_ACCESS_KEY_ID, key)?;
    }
    if let Some(secret) = input.secret_access_key.as_deref() {
        if secret.contains(['\r', '\n']) {
            return Err(ApiError::new(422, "Secret Access Key không hợp lệ"));
        }
        secrets::write(&app.settings, SECRET_ACCESS_SECRET, secret)?;
    }
    if input.config.enabled && (!access_key_configured(app) || !secret_key_configured(app)) {
        return Err(ApiError::new(
            422,
            "Hãy nhập đủ Access Key ID và Secret Access Key của Cloudflare R2 trước khi bật sao lưu tự động.",
        ));
    }
    let mut tx = app.db.begin().await?;
    policy::save_setting(&mut tx, CONFIG_KEY, &json!(input.config)).await?;
    audit::record(&mut tx, admin, "r2_backup_config_updated").await?;
    tx.commit().await?;
    read_overview(app).await
}

pub async fn list_remote_backups(app: &App, config: &R2BackupConfig) -> Result<Vec<R2Object>, String> {
    let target = match resolve_target(app, config) {
        Ok(Some(t)) => t,
        Ok(None) => return Ok(Vec::new()),
        Err(e) => return Err(format!("{e:?}")),
    };
    let mut objects = list_objects(&app.http, &target, &target.prefix)
        .await
        .map_err(|e| e.to_string())?;
    objects.retain(|o| backup_date_from_key(&target.prefix, &o.key).is_some());
    objects.sort_by(|a, b| b.key.cmp(&a.key));
    Ok(objects)
}

pub async fn read_overview(app: &App) -> ApiResult<Value> {
    let mut db = app.db.acquire().await?;
    let config = load_config(app, &mut db).await?;
    let state = load_state(&mut db).await?;
    drop(db);
    let configured = resolve_target(app, &config)?.is_some();
    let (files, list_error) = if configured {
        match list_remote_backups(app, &config).await {
            Ok(files) => (files, None),
            Err(err) => (Vec::new(), Some(err)),
        }
    } else {
        (Vec::new(), None)
    };
    Ok(json!({
        "config": config,
        "access_key_configured": access_key_configured(app),
        "secret_key_configured": secret_key_configured(app),
        "ready": configured,
        "state": state,
        "files": files,
        "list_error": list_error,
    }))
}

pub async fn run_now(app: &App, actor: Option<&User>) -> ApiResult<Value> {
    let _guard = RUNNING.lock().await;
    let mut db = app.db.acquire().await?;
    let config = load_config(app, &mut db).await?;
    drop(db);
    let target = resolve_target(app, &config)?
        .ok_or_else(|| ApiError::new(400, "Chưa cấu hình đầy đủ Endpoint, Bucket và khóa Cloudflare R2."))?;

    let now = Utc::now();
    let vn = vietnam_time(now);
    let today_vn = vn.date_naive();
    let key = format!(
        "{}quiz-sp-backup-{}-{}.json",
        target.prefix,
        today_vn.format("%Y-%m-%d"),
        vn.format("%H%M%S")
    );

    let (bytes, total_rows) = super::build_snapshot_bytes(app).await?;
    let size_bytes = bytes.len();

    if let Err(err) = put_object(&app.http, &target, &key, bytes, "application/json").await {
        let state = R2BackupState {
            last_run_date_vn: None,
            last_run_at: Some(iso(now)),
            last_status: Some("error".to_owned()),
            last_key: None,
            last_size_bytes: None,
            last_total_rows: None,
            last_deleted_count: None,
            last_error: Some(err.to_string()),
        };
        let _ = save_state(app, &state).await;
        return Err(ApiError::new(502, format!("Không tải được bản sao lưu lên R2: {err}")));
    }

    // 7-day rolling weekly cleanup: prune backup files strictly older than retention_days.
    let mut deleted_count = 0usize;
    let mut prune_error: Option<String> = None;
    match list_objects(&app.http, &target, &target.prefix).await {
        Ok(objects) => {
            let stale = objects_to_prune(&objects, &target.prefix, today_vn, config.retention_days, Some(&key));
            for old_key in stale {
                match delete_object(&app.http, &target, &old_key).await {
                    Ok(()) => {
                        deleted_count += 1;
                        tracing::info!("Pruned expired R2 backup: {old_key}");
                    }
                    Err(err) => {
                        tracing::warn!("Failed to prune old R2 backup {old_key}: {err}");
                        prune_error = Some(format!("Không xóa được bản cũ {old_key}: {err}"));
                    }
                }
            }
        }
        Err(err) => {
            tracing::warn!("Could not list R2 backups for pruning: {err}");
            prune_error = Some(format!("Đã tải bản mới nhưng không liệt kê được bản cũ để dọn: {err}"));
        }
    }

    let state = R2BackupState {
        last_run_date_vn: Some(today_vn.format("%Y-%m-%d").to_string()),
        last_run_at: Some(iso(now)),
        last_status: Some("ok".to_owned()),
        last_key: Some(key.clone()),
        last_size_bytes: Some(size_bytes),
        last_total_rows: Some(total_rows),
        last_deleted_count: Some(deleted_count),
        last_error: prune_error,
    };
    save_state(app, &state).await?;

    if let Some(admin) = actor {
        let mut tx = app.db.begin().await?;
        audit::record(&mut tx, admin, "r2_backup_run").await?;
        tx.commit().await?;
    }

    tracing::info!(
        "Uploaded daily R2 backup {key} ({size_bytes} bytes, {total_rows} rows, pruned {deleted_count} old backups)"
    );
    Ok(json!({
        "message": "Đã sao lưu lên Cloudflare R2 thành công",
        "key": key,
        "size_bytes": size_bytes,
        "total_rows": total_rows,
        "deleted_count": deleted_count,
        "state": state,
    }))
}

async fn run_due_backup(app: &App) -> Result<(), String> {
    let mut db = app.db.acquire().await.map_err(|e| e.to_string())?;
    let config = load_config(app, &mut db).await.map_err(|e| e.to_string())?;
    if !config.enabled {
        return Ok(());
    }
    let state = load_state(&mut db).await.map_err(|e| e.to_string())?;
    drop(db);

    let vn = vietnam_time(Utc::now());
    if vn.hour() < config.schedule_hour_vn {
        return Ok(());
    }
    let today_str = vn.date_naive().format("%Y-%m-%d").to_string();
    if state.last_run_date_vn.as_deref() == Some(today_str.as_str()) {
        return Ok(());
    }
    if resolve_target(app, &config).ok().flatten().is_none() {
        return Ok(());
    }
    run_now(app, None).await.map(|_| ()).map_err(|e| format!("{e:?}"))
}

/// Runs once per day at `schedule_hour_vn` (default 03:00 UTC+7), uploading a full DB snapshot to R2
/// and pruning snapshots older than `retention_days` (default 7 days).
pub async fn r2_backup_worker(app: App) {
    // Wait briefly after startup so migrations and connections settle before first check.
    tokio::time::sleep(Duration::from_secs(30)).await;
    loop {
        if let Err(error) = run_due_backup(&app).await {
            tracing::error!("Scheduled R2 backup failed; will retry on next poll: {error}");
        }
        tokio::time::sleep(POLL_EVERY).await;
    }
}
