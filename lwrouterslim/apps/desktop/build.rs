use std::env;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

fn main() {
    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let assets_dir = manifest_dir.join("..").join("..").join("assets");
    let images_dir = assets_dir.join("images");
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let out_path = out_dir.join("embedded_assets.rs");

    println!("cargo:rerun-if-changed={}", images_dir.display());
    println!(
        "cargo:rerun-if-changed={}",
        assets_dir.join("networks").join("bai1.rsm").display()
    );
    println!(
        "cargo:rerun-if-changed={}",
        assets_dir.join("docs").join("howToHelp.txt").display()
    );

    let mut files = Vec::new();
    if let Ok(entries) = fs::read_dir(&images_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                    if matches!(
                        ext.to_ascii_lowercase().as_str(),
                        "png" | "gif" | "jpg" | "jpeg"
                    ) {
                        if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                            files.push((name.to_string(), fs::canonicalize(&path).unwrap_or(path)));
                        }
                    }
                }
            }
        }
    }
    files.sort_by(|a, b| a.0.cmp(&b.0));

    let mut out = fs::File::create(&out_path).unwrap();
    writeln!(
        out,
        "pub fn embedded_image(name: &str) -> Option<&'static [u8]> {{"
    )
    .unwrap();
    writeln!(out, "    match name {{").unwrap();
    for (name, abs_path) in &files {
        let p = abs_path.to_string_lossy().replace('\\', "/");
        writeln!(out, "        {:?} => Some(include_bytes!({:?})),", name, p).unwrap();
    }
    writeln!(out, "        _ => None,").unwrap();
    writeln!(out, "    }}").unwrap();
    writeln!(out, "}}").unwrap();

    let default_rsm = fs::canonicalize(assets_dir.join("networks").join("bai1.rsm"))
        .unwrap_or_else(|_| assets_dir.join("networks").join("bai1.rsm"));
    writeln!(
        out,
        "pub const EMBEDDED_DEFAULT_RSM: &str = include_str!({:?});",
        default_rsm.to_string_lossy().replace('\\', "/")
    )
    .unwrap();

    let howto = fs::canonicalize(assets_dir.join("docs").join("howToHelp.txt"))
        .unwrap_or_else(|_| assets_dir.join("docs").join("howToHelp.txt"));
    writeln!(
        out,
        "pub const EMBEDDED_HOW_TO_HELP: &str = include_str!({:?});",
        howto.to_string_lossy().replace('\\', "/")
    )
    .unwrap();
}
