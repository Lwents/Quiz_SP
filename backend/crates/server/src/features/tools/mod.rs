//! Authenticated bridge to the private COMP228 worker.
use crate::features::auth::session::{CurrentUser, bearer};
use axum::{
    Json, Router,
    body::{Body, Bytes},
    extract::{FromRequestParts, Query, State},
    http::{StatusCode, header, request::Parts},
    response::Response,
    routing::{get, post},
};
use quiz_domain::types::Role;
use quiz_platform::{
    App,
    error::{ApiError, ApiResult},
};
use reqwest::{Method, RequestBuilder};
use serde::Deserialize;
use serde_json::{Value, json};
use std::time::Duration;
use uuid::Uuid;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/tools/ttdpt/status", get(status))
        .route("/tools/ttdpt/start", post(start))
        .route("/tools/ttdpt/stop", post(stop))
        .route("/tools/ttdpt/files", get(files))
        .route("/tools/ttdpt/file", get(file))
        .route("/tools/ttdpt/archive", get(archive))
}

#[derive(Deserialize)]
struct Identity {
    id: Uuid,
    role: Option<Role>,
}

fn auth_error() -> ApiError {
    ApiError::new(503, "Không xác thực được tài khoản với backend QuizSP trên VPS.")
}

fn auth_url(base: &str) -> ApiResult<String> {
    let url = url::Url::parse(base).map_err(|_| auth_error())?;
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(auth_error());
    }
    Ok(format!("{}/api/v1/auth/me", url.as_str().trim_end_matches('/')))
}

impl FromRequestParts<App> for Identity {
    type Rejection = ApiError;
    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let base = &app.settings.ttdpt_auth_upstream;
        if matches!(base.as_str(), "" | "http://backend:8000" | "http://server:8000") {
            let CurrentUser(user) = CurrentUser::from_request_parts(parts, app).await?;
            return Ok(Self {
                id: user.id,
                role: Some(user.role),
            });
        }
        let token = bearer(parts)
            .ok_or_else(|| ApiError::new(401, "Not authenticated").header(header::WWW_AUTHENTICATE, "Bearer"))?;
        let response = app
            .http
            .get(auth_url(base)?)
            .bearer_auth(token)
            .timeout(Duration::from_secs(8))
            .send()
            .await
            .map_err(|_| auth_error())?;
        match response.status().as_u16() {
            200 => response.json().await.map_err(|_| auth_error()),
            code @ (401 | 403) => Err(ApiError::new(code, "Phiên đăng nhập QuizSP không còn hợp lệ.")),
            _ => Err(auth_error()),
        }
    }
}

struct ResultsAdmin(Uuid);
impl FromRequestParts<App> for ResultsAdmin {
    type Rejection = ApiError;
    async fn from_request_parts(parts: &mut Parts, app: &App) -> ApiResult<Self> {
        let user = Identity::from_request_parts(parts, app).await?;
        if user.role != Some(Role::Admin) {
            return Err(ApiError::new(403, "Chỉ quản trị viên được xem kết quả đã lưu."));
        }
        Ok(Self(user.id))
    }
}

fn enabled(app: &App) -> bool {
    !app.settings.ttdpt_service_url.is_empty() && app.settings.ttdpt_service_token.chars().count() >= 32
}

fn worker(app: &App, id: Uuid, method: Method, path: &str) -> ApiResult<RequestBuilder> {
    if !enabled(app) {
        return Err(ApiError::new(503, "Công cụ TTDPT chưa được cấu hình trên máy chủ."));
    }
    Ok(app
        .http
        .request(method, format!("{}/api/{path}", app.settings.ttdpt_service_url))
        .basic_auth("quizsp", Some(&app.settings.ttdpt_service_token))
        .header("X-QuizSP-User", id.to_string())
        .timeout(Duration::from_secs(10)))
}

fn unavailable(_: reqwest::Error) -> ApiError {
    ApiError::new(503, "Dịch vụ TTDPT hiện không kết nối được.")
}

