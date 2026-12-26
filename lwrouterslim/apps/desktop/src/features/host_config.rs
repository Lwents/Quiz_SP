use eframe::egui;
use lw_contracts::SimulationOps;
use lw_core::{is_valid_ipv4, is_valid_subnet_mask};

use crate::shared::theme::green_pill_btn;
use crate::shared::AppState;

const FIELD_BORDER_DARK: egui::Color32 = egui::Color32::from_rgb(138, 138, 138);
const FIELD_BORDER_LIGHT: egui::Color32 = egui::Color32::from_rgb(206, 206, 206);
const WINDOW_BORDER: egui::Color32 = egui::Color32::from_rgb(155, 160, 170);

/// Authentic 1:1 RouterSim CCNA 5.0 "Configure Host" dialog:
/// Pure white rounded dialog, black title + close button, Host Name input,
/// DHCP/Static radio choices, 4 separate bordered octet boxes with dots outside,
/// and centered glossy green OK / Cancel buttons.
pub fn render_host_config_dialog(
    ctx: &egui::Context,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let Some(mut dlg) = state.host_config_dialog.clone() else {
        return;
    };
    let mut keep_open = true;
    let mut cancel = false;
    let mut apply = false;
    let mut request_dhcp = false;

    let screen = ctx.screen_rect();
    let default_pos = egui::pos2(
        (screen.center().x - 190.0).max(20.0),
        (screen.center().y - 145.0).max(50.0),
    );

    if ctx.input(|i| i.key_pressed(egui::Key::Escape)) {
        keep_open = false;
    }

    egui::Window::new(
        egui::RichText::new(format!("Configure {}", dlg.device_key.display_label()))
            .color(egui::Color32::BLACK)
            .size(13.0),
    )
    .id(egui::Id::new("host_config_dialog"))
    .open(&mut keep_open)
    .collapsible(false)
    .resizable(false)
    .constrain(true)
    .default_pos(default_pos)
    .fixed_size([380.0, 266.0])
    .order(egui::Order::Foreground)
    .frame(
        egui::Frame::window(&ctx.style())
            .fill(egui::Color32::WHITE)
            .stroke(egui::Stroke::new(1.0_f32, WINDOW_BORDER))
            .corner_radius(egui::CornerRadius::same(8))
            .shadow(egui::Shadow {
                offset: [0, 3],
                blur: 14,
                spread: 0,
                color: egui::Color32::from_black_alpha(75),
            })
            .inner_margin(egui::Margin {
                left: 16,
                right: 16,
                top: 8,
                bottom: 14,
            }),
    )
    .show(ctx, |ui| {
        ui.spacing_mut().item_spacing = egui::vec2(6.0, 8.0);

        // Row 1: Host Name (centered like CCNA5 Configure Host dialog)
        ui.add_space(4.0);
        ui.horizontal(|ui| {
            ui.add_space(28.0);
            ui.label(
                egui::RichText::new("Host Name:")
                    .color(egui::Color32::BLACK)
                    .size(12.5),
            );
            ui.add_space(4.0);
            let resp = classic_text_box(ui, "host_cfg_name", &mut dlg.hostname, 186.0);
            if resp.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) {
                apply = true;
            }
        });

        ui.add_space(6.0);

        // DHCP / Static radio controls
        ui.horizontal(|ui| {
            ui.add_space(4.0);
            if classic_radio(ui, dlg.auto_dhcp, "Obtain an IP address automatically").clicked() {
                dlg.auto_dhcp = true;
            }
        });
        ui.horizontal(|ui| {
            ui.add_space(4.0);
            if classic_radio(ui, !dlg.auto_dhcp, "Use the following IP address:").clicked() {
                dlg.auto_dhcp = false;
            }
        });

        // 3 IPv4 rows with 4 SEPARATE bordered octet boxes and dots outside!
        ui.add_enabled_ui(!dlg.auto_dhcp, |ui| {
            egui::Grid::new("host_ip_grid")
                .num_columns(2)
                .spacing([8.0, 8.0])
                .show(ui, |ui| {
                    left_label_cell(ui, 104.0, "IP Address");
                    if ipv4_separate_octets(ui, "host_ip", &mut dlg.ip_address) {
                        apply = true;
                    }
                    ui.end_row();

                    left_label_cell(ui, 104.0, "Subnet");
                    if ipv4_separate_octets(ui, "host_mask", &mut dlg.subnet_mask) {
                        apply = true;
                    }
                    ui.end_row();

                    left_label_cell(ui, 104.0, "Default Gateway");
                    if ipv4_separate_octets(ui, "host_gw", &mut dlg.default_gateway) {
                        apply = true;
                    }
                    ui.end_row();
                });
        });

        if dlg.auto_dhcp {
            ui.horizontal(|ui| {
                ui.add_space(110.0);
                if ui.button("Renew DHCP Lease").clicked() {
                    request_dhcp = true;
                }
            });
        }

        if let Some(msg) = &dlg.status_msg {
            ui.label(
                egui::RichText::new(msg)
                    .color(egui::Color32::from_rgb(190, 20, 20))
                    .size(11.5),
            );
        }

        ui.add_space(10.0);

        // Centered glossy green OK / Cancel pill buttons matching CCNA5!
        ui.horizontal(|ui| {
            let total_btn_w = 188.0;
            let pad = ((ui.available_width() - total_btn_w) * 0.5).max(0.0);
            ui.add_space(pad);
            ui.spacing_mut().item_spacing.x = 14.0;
            if green_pill_btn(ui, &state.assets, "ok", true, "OK").clicked() {
                apply = true;
            }
            if green_pill_btn(ui, &state.assets, "cancel", true, "Cancel").clicked() {
                cancel = true;
            }
        });
    });

    finish(state, sim, dlg, request_dhcp, apply, !keep_open || cancel);
}

