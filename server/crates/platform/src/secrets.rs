//! API keys and mail passwords typed by the administrator: encrypted, in their own file.
//!
//! The file lives outside the database and the public media, so neither a backup nor a
//! media listing can contain it. The encryption key is derived from the server secret.

use base64::Engine;
use fernet::Fernet;
use std::sync::{Mutex, PoisonError};
use std::{env, fs, io, path::Path};

use crate::config::Settings;
use crate::error::{ApiError, ApiResult};
use crate::security::sign_raw;

static WRITING: Mutex<()> = Mutex::new(());

fn cipher(secret_key: &str, context: &str) -> ApiResult<Fernet> {
    let key = sign_raw(secret_key, &format!("quiz-sp-integrations:{context}"));
    Fernet::new(&base64::engine::general_purpose::URL_SAFE.encode(key))
        .ok_or_else(|| ApiError::internal("bad cipher key"))
}

fn variable(context: &str) -> String {
    format!("INTEGRATION_{}_SECRET", context.to_uppercase())
}

fn lookup(file: &str, name: &str) -> Option<String> {
    file.lines().rev().find_map(|line| {
        let (key, value) = line.trim().trim_start_matches("export ").split_once('=')?;
        (key.trim() == name).then(|| value.trim().trim_matches(['\'', '"']).to_owned())
    })
}

/// The encrypted value, or `None` when nothing was saved.
fn stored(settings: &Settings, context: &str) -> Option<String> {
    let name = variable(context);
    let file = fs::read_to_string(&settings.integrations_env_file).unwrap_or_default();
    lookup(&file, &name)
        .or_else(|| env::var(&name).ok())
        .filter(|v| !v.is_empty())
}

pub fn is_stored(settings: &Settings, context: &str) -> bool {
    stored(settings, context).is_some()
}

pub fn read(settings: &Settings, context: &str) -> ApiResult<Option<String>> {
    let Some(encrypted) = stored(settings, context) else {
        return Ok(None);
    };
    let plain = cipher(&settings.secret_key, context)?
        .decrypt(&encrypted)
        .ok()
        .and_then(|b| String::from_utf8(b).ok());
    plain.map(Some).ok_or_else(|| {
        ApiError::new(
            503,
            "Không giải mã được thông tin tích hợp. Hãy nhập lại khóa/mật khẩu trong quản trị.",
        )
    })
}

pub fn write(settings: &Settings, context: &str, secret: &str) -> ApiResult<()> {
    let line = format!(
        "{}='{}'",
        variable(context),
        cipher(&settings.secret_key, context)?.encrypt(secret.as_bytes())
    );
    save_line(Path::new(&settings.integrations_env_file), &variable(context), &line).map_err(|e| {
        tracing::error!("Could not write the integration secrets: {e}");
        ApiError::new(
            503,
            "Không lưu được tệp cấu hình bí mật. Kiểm tra vùng lưu riêng của backend.",
        )
    })
}

fn save_line(path: &Path, name: &str, line: &str) -> io::Result<()> {
    use std::io::Write;
    use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt};
    let _guard = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    if let Some(folder) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::DirBuilder::new().recursive(true).mode(0o700).create(folder)?;
    }
    let current = fs::read_to_string(path).or_else(|e| {
        if e.kind() == io::ErrorKind::NotFound {
            Ok(String::new())
        } else {
            Err(e)
        }
    })?;
    let mut lines: Vec<&str> = current.lines().filter(|l| lookup(l, name).is_none()).collect();
    lines.push(line);
    // Write beside the file and rename, so a crash cannot leave half a secret.
    let temporary = path.with_extension("tmp");
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(&temporary)?;
    file.write_all((lines.join("\n") + "\n").as_bytes())?;
    file.sync_all()?;
    fs::rename(temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_both_quoting_styles_and_replaces_one_line() {
        assert_eq!(lookup("A='x=='\nB=\"y\"\n", "A").as_deref(), Some("x=="));
        assert_eq!(lookup("A='x'\nB=\"y\"\n", "B").as_deref(), Some("y"));
        let folder = env::temp_dir().join(format!("quiz-secrets-{}", uuid::Uuid::new_v4()));
        let path = folder.join("integrations.env");
        save_line(&path, "A", "A='1'").expect("write");
        save_line(&path, "B", "B='2'").expect("write");
        save_line(&path, "A", "A='3'").expect("write");
        assert_eq!(fs::read_to_string(&path).expect("read"), "B='2'\nA='3'\n");
        fs::remove_dir_all(folder).expect("clean up");
    }

    #[test]
    fn another_server_secret_cannot_decrypt() {
        let token = cipher("secret-one-secret-one-secret-one!", "ai")
            .expect("cipher")
            .encrypt(b"key");
        assert!(
            cipher("secret-two-secret-two-secret-two!", "ai")
                .expect("cipher")
                .decrypt(&token)
                .is_err()
        );
        assert!(
            cipher("secret-one-secret-one-secret-one!", "smtp")
                .expect("cipher")
                .decrypt(&token)
                .is_err()
        );
    }
}
