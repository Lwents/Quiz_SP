use eframe::egui;
use lw_contracts::DeviceKind;

use crate::shared::{AppState, UiAction};

/// Exact RouterSim CCNA 5.0 "Labs" submenu (matches nv_view_menu.gif & console_view_menu.gif 1:1).
pub fn render_labs_submenu(ui: &mut egui::Ui, state: &mut AppState) {
    ui.menu_button("Labs", |ui| {
        ui.menu_button("Cisco Academy", |ui| {
            for (lbl, rel) in [
                ("Lab 2.3.7", "Cisco Academy/Semester 2/2_3_7.rsm"),
                ("Lab 3.1.9", "Cisco Academy/Semester 2/3_1_9.rsm"),
                ("Lab 5.2.3a", "Cisco Academy/Semester 2/5_2_3a.rsm"),
                ("Lab 6.2.1", "Cisco Academy/Semester 2/6_2_1.rsm"),
                ("Lab 7.1.3", "Cisco Academy/Semester 2/7_1_3.rsm"),
                ("Lab 9.2.6", "Cisco Academy/Semester 2/9_2_6.rsm"),
                ("Lab 11.2.4", "Cisco Academy/Semester 2/11_2_4.rsm"),
            ] {
                if ui.button(lbl).clicked() {
                    state.queue(UiAction::LoadLabFile(rel.into()));
                    ui.close_menu();
                }
            }
        });
        ui.menu_button("CCNA Practice Sims", |ui| {
            for (lbl, rel) in [
                ("Access List", "CCNA Practice Sims/Access List CCNA Practice Sim.rsm"),
                ("OSPF", "CCNA Practice Sims/OSPF CCNA Practice Sim.rsm"),
                ("RIP", "CCNA Practice Sims/RIP CCNA Practice Sim.rsm"),
            ] {
                if ui.button(lbl).clicked() {
                    state.queue(UiAction::LoadLabFile(rel.into()));
                    ui.close_menu();
                }
            }
        });
        for (lbl, rel) in [
            ("Extended", "Extended Labs.rsm"),
            ("NAT/PAT", "NAT-PAT.rsm"),
            ("Net Connect", "Net Connect/Example #1 A.rsm"),
            ("OSPF DR/BDR Election", "OSPF DR and BDR Elections.rsm"),
            ("Standard", "Standard Labs.rsm"),
            ("Summarization", "Summarization.rsm"),
            ("Switching", "Switching Lab.rsm"),
            ("Two-Router", "Two-Router Labs.rsm"),
            ("VLANs", "Configured/Standard  8_11_ configured.rsm"),
            ("VLSM", "VLSM Labs.rsm"),
        ] {
            if ui.button(lbl).clicked() {
                state.queue(UiAction::LoadLabFile(rel.into()));
                ui.close_menu();
            }
        }
        ui.separator();
        if ui.button("bai1.rsm (Workspace Default)").clicked() {
            state.queue(UiAction::LoadLabFile("bai1.rsm".into()));
            ui.close_menu();
        }
    });
}

/// Exact RouterSim "Console >" grouped submenu (matches console2.gif 1:1):
/// Host >, Router 2600 >, Switch 1900 >, Switch 2950 >, Switch 3550 >.
pub fn render_console_submenu(ui: &mut egui::Ui, state: &mut AppState) {
    let any_console_device = state
        .network
        .devices
        .iter()
        .any(|d| d.kind != DeviceKind::NetConnect);
    ui.add_enabled_ui(any_console_device, |ui| {
        ui.menu_button("Console", |ui| {
            let groups: [(&str, DeviceKind); 5] = [
                ("Host", DeviceKind::Host),
                ("Router 2600", DeviceKind::Router2600),
                ("Switch 1900", DeviceKind::Switch1900),
                ("Switch 2950", DeviceKind::Switch2950),
                ("Switch 3550", DeviceKind::Switch3550),
            ];
            for (group_name, kind) in groups {
                let items: Vec<_> = state
                    .network
                    .devices
                    .iter()
                    .filter(|d| d.kind == kind)
                    .map(|d| {
                        let k = d.key();
                        let is_open = state
                            .console_windows
                            .get(&k)
                            .map(|t| t.open)
                            .unwrap_or(false);
                        (k, d.display_name(), is_open)
                    })
                    .collect();
                ui.add_enabled_ui(!items.is_empty(), |ui| {
                    ui.menu_button(group_name, |ui| {
                        for (key, label, is_open) in items {
                            let text = if is_open {
                                format!("◆ {}", label)
                            } else {
                                format!("  {}", label)
                            };
                            if ui.button(text).clicked() {
                                state.queue(UiAction::OpenConsole(key));
                                ui.close_menu();
                            }
                        }
                    });
                });
            }
        });
    });
}

/// Exact RouterSim "Edit >" items (Clear, Undo, Cut, Copy, Paste, Delete).
pub fn render_edit_items(ui: &mut egui::Ui, state: &mut AppState) {
    if ui.button("Clear").clicked() {
        state.queue(UiAction::ClearVisualizer);
        ui.close_menu();
    }
    ui.separator();
    if ui
        .add_enabled(!state.undo_stack.is_empty(), egui::Button::new("Undo      Ctrl+Z"))
        .clicked()
    {
        state.queue(UiAction::Undo);
        ui.close_menu();
    }
    ui.separator();
    let has_sel = state.selected_device.is_some();
    if ui
        .add_enabled(has_sel, egui::Button::new("Cut       Ctrl+X"))
        .clicked()
    {
        state.queue(UiAction::CutSelected);
        ui.close_menu();
    }
    if ui
        .add_enabled(has_sel, egui::Button::new("Copy      Ctrl+C"))
        .clicked()
    {
        state.queue(UiAction::CopySelected);
        ui.close_menu();
    }
    if ui
        .add_enabled(
            state.clipboard_device.is_some(),
            egui::Button::new("Paste     Ctrl+V"),
        )
        .clicked()
    {
        state.queue(UiAction::PasteDevice);
        ui.close_menu();
    }
    if ui
        .add_enabled(has_sel, egui::Button::new("Delete    Delete"))
        .clicked()
    {
        state.queue(UiAction::DeleteSelected);
        ui.close_menu();
    }
}