pub(crate) fn finish(state: &mut AppState, sim: &dyn SimulationOps, mut dlg: crate::shared::HostConfigDialog, request_dhcp: bool, apply: bool, cancel: bool) {
    if request_dhcp {
        match sim.request_dhcp(&mut state.network, &dlg.device_key) {
            Ok((ip, mask, gw)) => {
                dlg.ip_address = ip;
                dlg.subnet_mask = mask;
                dlg.default_gateway = gw;
                dlg.status_msg = Some("DHCP lease acquired.".into());
                state.dirty = true;
            }
            Err(e) => {
                dlg.status_msg = Some(e);
            }
        }
        state.host_config_dialog = Some(dlg);
        return;
    }

    if apply {
        if !dlg.auto_dhcp {
            if !dlg.ip_address.trim().is_empty() && !is_valid_ipv4(&dlg.ip_address) {
                dlg.status_msg = Some("The IP address is invalid.".into());
                state.host_config_dialog = Some(dlg);
                return;
            }
            if !dlg.subnet_mask.trim().is_empty() && !is_valid_subnet_mask(&dlg.subnet_mask) {
                dlg.status_msg = Some("The subnet mask is invalid.".into());
                state.host_config_dialog = Some(dlg);
                return;
            }
            if !dlg.default_gateway.trim().is_empty() && !is_valid_ipv4(&dlg.default_gateway) {
                dlg.status_msg = Some("The default gateway address is invalid.".into());
                state.host_config_dialog = Some(dlg);
                return;
            }
        }
        state.push_undo();
        if let Some(dev) = state.network.find_device_mut(&dlg.device_key) {
            dev.running_config.set_string("HOSTNAME", dlg.hostname.trim());
            dev.running_config
                .set_bool("OBTAIN_IP_ADDRESS_AUTO", dlg.auto_dhcp);
            if let Some(ic) = dev.find_interface_mut("E0/0") {
                ic.primary_ip.ip_address = opt_non_empty(&dlg.ip_address);
                ic.primary_ip.subnet_mask = opt_non_empty(&dlg.subnet_mask);
                ic.primary_ip.default_gateway = opt_non_empty(&dlg.default_gateway);
            }
        }
        state.status_line = format!("Updated host {}.", dlg.device_key.display_label());
        state.host_config_dialog = None;
    } else if cancel {
        state.host_config_dialog = None;
    } else {
        state.host_config_dialog = Some(dlg);
    }
}

