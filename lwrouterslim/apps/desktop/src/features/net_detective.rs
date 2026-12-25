use eframe::egui;

use crate::shared::theme::{blue_striped_panel, ROUTERSIM_STRIPE_DARK};
use crate::shared::AppState;

/// Matches original RouterSim Net Detective dialog (net_detective.gif):
/// Blue-striped outer frame, bold white header, white inner list with numbered findings 1), 2)...
pub fn render_net_detective_window(ctx: &egui::Context, state: &mut AppState) {
    let mut open = state.show_net_detective;
    egui::Window::new(egui::RichText::new("Net Detective").color(egui::Color32::WHITE).strong())
        .open(&mut open)
        .collapsible(false)
        .constrain(true)
        .order(egui::Order::Foreground)
        .default_size([520.0, 280.0])
        .min_size([340.0, 180.0])
        .frame(
            egui::Frame::window(&ctx.style())
                .fill(ROUTERSIM_STRIPE_DARK)
                .inner_margin(0.0),
        )
        .show(ctx, |ui| {
            blue_striped_panel(ui, 12.0, |ui| {
                ui.label(
                    egui::RichText::new("Net Detective offers the following information:")
                        .color(egui::Color32::WHITE)
                        .strong()
                        .size(12.5),
                );
                ui.add_space(6.0);

                let target = state
                    .net_detective_target
                    .clone()
                    .or_else(|| state.selected_device.clone());

                let mut numbered_lines: Vec<String> = Vec::new();
                if let Some(ref k) = target {
                    let findings = lw_net_detective::diagnose_device(&state.network, k);
                    for (i, f) in findings.into_iter().enumerate() {
                        numbered_lines.push(format!("{}) {}", i + 1, f));
                    }
                } else {
                    let mut idx = 1usize;
                    for dev in &state.network.devices {
                        let findings = lw_net_detective::diagnose_device(&state.network, &dev.key());
                        for f in findings {
                            if !f.starts_with("Either there is no problem") {
                                numbered_lines.push(format!("{}) [{}] {}", idx, dev.display_name(), f));
                                idx += 1;
                            }
                        }
                    }
                    if numbered_lines.is_empty() {
                        numbered_lines.push(
                            "Either there is no problem at this time, or no information is available.".into(),
                        );
                    }
                }

                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(120, 140, 180)))
                    .inner_margin(8.0)
                    .show(ui, |ui| {
                        let scroll_h = (ui.available_height() - 6.0).max(120.0);
                        ui.set_min_width(ui.available_width());
                        egui::ScrollArea::vertical()
                            .auto_shrink([false, false])
                            .min_scrolled_height(scroll_h)
                            .max_height(scroll_h)
                            .show(ui, |ui| {
                            for line in &numbered_lines {
                                ui.label(egui::RichText::new(line).color(egui::Color32::BLACK).size(12.0));
                                ui.add_space(6.0);
                            }
                        });
                    });
            });
        });
    state.show_net_detective = open;
}
