use eframe::egui;
use lw_contracts::DeviceKind;

use crate::shared::ports::small_native_size;
use crate::shared::theme::native_px_to_points;
use crate::shared::{AppState, UiAction};

/// Exact 1:1 match to original RouterSim "Device List" floating window (device_list.gif):
/// Pure white window with centered vertical stack of authentic device sprites + labels above.
pub fn render_device_list_window(ctx: &egui::Context, state: &mut AppState) {
    let mut open = state.show_device_list;
    egui::Window::new("Device List")
        .open(&mut open)
        .collapsible(false)
        .constrain(true)
        .default_pos([12.0, 74.0])
        .default_size([185.0, 385.0])
        .resizable(false)
        .frame(egui::Frame::window(&ctx.style()).fill(egui::Color32::WHITE))
        .show(ctx, |ui| {
            let catalog = [
                (DeviceKind::Host, "Host"),
                (DeviceKind::Router2600, "2600 Router"),
                (DeviceKind::Switch1900, "1900 Switch"),
                (DeviceKind::Switch2950, "2950 Switch"),
                (DeviceKind::Switch3550, "3550 Switch"),
                (DeviceKind::NetConnect, "Net Connect"),
            ];

            ui.vertical_centered(|ui| {
                for (kind, label) in catalog {
                    ui.add_space(6.0);
                    ui.label(egui::RichText::new(label).color(egui::Color32::BLACK).size(12.0));
                    ui.add_space(2.0);
                    if let Some(tex) = state.assets.device_small.get(&kind) {
                        let sz = native_px_to_points(ctx, small_native_size(kind));
                        let mut resp = ui.add(
                            egui::Image::new(tex)
                                .fit_to_exact_size(sz)
                                .sense(egui::Sense::click()),
                        );
                        if state.show_tooltips {
                            resp = resp.on_hover_text(format!("Click to insert {} onto Visualizer", label));
                        }
                        if resp.hovered() {
                            ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
                            ui.painter().rect_stroke(
                                resp.rect.expand(2.0),
                                1.0,
                                egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(15, 145, 6)),
                                egui::StrokeKind::Outside,
                            );
                        }
                        if resp.clicked() {
                            state.queue(UiAction::InsertDevice(kind));
                        }
                    } else if ui.button(label).clicked() {
                        state.queue(UiAction::InsertDevice(kind));
                    }
                    ui.add_space(4.0);
                }
            });
        });
    state.show_device_list = open;
}