fn left_label_cell(ui: &mut egui::Ui, width: f32, text: &str) {
    ui.allocate_ui_with_layout(
        egui::vec2(width, 22.0),
        egui::Layout::left_to_right(egui::Align::Center),
        |ui| {
            ui.label(
                egui::RichText::new(text)
                    .color(egui::Color32::BLACK)
                    .size(12.5),
            );
        },
    );
}

/// Crisp classic white sunken text input matching RouterSim Java Swing JTextField.
fn classic_text_box(
    ui: &mut egui::Ui,
    id_salt: &str,
    value: &mut String,
    width: f32,
) -> egui::Response {
    let mut inner_resp: Option<egui::Response> = None;
    let out = egui::Frame::NONE
        .fill(egui::Color32::WHITE)
        .stroke(egui::Stroke::new(1.0_f32, FIELD_BORDER_LIGHT))
        .inner_margin(egui::Margin::symmetric(5, 3))
        .show(ui, |ui| {
            inner_resp = Some(ui.add_sized(
                [width, 16.0],
                egui::TextEdit::singleline(value)
                    .id(ui.make_persistent_id(id_salt))
                    .frame(false)
                    .text_color(egui::Color32::BLACK)
                    .font(egui::FontId::proportional(12.5)),
            ));
        });
    let r = out.response.rect;
    // Classic 3D inset top & left shadow border
    ui.painter().line_segment(
        [r.left_top(), r.right_top()],
        egui::Stroke::new(1.0_f32, FIELD_BORDER_DARK),
    );
    ui.painter().line_segment(
        [r.left_top(), r.left_bottom()],
        egui::Stroke::new(1.0_f32, FIELD_BORDER_DARK),
    );
    inner_resp.unwrap_or(out.response)
}

/// Classic white-background radio option with crisp circle indicator.
fn classic_radio(ui: &mut egui::Ui, selected: bool, label: &str) -> egui::Response {
    let resp = ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 6.0;
        let (rect, r_btn) = ui.allocate_exact_size(egui::vec2(14.0, 14.0), egui::Sense::click());
        let center = rect.center();
        ui.painter()
            .circle_filled(center, 6.0, egui::Color32::WHITE);
        ui.painter().circle_stroke(
            center,
            6.0,
            egui::Stroke::new(1.2_f32, egui::Color32::from_rgb(90, 95, 105)),
        );
        if selected {
            ui.painter()
                .circle_filled(center, 3.0, egui::Color32::from_rgb(15, 145, 6));
        }
        let lbl_resp = ui.add(
            egui::Label::new(
                egui::RichText::new(label)
                    .color(egui::Color32::BLACK)
                    .size(12.0),
            )
            .sense(egui::Sense::click()),
        );
        r_btn.union(lbl_resp)
    });
    resp.inner
}

