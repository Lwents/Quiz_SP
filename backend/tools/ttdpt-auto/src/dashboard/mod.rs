mod files;
mod quizsp;

use crate::{
    runner::{self, Options},
    storage::{App, Kpi, RunLock, list, number, read_default, text, unique, write_json},
};
use anyhow::{Result, bail};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    collections::VecDeque,
    env,
    fs::File,
    io::{Read, Seek, SeekFrom},
    net::{IpAddr, SocketAddr},
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};
use subtle::ConstantTimeEq;
use tiny_http::{Header, Method, Request, Response, ResponseBox, Server};
use url::Url;
use uuid::Uuid;

const INDEX: &str = include_str!("../../assets/dashboard/index.html");
const CLIENT: &str = include_str!("../../assets/dashboard/client.js");
const PAGE_POLICY: &str = "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; frame-src 'self'; connect-src 'self'; base-uri 'self'; object-src 'none'";

#[derive(Default)]
struct Control {
    stop: Option<Arc<AtomicBool>>,
    last_exit: Option<u8>,
    checking: bool,
    passing: bool,
    owner: Option<Uuid>,
    verification_id: Option<Uuid>,
    queued_passes: VecDeque<QueuedPass>,
    shutting_down: bool,
}

struct QueuedPass {
    owner: Uuid,
    app: App,
    request: runner::pass::Request,
}
struct Web {
    app: Arc<App>,
    control: Arc<Mutex<Control>>,
    auth: Option<Vec<u8>>,
    scoped: bool,
}

fn header(name: &str, value: &str) -> Header {
    Header::from_bytes(name, value).expect("valid header")
}
fn common(response: ResponseBox, content_type: &str) -> ResponseBox {
    response
        .with_header(header("Content-Type", content_type))
        .with_header(header("Cache-Control", "no-store"))
        .with_header(header("X-Content-Type-Options", "nosniff"))
        .with_header(header("Referrer-Policy", "no-referrer"))
}
fn bytes(status: u16, data: impl Into<Vec<u8>>, mime: &str) -> ResponseBox {
    common(
        Response::from_data(data).with_status_code(status).boxed(),
        mime,
    )
}
fn json_response(status: u16, body: Value) -> ResponseBox {
    bytes(status, body.to_string(), "application/json; charset=utf-8")
}
fn error(status: u16, reason: impl std::fmt::Display) -> ResponseBox {
    json_response(status, json!({"error":reason.to_string()}))
}
fn req_header<'a>(request: &'a Request, field: &'static str) -> Option<&'a str> {
    request
        .headers()
        .iter()
        .find(|h| h.field.equiv(field))
        .map(|h| h.value.as_str())
}
fn read_body(request: &mut Request) -> Result<Value> {
    let mut content = Vec::new();
    request.as_reader().take(8193).read_to_end(&mut content)?;
    if content.len() > 8192 {
        bail!("Yêu cầu quá lớn.");
    }
    let value: Value = if content.is_empty() {
        json!({})
    } else {
        serde_json::from_slice(&content)?
    };
    if !value.is_object() {
        bail!("Yêu cầu phải là một đối tượng JSON.");
    }
    Ok(value)
}
fn recent_log(path: &Path) -> Vec<String> {
    let Ok(mut file) = File::open(path) else {
        return Vec::new();
    };
    if let Ok(size) = file.metadata().map(|meta| meta.len()) {
        let _ = file.seek(SeekFrom::Start(size.saturating_sub(65536)));
    }
    let mut data = Vec::new();
    let _ = file.take(65_536).read_to_end(&mut data);
    let output = String::from_utf8_lossy(&data);
    let mut lines: Vec<_> = output.lines().rev().take(120).map(str::to_owned).collect();
    lines.reverse();
    lines
}

