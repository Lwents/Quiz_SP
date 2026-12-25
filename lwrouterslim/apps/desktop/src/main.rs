#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app;
mod features;
mod shared;

use eframe::egui;

fn main() -> eframe::Result<()> {
    let assets_dir = shared::resolve_assets_dir();
    let mut viewport = egui::ViewportBuilder::default()
        .with_title("RouterSim Network Visualizer - LwRouterSlim 5.0")
        .with_inner_size([1180.0, 760.0])
        .with_min_inner_size([820.0, 520.0]);

    if let Some(icon) = shared::load_window_icon(&assets_dir) {
        viewport = viewport.with_icon(icon);
    }

    let options = eframe::NativeOptions {
        viewport,
        ..Default::default()
    };

    eframe::run_native(
        "RouterSim Network Visualizer",
        options,
        Box::new(|cc| Ok(Box::new(app::LwRouterSlimApp::new(cc)))),
    )
}