async fn checked(request: RequestBuilder) -> ApiResult<reqwest::Response> {
    let response = request.send().await.map_err(unavailable)?;
    if response.status().is_success() {
        return Ok(response);
    }
    let code = response.status().as_u16();
    if matches!(code, 400 | 404 | 409 | 429 | 503)
        && let Ok(data) = response.json::<Value>().await
        && let Some(detail) = data["error"].as_str()
    {
        return Err(ApiError::new(code, detail));
    }
    Err(ApiError::new(503, "Dịch vụ TTDPT hiện không kết nối được."))
}

async fn call(request: RequestBuilder) -> ApiResult<Json<Value>> {
    checked(request).await?.json().await.map(Json).map_err(unavailable)
}

async fn status(State(app): State<App>, user: Identity) -> ApiResult<Json<Value>> {
    let admin = user.role == Some(Role::Admin);
    let data = if enabled(&app) {
        call(worker(&app, user.id, Method::GET, "status")?).await?.0
    } else {
        json!({"enabled":false,"running":false,"stopping":false,"queuePosition":null,"passJob":null,"logs":[]})
    };
    visible_status(data, admin)
}

fn visible_status(mut data: Value, admin: bool) -> ApiResult<Json<Value>> {
    let object = data
        .as_object_mut()
        .ok_or_else(|| ApiError::new(503, "Dịch vụ TTDPT hiện không kết nối được."))?;
    object.insert("canViewResults".into(), json!(admin));
    if !admin && let Some(job) = object.get_mut("passJob").and_then(Value::as_object_mut) {
        job.remove("folder");
    }
    Ok(Json(data))
}

fn practice(body: &[u8]) -> ApiResult<Value> {
    let invalid = || ApiError::new(400, "Nhập tài khoản, mật khẩu và giới hạn từ 1 đến 20 đề.");
    let input: Value = serde_json::from_slice(body).map_err(|_| invalid())?;
    let name = input["username"].as_str().ok_or_else(invalid)?.trim();
    let password = input["password"].as_str().ok_or_else(invalid)?;
    let rounds = input
        .get("maxRounds")
        .map_or(Some(20), Value::as_u64)
        .ok_or_else(invalid)?;
    if !(1..=250).contains(&name.chars().count())
        || !(1..=1024).contains(&password.chars().count())
        || !(1..=20).contains(&rounds)
    {
        return Err(invalid());
    }
    Ok(json!({"username":name,"password":password,"maxRounds":rounds}))
}

async fn start(State(app): State<App>, user: Identity, body: Bytes) -> ApiResult<(StatusCode, Json<Value>)> {
    app.limiter.check(format!("ttdpt_start:{}", user.id), 6, 60)?;
    let form = practice(&body)?;
    Ok((
        StatusCode::ACCEPTED,
        call(worker(&app, user.id, Method::POST, "pass")?.json(&form)).await?,
    ))
}

async fn stop(State(app): State<App>, user: Identity) -> ApiResult<(StatusCode, Json<Value>)> {
    Ok((
        StatusCode::ACCEPTED,
        call(worker(&app, user.id, Method::POST, "pass/stop")?.json(&json!({}))).await?,
    ))
}

#[derive(Deserialize)]
struct ResultPath {
    path: Option<String>,
}
impl ResultPath {
    fn validate(self) -> ApiResult<String> {
        self.path
            .filter(|p| p.chars().count() <= 1024)
            .ok_or_else(|| ApiError::new(422, "Đường dẫn không hợp lệ."))
    }
}

async fn files(
    State(app): State<App>,
    ResultsAdmin(id): ResultsAdmin,
    Query(mut query): Query<ResultPath>,
) -> ApiResult<Json<Value>> {
    query.path.get_or_insert_default();
    call(worker(&app, id, Method::GET, "files")?.query(&[("path", query.validate()?)])).await
}

async fn file(
    State(app): State<App>,
    ResultsAdmin(id): ResultsAdmin,
    Query(query): Query<ResultPath>,
) -> ApiResult<Response> {
    download(app, id, "file", query.validate()?).await
}

