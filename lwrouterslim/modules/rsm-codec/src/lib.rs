mod parser;
mod writer;

pub use parser::{load_rsm_file, parse_rsm_xml};
pub use writer::{save_rsm_file, serialize_rsm_xml};

#[derive(Debug, Clone)]
pub struct CodecError(pub String);

impl std::fmt::Display for CodecError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl std::error::Error for CodecError {}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn test_parse_all_original_rsm_files_and_roundtrip() {
        let net_dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("assets")
            .join("networks");
        if !net_dir.exists() {
            return;
        }
        let mut count = 0usize;
        let mut stack = vec![net_dir];
        while let Some(dir) = stack.pop() {
            for entry in std::fs::read_dir(&dir).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    stack.push(path);
                } else if path
                    .extension()
                    .and_then(|s| s.to_str())
                    .map(|s| s.eq_ignore_ascii_case("rsm"))
                    .unwrap_or(false)
                {
                    let net = load_rsm_file(&path)
                        .unwrap_or_else(|e| panic!("Failed to parse {}: {}", path.display(), e));
                    assert!(
                        !net.name.is_empty(),
                        "Empty network name in {}",
                        path.display()
                    );
                    // Round-trip serialize and re-parse!
                    let xml = serialize_rsm_xml(&net)
                        .unwrap_or_else(|e| panic!("Serialize failed {}: {}", path.display(), e));
                    let net2 = parse_rsm_xml(&xml)
                        .unwrap_or_else(|e| panic!("Re-parse failed {}: {}", path.display(), e));
                    assert_eq!(
                        net.devices.len(),
                        net2.devices.len(),
                        "Device count mismatch on {}",
                        path.display()
                    );
                    assert_eq!(
                        net.connections.len(),
                        net2.connections.len(),
                        "Connection count mismatch on {}",
                        path.display()
                    );
                    count += 1;
                }
            }
        }
        assert!(count >= 50, "Expected >= 50 .rsm files, parsed {}", count);
    }
}
