use super::{PreparedRound, SUBMIT_READY, answers, login, open_practice, submit_round, topic_url};
use crate::{
    integrations::{chrome::Browser, model},
    storage::{App, number, read_default, text, write_json},
};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    fs::{self, DirBuilder},
    os::unix::fs::DirBuilderExt,
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use url::Url;
use uuid::Uuid;

const TOPICS: &str = include_str!("../../assets/site/pass_topics.js");
const RESULTS_DIR: &str = "Luyện trên 80%";

pub struct Request {
    username: String,
    password: String,
    limit: u64,
}

impl Request {
    pub fn use_credentials(self, app: &mut App) {
        app.config["username"] = json!(self.username);
        app.config["password"] = json!(self.password);
    }
    pub fn parse(body: &Value) -> Result<Self> {
        let (username, password) = match (body.get("username"), body.get("password")) {
            (None, None) => text(&body["credentials"])
                .split_once(':')
                .context("Nhập tài khoản và mật khẩu trang học.")?,
            _ => (text(&body["username"]), text(&body["password"])),
        };
        let username = username.trim();
        if username.is_empty() {
            bail!("Nhập tài khoản trang học.");
        }
        if password.is_empty() {
            bail!("Nhập mật khẩu trang học.");
        }
        if username.len() > 250 || password.len() > 1024 {
            bail!("Tài khoản hoặc mật khẩu không hợp lệ.");
        }
        let limit = match body.get("maxRounds") {
            Some(value) => value
                .as_u64()
                .filter(|value| *value <= 9_007_199_254_740_991)
                .context("Giới hạn lượt phải là số nguyên không âm.")?,
            None => 20,
        };
        Ok(Self {
            username: username.into(),
            password: password.into(),
            limit,
        })
    }
}