async fn archive(
    State(app): State<App>,
    ResultsAdmin(id): ResultsAdmin,
    Query(query): Query<ResultPath>,
) -> ApiResult<Response> {
    download(app, id, "archive", query.validate()?).await
}

async fn download(app: App, id: Uuid, resource: &str, path: String) -> ApiResult<Response> {
    app.limiter.check(format!("ttdpt_download:{id}"), 24, 60)?;
    let mut source = checked(
        worker(&app, id, Method::GET, resource)?
            .query(&[("path", path)])
            .timeout(Duration::from_secs(60)),
    )
    .await?;
    let mut response = Response::builder()
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::CONTENT_SECURITY_POLICY, "sandbox; default-src 'none'");
    for key in [
        header::CONTENT_TYPE,
        header::CONTENT_DISPOSITION,
        header::CONTENT_LENGTH,
    ] {
        if let Some(value) = source.headers().get(&key) {
            response = response.header(key, value);
        }
    }
    let stream = async_stream::stream! {
        loop {
            match source.chunk().await {
                Ok(Some(chunk)) => yield Ok(chunk),
                Ok(None) => break,
                Err(error) => {
                    yield Err(error.without_url());
                    break;
                }
            }
        }
    };
    response.body(Body::from_stream(stream)).map_err(ApiError::internal)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_practice() -> ApiResult<()> {
        let form = practice(br#"{"username":" test ","password":" p ","extra":true}"#)?;
        assert_eq!(form, json!({"username":"test","password":" p ","maxRounds":20}));
        for rounds in [json!("1"), json!(0), json!(21), json!(false), Value::Null, json!(1.5)] {
            let input = json!({"username":"test","password":"p","maxRounds":rounds});
            assert_eq!(
                practice(input.to_string().as_bytes())
                    .expect_err("invalid rounds")
                    .status,
                400
            );
        }
        assert!(practice(br#"{"username":" ","password":"p"}"#).is_err());
        assert!(practice(br#"{"username":"test","password":""}"#).is_err());
        Ok(())
    }

    #[test]
    fn only_admin_sees_results() -> ApiResult<()> {
        let data = json!({"passJob":{"folder":"saved","topics":[]},"canViewResults":true,"queuePosition":3});
        let student = visible_status(data.clone(), false)?.0;
        assert_eq!(
            student,
            json!({"passJob":{"topics":[]},"canViewResults":false,"queuePosition":3})
        );
        assert_eq!(visible_status(data.clone(), true)?.0, data);
        assert!(visible_status(Value::Null, false).is_err());
        Ok(())
    }

    #[test]
    fn trusted_auth_base() -> ApiResult<()> {
        assert_eq!(
            auth_url("https://example.org/quiz/")?,
            "https://example.org/quiz/api/v1/auth/me"
        );
        for base in [
            "http://example.org",
            "https://user@example.org",
            "https://example.org/?x",
            "https://example.org/#x",
        ] {
            assert!(auth_url(base).is_err());
        }
        Ok(())
    }

    #[tokio::test]
    async fn worker_errors_are_filtered() -> anyhow::Result<()> {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await?;
        let base = format!("http://{}", listener.local_addr()?);
        let mock = Router::new()
            .route(
                "/busy",
                get(|| async { (StatusCode::CONFLICT, Json(json!({"error":"busy"}))) }),
            )
            .route(
                "/internal",
                get(|| async { (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({"error":"private"}))) }),
            );
        let task = tokio::spawn(async move { axum::serve(listener, mock).await });
        let http = reqwest::Client::new();
        let busy = call(http.get(format!("{base}/busy"))).await.expect_err("conflict");
        assert_eq!(busy.status, 409);
        assert_eq!(busy.detail, "busy");
        let hidden = call(http.get(format!("{base}/internal")))
            .await
            .expect_err("unavailable");
        assert_eq!(hidden.status, 503);
        assert_ne!(hidden.detail, "private");
        task.abort();
        Ok(())
    }
}
