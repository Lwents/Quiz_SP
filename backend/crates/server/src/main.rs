use anyhow::Context;
use quiz_platform::config::Settings;
use quiz_platform::{Platform, database};
use std::net::SocketAddr;
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    if std::env::args().nth(1).as_deref() == Some("--version") {
        println!("quiz-server {}", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info,sqlx=warn"));
    tracing_subscriber::fmt().with_env_filter(filter).init();

    let settings = Settings::from_env()?;
    std::fs::create_dir_all(&settings.media_dir).context("Cannot create MEDIA_DIR")?;
    let db = database::connect(&settings.database_url)
        .await
        .context("Cannot connect to the database")?;
    database::migrate(&db)
        .await
        .context("Cannot update the database schema")?;
    database::seed_admin(&db, &settings).await?;

    let listener = TcpListener::bind(&settings.listen)
        .await
        .with_context(|| format!("Cannot listen on {}", settings.listen))?;
    let app = Platform::new(settings, db)?;
    quiz_server::start_workers(&app);
    tracing::info!("Listening on {}", listener.local_addr()?);
    let service = quiz_server::router(app).into_make_service_with_connect_info::<SocketAddr>();
    axum::serve(listener, service).with_graceful_shutdown(stopped()).await?;
    Ok(())
}

/// Resolves when Docker or a person asks the process to stop.
async fn stopped() {
    let terminated = async {
        match signal(SignalKind::terminate()) {
            Ok(mut signal) => signal.recv().await,
            Err(_) => std::future::pending().await,
        }
    };
    tokio::select! {
        _ = terminated => {}
        _ = tokio::signal::ctrl_c() => {}
    }
    tracing::info!("Stopping");
    // An open event stream would otherwise keep the process alive forever.
    tokio::spawn(async {
        tokio::time::sleep(std::time::Duration::from_secs(10)).await;
        std::process::exit(0);
    });
}