/// Renders 4 SEPARATE classic bordered white octet boxes with dots outside:
/// `[     ] . [     ] . [     ] . [     ]` — exact 1:1 match to CCNA5 Configure Host A.
/// Returns true if user pressed Enter to submit.
fn ipv4_separate_octets(ui: &mut egui::Ui, id_salt: &str, ip_str: &mut String) -> bool {
    let mut parts: [String; 4] = Default::default();
    for (idx, seg) in ip_str.split('.').take(4).enumerate() {
        parts[idx] = seg.trim().to_string();
    }

    let enabled = ui.is_enabled();
    let box_bg = if enabled {
        egui::Color32::WHITE
    } else {
        egui::Color32::from_rgb(242, 242, 242)
    };

    let mut changed = false;
    let mut focus_target: Option<usize> = None;
    let mut submitted = false;

    ui.horizontal(|ui| {
        ui.spacing_mut().item_spacing.x = 2.0;
        let ids: [egui::Id; 4] =
            std::array::from_fn(|i| ui.make_persistent_id((id_salt, "oct", i)));

        for i in 0..4 {
            let prev = parts[i].clone();
            let mut resp_opt: Option<egui::Response> = None;
            let frame_out = egui::Frame::NONE
                .fill(box_bg)
                .stroke(egui::Stroke::new(1.0_f32, FIELD_BORDER_LIGHT))
                .inner_margin(egui::Margin::symmetric(3, 2))
                .show(ui, |ui| {
                    resp_opt = Some(ui.add_sized(
                        [42.0, 17.0],
                        egui::TextEdit::singleline(&mut parts[i])
                            .id(ids[i])
                            .frame(false)
                            .text_color(egui::Color32::BLACK)
                            .horizontal_align(egui::Align::Center)
                            .font(egui::FontId::proportional(12.0)),
                    ));
                });
            let r = frame_out.response.rect;
            ui.painter().line_segment(
                [r.left_top(), r.right_top()],
                egui::Stroke::new(1.0_f32, FIELD_BORDER_DARK),
            );
            ui.painter().line_segment(
                [r.left_top(), r.left_bottom()],
                egui::Stroke::new(1.0_f32, FIELD_BORDER_DARK),
            );

            if let Some(resp) = resp_opt {
                if parts[i] != prev {
                    changed = true;
                    if parts[i].contains('.') {
                        let pasted: Vec<String> =
                            parts[i].split('.').map(sanitize_octet).collect();
                        if pasted.len() >= 2
                            && pasted.iter().filter(|s| !s.is_empty()).count() >= 2
                        {
                            for (k, seg) in pasted.into_iter().take(4 - i).enumerate() {
                                parts[i + k] = seg;
                            }
                        } else {
                            parts[i] = sanitize_octet(&parts[i]);
                            if i < 3 {
                                focus_target = Some(i + 1);
                            }
                        }
                    } else {
                        parts[i] = sanitize_octet(&parts[i]);
                        if parts[i].len() == 3 && i < 3 {
                            focus_target = Some(i + 1);
                        }
                    }
                }

                if resp.has_focus() {
                    if i < 3 && ui.input(|inp| inp.key_pressed(egui::Key::Period)) {
                        focus_target = Some(i + 1);
                    }
                    if i > 0
                        && prev.is_empty()
                        && ui.input(|inp| inp.key_pressed(egui::Key::Backspace))
                    {
                        focus_target = Some(i - 1);
                    }
                }
                if resp.lost_focus() && ui.input(|inp| inp.key_pressed(egui::Key::Enter)) {
                    submitted = true;
                }
            }

            if i < 3 {
                ui.label(
                    egui::RichText::new(".")
                        .color(egui::Color32::BLACK)
                        .size(12.5),
                );
            }
        }

        if let Some(target_i) = focus_target {
            ui.memory_mut(|m| m.request_focus(ids[target_i]));
        }
    });

    if changed {
        if parts.iter().all(|p| p.is_empty()) {
            ip_str.clear();
        } else {
            *ip_str = parts.join(".");
        }
    }
    submitted
}

fn sanitize_octet(raw: &str) -> String {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).take(3).collect();
    if let Ok(val) = digits.parse::<u16>() {
        if val > 255 {
            return "255".into();
        }
    }
    digits
}

fn opt_non_empty(s: &str) -> Option<String> {
    let t = s.trim();
    if t.is_empty() {
        None
    } else {
        Some(t.to_string())
    }
}