fn get_status(web: &Web) -> Result<Value> {
    let app = &web.app;
    let kpi = app.kpi()?;
    let state = app.state()?;
    let bank = app.bank()?;
    let unique = unique(&bank);
    let rows = list(&bank["cac_luot"]);
    let recent: Vec<_> = rows.iter().rev().take(12).map(|round| {
        let n = number(&round["luot"]);
        let s = round["diem"].as_f64().unwrap_or_default();
            json!({"round":n,"score":s,"scoreSource":round["nguon_diem"],"newCount":number(&round["so_cau_moi"]),"folder":format!("Lượt {n} - {s}%")})
    }).collect();
    let control = web.control.lock().unwrap();
    let pid = app.active_pid();
    let pending = app.pending().exists();
    Ok(
        json!({"running":pid.is_some(),"checking":control.checking,"passing":control.passing,"stopping":control.stop.as_ref().is_some_and(|stop| stop.load(Ordering::Relaxed)),
        "pid":pid,"lastExit":control.last_exit,"topic":app.topic,"expected":kpi.min_unique_questions,
        "unique":unique,"kpi":kpi,"kpiReached":!pending && kpi.reached(&state,unique),
        "totalRounds":number(&state["total_rounds"]).max(rows.len() as u64),"streak":kpi.streak(&state),
        "lastRound":state["last_round"],"pending":pending,"rounds":recent,"logs":recent_log(&app.log_path()),
        "questionCheck":read_default(&app.check_path(), || Value::Null)?,
        "passJob":read_default(&app.pass_path(), || Value::Null)?}),
    )
}

enum Work {
    Practice(Options),
    Pass(runner::pass::Request),
    Verify(runner::pass::Request),
}

fn launch(web: &Web, control: &mut Control, app: App, work: Work) -> Result<()> {
    let checking = matches!(&work, Work::Verify(_))
        || matches!(&work, Work::Practice(options) if options.check);
    let passing = matches!(&work, Work::Pass(_));
    let lock = if web.scoped {
        None
    } else {
        Some(RunLock::acquire(&app)?)
    };
    let stop = Arc::new(AtomicBool::new(false));
    let handle = Arc::clone(&stop);
    let shared = Arc::clone(&web.control);
    thread::Builder::new()
        .name("ttdpt-runner".into())
        .spawn(move || {
            let mut lock = lock;
            let (mut app, mut work, mut handle) = (app, work, handle);
            loop {
                let outcome = match work {
                    Work::Practice(options) => runner::run(&app, options, &handle),
                    Work::Pass(request) => runner::pass::run(&app, request, &handle),
                    Work::Verify(request) => {
                        runner::run_verification(app.clone(), request, &handle)
                    }
                };
                if let Err(error) = &outcome {
                    app.log(format!("LỖI: {error:#}"));
                }
                let mut control = shared.lock().unwrap();
                control.verification_id = None;
                if !control.shutting_down
                    && let Some(next) = control.queued_passes.pop_front()
                {
                    app = next.app;
                    work = Work::Pass(next.request);
                    handle = Arc::new(AtomicBool::new(false));
                    control.stop = Some(Arc::clone(&handle));
                    control.owner = Some(next.owner);
                    control.last_exit = None;
                    control.checking = false;
                    control.passing = true;
                    continue;
                }
                drop(lock.take());
                control.last_exit = Some(if outcome.is_ok() { 0 } else { 1 });
                control.stop = None;
                control.checking = false;
                control.passing = false;
                control.owner = None;
                break;
            }
        })?;
    control.stop = Some(stop);
    control.last_exit = None;
    control.checking = checking;
    control.passing = passing;
    Ok(())
}