/// Exact RouterSim "Insert >" items with original shortcuts (Alt+F, Alt+H, Alt+N, Alt+R, Alt+S, Alt+T, Alt+U).
pub fn render_insert_items(ui: &mut egui::Ui, state: &mut AppState) {
    if ui.button("File            Alt+F").clicked() {
        state.queue(UiAction::OpenDialog);
        ui.close_menu();
    }
    for (lbl, kind) in [
        ("Host            Alt+H", DeviceKind::Host),
        ("Net Connect     Alt+N", DeviceKind::NetConnect),
        ("Router 2600     Alt+R", DeviceKind::Router2600),
        ("Switch 1900     Alt+S", DeviceKind::Switch1900),
        ("Switch 2950     Alt+T", DeviceKind::Switch2950),
        ("Switch 3550     Alt+U", DeviceKind::Switch3550),
    ] {
        if ui.button(lbl).clicked() {
            state.queue(UiAction::InsertDevice(kind));
            ui.close_menu();
        }
    }
}

/// Exact RouterSim "Line Thickness >" submenu using real line1.gif / line2.gif / line3.gif.
pub fn render_line_thickness_submenu(ui: &mut egui::Ui, state: &mut AppState) {
    ui.menu_button("Line Thickness", |ui| {
        for (idx, (val, lbl)) in [(1.0_f32, "1 px"), (2.0_f32, "2 px"), (3.0_f32, "3 px")]
            .into_iter()
            .enumerate()
        {
            ui.horizontal(|ui| {
                let selected = (state.line_thickness - val).abs() < 0.3;
                if let Some(tex) = &state.assets.line_icons[idx] {
                    if ui
                        .selectable_label(selected, "")
                        .clicked()
                    {
                        state.line_thickness = val;
                        ui.close_menu();
                    }
                    let resp = ui.add(
                        egui::Image::new(tex)
                            .fit_to_exact_size(egui::vec2(54.0, 12.0))
                            .sense(egui::Sense::click()),
                    );
                    if resp.clicked() {
                        state.line_thickness = val;
                        ui.close_menu();
                    }
                } else if ui.radio_value(&mut state.line_thickness, val, lbl).clicked() {
                    ui.close_menu();
                }
            });
        }
    });
}

/// Exact RouterSim "Help >" items (matches nv_help_menu.gif).
pub fn render_help_items(ui: &mut egui::Ui, state: &mut AppState) {
    if ui.button("Help                        F1").clicked() {
        state.queue(UiAction::OpenHelpDocs);
        ui.close_menu();
    }
    if ui.button("How do I ...").clicked() {
        state.queue(UiAction::OpenHowToHelp);
        ui.close_menu();
    }
    ui.separator();
    if ui.button("Supported Commands").clicked() {
        state.queue(UiAction::OpenSupportedCommands);
        ui.close_menu();
    }
    ui.separator();
    if ui.button("About CCNA Network Visualizer 5.0").clicked() {
        state.queue(UiAction::OpenAbout);
        ui.close_menu();
    }
}

/// Exact 1:1 Right-Click Context Menu on the Deep Navy Canvas (matches nv_popup_menu.gif!).
pub fn render_canvas_context_menu(ui: &mut egui::Ui, state: &mut AppState) {
    if ui.button("Open...").clicked() {
        state.queue(UiAction::OpenDialog);
        ui.close_menu();
    }
    if ui.button("Save...").clicked() {
        state.queue(UiAction::Save);
        ui.close_menu();
    }
    if ui.button("Print...").clicked() {
        state.queue(UiAction::Print);
        ui.close_menu();
    }
    ui.separator();
    ui.menu_button("Edit", |ui| render_edit_items(ui, state));
    ui.separator();
    render_labs_submenu(ui, state);
    render_console_submenu(ui, state);
    ui.separator();
    ui.checkbox(&mut state.show_ip_addresses, "IP Addresses");
    ui.checkbox(&mut state.show_port_numbers, "Port Numbers");
    ui.checkbox(&mut state.show_hostnames, "Hostnames");
    ui.checkbox(&mut state.show_tooltips, "Tooltips");
    render_line_thickness_submenu(ui, state);
    ui.separator();
    ui.menu_button("Insert", |ui| render_insert_items(ui, state));
    ui.separator();
    if ui.button("Device List").clicked() {
        state.show_device_list = true;
        ui.close_menu();
    }
    if ui.button("Net Assessment").clicked() {
        state.show_net_assessment = true;
        ui.close_menu();
    }
    if ui.button("Net Configs").clicked() {
        state.show_net_configs = true;
        ui.close_menu();
    }
    if ui.button("Net Connect Manager").clicked() {
        state.show_net_connect_mgr = true;
        ui.close_menu();
    }
    if ui.button("Net Packet Monitor").clicked() {
        state.show_net_packet = true;
        ui.close_menu();
    }
    ui.separator();
    if ui.button("Preferences").clicked() {
        state.show_preferences = true;
        ui.close_menu();
    }
    ui.separator();
    ui.menu_button("Help", |ui| render_help_items(ui, state));
}
