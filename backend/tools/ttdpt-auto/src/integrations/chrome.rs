use crate::storage::{App, text};
use anyhow::{Context, Result, bail};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{
    fs,
    net::TcpStream,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tungstenite::{Message, WebSocket, stream::MaybeTlsStream};
use url::Url;

const COMMAND_TIMEOUT: Duration = Duration::from_secs(95);

#[derive(Debug)]
pub struct DialogOpened;

impl std::fmt::Display for DialogOpened {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Trang mở hộp thoại trong Chrome.")
    }
}

impl std::error::Error for DialogOpened {}

pub struct Browser {
    process: Child,
    circuit: WebSocket<MaybeTlsStream<TcpStream>>,
    command_id: u64,
}

fn executable(app: &App) -> Result<PathBuf> {
    if let Some(value) = app.config["browser_executable"]
        .as_str()
        .filter(|v| !v.is_empty())
    {
        return Ok(value.into());
    }
    for name in [
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
    ] {
        for dir in std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()) {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }
    bail!("Chưa tìm thấy Chrome hoặc Chromium. Đặt browser_executable trong cấu hình.");
}

impl Browser {
    pub fn launch(app: &App, headed: bool) -> Result<Self> {
        fs::create_dir_all(&app.profile)?;
        let info_path = app.profile.join("DevToolsActivePort");
        let _ = fs::remove_file(&info_path);
        let mut command = Command::new(executable(app)?);
        command
            .args([
                "--remote-debugging-address=127.0.0.1",
                "--remote-debugging-port=0",
                "--disable-dev-shm-usage",
                "--no-first-run",
                "--no-default-browser-check",
                "--window-size=1365,900",
                "--lang=vi",
            ])
            .arg(format!("--user-data-dir={}", app.profile.display()));
        if !headed {
            command.arg("--headless=new");
        }
        if std::env::var_os("TTDPT_CHROME_NO_SANDBOX").is_some() {
            command.arg("--no-sandbox");
        }
        let mut process = command
            .arg("about:blank")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("Khởi động Chrome")?;
        let result = (|| -> Result<_> {
            let start = Instant::now();
            let http = reqwest::blocking::Client::builder()
                .no_proxy()
                .timeout(Duration::from_secs(2))
                .build()?;
            loop {
                if let Some(status) = process.try_wait()? {
                    bail!(
                        "Chrome thoát ngay ({status}). Kiểm tra browser_executable và hồ sơ Chrome."
                    );
                }
                if let Ok(info) = fs::read_to_string(&info_path)
                    && let Some(port) = info.lines().next().and_then(|p| p.parse::<u16>().ok())
                    && let Ok(response) = http
                        .get(format!("http://127.0.0.1:{port}/json/list"))
                        .send()
                    && let Ok(targets) = response.json::<Vec<Value>>()
                    && let Some(address) = targets
                        .iter()
                        .find(|t| t["type"] == "page")
                        .and_then(|t| t["webSocketDebuggerUrl"].as_str())
                {
                    let (mut circuit, _) = tungstenite::connect(address)?;
                    if let MaybeTlsStream::Plain(stream) = circuit.get_mut() {
                        stream.set_write_timeout(Some(Duration::from_secs(8)))?;
                    }
                    return Ok(circuit);
                }
                if start.elapsed() > Duration::from_secs(20) {
                    bail!("Chrome chưa mở cổng điều khiển.");
                }
                thread::sleep(Duration::from_millis(110));
            }
        })();
        match result {
            Ok(circuit) => {
                let mut browser = Self {
                    process,
                    circuit,
                    command_id: 0,
                };
                browser.call("Page.enable", json!({}))?;
                browser.call(
                    "Emulation.setDeviceMetricsOverride",
                    json!({
                        "width": 1365, "height": 900, "deviceScaleFactor": 1, "mobile": false,
                    }),
                )?;
                Ok(browser)
            }
            Err(error) => {
                let _ = process.kill();
                let _ = process.wait();
                Err(error)
            }
        }
    }

    fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        self.call_before(method, params, Instant::now() + COMMAND_TIMEOUT)
    }

    fn call_before(&mut self, method: &str, params: Value, deadline: Instant) -> Result<Value> {
        if Instant::now() >= deadline {
            bail!("Hết thời gian chờ Chrome.");
        }
        self.command_id += 1;
        let id = self.command_id;
        self.circuit.send(Message::text(
            json!({"id": id, "method": method, "params": params}).to_string(),
        ))?;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                bail!("Hết thời gian chờ Chrome.");
            }
            if let MaybeTlsStream::Plain(stream) = self.circuit.get_mut() {
                stream.set_read_timeout(Some(remaining))?;
            }
            match self.circuit.read()? {
                Message::Text(message) => {
                    let value: Value = serde_json::from_str(message.as_str())?;
                    if value["method"] == "Page.javascriptDialogOpening" {
                        return Err(DialogOpened.into());
                    }
                    if value["id"].as_u64() != Some(id) {
                        continue;
                    }
                    if !value["error"].is_null() {
                        bail!("{method}: {}", text(&value["error"]["message"]));
                    }
                    return Ok(value["result"].clone());
                }
                Message::Close(_) => bail!("Chrome đã đóng phiên điều khiển."),
                _ => {}
            }
        }
    }

    pub fn eval(&mut self, script: &str) -> Result<Value> {
        self.eval_before(script, Instant::now() + COMMAND_TIMEOUT)
    }

    fn eval_before(&mut self, script: &str, deadline: Instant) -> Result<Value> {
        let output = self.call_before("Runtime.evaluate", json!({
            "expression": script, "returnByValue": true, "awaitPromise": true, "userGesture": true
        }), deadline)?;
        if let Some(exception) = output.get("exceptionDetails") {
            let message = exception["exception"]["description"]
                .as_str()
                .or_else(|| exception["text"].as_str())
                .unwrap_or("Không thực thi được trên trang.");
            bail!("{message}");
        }
        Ok(output["result"]["value"].clone())
    }

    pub fn wait_for(&mut self, script: &str, timeout: Duration) -> Result<Value> {
        let deadline = Instant::now() + timeout;
        let mut last_error = None;
        while Instant::now() < deadline {
            match self.eval_before(script, deadline) {
                Ok(value) if !value.is_null() && value != Value::Bool(false) => return Ok(value),
                Err(error) if error.is::<DialogOpened>() => return Err(error),
                Err(error) => last_error = Some(error),
                _ => {}
            }
            thread::sleep(
                Duration::from_millis(240).min(deadline.saturating_duration_since(Instant::now())),
            );
        }
        if let Some(error) = last_error {
            bail!("Chờ trang quá lâu: {error}");
        }
        bail!(
            "Trang chưa có nội dung yêu cầu sau {} giây.",
            timeout.as_secs()
        );
    }

    pub fn navigate(&mut self, url: &Url) -> Result<()> {
        let path = url.path().to_ascii_lowercase();
        if path.contains("question_feedback") || path.contains("lichsu_causai") {
            bail!("Đường dẫn nằm ngoài quy trình luyện tập.");
        }
        let nav = self.call("Page.navigate", json!({"url": url.as_str()}))?;
        if let Some(error) = nav["errorText"].as_str() {
            bail!("Mở trang: {error}");
        }
        let previous = self.call("Page.getFrameTree", json!({})).ok();
        if let Some(loader) = nav["loaderId"].as_str()
            && previous
                .as_ref()
                .and_then(|v| v["frameTree"]["frame"]["loaderId"].as_str())
                != Some(loader)
        {
            let started = Instant::now();
            loop {
                let tree = self.call("Page.getFrameTree", json!({}))?;
                if tree["frameTree"]["frame"]["loaderId"].as_str() == Some(loader) {
                    break;
                }
                if started.elapsed() > Duration::from_secs(50) {
                    bail!("Trang không tải xong.");
                }
                thread::sleep(Duration::from_millis(150));
            }
        }
        self.wait_for(
            "document.readyState !== 'loading' && !!document.body",
            Duration::from_secs(55),
        )?;
        Ok(())
    }

    pub fn screenshot(&mut self, file: &Path, clip: Option<Value>) -> Result<()> {
        let clip = match clip {
            Some(clip) => clip,
            None => {
                let size = self.call("Page.getLayoutMetrics", json!({}))?;
                let size = &size["cssContentSize"];
                json!({"x":0, "y":0, "width":size["width"], "height":size["height"], "scale":1})
            }
        };
        let data = self.call(
            "Page.captureScreenshot",
            json!({
                "format":"png", "fromSurface":true, "captureBeyondViewport":true, "clip":clip
            }),
        )?;
        fs::write(file, STANDARD.decode(text(&data["data"]))?).context("Ghi ảnh chụp")?;
        Ok(())
    }
}

impl Drop for Browser {
    fn drop(&mut self) {
        let _ = self.call_before(
            "Browser.close",
            json!({}),
            Instant::now() + Duration::from_secs(1),
        );
        let deadline = Instant::now() + Duration::from_secs(3);
        while Instant::now() < deadline {
            if matches!(self.process.try_wait(), Ok(Some(_))) {
                return;
            }
            thread::sleep(Duration::from_millis(100));
        }
        let _ = self.process.kill();
        let _ = self.process.wait();
    }
}
