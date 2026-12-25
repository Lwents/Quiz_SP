use eframe::egui;
use lw_contracts::PacketType;

use crate::shared::theme::ROUTERSIM_TABLE_HDR;
use crate::shared::AppState;

fn packet_color(ty: PacketType) -> egui::Color32 {
    match ty {
        PacketType::EchoRequest => egui::Color32::from_rgb(235, 130, 235),
        PacketType::EchoReply => egui::Color32::from_rgb(160, 32, 240),
        PacketType::TelnetRequest => egui::Color32::from_rgb(0, 235, 0),
        PacketType::TelnetReply => egui::Color32::from_rgb(0, 155, 0),
        PacketType::RipUpdate => egui::Color32::from_rgb(240, 0, 0),
        PacketType::IgrpUpdate => egui::Color32::from_rgb(245, 235, 0),
        PacketType::EigrpUpdate => egui::Color32::from_rgb(155, 100, 15),
        PacketType::OspfUpdate => egui::Color32::from_rgb(255, 155, 0),
    }
}

fn format_packet_iface(iface: &str) -> String {
    if iface.starts_with("OUT") || iface.starts_with("IN") {
        iface.to_string()
    } else {
        format!("OUT - {}", iface)
    }
}

/// Matches original RouterSim Net Packet Monitor (netpacket1.gif):
/// Color legend strip + beige column headers + solid color bars in the Type column.
pub fn render_net_packet_window(ctx: &egui::Context, state: &mut AppState) {
    let mut open = state.show_net_packet;
    egui::Window::new("Net Packet Monitor")
        .open(&mut open)
        .collapsible(false)
        .constrain(true)
        .default_size([780.0, 320.0])
        .min_size([460.0, 200.0])
        .default_pos([20.0, 340.0])
        .frame(egui::Frame::window(&ctx.style()).fill(egui::Color32::WHITE).inner_margin(0.0))
        .show(ctx, |ui| {
            // Classic white File / View menu bar
            egui::Frame::NONE
                .fill(egui::Color32::WHITE)
                .inner_margin(egui::Margin::symmetric(6, 2))
                .show(ui, |ui| {
                    egui::menu::bar(ui, |ui| {
                        ui.menu_button("File", |ui| {
                            if ui.button("Save (.txt)...").clicked() {
                                let mut content =
                                    String::from("Network\tDevice\tInterface\tType\tTime\n");
                                for p in &state.packets {
                                    if state.packet_filters.allows(p.packet_type) {
                                        content.push_str(&format!(
                                            "{}\t{}\t{}\t{}\t{}\n",
                                            p.network_name,
                                            p.device_label,
                                            format_packet_iface(&p.interface),
                                            p.packet_type.display_name(),
                                            p.timestamp
                                        ));
                                    }
                                }
                                #[cfg(not(target_arch = "wasm32"))]
                                if let Some(path) = rfd::FileDialog::new()
                                    .add_filter("NetPacket Files", &["txt"])
                                    .set_file_name("netpacket.txt")
                                    .save_file()
                                {
                                    let _ = std::fs::write(&path, &content);
                                    state.status_line =
                                        format!("Saved packet log to {}", path.display());
                                }
                                #[cfg(target_arch = "wasm32")]
                                {
                                    crate::shared::web_io::download_text_file(
                                        "netpacket.txt",
                                        &content,
                                        "text/plain;charset=utf-8",
                                    );
                                    state.status_line = "Downloaded netpacket.txt".into();
                                }
                                ui.close_menu();
                            }
                            if ui.button("Clear Screen").clicked() {
                                state.packets.clear();
                                ui.close_menu();
                            }
                        });
                        ui.menu_button("View", |ui| {
                            ui.checkbox(&mut state.packet_filters.echo_request, "Echo Request");
                            ui.checkbox(&mut state.packet_filters.echo_reply, "Echo Reply");
                            ui.checkbox(&mut state.packet_filters.telnet_request, "Telnet Request");
                            ui.checkbox(&mut state.packet_filters.telnet_reply, "Telnet Reply");
                            ui.checkbox(&mut state.packet_filters.rip_update, "RIP Update");
                            ui.checkbox(&mut state.packet_filters.igrp_update, "IGRP Update");
                            ui.checkbox(&mut state.packet_filters.eigrp_update, "EIGRP Update");
                            ui.checkbox(&mut state.packet_filters.ospf_update, "OSPF Update");
                        });
                    });

                    // Color Legend Strip (exact match to netpacket1.gif!)
                    ui.add_space(2.0);
                    ui.horizontal(|ui| {
                        ui.spacing_mut().item_spacing.x = 4.0;
                        for (ty, active) in [
                            (PacketType::EchoRequest, &mut state.packet_filters.echo_request),
                            (PacketType::EchoReply, &mut state.packet_filters.echo_reply),
                            (PacketType::TelnetRequest, &mut state.packet_filters.telnet_request),
                            (PacketType::TelnetReply, &mut state.packet_filters.telnet_reply),
                            (PacketType::RipUpdate, &mut state.packet_filters.rip_update),
                            (PacketType::IgrpUpdate, &mut state.packet_filters.igrp_update),
                            (PacketType::EigrpUpdate, &mut state.packet_filters.eigrp_update),
                            (PacketType::OspfUpdate, &mut state.packet_filters.ospf_update),
                        ] {
                            let (sq, resp) =
                                ui.allocate_exact_size(egui::vec2(10.0, 10.0), egui::Sense::click());
                            let col = if *active {
                                packet_color(ty)
                            } else {
                                egui::Color32::from_gray(205)
                            };
                            ui.painter().rect_filled(sq, 0.0, col);
                            if resp.clicked() {
                                *active = !*active;
                            }
                            if ui
                                .selectable_label(false, egui::RichText::new(ty.display_name()).size(11.0))
                                .clicked()
                            {
                                *active = !*active;
                            }
                        }
                    });
                });

            // Classic Beige Column Header Bar
            let hdr_rect = ui.allocate_space(egui::vec2(ui.available_width(), 22.0)).1;
            ui.painter().rect_filled(hdr_rect, 0.0, ROUTERSIM_TABLE_HDR);
            ui.painter().rect_stroke(
                hdr_rect,
                0.0,
                egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(172, 168, 153)),
                egui::StrokeKind::Inside,
            );
            let col_widths = [0.22, 0.22, 0.16, 0.22, 0.18];
            let titles = ["Network", "Device", "Interface", "Type", "Time"];
            let mut cx = hdr_rect.min.x;
            for (i, t) in titles.iter().enumerate() {
                let cw = hdr_rect.width() * col_widths[i];
                ui.painter().text(
                    egui::pos2(cx + cw * 0.5, hdr_rect.center().y),
                    egui::Align2::CENTER_CENTER,
                    *t,
                    egui::FontId::proportional(11.5),
                    egui::Color32::BLACK,
                );
                if i > 0 {
                    ui.painter().line_segment(
                        [egui::pos2(cx, hdr_rect.min.y), egui::pos2(cx, hdr_rect.max.y)],
                        egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(172, 168, 153)),
                    );
                }
                cx += cw;
            }

            // Table Rows with Solid Color Bars in "Type" column!
            let scroll_h = (ui.available_height() - 4.0).max(80.0);
            egui::ScrollArea::vertical()
                .auto_shrink([false, false])
                .min_scrolled_height(scroll_h)
                .max_height(scroll_h)
                .show(ui, |ui| {
                if state.packets.is_empty() {
                    ui.add_space(16.0);
                    ui.centered_and_justified(|ui| {
                        ui.label("The Net Packet Monitor is empty.");
                    });
                    return;
                }
                for p in state.packets.iter().rev() {
                    if !state.packet_filters.allows(p.packet_type) {
                        continue;
                    }
                    let row_rect = ui.allocate_space(egui::vec2(ui.available_width(), 19.0)).1;
                    ui.painter().rect_filled(row_rect, 0.0, egui::Color32::WHITE);
                    ui.painter().line_segment(
                        [
                            egui::pos2(row_rect.min.x, row_rect.max.y),
                            egui::pos2(row_rect.max.x, row_rect.max.y),
                        ],
                        egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(220, 220, 220)),
                    );

                    let mut rx = row_rect.min.x;
                    let iface_text = format_packet_iface(&p.interface);
                    let vals = [
                        p.network_name.as_str(),
                        p.device_label.as_str(),
                        iface_text.as_str(),
                        "",
                        p.timestamp.as_str(),
                    ];
                    for (i, v) in vals.iter().enumerate() {
                        let cw = row_rect.width() * col_widths[i];
                        if i == 3 {
                            // Solid RouterSim color bar!
                            let bar = egui::Rect::from_min_max(
                                egui::pos2(rx + 4.0, row_rect.min.y + 3.0),
                                egui::pos2(rx + cw - 4.0, row_rect.max.y - 3.0),
                            );
                            ui.painter().rect_filled(bar, 0.0, packet_color(p.packet_type));
                        } else {
                            ui.painter().text(
                                egui::pos2(rx + 4.0, row_rect.center().y),
                                egui::Align2::LEFT_CENTER,
                                *v,
                                egui::FontId::proportional(11.0),
                                egui::Color32::BLACK,
                            );
                        }
                        if i > 0 {
                            ui.painter().line_segment(
                                [egui::pos2(rx, row_rect.min.y), egui::pos2(rx, row_rect.max.y)],
                                egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(220, 220, 220)),
                            );
                        }
                        rx += cw;
                    }
                }
            });
        });
    state.show_net_packet = open;
}