#[derive(Deserialize)]
struct Topic {
    id: String,
    name: String,
    url: String,
    passed: Option<bool>,
    threshold: Option<f64>,
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
enum Phase {
    Waiting,
    AlreadyPassed,
    Unknown,
    Working,
    Passed,
    Limit,
    Stopped,
    Error,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TopicProgress {
    id: String,
    name: String,
    phase: Phase,
    threshold: Option<f64>,
    opened: u64,
    submitted: u64,
    best: Option<f64>,
    score_source: Option<String>,
    site_passed: Option<bool>,
    message: Option<String>,
}

impl From<&Topic> for TopicProgress {
    fn from(topic: &Topic) -> Self {
        Self {
            id: topic.id.clone(),
            name: topic.name.clone(),
            phase: match topic.passed {
                Some(true) => Phase::AlreadyPassed,
                Some(false) => Phase::Waiting,
                None => Phase::Unknown,
            },
            threshold: topic.threshold,
            opened: 0,
            submitted: 0,
            best: None,
            score_source: None,
            site_passed: topic.passed,
            message: None,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Job {
    status: &'static str,
    course: String,
    limit: u64,
    folder: String,
    topics: Vec<TopicProgress>,
    message: Option<String>,
}

pub(super) struct Profile(pub(super) PathBuf);

impl Profile {
    pub(super) fn create() -> Result<Self> {
        let directory = std::env::temp_dir().join(format!("ttdpt-pass-{}", Uuid::new_v4()));
        DirBuilder::new().mode(0o700).create(&directory)?;
        Ok(Self(directory))
    }
}
impl Drop for Profile {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn discover(app: &App, browser: &mut Browser) -> Result<Vec<Topic>> {
    browser.navigate(&topic_url(app)?)?;
    if browser.eval("!!document.querySelector('input[name=password]')")? == true {
        bail!("Chưa đăng nhập được tài khoản. Kiểm tra lại tài khoản và mật khẩu.");
    }
    let snapshot = browser
        .wait_for(TOPICS, Duration::from_secs(20))
        .context("Không đọc được danh sách bài luyện tập trên trang chủ đề.")?;
    let found = serde_json::from_value::<Vec<Topic>>(snapshot)?;
    let mut topics = Vec::new();
    for topic in found {
        if topic.id.is_empty() || !topic.id.bytes().all(|byte| byte.is_ascii_digit()) {
            continue;
        }
        let url = Url::parse(&topic.url)?;
        let same_topic = url
            .query_pairs()
            .any(|(key, value)| key == "id_learning_bit_khoa_hoc" && value == topic.id);
        let other_course = url
            .query_pairs()
            .any(|(key, value)| key == "id_khoa_hoc" && value != app.course);
        if url.origin() == app.site.origin()
            && same_topic
            && !other_course
            && !topics.iter().any(|seen: &Topic| seen.id == topic.id)
        {
            topics.push(topic);
        }
    }
    if topics.is_empty() {
        bail!("Không tìm thấy bài luyện tập mở trong khóa đã cấu hình.");
    }
    Ok(topics)
}

fn topic_app(app: &App, job: &Job, topic: &Topic) -> Result<App> {
    let mut local = app.clone();
    local.topic = topic.name.clone();
    local.topic_id = topic.id.clone();
    let name: String = topic
        .name
        .chars()
        .take(80)
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    local.results = app.results.join(&job.folder).join(format!(
        "{} - {}",
        topic.id,
        name.trim_end_matches(['.', ' '])
    ));
    local.tools = local.results.join(".tool");
    fs::create_dir_all(&local.tools)?;
    Ok(local)
}

fn save_attempt(app: &App, state: &mut Value, info: &Value) -> Result<()> {
    state["total_rounds"] = json!(number(&info["luot"]));
    write_json(&app.state_path(), state)?;
    fs::remove_file(app.pending())?;
    Ok(())
}

fn record_attempt(
    app: &App,
    browser: &mut Browser,
    progress: &mut TopicProgress,
    info: &Value,
) -> Result<()> {
    let score = info["diem"]
        .as_f64()
        .context("Trang chấm chưa có kết quả.")?;
    if progress.best.is_none_or(|previous| score > previous)
        || (progress.best == Some(score) && info["nguon_diem"] == "score_page")
    {
        progress.best = Some(score);
        progress.score_source = info["nguon_diem"].as_str().map(str::to_owned);
    }
    let minimum = progress.threshold.unwrap_or(80.0);
    if score > 80.0 && score >= minimum {
        let topic = discover(app, browser)?
            .into_iter()
            .find(|topic| topic.id == app.topic_id);
        progress.site_passed = topic.and_then(|topic| topic.passed);
        if progress.site_passed == Some(true) {
            progress.phase = Phase::Passed;
        } else {
            progress.message =
                Some("Điểm đã vượt mốc, đang chờ trang chủ đề xác nhận đã đạt.".into());
        }
    }
    app.log(format!(
        "{}: lượt {} có kết quả {score}%.",
        progress.name, progress.submitted
    ));
    Ok(())
}

fn work_topic(
    app: &App,
    browser: &mut Browser,
    topic: &Topic,
    index: usize,
    job: &mut Job,
    status_path: &std::path::Path,
    stop: &AtomicBool,
) -> Result<()> {
    let local = topic_app(app, job, topic)?;
    let mut bank = local.bank()?;
    let mut state = local.state()?;
    let previous: Value = if app.course == "8" {
        let name = match topic.id.as_str() {
            "31" => Some("Tổng quan"),
            "34" => Some("Xử lý dữ liệu"),
            "45" => Some("Xử lý dữ liệu (BT)"),
            _ => None,
        };
        if let Some(path) = app
            .results
            .parent()
            .zip(name)
            .map(|(root, name)| root.join(name).join("ngan_hang_cau_hoi.json"))
        {
            read_default(&path, || json!({})).unwrap_or_else(|error| {
                app.log(format!("Không đọc được ngân hàng tham khảo: {error}"));
                json!({})
            })
        } else {
            json!({})
        }
    } else {
        json!({})
    };
    let references = answers::reference_data(&local)?;
    let url = Url::parse(&topic.url)?;
    job.topics[index].phase = Phase::Working;
    write_json(status_path, job)?;
    app.log(format!("Tự vượt 80%: đang làm {}.", topic.name));
    while !stop.load(Ordering::Relaxed) {
        if job.limit > 0 && job.topics[index].opened >= job.limit {
            job.topics[index].phase = Phase::Limit;
            job.topics[index].message = Some("Đã hết số đề cho bài này.".into());
            break;
        }
        job.topics[index].opened += 1;
        let attempt = job.topics[index].opened;
        job.topics[index].message = Some(format!("Đang mở và lấy đáp án cho đề {attempt}."));
        write_json(status_path, job)?;

        let preparation = (|| -> Result<_> {
            let questions = open_practice(&local, browser, &url)?;
            if stop.load(Ordering::Relaxed) {
                return Ok(None);
            }
            browser
                .wait_for(SUBMIT_READY, Duration::from_secs(15))
                .context("Đề chưa sẵn sàng nộp.")?;
            let hints = answers::with_verified_history(&questions, &bank, &previous);
            let solutions = answers::solve(
                &local,
                &questions,
                &hints,
                &mut state,
                &references,
                None,
                stop,
            )?;
            if solutions.len() != questions.len() {
                bail!("Chưa đủ đáp án ({}/{}).", solutions.len(), questions.len());
            }
            Ok(Some((questions, solutions)))
        })();
        if stop.load(Ordering::Relaxed) {
            break;
        }
        let (questions, solutions) = match preparation {
            Ok(Some(prepared)) => prepared,
            Ok(None) => break,
            Err(error) if error.is::<model::EndpointError>() => return Err(error),
            Err(error) => {
                let message = format!("Bỏ qua đề {attempt}. {error}");
                app.log(&message);
                job.topics[index].message = Some(message);
                write_json(status_path, job)?;
                if job.limit == 0 || attempt < job.limit {
                    let delay = error
                        .downcast_ref::<model::RateLimited>()
                        .map_or(Duration::from_millis(1200), |limited| limited.0);
                    if !answers::wait_or_stop(delay, stop) {
                        break;
                    }
                }
                continue;
            }
        };
        let round = PreparedRound {
            questions: &questions,
            answers: solutions,
            question_check: None,
            score_optional: true,
        };
        job.topics[index].message = Some(format!(
            "Đề {} đã điền đủ, đang gửi và chờ website chấm.",
            job.topics[index].opened
        ));
        write_json(status_path, job)?;
        let Some((_, info)) = submit_round(&local, browser, round, &mut bank, &mut state, stop)?
        else {
            continue;
        };
        save_attempt(&local, &mut state, &info)?;
        let progress = &mut job.topics[index];
        progress.submitted += 1;
        progress.message = None;
        record_attempt(&local, browser, progress, &info)?;
        write_json(status_path, job)?;
        if matches!(job.topics[index].phase, Phase::Passed) {
            return Ok(());
        }
    }
    if stop.load(Ordering::Relaxed) {
        job.topics[index].phase = Phase::Stopped;
    }
    Ok(())
}

pub fn run(app: &App, request: Request, stop: &AtomicBool) -> Result<()> {
    let status_path = app.pass_path();
    let mut job = Job {
        status: "signing_in",
        course: app.course.clone(),
        limit: request.limit,
        folder: format!("{RESULTS_DIR}/{}", Uuid::new_v4().simple()),
        topics: Vec::new(),
        message: None,
    };
    write_json(&status_path, &job)?;
    let outcome = (|| -> Result<()> {
        let profile = Profile::create()?;
        let mut session = app.clone();
        session.profile = profile.0.clone();
        session.config["username"] = json!(request.username);
        session.config["password"] = json!(request.password);
        if stop.load(Ordering::Relaxed) {
            return Ok(());
        }
        let mut browser = Browser::launch(&session, false)?;
        let logged_in = login(&session, &mut browser);
        session.config["username"] = Value::Null;
        session.config["password"] = Value::Null;
        logged_in?;
        job.status = "scanning";
        write_json(&status_path, &job)?;
        let topics = discover(&session, &mut browser)?;
        job.topics = topics.iter().map(TopicProgress::from).collect();
        job.status = "running";
        write_json(&status_path, &job)?;
        for (index, topic) in topics.iter().enumerate() {
            if stop.load(Ordering::Relaxed) {
                break;
            }
            if topic.passed != Some(false) {
                continue;
            }
            if let Err(error) = work_topic(
                &session,
                &mut browser,
                topic,
                index,
                &mut job,
                &status_path,
                stop,
            ) {
                job.topics[index].phase = Phase::Error;
                job.topics[index].message = Some(error.to_string());
                app.log(format!("{}: {error:#}", topic.name));
                if error.is::<model::EndpointError>() {
                    return Err(error);
                }
            }
            write_json(&status_path, &job)?;
        }
        Ok(())
    })();

    job.status = match &outcome {
        Err(error) => {
            job.message = Some(error.to_string());
            "error"
        }
        Ok(()) if stop.load(Ordering::Relaxed) => "stopped",
        Ok(())
            if job
                .topics
                .iter()
                .all(|topic| matches!(topic.phase, Phase::AlreadyPassed | Phase::Passed)) =>
        {
            "complete"
        }
        Ok(()) => "incomplete",
    };
    write_json(&status_path, &job)?;
    outcome
}
