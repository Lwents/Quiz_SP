use super::{
    QueuedPass, Web, Work, error, files, json_response, launch, read_body, recent_log, req_header,
};
use crate::{
    runner::pass,
    storage::{App, read_default, text, write_json},
};
use anyhow::Result;
use serde_json::{Value, json};
use std::{fs, sync::atomic::Ordering};
use tiny_http::{Method, Request, ResponseBox};
use uuid::Uuid;

fn workspace(base: &App, owner: Uuid) -> Result<App> {
    let mut app = base.clone();
    let key = owner.to_string();
    app.results = base.results.join(&key);
    app.tools = base.tools.join(key);
    app.activity_log = app.tools.join("dashboard.log");
    fs::create_dir_all(&app.results)?;
    fs::create_dir_all(&app.tools)?;
    Ok(app)
}

fn configured(app: &App) -> bool {
    !app.ai_url.is_empty() && !app.ai_key.is_empty() && !app.ai_model.is_empty()
}

fn verification_workspace(mut app: App, id: Uuid) -> App {
    let name = id.to_string();
    app.tools = app.tools.join("verification").join(&name);
    app.results = app.results.join("Kiểm chứng").join(name);
    app
}

fn source_image(topic: &str, question_id: &str) -> Option<String> {
    let catalog: Value =
        serde_json::from_str(include_str!("../../assets/references/comp228.json")).ok()?;
    catalog["topics"][topic]
        .as_array()?
        .iter()
        .find(|question| question["id"] == question_id)?["images"]
        .as_array()?
        .first()?
        .as_str()
        .map(str::to_owned)
}

fn verify(web: &Web, app: App, owner: Uuid, request: &mut Request) -> ResponseBox {
    let Ok(input) = read_body(request) else {
        return error(400, "Yêu cầu kiểm chứng không hợp lệ.");
    };
    let Ok(id) = Uuid::parse_str(text(&input["jobId"])) else {
        return error(400, "Mã kiểm chứng không hợp lệ.");
    };
    let topic = text(&input["topicId"]);
    let source_question_id = text(&input["sourceQuestionId"]);
    let prompt = text(&input["prompt"]);
    let answer = text(&input["answer"]);
    let requires_image = input["requiresImage"].as_bool().unwrap_or(false);
    if !matches!(topic, "34" | "45")
        || source_question_id.is_empty()
        || !source_question_id.bytes().all(|b| b.is_ascii_digit())
        || prompt.trim().is_empty()
        || answer.trim().is_empty()
    {
        return error(400, "Thiếu thông tin câu hỏi Learning2ne1.");
    }
    let expected_image = if requires_image {
        match source_image(topic, source_question_id) {
            Some(image) => image,
            None => {
                return error(
                    422,
                    "Không xác định được ảnh gốc để đối chiếu câu hỏi an toàn.",
                );
            }
        }
    } else {
        String::new()
    };
    let credentials = match pass::Request::parse(&input) {
        Ok(value) => value,
        Err(err) => return error(400, err),
    };
    let mut app = verification_workspace(app, id);
    app.topic_id = topic.into();
    let mut control = web.control.lock().unwrap();
    if app.check_path().exists() {
        return json_response(202, json!({"ok": true}));
    }
    if control.stop.is_some() {
        return error(409, "Công cụ đang xử lý một phiên. Hãy thử lại sau.");
    }
    let job = json!({"id":id.to_string(),"query":prompt,"sourceQuestionId":source_question_id,
        "expectedPrompt":prompt,"expectedImageUrl":expected_image,"requiresImage":requires_image,"answer":answer,
        "maxRounds":20,"scanned":0,"status":"searching"});
    if fs::create_dir_all(&app.results).is_err()
        || fs::create_dir_all(&app.tools).is_err()
        || write_json(&app.check_path(), &job).is_err()
    {
        return error(500, "Không lưu được phiên kiểm chứng.");
    }
    match launch(web, &mut control, app.clone(), Work::Verify(credentials)) {
        Ok(()) => {
            control.owner = Some(owner);
            control.verification_id = Some(id);
            json_response(202, json!({"ok": true}))
        }
        Err(_) => {
            let _ = fs::remove_file(app.check_path());
            error(500, "Không khởi động được phiên kiểm chứng.")
        }
    }
}

fn verification_status(web: &Web, app: App, owner: Uuid, id: Uuid) -> Result<Value> {
    let app = verification_workspace(app, id);
    let mut job: Value = crate::storage::read_json(&app.check_path())?;
    let control = web.control.lock().unwrap();
    if job["status"] == "searching"
        && (control.owner != Some(owner) || control.verification_id != Some(id))
    {
        job["status"] = json!("interrupted");
    }
    if let Some(fields) = job.as_object_mut() {
        fields.remove("answer");
    }
    Ok(job)
}

