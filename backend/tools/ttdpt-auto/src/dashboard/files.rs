use super::{common, header};
use crate::storage::App;
use anyhow::{Context, Result, bail};
use flate2::{Compression, write::GzEncoder};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use serde_json::{Value, json};
use std::{
    env,
    fs::{self, File},
    io::Seek,
    path::{Component, Path, PathBuf},
};
use tiny_http::{Header, Response, ResponseBox};
use uuid::Uuid;

fn safe_target(app: &App, part: &str) -> Result<(PathBuf, PathBuf)> {
    let root = app.results.canonicalize()?;
    let relative = Path::new(part);
    if relative.components().any(|component| match component {
        Component::Normal(piece) => piece.to_string_lossy().starts_with('.'),
        _ => true,
    }) {
        bail!("Đường dẫn nằm ngoài thư mục kết quả.");
    }
    let mut path = root.clone();
    for segment in relative.components() {
        path.push(segment);
        if fs::symlink_metadata(&path)?.file_type().is_symlink() {
            bail!("Không hỗ trợ liên kết tượng trưng trong kết quả.");
        }
    }
    let path = path.canonicalize()?;
    if !path.starts_with(&root) {
        bail!("Đường dẫn nằm ngoài thư mục kết quả.");
    }
    Ok((root, path))
}
pub(super) fn files(app: &App, part: &str) -> Result<Value> {
    let (root, path) = safe_target(app, part)?;
    let mut entries = Vec::new();
    for entry in fs::read_dir(&path)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let metadata = fs::symlink_metadata(entry.path())?;
        if !metadata.is_dir() && !metadata.is_file() {
            continue;
        }
        let relative = entry
            .path()
            .strip_prefix(&root)?
            .to_string_lossy()
            .into_owned();
        let modified: chrono::DateTime<chrono::Utc> = metadata.modified()?.into();
        entries.push((metadata.is_dir(), name.clone(), json!({
            "name":name,"path":relative,"type":if metadata.is_dir() {"dir"} else {"file"},
            "size":if metadata.is_dir() {0} else {metadata.len()},"modified":modified.to_rfc3339(),
        })));
    }
    entries.sort_by(|a, b| {
        fn round(s: &str) -> Option<u64> {
            s.strip_prefix("Lượt ")?
                .split_whitespace()
                .next()?
                .parse()
                .ok()
        }
        b.0.cmp(&a.0)
            .then_with(|| match (round(&a.1), round(&b.1)) {
                (Some(a), Some(b)) => b.cmp(&a),
                _ => a.1.cmp(&b.1),
            })
    });
    Ok(
        json!({"path":path.strip_prefix(root)?.to_string_lossy(),"rootName":app.topic,
        "entries":entries.into_iter().map(|(_,_,item)|item).collect::<Vec<_>>()}),
    )
}
fn disposition(mode: &str, name: &str) -> Header {
    header(
        "Content-Disposition",
        &format!(
            "{mode}; filename*=UTF-8''{}",
            utf8_percent_encode(name, NON_ALPHANUMERIC)
        ),
    )
}
pub(super) fn file(app: &App, part: &str, download: bool) -> Result<ResponseBox> {
    let (_, path) = safe_target(app, part)?;
    let file = File::open(&path)?;
    let metadata = file.metadata()?;
    if !metadata.is_file() || metadata.len() > 80 * 1024 * 1024 {
        bail!("Tệp không hợp lệ hoặc vượt 80 MB.");
    }
    let guessed = mime_guess::from_path(&path).first_or_octet_stream();
    let ext = path
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let (mime, render) = match ext.as_str() {
        "html" | "htm" => ("text/html; charset=utf-8", true),
        "txt" | "md" => ("text/plain; charset=utf-8", true),
        "json" => ("application/json; charset=utf-8", true),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "pdf" => (guessed.essence_str(), true),
        _ => ("application/octet-stream", false),
    };
    let mode = if download || !render {
        "attachment"
    } else {
        "inline"
    };
    let name = path
        .file_name()
        .context("Tên tệp không hợp lệ.")?
        .to_string_lossy();
    let response =
        common(Response::from_file(file).boxed(), mime).with_header(disposition(mode, &name));
    if ext == "html" || ext == "htm" {
        Ok(response.with_header(header("Content-Security-Policy", FILE_POLICY)))
    } else {
        Ok(response)
    }
}
fn append_dir<W: std::io::Write>(
    archive: &mut tar::Builder<W>,
    path: &Path,
    name: &Path,
    depth: u8,
) -> Result<()> {
    if depth > 32 {
        bail!("Thư mục kết quả quá sâu.");
    }
    archive.append_dir(name, path)?;
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        if entry.file_name().to_string_lossy().starts_with('.') {
            continue;
        }
        let kind = entry.file_type()?;
        let target = name.join(entry.file_name());
        if kind.is_dir() {
            append_dir(archive, &entry.path(), &target, depth + 1)?;
        } else if kind.is_file() {
            archive.append_path_with_name(entry.path(), target)?;
        }
    }
    Ok(())
}
pub(super) fn archive(app: &App, part: &str) -> Result<ResponseBox> {
    let (root, path) = safe_target(app, part)?;
    if path == root || !path.is_dir() {
        bail!("Chọn một thư mục con để tải.");
    }
    let name = path.file_name().context("Tên thư mục không hợp lệ.")?;
    let temp = env::temp_dir().join(format!("ttdpt-{}.tar.gz", Uuid::new_v4()));
    let result = (|| -> Result<_> {
        let file = fs::OpenOptions::new()
            .create_new(true)
            .read(true)
            .write(true)
            .open(&temp)?;
        fs::remove_file(&temp)?;
        let mut pack = tar::Builder::new(GzEncoder::new(file, Compression::fast()));
        append_dir(&mut pack, &path, Path::new(name), 0)?;
        let mut file = pack.into_inner()?.finish()?;
        file.rewind()?;
        Ok(
            common(Response::from_file(file).boxed(), "application/gzip").with_header(disposition(
                "attachment",
                &format!("{}.tar.gz", name.to_string_lossy()),
            )),
        )
    })();
    if temp.exists() {
        let _ = fs::remove_file(temp);
    }
    result
}

const FILE_POLICY: &str = "sandbox; default-src 'none'; img-src https: http: data:; style-src https: http: 'unsafe-inline'; font-src https: http: data:; form-action 'none'; frame-ancestors 'self'";