fn dispatch(web: &Web, request: &mut Request) -> ResponseBox {
    if let Some(expected) = &web.auth {
        let valid = req_header(request, "Authorization")
            .and_then(|v| v.strip_prefix("Basic "))
            .and_then(|v| STANDARD.decode(v).ok())
            .is_some_and(|v| bool::from(v.ct_eq(expected)));
        if !valid {
            return error(401, "Cần đăng nhập dashboard.").with_header(header(
                "WWW-Authenticate",
                "Basic realm=\"TTDPT Auto\", charset=\"UTF-8\"",
            ));
        }
    }
    let host = req_header(request, "Host").unwrap_or("127.0.0.1");
    if web.auth.is_none() {
        let allowed = Url::parse(&format!("http://{host}/")).is_ok_and(|u| {
            matches!(u.host_str(), Some("127.0.0.1" | "localhost" | "[::1]"))
                && u.username().is_empty()
        });
        if !allowed {
            return error(403, "Địa chỉ dashboard không hợp lệ.");
        }
    }
    if request.method() == &Method::Post {
        if let Some(origin) = req_header(request, "Origin")
            && !["http://", "https://"]
                .iter()
                .any(|scheme| origin.strip_prefix(scheme) == Some(host))
        {
            return error(403, "Origin không hợp lệ.");
        }
        if !req_header(request, "Content-Type").is_some_and(|v| v.starts_with("application/json")) {
            return error(415, "Yêu cầu phải dùng JSON.");
        }
    }
    let Ok(url) = Url::parse(&format!("http://127.0.0.1{}", request.url())) else {
        return error(400, "Đường dẫn không hợp lệ.");
    };
    let part = url
        .query_pairs()
        .find(|(key, _)| key == "path")
        .map(|(_, value)| value.into_owned())
        .unwrap_or_default();
    if web.scoped {
        return quizsp::dispatch(web, request, url.path(), &part);
    }
    let app = &web.app;
    match (request.method(), url.path()) {
        (&Method::Get, "/") => bytes(200, INDEX, "text/html; charset=utf-8")
            .with_header(header("Content-Security-Policy", PAGE_POLICY)),
        (&Method::Get, "/client.js") => bytes(200, CLIENT, "text/javascript; charset=utf-8"),
        (&Method::Get, "/api/status") => {
            get_status(web).map_or_else(|err| error(500, err), |status| json_response(200, status))
        }
        (&Method::Get, "/api/files") => files::files(app, &part)
            .map_or_else(|err| error(400, err), |status| json_response(200, status)),
        (&Method::Get, "/api/file") => files::file(
            app,
            &part,
            url.query_pairs().any(|(k, v)| k == "download" && v == "1"),
        )
        .unwrap_or_else(|err| error(404, err)),
        (&Method::Get, "/api/archive") => {
            files::archive(app, &part).unwrap_or_else(|err| error(400, err))
        }
        (&Method::Post, "/api/stop" | "/api/check-question/stop" | "/api/pass/stop") => {
            let control = web.control.lock().unwrap();
            if url.path() == "/api/check-question/stop" && !control.checking {
                return error(409, "Không có phiên tìm câu đang chạy.");
            }
            if url.path() == "/api/pass/stop" && !control.passing {
                return error(409, "Không có phiên vượt 80% đang chạy.");
            }
            if let Some(stop) = control.stop.as_ref() {
                stop.store(true, Ordering::Relaxed);
                app.log("Yêu cầu dừng an toàn sau khi xử lý lượt đang nộp.");
                json_response(202, json!({"ok":true}))
            } else {
                error(409, "Không có runner Rust đang chạy.")
            }
        }
        (&Method::Post, "/api/kpi" | "/api/start" | "/api/check-question" | "/api/pass") => {
            let input = match read_body(request) {
                Ok(input) => input,
                Err(err) => return error(400, err),
            };
            let mut control = web.control.lock().unwrap();
            if control.stop.is_some() || app.active_pid().is_some() {
                return error(409, "Đang có runner hoạt động.");
            }
            if url.path() == "/api/pass" {
                if app.pending().exists() {
                    return error(409, "Dùng Chạy đến KPI để khôi phục lượt đang chờ lưu.");
                }
                let pass = match runner::pass::Request::parse(&input) {
                    Ok(pass) => pass,
                    Err(err) => return error(400, err),
                };
                return match launch(web, &mut control, (**app).clone(), Work::Pass(pass)) {
                    Ok(()) => json_response(202, json!({"ok":true})),
                    Err(err) => error(409, err),
                };
            }
            if url.path() == "/api/check-question" {
                if app.pending().exists() {
                    return error(409, "Dùng Chạy đến KPI để khôi phục lượt đang chờ lưu.");
                }
                let query = text(&input["query"]).trim();
                let answer = text(&input["answer"]).trim();
                let max = match input.get("maxRounds") {
                    Some(value) => match value.as_u64() {
                        Some(value) if value <= 9_007_199_254_740_991 => value,
                        _ => {
                            return error(
                                400,
                                "Số đề tối đa phải là số nguyên không âm. Nhập 0 để quét tới khi gặp câu.",
                            );
                        }
                    },
                    None => 20,
                };
                if !(3..=2000).contains(&query.chars().count()) || answer.chars().count() > 2000 {
                    return error(
                        400,
                        "Nhập câu từ 3 đến 2.000 ký tự và đáp án tối đa 2.000 ký tự.",
                    );
                }
                let job = json!({"id":Uuid::new_v4().to_string(),"query":query,"answer":answer,"maxRounds":max,"scanned":0,"status":"searching"});
                if let Err(err) = write_json(&app.check_path(), &job) {
                    return error(500, err);
                }
                let options = Options {
                    check: true,
                    ..Options::default()
                };
                return match launch(web, &mut control, (**app).clone(), Work::Practice(options)) {
                    Ok(()) => json_response(202, json!({"ok":true})),
                    Err(err) => error(409, err),
                };
            }
            if url.path() == "/api/kpi" || input.get("kpi").is_some() {
                let rules: Kpi = match serde_json::from_value(input["kpi"].clone()) {
                    Ok(rules) => rules,
                    Err(_) => return error(400, "Nhập đủ bốn giá trị KPI hợp lệ."),
                };
                if let Err(err) = rules.validate() {
                    return error(400, err);
                }
                match app.save_kpi(rules) {
                    Ok(rules) if url.path() == "/api/kpi" => {
                        return json_response(200, json!({"ok":true,"kpi":rules}));
                    }
                    Ok(_) => {}
                    Err(err) => return error(500, err),
                }
            }
            let options = Options {
                limit: number(&input["maxRounds"]).min(10_000),
                headed: input["headed"] == true,
                ..Options::default()
            };
            match launch(web, &mut control, (**app).clone(), Work::Practice(options)) {
                Ok(()) => json_response(202, json!({"ok":true})),
                Err(err) => error(409, err),
            }
        }
        _ => error(404, "Không tìm thấy."),
    }
}

