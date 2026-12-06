mod dashboard;
mod integrations;
mod runner;
mod storage;

use anyhow::{Result, bail};
use std::{
    env,
    sync::{Arc, atomic::AtomicBool},
};
use storage::{App, RunLock};

fn main() -> Result<()> {
    let mut args = env::args().skip(1);
    let mode = args.next().unwrap_or_else(|| "serve".into());
    if matches!(mode.as_str(), "--help" | "-h" | "help") {
        println!("ttdpt-auto serve | run [--max-rounds N] [--headed] [--reset-streak]");
        println!("KPI được đọc từ dashboard. Đặt TTDPT_AUTO_CONFIG để chọn tệp cấu hình.");
        return Ok(());
    }
    let app = Arc::new(App::load()?);
    match mode.as_str() {
        "serve" => dashboard::serve(app, false),
        "serve-quizsp" => dashboard::serve(app, true),
        "run" => {
            let mut options = runner::Options::default();
            while let Some(flag) = args.next() {
                match flag.as_str() {
                    "--max-rounds" => {
                        options.limit = args
                            .next()
                            .ok_or_else(|| anyhow::anyhow!("Thiếu số lượt"))?
                            .parse()?
                    }
                    "--headed" => options.headed = true,
                    "--reset-streak" => options.reset = true,
                    _ => bail!("Tham số không hợp lệ: {flag}"),
                }
            }
            let _lock = RunLock::acquire(&app)?;
            let stop = Arc::new(AtomicBool::new(false));
            signal_hook::flag::register(signal_hook::consts::SIGINT, stop.clone())?;
            signal_hook::flag::register(signal_hook::consts::SIGTERM, stop.clone())?;
            runner::run(&app, options, &stop)
        }
        _ => bail!("Chọn serve hoặc run. Xem --help."),
    }
}