fn status(web: &Web, app: &App, owner: Uuid) -> Result<Value> {
    let control = web.control.lock().unwrap();
    let current = control
        .stop
        .as_ref()
        .filter(|_| control.owner == Some(owner));
    let running = current.is_some();
    let pass_running = running && control.passing;
    let stopping = current.is_some_and(|stop| stop.load(Ordering::Relaxed));
    let queue_position = control
        .queued_passes
        .iter()
        .position(|entry| entry.owner == owner)
        .map(|index| index + 1);
    let mut job: Value = read_default(&app.pass_path(), || Value::Null)?;
    if pass_running && job["status"] == "queued" {
        job["status"] = json!("signing_in");
    } else if !pass_running
        && queue_position.is_none()
        && matches!(
            job["status"].as_str(),
            Some("queued" | "signing_in" | "scanning" | "running")
        )
    {
        job["status"] = json!("interrupted");
        job["message"] =
            json!("Phiên trước bị gián đoạn khi dịch vụ khởi động lại. Vui lòng gửi lại yêu cầu.");
    }
    drop(control);
    Ok(json!({
        "enabled": configured(app),
        "running": running,
        "stopping": stopping,
        "queuePosition": queue_position,
        "passJob": job,
        "logs": recent_log(&app.log_path()),
    }))
}

pub(super) fn dispatch(web: &Web, request: &mut Request, path: &str, part: &str) -> ResponseBox {
    let Some(owner) =
        req_header(request, "X-QuizSP-User").and_then(|value| Uuid::parse_str(value).ok())
    else {
        return error(400, "Thiếu tài khoản QuizSP hợp lệ.");
    };
    let app = match workspace(&web.app, owner) {
        Ok(app) => app,
        Err(_) => return error(500, "Không mở được thư mục kết quả."),
    };
    match (request.method(), path) {
        (&Method::Post, "/api/verify") => verify(web, app, owner, request),
        (&Method::Get, "/api/verify") => match Uuid::parse_str(part) {
            Ok(id) => verification_status(web, app, owner, id).map_or_else(
                |_| error(404, "Không tìm thấy phiên kiểm chứng."),
                |body| json_response(200, body),
            ),
            Err(_) => error(400, "Mã kiểm chứng không hợp lệ."),
        },
        (&Method::Get, "/api/status") => status(web, &app, owner).map_or_else(
            |_| error(500, "Không đọc được trạng thái phiên."),
            |body| json_response(200, body),
        ),
        (&Method::Get, "/api/files") => files::files(&app, part).map_or_else(
            |_| error(404, "Không tìm thấy thư mục."),
            |body| json_response(200, body),
        ),
        (&Method::Get, "/api/file") => files::file(&app, part, true)
            .unwrap_or_else(|_| error(404, "Không tìm thấy tệp hợp lệ.")),
        (&Method::Get, "/api/archive") => files::archive(&app, part)
            .unwrap_or_else(|_| error(404, "Không tìm thấy thư mục tải về.")),
        (&Method::Post, "/api/pass") => {
            if !configured(&app) {
                return error(503, "Công cụ chưa được cấu hình model.");
            }
            let Ok(input) = read_body(request) else {
                return error(400, "Thông tin đăng nhập không hợp lệ.");
            };
            if !matches!(input["maxRounds"].as_u64(), Some(1..=20)) {
                return error(400, "Chọn từ 1 đến 20 đề mỗi bài.");
            }
            let pass = match pass::Request::parse(&input) {
                Ok(pass) => pass,
                Err(err) => return error(400, err),
            };
            let mut control = web.control.lock().unwrap();
            if (control.passing && control.owner == Some(owner))
                || control
                    .queued_passes
                    .iter()
                    .any(|entry| entry.owner == owner)
            {
                return error(409, "Bạn đã có lượt đang chạy hoặc đang chờ.");
            }
            let queued = control.stop.is_some();
            let job_status = if queued { "queued" } else { "signing_in" };
            if write_json(
                &app.pass_path(),
                &json!({"status": job_status, "topics": []}),
            )
            .is_err()
            {
                return error(500, "Không lưu được yêu cầu làm bài.");
            }
            if queued {
                control.queued_passes.push_back(QueuedPass {
                    owner,
                    app,
                    request: pass,
                });
                return json_response(
                    202,
                    json!({"ok": true, "queuePosition": control.queued_passes.len()}),
                );
            }
            match launch(web, &mut control, app.clone(), Work::Pass(pass)) {
                Ok(()) => {
                    control.owner = Some(owner);
                    json_response(202, json!({"ok": true, "queuePosition": null}))
                }
                Err(_) => {
                    let _ = write_json(
                        &app.pass_path(),
                        &json!({
                            "status": "error", "topics": [], "message": "Không khởi động được công cụ."
                        }),
                    );
                    error(500, "Không khởi động được công cụ.")
                }
            }
        }
        (&Method::Post, "/api/pass/stop") => {
            let mut control = web.control.lock().unwrap();
            if let Some(index) = control
                .queued_passes
                .iter()
                .position(|entry| entry.owner == owner)
            {
                if write_json(
                    &app.pass_path(),
                    &json!({
                        "status": "stopped", "topics": [], "message": "Đã hủy lượt chờ."
                    }),
                )
                .is_err()
                {
                    return error(500, "Không hủy được lượt chờ.");
                }
                control.queued_passes.remove(index);
                return json_response(202, json!({"ok": true, "cancelled": true}));
            }
            let Some(stop) = control
                .stop
                .as_ref()
                .filter(|_| control.owner == Some(owner))
            else {
                return error(409, "Bạn chưa có phiên đang chạy.");
            };
            stop.store(true, Ordering::Relaxed);
            json_response(202, json!({"ok": true}))
        }
        _ => error(404, "Không tìm thấy chức năng."),
    }
}
