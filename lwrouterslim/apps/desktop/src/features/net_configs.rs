use eframe::egui;
use lw_contracts::{DeviceKind, SimulationOps};

use crate::shared::AppState;

/// Exact 1:1 match to original RouterSim "Net Configs" tree window (netconfigs.gif):
/// Bold device headers with icon, GREEN text for UP interfaces, RED text for shutdown interfaces.
pub fn render_net_configs_window(
    ctx: &egui::Context,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let mut open = state.show_net_configs;
    let right_x = (ctx.screen_rect().max.x - 300.0).max(20.0);
    egui::Window::new("Net Configs")
        .open(&mut open)
        .collapsible(false)
        .constrain(true)
        .default_pos([right_x, 74.0])
        .default_size([285.0, 460.0])
        .min_size([240.0, 220.0])
        .frame(egui::Frame::window(&ctx.style()).fill(egui::Color32::WHITE))
        .show(ctx, |ui| {
            ui.horizontal(|ui| {
                if let Some(ic) = &state.assets.netvis_icon {
                    ui.add(egui::Image::new(ic).fit_to_exact_size(egui::vec2(16.0, 16.0)));
                }
                ui.label(
                    egui::RichText::new(format!("{}.rsm", state.network.name))
                        .color(egui::Color32::BLACK)
                        .strong(),
                );
            });
            ui.separator();

            let scroll_h = (ui.available_height() - 4.0).max(100.0);
            egui::ScrollArea::both()
                .auto_shrink([false, false])
                .min_scrolled_height(scroll_h)
                .max_height(scroll_h)
                .show(ui, |ui| {
                for dev in &state.network.devices {
                    let dev_icon = state.assets.netconfig_device.clone();
                    let dev_label = dev.key().display_label();
                    egui::collapsing_header::CollapsingState::load_with_default_open(
                        ui.ctx(),
                        ui.make_persistent_id(("nc", dev.key().short_label())),
                        dev.kind == DeviceKind::Router2600,
                    )
                    .show_header(ui, |ui| {
                        if let Some(ic) = &dev_icon {
                            ui.add(egui::Image::new(ic).fit_to_exact_size(egui::vec2(15.0, 15.0)));
                        }
                        ui.label(
                            egui::RichText::new(&dev_label)
                                .color(egui::Color32::BLACK)
                                .strong(),
                        );
                    })
                    .body(|ui| {
                            ui.label(format!("Hostname: {}", dev.hostname()));
                            if let Some(p) = dev.running_config.get_string("ENABLE_PASSWORD") {
                                ui.label(format!("Password: {}", p));
                            }
                            if let Some(s) = dev.running_config.get_string("ENABLE_SECRET") {
                                ui.label(format!("Secret: {}", s));
                            }
                            if let Some(p) = dev.running_config.get_string("LINE_CON_PASSWORD") {
                                ui.label(format!("Console: {}", p));
                            }
                            if let Some(p) = dev.running_config.get_string("LINE_VTY_PASSWORD") {
                                ui.label(format!("VTY: {}", p));
                            }

                            // Interfaces colored GREEN if up, RED if shutdown (exact match to netconfigs.gif!)
                            for ic in dev.running_interfaces.values() {
                                let iface_col = if ic.shutdown {
                                    egui::Color32::from_rgb(225, 0, 0)
                                } else {
                                    egui::Color32::from_rgb(15, 145, 6)
                                };
                                let has_details = ic.primary_ip.ip_address.is_some()
                                    || ic.clock_rate.is_some()
                                    || ic.vlan_id.is_some();
                                let lbl = egui::RichText::new(format!("Interface {}", ic.name))
                                    .color(iface_col);

                                if has_details {
                                    egui::CollapsingHeader::new(lbl)
                                        .id_salt(("nc_if", dev.key().short_label(), &ic.name))
                                        .default_open(!ic.shutdown && ic.primary_ip.ip_address.is_some())
                                        .show(ui, |ui| {
                                            if let Some(ip) = &ic.primary_ip.ip_address {
                                                ui.label(format!("IP Address: {}", ip));
                                            }
                                            if let Some(mask) = &ic.primary_ip.subnet_mask {
                                                ui.label(format!("Subnet: {}", mask));
                                            }
                                            if let Some(gw) = &ic.primary_ip.default_gateway {
                                                ui.label(format!("Default Gateway: {}", gw));
                                            }
                                            if let Some(cr) = ic.clock_rate {
                                                ui.label(format!("Clock Rate: {}", cr));
                                            }
                                            if let Some(vid) = ic.vlan_id {
                                                if dev.kind.is_switch() {
                                                    ui.label(format!("VLAN: {}", vid));
                                                }
                                            }
                                        });
                                } else {
                                    ui.horizontal(|ui| {
                                        ui.add_space(16.0);
                                        ui.label(lbl);
                                    });
                                }
                            }

                            if dev.kind == DeviceKind::Router2600 {
                                let routes = sim.compute_routing_table(&state.network, &dev.key());
                                egui::CollapsingHeader::new("Routing Protocols")
                                    .id_salt(("nc_rt", dev.key().short_label()))
                                    .show(ui, |ui| {
                                        if dev.running_config.protocols.rip.is_some() {
                                            ui.label("RIP Routing");
                                        }
                                        for ig in &dev.running_config.protocols.igrps {
                                            ui.label(format!("IGRP Routing {}", ig.admin_sys));
                                        }
                                        for eg in &dev.running_config.protocols.eigrps {
                                            ui.label(format!("EIGRP Routing {}", eg.admin_sys));
                                        }
                                        for o in &dev.running_config.protocols.ospfs {
                                            ui.label(format!("OSPF Routing {}", o.process_id));
                                        }
                                        for r in routes {
                                            ui.monospace(format!(
                                                "{} {} {} -> {}",
                                                r.source.code(),
                                                r.destination_network,
                                                r.destination_subnet,
                                                r.next_hop
                                                    .as_deref()
                                                    .or(r.out_interface.as_deref())
                                                    .unwrap_or("direct")
                                            ));
                                        }
                                    });
                            }
                        });
                }
            });
        });
    state.show_net_configs = open;
}
