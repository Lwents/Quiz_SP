use anyhow::{Context, Result, bail};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    env,
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};
use uuid::Uuid;

fn home() -> PathBuf {
    env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| ".".into())
}
fn expand(value: &str) -> PathBuf {
    if let Some(relative) = value
        .strip_prefix("~/")
        .or_else(|| value.strip_prefix("$HOME/"))
    {
        home().join(relative)
    } else {
        value.into()
    }
}

#[derive(Clone)]
pub struct App {
    pub config: Value,
    pub site: url::Url,
    pub topic: String,
    pub course: String,
    pub topic_id: String,
    pub results: PathBuf,
    pub tools: PathBuf,
    pub activity_log: PathBuf,
    pub profile: PathBuf,
    pub reference: PathBuf,
    pub expected: u64,
    pub ai_url: String,
    pub ai_key: String,
    pub ai_model: String,
}
fn value_string(v: &Value, fallback: &str) -> String {
    v.as_str()
        .map(str::to_owned)
        .or_else(|| v.is_number().then(|| v.to_string()))
        .unwrap_or_else(|| fallback.into())
}

impl App {
    pub fn load() -> Result<Self> {
        let path = env::var_os("TTDPT_AUTO_CONFIG")
            .map(PathBuf::from)
            .unwrap_or_else(|| home().join(".config/ttdpt-auto/config.json"));
        let config: Value =
            read_json(&path).with_context(|| format!("Đọc cấu hình {}", path.display()))?;
        let value = |key: &str, default: &str| value_string(&config[key], default);
        let output = expand(&value("out_dir", "/mnt/d/TTDPT"));
        let topic = value("topic_name", "Tổng quan");
        if Path::new(&topic).components().count() != 1 || topic == "." || topic == ".." {
            bail!("Tên chủ đề phải là tên một thư mục.");
        }
        let results = output.join(&topic);
        let tools = output.join("_cong_cu");
        fs::create_dir_all(&results)?;
        fs::create_dir_all(&tools)?;
        let ai_var = |name: &str, key: &str| env::var(name).unwrap_or_else(|_| value(key, ""));
        Ok(Self {
            site: url::Url::parse(&value("site", "https://www.learning2ne1.com"))?,
            topic,
            course: value("course_id", "8"),
            topic_id: value("topic_id", "31"),
            results,
            activity_log: tools.join("dashboard.log"),
            tools,
            profile: expand(&value(
                "user_data_dir",
                "~/.local/share/ttdpt-auto/chrome-profile",
            )),
            reference: expand(&value("reference_answers", "~/all_db_questions.json")),
            expected: value("expected_total_questions", "187").parse()?,
            ai_url: ai_var("TTDPT_AI_BASE_URL", "ai_base_url"),
            ai_key: ai_var("TTDPT_AI_API_KEY", "ai_api_key"),
            ai_model: ai_var("TTDPT_AI_MODEL", "ai_model"),
            config,
        })
    }
    pub fn bank_path(&self) -> PathBuf {
        self.results.join("ngan_hang_cau_hoi.json")
    }
    pub fn state_path(&self) -> PathBuf {
        self.tools.join("tu_dong_trang_thai.json")
    }
    pub fn pending(&self) -> PathBuf {
        self.tools.join("ttdpt_pending.json")
    }
    pub fn check_path(&self) -> PathBuf {
        self.tools.join("ttdpt_question_check.json")
    }
    pub fn lock_path(&self) -> PathBuf {
        self.tools.join("tu_dong_luyen_tap.lock")
    }
    pub fn log_path(&self) -> PathBuf {
        self.activity_log.clone()
    }
    pub fn pass_path(&self) -> PathBuf {
        self.tools.join("ttdpt_pass_job.json")
    }
    pub fn bank(&self) -> Result<Value> {
        read_default(
            &self.bank_path(),
            || json!({"chu_de": self.topic, "cac_luot": [], "cau_hoi": {}}),
        )
    }
    pub fn state(&self) -> Result<Value> {
        read_default(
            &self.state_path(),
            || json!({"known_correct": {}, "wrong_answers": {}}),
        )
    }
    pub fn log(&self, message: impl AsRef<str>) {
        let message = message.as_ref();
        println!("{message}");
        if let Ok(mut file) = OpenOptions::new()
            .create(true)
            .append(true)
            .open(self.log_path())
        {
            let entry = format!("{} {message}\n", now());
            let _ = file.write_all(entry.as_bytes());
        }
    }
    pub fn kpi(&self) -> Result<Kpi> {
        let rules = read_default(&self.tools.join("ttdpt_kpi.json"), || Kpi {
            consecutive_rounds: 5,
            min_score: 100.0,
            max_new_questions: 0,
            min_unique_questions: self.expected,
            revision: None,
        })?;
        rules.validate()?;
        Ok(rules)
    }
    pub fn save_kpi(&self, mut next: Kpi) -> Result<Kpi> {
        next.validate()?;
        let old = self.kpi()?;
        next.revision = old.revision.clone();
        if next == old {
            return Ok(old);
        }
        next.revision = Some(Uuid::new_v4().to_string());
        write_json(&self.tools.join("ttdpt_kpi.json"), &next)?;
        Ok(next)
    }
    pub fn active_pid(&self) -> Option<u32> {
        let pid: u32 = fs::read_to_string(self.lock_path())
            .ok()?
            .trim()
            .parse()
            .ok()?;
        (pid > 1 && Path::new("/proc").join(pid.to_string()).exists()).then_some(pid)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Kpi {
    pub consecutive_rounds: u64,
    pub min_score: f64,
    pub max_new_questions: u64,
    pub min_unique_questions: u64,
    #[serde(default)]
    pub revision: Option<String>,
}
impl Kpi {
    pub fn validate(&self) -> Result<()> {
        if self.consecutive_rounds == 0 {
            bail!("Số lượt liên tiếp phải từ 1 trở lên.");
        }
        if !(0.0..=100.0).contains(&self.min_score) {
            bail!("Điểm tối thiểu phải từ 0 đến 100%.");
        }
        Ok(())
    }
    pub fn streak(&self, state: &Value) -> u64 {
        if state["kpi_revision"].as_str() == self.revision.as_deref() {
            number(&state["perfect_zero_new_streak"])
        } else {
            0
        }
    }
    pub fn reached(&self, state: &Value, unique: u64) -> bool {
        self.streak(state) >= self.consecutive_rounds && unique >= self.min_unique_questions
    }
}
pub fn now() -> String {
    Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}
pub fn number(v: &Value) -> u64 {
    v.as_u64().unwrap_or(0)
}
pub fn text(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}
pub fn list(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}
pub fn unique(bank: &Value) -> u64 {
    bank["cau_hoi"]
        .as_object()
        .map_or(0, |rows| rows.len() as u64)
}

pub fn read_json<T: serde::de::DeserializeOwned>(path: &Path) -> Result<T> {
    Ok(serde_json::from_slice(&fs::read(path)?)?)
}
pub fn read_default<T: serde::de::DeserializeOwned>(
    path: &Path,
    default: impl FnOnce() -> T,
) -> Result<T> {
    match fs::read(path) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes)
            .with_context(|| format!("Đọc JSON {}", path.display()))?),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(default()),
        Err(error) => Err(error.into()),
    }
}
pub fn write_json(path: &Path, value: &impl Serialize) -> Result<()> {
    let temp = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let result = (|| -> Result<()> {
        let mut file = fs::File::create(&temp)?;
        let mut bytes = serde_json::to_vec_pretty(value)?;
        bytes.push(b'\n');
        file.write_all(&bytes)?;
        file.sync_data()?;
        fs::rename(&temp, path)?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result.with_context(|| format!("Lưu {}", path.display()))
}
pub struct RunLock(PathBuf);
impl RunLock {
    pub fn acquire(app: &App) -> Result<Self> {
        let path = app.lock_path();
        for _ in 0..3 {
            match OpenOptions::new().write(true).create_new(true).open(&path) {
                Ok(mut file) => {
                    file.write_all(std::process::id().to_string().as_bytes())?;
                    return Ok(Self(path));
                }
                Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                    if let Some(pid) = app.active_pid() {
                        bail!("Runner đang hoạt động (PID {pid}).");
                    }
                    // A writer may still be publishing its PID.
                    let old = fs::metadata(&path)
                        .and_then(|m| m.modified())
                        .ok()
                        .and_then(|t| t.elapsed().ok())
                        .is_some_and(|age| age.as_secs() >= 2);
                    if old && app.active_pid().is_none() {
                        let _ = fs::remove_file(&path);
                    }
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }
                Err(error) => return Err(error.into()),
            }
        }
        bail!("Không lấy được khóa chạy.");
    }
}
impl Drop for RunLock {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn changed_rules_do_not_reuse_previous_streak() {
        let mut kpi = Kpi {
            consecutive_rounds: 3,
            min_score: 90.0,
            max_new_questions: 0,
            min_unique_questions: 4,
            revision: Some("before".into()),
        };
        let state = json!({"kpi_revision":"before","perfect_zero_new_streak":3});
        assert!(kpi.reached(&state, 4));
        assert!(!kpi.reached(&state, 3));
        kpi.revision = Some("after".into());
        assert_eq!(kpi.streak(&state), 0);
    }
}
