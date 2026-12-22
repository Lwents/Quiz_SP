//! Who is calling and under which public address.

use axum::extract::{ConnectInfo, FromRequestParts};
use axum::http::HeaderMap;
use axum::http::header::HOST;
use axum::http::request::Parts;
use std::convert::Infallible;
use std::net::SocketAddr;

use crate::App;

fn header<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get(name)?
        .to_str()
        .ok()?
        .split(',')
        .next()
        .map(str::trim)
        .filter(|v| !v.is_empty())
}

/// The client's address, used only to limit how often it may try something.
pub struct Client(pub String);

impl FromRequestParts<App> for Client {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, Infallible> {
        let forwarded = app
            .settings
            .trust_proxy
            .then(|| header(&parts.headers, "x-forwarded-for"))
            .flatten();
        let direct = || {
            parts
                .extensions
                .get::<ConnectInfo<SocketAddr>>()
                .map(|info| info.0.ip().to_string())
        };
        Ok(Self(
            forwarded
                .map(str::to_owned)
                .or_else(direct)
                .unwrap_or_else(|| "unknown".into()),
        ))
    }
}

/// The public URL of this API without a trailing slash.
pub struct BaseUrl(pub String);

impl FromRequestParts<App> for BaseUrl {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, Infallible> {
        let forwarded = app
            .settings
            .trust_proxy
            .then(|| header(&parts.headers, "x-forwarded-proto"))
            .flatten();
        let scheme = if forwarded == Some("https") { "https" } else { "http" };
        let host = parts
            .headers
            .get(HOST)
            .and_then(|h| h.to_str().ok())
            .unwrap_or("localhost");
        Ok(Self(format!("{scheme}://{host}{}", app.settings.root_path)))
    }
}