pub fn serve(app: Arc<App>, scoped: bool) -> Result<()> {
    let host: IpAddr = env::var("TTDPT_DASHBOARD_HOST")
        .unwrap_or_else(|_| "127.0.0.1".into())
        .parse()?;
    let port: u16 = env::var("TTDPT_DASHBOARD_PORT")
        .unwrap_or_else(|_| "8766".into())
        .parse()?;
    let user = env::var("TTDPT_DASHBOARD_USER").unwrap_or_default();
    let password = env::var("TTDPT_DASHBOARD_PASSWORD").unwrap_or_default();
    if scoped && (user.is_empty() || password.len() < 32) {
        bail!("QuizSP cần mã kết nối nội bộ dài ít nhất 32 ký tự.");
    }
    if user.is_empty() != password.is_empty()
        || (!host.is_loopback() && (user.is_empty() || password.len() < 12))
    {
        bail!(
            "Đặt TTDPT_DASHBOARD_USER và TTDPT_DASHBOARD_PASSWORD. Truy cập ngoài máy cần mật khẩu từ 12 ký tự."
        );
    }
    let web = Arc::new(Web {
        app,
        control: Arc::new(Mutex::new(Control::default())),
        auth: (!user.is_empty()).then(|| format!("{user}:{password}").into_bytes()),
        scoped,
    });
    let server = Arc::new(
        Server::http(SocketAddr::new(host, port))
            .map_err(|e| anyhow::anyhow!("Mở dashboard: {e}"))?,
    );
    let shutdown = Arc::new(AtomicBool::new(false));
    signal_hook::flag::register(signal_hook::consts::SIGTERM, Arc::clone(&shutdown))?;
    signal_hook::flag::register(signal_hook::consts::SIGINT, Arc::clone(&shutdown))?;
    web.app.log(format!(
        "Dashboard Rust tại http://{}",
        server.server_addr()
    ));
    thread::scope(|scope| {
        for _ in 0..4 {
            let web = Arc::clone(&web);
            let server = Arc::clone(&server);
            let shutdown = Arc::clone(&shutdown);
            scope.spawn(move || {
                while !shutdown.load(Ordering::Relaxed) {
                    match server.recv_timeout(Duration::from_millis(500)) {
                        Ok(Some(mut request)) => {
                            let response = dispatch(&web, &mut request);
                            let _ = request.respond(response);
                        }
                        Ok(None) => {}
                        Err(_) => break,
                    }
                }
            });
        }
    });
    {
        let mut control = web.control.lock().unwrap();
        control.shutting_down = true;
        control.queued_passes.clear();
        if let Some(stop) = control.stop.as_ref() {
            stop.store(true, Ordering::Relaxed);
        }
    }
    while web.control.lock().unwrap().stop.is_some() {
        thread::sleep(Duration::from_millis(250));
    }
    Ok(())
}
