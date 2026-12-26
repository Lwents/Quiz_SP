use std::time::Duration;

use eframe::egui;
use lw_contracts::{
    CableColor, Connection, DeviceInterfaceRef, DeviceKey, DeviceKind, InterfaceKind, PacketType,
    SimulationOps,
};
use lw_core::{mask_to_prefix, parse_ipv4};

use crate::shared::menus::render_canvas_context_menu;
use crate::shared::ports::{
    large_close_button_rect, large_configs_button_rect, large_console_port_rect, large_native_size,
    large_port_hitboxes, port_anchor_in_rect, small_native_size,
};
use crate::shared::theme::{
    blue_striped_panel, green_pill_btn, native_px_to_points, snap_to_pixel, ROUTERSIM_STRIPE_DARK,
};
use crate::shared::{AppState, PendingRemoveConnDialog, PendingSerialDceDialog};

pub fn render_visualizer(ui: &mut egui::Ui, state: &mut AppState, sim: &dyn SimulationOps, vertical: Option<f32>) -> Vec<egui::Rect> {
    let touch = vertical.is_some();
    if ui.input(|i| i.key_pressed(egui::Key::Escape)) {
        state.pending_wire_start = None;
    }

    let available = ui.available_rect_before_wrap();
    let (rect, bg_resp) = ui.allocate_exact_size(available.size(), egui::Sense::click_and_drag());
    let painter = ui.painter_at(rect);

    // Pure classic RouterSim Deep Navy Blue (#000066) canvas (matches net-viz-screen.gif!)
    painter.rect_filled(rect, 0.0, state.canvas_bg);

    // Exact 1:1 RouterSim Right-Click Popup Menu on the blue background (matches nv_popup_menu.gif!)
    if !touch {
        bg_resp.context_menu(|ui| render_canvas_context_menu(ui, state));
    }
    // Scroll wheel zoom when pointer over canvas
    if bg_resp.hovered() {
        let scroll = ui.input(|i| i.raw_scroll_delta.y);
        if scroll.abs() > 0.1 {
            state.canvas_zoom = (state.canvas_zoom * (1.0 + scroll * 0.001)).clamp(0.5, 2.5);
        }
    }

    // Drag canvas background to pan
    if bg_resp.dragged_by(egui::PointerButton::Middle)
        || (bg_resp.dragged_by(egui::PointerButton::Primary) && state.dragging_device.is_none())
    {
        state.canvas_offset += bg_resp.drag_delta();
    }
    if bg_resp.clicked() {
        state.selected_device = None;
    }

    let ctx = ui.ctx().clone();
    let ppp = ctx.pixels_per_point().max(1.0);
    let px_scale = if touch { state.canvas_zoom.clamp(0.58, 1.65) } else { state.canvas_zoom / ppp };
    let offset = state.canvas_offset;
    let zoom = state.canvas_zoom;

    let to_screen = |x: f32, y: f32| -> egui::Pos2 {
        snap_to_pixel(
            &ctx,
            egui::pos2(rect.min.x + offset.x + x * zoom, rect.min.y + offset.y + y * zoom * vertical.unwrap_or(1.)),
        )
    };

    // Precompute exact pixel-snapped screen rects for every device
    let mut dev_rects: Vec<(DeviceKey, egui::Rect, bool)> = Vec::new();
    for dev in &state.network.devices {
        let key = dev.key();
        let expanded = state.expanded_devices.contains(&key);
        let small_sz = small_native_size(dev.kind) * px_scale;
        let native_px = if expanded {
            large_native_size(dev.kind)
        } else {
            small_native_size(dev.kind)
        };
        let tl = to_screen(dev.point.x as f32, dev.point.y as f32);
        let size_pt = native_px * px_scale;
        let mut raw_min = if expanded {
            // Center expanded backplate on small sprite center (authentic RouterSim behavior) and keep inside canvas
            let cx = tl.x + small_sz.x * 0.5;
            let cy = tl.y + 16.0 * px_scale + small_sz.y * 0.5;
            egui::pos2(cx - size_pt.x * 0.5, cy - size_pt.y * 0.5)
        } else {
            egui::pos2(tl.x, tl.y + 16.0 * px_scale)
        };
        if expanded {
            let min_x = rect.min.x + 6.0;
            let max_x = (rect.max.x - size_pt.x - 6.0).max(min_x);
            let min_y = rect.min.y + 20.0 * px_scale;
            let max_y = (rect.max.y - size_pt.y - 6.0).max(min_y);
            raw_min.x = raw_min.x.clamp(min_x, max_x);
            raw_min.y = raw_min.y.clamp(min_y, max_y);
        }
        let sprite_min = snap_to_pixel(&ctx, raw_min);
        let sprite_rect = egui::Rect::from_min_size(sprite_min, size_pt);
        dev_rects.push((key, sprite_rect, expanded));
    }

    let mut open_console: Option<DeviceKey> = None;
    let mut open_host_cfg: Option<DeviceKey> = None;
    let mut toggle_expand: Option<DeviceKey> = None;
    let mut clicked_port: Option<(DeviceKey, String, bool)> = None;

    // PASS 1: Draw all SMALL devices
    for (key, sprite_rect, expanded) in &dev_rects {
        if *expanded {
            continue;
        }
        let Some(dev_snap) = state.network.find_device(key).cloned() else {
            continue;
        };
        draw_device_header_and_sprite(
            &painter,
            state,
            &dev_snap,
            key,
            *sprite_rect,
            false,
            px_scale,
            touch,
        );

        let box_rect = egui::Rect::from_min_max(
            egui::pos2(sprite_rect.min.x - 2.0, sprite_rect.min.y - 16.0 * px_scale),
            egui::pos2(sprite_rect.max.x + 2.0, sprite_rect.max.y + 2.0),
        );
        let mut node_resp = ui.interact(
            box_rect,
            ui.make_persistent_id(("sm_node", key.short_label())),
            egui::Sense::click_and_drag(),
        );
        if !touch && state.show_tooltips {
            node_resp = node_resp.on_hover_text(
                "Right mouse click - connect device\nDouble click - bring up console",
            );
        }

        if node_resp.hovered() {
            ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
        }
        if node_resp.clicked() {
            state.selected_device = Some(key.clone());
        }
        if node_resp.double_clicked() {
            open_console = Some(key.clone());
        }
        if !touch && node_resp.secondary_clicked() {
            toggle_expand = Some(key.clone());
            state.selected_device = Some(key.clone());
        }
        if node_resp.drag_started_by(egui::PointerButton::Primary) {
            state.push_undo();
            state.dragging_device = Some(key.clone());
            state.selected_device = Some(key.clone());
        }
        if node_resp.dragged_by(egui::PointerButton::Primary)
            && state.dragging_device.as_ref() == Some(key)
        {
            let delta = node_resp.drag_delta() / zoom;
            if let Some(dm) = state.network.find_device_mut(key) {
                dm.point.x += delta.x.round() as i32;
                dm.point.y += delta.y.round() as i32;
            }
        }
        if node_resp.drag_stopped() && state.dragging_device.as_ref() == Some(key) {
            state.dragging_device = None;
        }
    }

    // PASS 2: Draw EXPANDED LARGE DEVICE BACKPLATES (razor-sharp & 100% clickable!)
    for (key, sprite_rect, expanded) in &dev_rects {
        if !*expanded {
            continue;
        }
        let Some(dev_snap) = state.network.find_device(key).cloned() else {
            continue;
        };
        draw_device_header_and_sprite(
            &painter,
            state,
            &dev_snap,
            key,
            *sprite_rect,
            true,
            px_scale,
            touch,
        );

        let scale_rect = |r: egui::Rect| -> egui::Rect {
            egui::Rect::from_min_max(
                snap_to_pixel(
                    &ctx,
                    egui::pos2(
                        sprite_rect.min.x + r.min.x * px_scale,
                        sprite_rect.min.y + r.min.y * px_scale,
                    ),
                ),
                snap_to_pixel(
                    &ctx,
                    egui::pos2(
                        sprite_rect.min.x + r.max.x * px_scale,
                        sprite_rect.min.y + r.max.y * px_scale,
                    ),
                ),
            )
        };

        let close_r = scale_rect(large_close_button_rect(dev_snap.kind));
        let cfg_r = large_configs_button_rect(dev_snap.kind).map(scale_rect);
        let con_r = large_console_port_rect(dev_snap.kind).map(scale_rect);
        let port_boxes: Vec<(String, bool, egui::Rect)> = large_port_hitboxes(dev_snap.kind)
            .into_iter()
            .map(|hb| (hb.name.to_string(), hb.is_serial, scale_rect(hb.rect)))
            .collect();

        for (pname, is_ser, pr) in &port_boxes {
            if state.network.is_port_connected(key, pname) {
                let occ_tex = if *is_ser {
                    state
                        .assets
                        .close_serial
                        .as_ref()
                        .or(state.assets.occupied_port.as_ref())
                } else {
                    state.assets.occupied_port.as_ref()
                };
                if let Some(ot) = occ_tex {
                    let sz = native_px_to_points(&ctx, ot.size_vec2()) * zoom;
                    let draw_r = egui::Rect::from_center_size(pr.center(), sz.min(pr.size()));
                    painter.image(
                        ot.id(),
                        draw_r,
                        egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
                        egui::Color32::WHITE,
                    );
                }
            }
            let is_wire_src = state
                .pending_wire_start
                .as_ref()
                .map(|(dk, pn)| dk == key && pn == pname)
                .unwrap_or(false);
            if is_wire_src {
                painter.rect_stroke(
                    *pr,
                    1.0,
                    egui::Stroke::new(2.0_f32, egui::Color32::YELLOW),
                    egui::StrokeKind::Outside,
                );
            }
        }

        let bp_resp = ui.interact(
            *sprite_rect,
            ui.make_persistent_id(("lg_backplate", key.short_label())),
            egui::Sense::click_and_drag(),
        );

        let mut hover_tip: Option<String> = None;
        if let Some(hpos) = bp_resp.hover_pos() {
            if close_r.contains(hpos) {
                ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
                painter.rect_stroke(
                    close_r,
                    2.0,
                    egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(15, 145, 6)),
                    egui::StrokeKind::Outside,
                );
                hover_tip = Some("Close back view".into());
            } else if cfg_r.map(|r| r.contains(hpos)).unwrap_or(false) {
                ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
                painter.rect_stroke(
                    cfg_r.unwrap(),
                    2.0,
                    egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(15, 145, 6)),
                    egui::StrokeKind::Outside,
                );
                hover_tip = Some("Configure Host IP / Gateway / DHCP".into());
            } else if con_r.map(|r| r.contains(hpos)).unwrap_or(false) {
                ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
                painter.rect_stroke(
                    con_r.unwrap(),
                    1.0,
                    egui::Stroke::new(1.5_f32, egui::Color32::YELLOW),
                    egui::StrokeKind::Outside,
                );
                hover_tip = Some("Open Console".into());
            } else if let Some((pname, _, pr)) = port_boxes.iter().find(|(_, _, r)| r.contains(hpos))
            {
                ctx.set_cursor_icon(egui::CursorIcon::PointingHand);
                painter.rect_stroke(
                    *pr,
                    1.0,
                    egui::Stroke::new(2.0_f32, egui::Color32::from_rgb(0, 255, 0)),
                    egui::StrokeKind::Outside,
                );
                let occ = state.network.is_port_connected(key, pname);
                hover_tip = Some(if occ {
                    format!("{} (connected — click to disconnect)", pname)
                } else {
                    format!("{} — click once to connect", pname)
                });
            }
        }
        if state.show_tooltips {
            if let Some(tip) = hover_tip {
                bp_resp.clone().on_hover_text(tip);
            }
        }

        if bp_resp.clicked() {
            state.selected_device = Some(key.clone());
            if let Some(cpos) = bp_resp.interact_pointer_pos() {
                if close_r.contains(cpos) {
                    toggle_expand = Some(key.clone());
                } else if cfg_r.map(|r| r.contains(cpos)).unwrap_or(false) {
                    if dev_snap.kind == DeviceKind::Host {
                        open_host_cfg = Some(key.clone());
                    }
                } else if con_r.map(|r| r.contains(cpos)).unwrap_or(false) {
                    open_console = Some(key.clone());
                } else if let Some((pname, is_ser, _)) =
                    port_boxes.iter().find(|(_, _, r)| r.contains(cpos))
                {
                    clicked_port = Some((key.clone(), pname.clone(), *is_ser));
                }
            }
        }

        if bp_resp.secondary_clicked() {
            toggle_expand = Some(key.clone());
        }

        if bp_resp.drag_started_by(egui::PointerButton::Primary) {
            let on_control = bp_resp
                .interact_pointer_pos()
                .map(|p| {
                    close_r.contains(p)
                        || cfg_r.map(|r| r.contains(p)).unwrap_or(false)
                        || con_r.map(|r| r.contains(p)).unwrap_or(false)
                        || port_boxes.iter().any(|(_, _, r)| r.contains(p))
                })
                .unwrap_or(false);
            if !on_control {
                state.push_undo();
                state.dragging_device = Some(key.clone());
                state.selected_device = Some(key.clone());
            }
        }
        if bp_resp.dragged_by(egui::PointerButton::Primary)
            && state.dragging_device.as_ref() == Some(key)
        {
            let delta = bp_resp.drag_delta() / zoom;
            if let Some(dm) = state.network.find_device_mut(key) {
                dm.point.x += delta.x.round() as i32;
                dm.point.y += delta.y.round() as i32;
            }
        }
        if bp_resp.drag_stopped() && state.dragging_device.as_ref() == Some(key) {
            state.dragging_device = None;
        }
    }

    // PASS 3: Draw Cables + Cable-Colored Port Numbers & IP/CIDR Overlays ON TOP (matches original RouterSim where wires plug visibly into expanded jacks!)
    let mut placed_labels: Vec<egui::Rect> = Vec::new();
    let dev_obstacles: Vec<egui::Rect> = dev_rects
        .iter()
        .map(|(_, r, _)| {
            egui::Rect::from_min_max(
                egui::pos2(r.min.x - 2.0, r.min.y - 16.0 * px_scale),
                egui::pos2(r.max.x + 2.0, r.max.y + 2.0),
            )
        })
        .collect();

    for conn in &state.network.connections {
        let Some((_, r1, exp1)) = dev_rects
            .iter()
            .find(|(k, _, _)| *k == conn.initiating.device_key())
        else {
            continue;
        };
        let Some((_, r2, exp2)) = dev_rects
            .iter()
            .find(|(k, _, _)| *k == conn.destination.device_key())
        else {
            continue;
        };
        let p1 = port_anchor_in_rect(conn.initiating.kind, &conn.initiating.interface, *r1, *exp1);
        let p2 = port_anchor_in_rect(
            conn.destination.kind,
            &conn.destination.interface,
            *r2,
            *exp2,
        );

        let color = match conn.color {
            CableColor::Red => egui::Color32::from_rgb(255, 0, 0),
            CableColor::Green => egui::Color32::from_rgb(0, 255, 0),
            CableColor::White => egui::Color32::WHITE,
        };
        let stroke = egui::Stroke::new(state.line_thickness, color);

        if conn.color == CableColor::Red {
            draw_serial_lightning(&painter, p1, p2, stroke);
        } else {
            painter.line_segment([p1, p2], stroke);
        }

        // Authentic RouterSim Port Number + IP/CIDR labels right along each cable end in the cable's exact color!
        if state.show_port_numbers || state.show_ip_addresses {
            let delta = p2 - p1;
            let len = delta.length().max(1.0);
            let dir = delta / len;

            let a1 = cable_label_anchor(p1, dir, len, *r1, px_scale);
            let a2 = cable_label_anchor(p2, -dir, len, *r2, px_scale);

            draw_cable_endpoint_label(
                &painter,
                state,
                &conn.initiating,
                a1,
                dir,
                color,
                zoom,
                &dev_obstacles,
                &mut placed_labels,
            );
            draw_cable_endpoint_label(
                &painter,
                state,
                &conn.destination,
                a2,
                -dir,
                color,
                zoom,
                &dev_obstacles,
                &mut placed_labels,
            );
        }
    }

    // Rubber-band yellow preview while wiring from a port jack
    if let Some((ref src_key, ref src_port)) = state.pending_wire_start {
        if let (Some((_, sr, sexp)), Some(mouse)) = (
            dev_rects.iter().find(|(k, _, _)| k == src_key),
            ui.input(|i| i.pointer.hover_pos()),
        ) {
            let p1 = port_anchor_in_rect(src_key.kind, src_port, *sr, *sexp);
            painter.line_segment([p1, mouse], egui::Stroke::new(1.8_f32, egui::Color32::YELLOW));
        }
    }

    // PASS 4: Live Animated Packet Flights gliding along cables (ping / tracert / telnet!)
    let now = ui.input(|i| i.time);
    state
        .active_flights
        .retain(|f| now <= f.started_at + f.duration + 0.45);
    if !state.active_flights.is_empty() {
        draw_active_packet_flights(&painter, state, &dev_rects, now);
        ctx.request_repaint_after(Duration::from_millis(16));
    }

    // Apply deferred actions
    if let Some(k) = open_console {
        state.open_console_for(k);
    }
    if let Some(k) = open_host_cfg {
        state.open_host_config_for(k);
    }
    if let Some(k) = toggle_expand {
        if !state.expanded_devices.remove(&k) {
            state.expanded_devices.insert(k);
        }
    }
    if let Some((dev_key, port_name, is_serial)) = clicked_port {
        handle_port_click(state, sim, dev_key, port_name, is_serial);
    }

    if touch {
        return dev_rects.into_iter().map(|(_, r, _)| r).collect();
    }
    render_serial_dce_dialog(ui.ctx(), state, sim);
    render_remove_conn_dialog(ui.ctx(), state, sim);
    Vec::new()
}

/// Computes a point along the cable starting at `origin` in direction `dir` that is guaranteed
/// to clear the device's sprite bounding box `dev_rect` so Port/IP labels never overlap the chassis.
fn cable_label_anchor(
    origin: egui::Pos2,
    dir: egui::Vec2,
    cable_len: f32,
    dev_rect: egui::Rect,
    px_scale: f32,
) -> egui::Pos2 {
    let padded = egui::Rect::from_min_max(
        egui::pos2(dev_rect.min.x - 4.0 * px_scale, dev_rect.min.y - 16.0 * px_scale),
        egui::pos2(dev_rect.max.x + 4.0 * px_scale, dev_rect.max.y + 4.0 * px_scale),
    );
    let mut t_exit = 0.0_f32;
    if padded.contains(origin) {
        let tx = if dir.x > 1e-4 {
            (padded.max.x - origin.x) / dir.x
        } else if dir.x < -1e-4 {
            (padded.min.x - origin.x) / dir.x
        } else {
            f32::INFINITY
        };
        let ty = if dir.y > 1e-4 {
            (padded.max.y - origin.y) / dir.y
        } else if dir.y < -1e-4 {
            (padded.min.y - origin.y) / dir.y
        } else {
            f32::INFINITY
        };
        let t_min = tx.min(ty);
        if t_min.is_finite() && t_min > 0.0 {
            t_exit = t_min;
        }
    }
    let dist = (t_exit + 8.0 * px_scale)
        .max(20.0 * px_scale)
        .min(cable_len * 0.42);
    origin + dir * dist
}

#[allow(clippy::too_many_arguments)]
fn draw_cable_endpoint_label(
    painter: &egui::Painter,
    state: &AppState,
    endpoint: &DeviceInterfaceRef,
    pos: egui::Pos2,
    dir: egui::Vec2,
    cable_color: egui::Color32,
    zoom: f32,
    dev_obstacles: &[egui::Rect],
    placed_labels: &mut Vec<egui::Rect>,
) {
    let font = egui::FontId::proportional(11.0 * zoom.clamp(0.85, 1.3));
    let mut lines: Vec<String> = Vec::new();
    if state.show_port_numbers {
        lines.push(endpoint.interface.clone());
    }
    if state.show_ip_addresses {
        if let Some(dev) = state.network.find_device(&endpoint.device_key()) {
            if let Some(ic) = dev.find_interface(&endpoint.interface) {
                if let Some(ip) = &ic.primary_ip.ip_address {
                    let cidr = ic
                        .primary_ip
                        .subnet_mask
                        .as_deref()
                        .and_then(parse_ipv4)
                        .map(|m| format!("{}/{}", ip, mask_to_prefix(m)))
                        .unwrap_or_else(|| ip.clone());
                    lines.push(cidr);
                }
            }
        }
    }
    if lines.is_empty() {
        return;
    }

    let text = lines.join("\n");
    let align = match (dir.x >= 0.0, dir.y >= 0.0) {
        (true, true) => egui::Align2::LEFT_TOP,
        (true, false) => egui::Align2::LEFT_BOTTOM,
        (false, true) => egui::Align2::RIGHT_TOP,
        (false, false) => egui::Align2::RIGHT_BOTTOM,
    };
    let nudge = egui::vec2(
        if dir.x >= 0.0 { 4.0 } else { -4.0 },
        if dir.y >= 0.0 { 2.0 } else { -2.0 },
    );
    let anchor = pos + nudge;

    let galley = painter.layout_no_wrap(text, font, cable_color);
    let base_rect = align.anchor_size(anchor, galley.size());
    let h = galley.size().y + 4.0;
    let w = galley.size().x + 6.0;

    // Collision-free candidate search: avoid overlapping device sprites AND previously placed labels!
    let candidates = [
        egui::Vec2::ZERO,
        egui::vec2(0.0, -h),
        egui::vec2(0.0, h),
        egui::vec2(if dir.x >= 0.0 { 16.0 } else { -16.0 }, -h),
        egui::vec2(if dir.x >= 0.0 { 16.0 } else { -16.0 }, h),
        egui::vec2(0.0, -h * 2.0),
        egui::vec2(0.0, h * 2.0),
        egui::vec2(if dir.x >= 0.0 { w * 0.5 } else { -w * 0.5 }, -h),
        egui::vec2(if dir.x >= 0.0 { w * 0.5 } else { -w * 0.5 }, h),
    ];

    let overlap_cost = |cand: egui::Rect| -> f32 {
        let mut cost = 0.0_f32;
        for obs in dev_obstacles {
            let inter = cand.intersect(*obs);
            if inter.is_positive() {
                cost += inter.area() * 2.5;
            }
        }
        for prev in placed_labels.iter() {
            let inter = cand.intersect(*prev);
            if inter.is_positive() {
                cost += inter.area() * 3.0;
            }
        }
        cost
    };

    let mut best_rect = base_rect;
    let mut best_cost = overlap_cost(base_rect.expand(2.0));
    if best_cost > 0.0 {
        for off in &candidates[1..] {
            let cand = base_rect.translate(*off);
            let c = overlap_cost(cand.expand(2.0));
            if c < best_cost {
                best_cost = c;
                best_rect = cand;
                if c <= 0.01 {
                    break;
                }
            }
        }
    }

    // Paint clean text directly on the navy canvas without a dark pill box (exact CCNA5 look).
    let pill = best_rect.expand2(egui::vec2(2.0, 1.0));
    painter.galley(best_rect.min, galley, cable_color);
    placed_labels.push(pill);
}

#[allow(clippy::too_many_arguments)]
fn draw_device_header_and_sprite(
    painter: &egui::Painter,
    state: &AppState,
    dev_snap: &lw_contracts::Device,
    key: &DeviceKey,
    sprite_rect: egui::Rect,
    expanded: bool,
    px_scale: f32,
    touch: bool,
) {
    let is_selected = state.selected_device.as_ref() == Some(key);
    let console_open = state
        .console_windows
        .get(key)
        .map(|t| t.open)
        .unwrap_or(false);

    let box_rect = egui::Rect::from_min_max(
        egui::pos2(sprite_rect.min.x - 2.0, sprite_rect.min.y - 16.0 * px_scale),
        egui::pos2(sprite_rect.max.x + 2.0, sprite_rect.max.y + 2.0),
    );
    if is_selected {
        painter.rect_stroke(
            box_rect,
            0.0,
            egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(175, 175, 195)),
            egui::StrokeKind::Outside,
        );
    }

    let label = if state.show_hostnames {
        dev_snap.hostname()
    } else {
        dev_snap.key().display_label()
    };
    let label_color = if state.canvas_bg.r() > 180 && state.canvas_bg.g() > 180 {
        egui::Color32::BLACK
    } else {
        egui::Color32::WHITE
    };
    painter.text(
        egui::pos2(sprite_rect.center().x, sprite_rect.min.y - 3.0 * px_scale),
        egui::Align2::CENTER_BOTTOM,
        &label,
        egui::FontId::proportional(if touch {12.} else {11.5 * state.canvas_zoom.clamp(0.8, 1.3)}),
        label_color,
    );

    if console_open {
        let ind_rect = egui::Rect::from_min_size(
            egui::pos2(
                sprite_rect.max.x - 11.0 * px_scale,
                sprite_rect.min.y - 13.0 * px_scale,
            ),
            egui::vec2(10.0 * px_scale, 10.0 * px_scale),
        );
        if let Some(ind_tex) = &state.assets.console_indicator {
            painter.image(
                ind_tex.id(),
                ind_rect,
                egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
                egui::Color32::WHITE,
            );
        } else {
            painter.rect_filled(ind_rect, 1.0, egui::Color32::from_rgb(220, 40, 40));
        }
    }

    let tex_opt = if expanded {
        state.assets.device_large.get(&dev_snap.kind)
    } else {
        state.assets.device_small.get(&dev_snap.kind)
    };
    if let Some(tex) = tex_opt {
        painter.image(
            tex.id(),
            sprite_rect,
            egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
            egui::Color32::WHITE,
        );
    } else {
        painter.rect_filled(sprite_rect, 2.0, egui::Color32::from_rgb(180, 180, 190));
    }

    // For Hosts with unconnected E0/0 (or Switch management IP), still show IP below when View -> IP Addresses is on
    if state.show_ip_addresses && !expanded && dev_snap.kind == DeviceKind::Host {
        if !state.network.is_port_connected(key, "E0/0") {
            if let Some(ip) = dev_snap
                .find_interface("E0/0")
                .and_then(|i| i.primary_ip.ip_address.as_ref())
            {
                painter.text(
                    egui::pos2(sprite_rect.center().x, sprite_rect.max.y + 3.0),
                    egui::Align2::CENTER_TOP,
                    ip,
                    egui::FontId::proportional(10.5 * state.canvas_zoom.clamp(0.8, 1.2)),
                    egui::Color32::from_rgb(0, 235, 0),
                );
            }
        }
    }
}

fn serial_lightning_points(p1: egui::Pos2, p2: egui::Pos2) -> [egui::Pos2; 4] {
    // Classic RouterSim CCNA 5.0 sharp red serial Z-lightning bolt (matches Two_router_labs.gif & connected.gif):
    // segment 1 shoots past midpoint, middle jog cuts sharply back across midpoint, segment 3 continues to p2.
    let mid = p1.lerp(p2, 0.5);
    let delta = p2 - p1;
    let len = delta.length().max(1.0);
    let dir = delta / len;
    let perp = egui::vec2(-dir.y, dir.x);
    let step = (len * 0.14).clamp(8.0, 22.0);
    let offset = (len * 0.055).clamp(5.0, 9.0);
    let k1 = mid + dir * step + perp * offset;
    let k2 = mid - dir * step - perp * offset;
    [p1, k1, k2, p2]
}

fn draw_serial_lightning(
    painter: &egui::Painter,
    p1: egui::Pos2,
    p2: egui::Pos2,
    stroke: egui::Stroke,
) {
    let pts = serial_lightning_points(p1, p2);
    painter.line_segment([pts[0], pts[1]], stroke);
    painter.line_segment([pts[1], pts[2]], stroke);
    painter.line_segment([pts[2], pts[3]], stroke);
}

fn flight_packet_color(ty: PacketType) -> egui::Color32 {
    match ty {
        PacketType::EchoRequest => egui::Color32::from_rgb(235, 130, 235),
        PacketType::EchoReply => egui::Color32::from_rgb(185, 85, 255),
        PacketType::TelnetRequest => egui::Color32::from_rgb(0, 235, 0),
        PacketType::TelnetReply => egui::Color32::from_rgb(0, 175, 0),
        PacketType::RipUpdate => egui::Color32::from_rgb(240, 40, 40),
        PacketType::IgrpUpdate => egui::Color32::from_rgb(245, 235, 0),
        PacketType::EigrpUpdate => egui::Color32::from_rgb(205, 140, 35),
        PacketType::OspfUpdate => egui::Color32::from_rgb(255, 165, 0),
    }
}

fn sample_polyline(segs: &[(egui::Pos2, egui::Pos2, f32)], dist: f32) -> Option<egui::Pos2> {
    let mut rem = dist.max(0.0);
    for (a, b, len) in segs {
        if rem <= *len || *len <= 1e-4 {
            let frac = if *len > 1e-4 {
                (rem / *len).clamp(0.0, 1.0)
            } else {
                0.0
            };
            return Some(a.lerp(*b, frac));
        }
        rem -= *len;
    }
    segs.last().map(|(_, b, _)| *b)
}

fn draw_active_packet_flights(
    painter: &egui::Painter,
    state: &AppState,
    dev_rects: &[(DeviceKey, egui::Rect, bool)],
    now: f64,
) {
    for flight in &state.active_flights {
        let col = flight_packet_color(flight.packet_type);
        let t = ((now - flight.started_at) / flight.duration.max(0.05)) as f32;

        // Build complete multi-hop screen polyline matching exact cable geometry (including red serial Z-bolts!)
        let mut segs: Vec<(egui::Pos2, egui::Pos2, f32)> = Vec::new();
        let mut total_len = 0.0_f32;

        for hop in &flight.links {
            let Some((_, r1, exp1)) = dev_rects.iter().find(|(k, _, _)| *k == hop.from_device)
            else {
                continue;
            };
            let Some((_, r2, exp2)) = dev_rects.iter().find(|(k, _, _)| *k == hop.to_device) else {
                continue;
            };
            let p1 = port_anchor_in_rect(hop.from_device.kind, &hop.from_port, *r1, *exp1);
            let p2 = port_anchor_in_rect(hop.to_device.kind, &hop.to_port, *r2, *exp2);
            let is_serial = hop.from_port.starts_with('S')
                || hop.from_port.starts_with('s')
                || hop.to_port.starts_with('S')
                || hop.to_port.starts_with('s');
            if is_serial {
                let pts = serial_lightning_points(p1, p2);
                for w in pts.windows(2) {
                    let l = (w[1] - w[0]).length();
                    total_len += l;
                    segs.push((w[0], w[1], l));
                }
            } else {
                let l = (p2 - p1).length();
                total_len += l;
                segs.push((p1, p2, l));
            }
        }

        if (0.0..=1.0).contains(&t) && total_len > 1.0 {
            let head_d = t * total_len;
            let tail_d = (head_d - 22.0).max(0.0);
            if let (Some(head), Some(tail)) =
                (sample_polyline(&segs, head_d), sample_polyline(&segs, tail_d))
            {
                let trail_col =
                    egui::Color32::from_rgba_unmultiplied(col.r(), col.g(), col.b(), 150);
                painter.line_segment([tail, head], egui::Stroke::new(3.5_f32, trail_col));

                let halo = egui::Color32::from_rgba_unmultiplied(col.r(), col.g(), col.b(), 90);
                painter.circle_filled(head, 10.0, halo);
                painter.circle_filled(head, 5.5, egui::Color32::WHITE);
                painter.circle_filled(head, 4.2, col);
            }
        }

        // Draw crisp pulsing red X at the device where an unreachable packet dropped
        if let Some(fail_dev) = &flight.failed_at {
            let show_drop = segs.is_empty() || t >= 0.85;
            if show_drop {
                let drop_age = if segs.is_empty() {
                    (now - flight.started_at) as f32
                } else {
                    (now - (flight.started_at + flight.duration * 0.85)) as f32
                };
                let alpha_f = (1.0 - (drop_age / 0.55).clamp(0.0, 1.0)).clamp(0.0, 1.0);
                if alpha_f > 0.02 {
                    if let Some((_, fr, _)) = dev_rects.iter().find(|(k, _, _)| k == fail_dev) {
                        let c = fr.center();
                        let a = (alpha_f * 240.0) as u8;
                        let halo_a = (alpha_f * 95.0) as u8;
                        let red = egui::Color32::from_rgba_unmultiplied(255, 55, 55, a);
                        painter.circle_filled(
                            c,
                            14.0,
                            egui::Color32::from_rgba_unmultiplied(255, 40, 40, halo_a),
                        );
                        let s = 7.5;
                        let st = egui::Stroke::new(2.6_f32, red);
                        painter.line_segment(
                            [egui::pos2(c.x - s, c.y - s), egui::pos2(c.x + s, c.y + s)],
                            st,
                        );
                        painter.line_segment(
                            [egui::pos2(c.x + s, c.y - s), egui::pos2(c.x - s, c.y + s)],
                            st,
                        );
                    }
                }
            }
        }
    }
}

pub(crate) fn handle_port_click(
    state: &mut AppState,
    sim: &dyn SimulationOps,
    dev_key: DeviceKey,
    port_name: String,
    is_serial: bool,
) {
    if state.network.is_port_connected(&dev_key, &port_name) {
        state.pending_wire_start = None;
        state.pending_remove_conn = Some(PendingRemoveConnDialog {
            device: dev_key,
            port: port_name,
        });
        return;
    }

    let Some((src_dev, src_port)) = state.pending_wire_start.take() else {
        state.pending_wire_start = Some((dev_key.clone(), port_name.clone()));
        state.status_line = format!(
            "Selected {} {} — Now right-click another device and click an open port.",
            dev_key.display_label(),
            port_name
        );
        return;
    };

    if src_dev == dev_key {
        state.status_line = "Cannot connect device to itself.".into();
        return;
    }

    let src_is_serial = state
        .network
        .find_device(&src_dev)
        .and_then(|d| d.find_interface(&src_port))
        .map(|i| i.kind == InterfaceKind::Serial)
        .unwrap_or(false);

    if src_is_serial != is_serial {
        state.status_line = if src_is_serial {
            format!("Port {} of {} is not serial.", port_name, dev_key.display_label())
        } else {
            format!("Port {} of {} is not Ethernet.", port_name, dev_key.display_label())
        };
        return;
    }

    if is_serial {
        state.pending_serial_dce = Some(PendingSerialDceDialog {
            src_device: src_dev,
            src_port,
            dst_device: dev_key,
            dst_port: port_name,
        });
    } else {
        finalize_connection(state, sim, src_dev, src_port, dev_key, port_name, None);
    }
}

pub(crate) fn finalize_connection(
    state: &mut AppState,
    sim: &dyn SimulationOps,
    src_dev: DeviceKey,
    src_port: String,
    dst_dev: DeviceKey,
    dst_port: String,
    serial_dce_is_src: Option<bool>,
) {
    state.push_undo();
    let color = if serial_dce_is_src.is_some() {
        CableColor::Red
    } else if src_dev.kind.is_switch() ^ dst_dev.kind.is_switch() {
        CableColor::Green
    } else {
        CableColor::White
    };

    let clock_side = serial_dce_is_src.map(|dce_src| {
        let (dce_d, dce_p) = if dce_src {
            (&src_dev, &src_port)
        } else {
            (&dst_dev, &dst_port)
        };
        if let Some(d) = state.network.find_device_mut(dce_d) {
            if let Some(ic) = d.find_interface_mut(dce_p) {
                ic.has_clock = true;
            }
        }
        format!("{}{}{}", dce_d.kind.display_type(), dce_d.id, dce_p)
    });

    state.network.connections.push(Connection {
        name: format!("{}{}{}", src_dev.kind.display_type(), src_dev.id, src_port),
        color,
        clock_side,
        initiating: DeviceInterfaceRef {
            id: src_dev.id.clone(),
            kind: src_dev.kind,
            interface: src_port.clone(),
        },
        destination: DeviceInterfaceRef {
            id: dst_dev.id.clone(),
            kind: dst_dev.kind,
            interface: dst_port.clone(),
        },
    });
    let pkts = sim.recompute_all(&mut state.network);
    state.packets.extend(pkts);
    state.status_line = format!(
        "Connected {} {} <-> {} {}.",
        src_dev.display_label(),
        src_port,
        dst_dev.display_label(),
        dst_port
    );
}

fn render_serial_dce_dialog(ctx: &egui::Context, state: &mut AppState, sim: &dyn SimulationOps) {
    let Some(dlg) = state.pending_serial_dce.clone() else {
        return;
    };
    let mut choice: Option<Option<bool>> = None;
    egui::Window::new(egui::RichText::new("DCE or DTE").color(egui::Color32::WHITE).strong())
        .order(egui::Order::Foreground)
        .collapsible(false)
        .resizable(false)
        .constrain(true)
        .auto_sized()
        .anchor(egui::Align2::CENTER_CENTER, egui::Vec2::ZERO)
        .frame(
            egui::Frame::window(&ctx.style())
                .fill(ROUTERSIM_STRIPE_DARK)
                .inner_margin(0.0),
        )
        .show(ctx, |ui| {
            blue_striped_panel(ui, 14.0, |ui| {
                ui.label(
                    egui::RichText::new(format!(
                        "Starting serial connection from port: {} on {}.\nSpecify DCE or DTE for this connection:",
                        dlg.src_port,
                        dlg.src_device.display_label()
                    ))
                    .color(egui::Color32::WHITE)
                    .strong(),
                );
                ui.add_space(10.0);
                ui.horizontal(|ui| {
                    if green_pill_btn(ui, &state.assets, "dce", true, "DCE").clicked() {
                        choice = Some(Some(true));
                    }
                    if green_pill_btn(ui, &state.assets, "dte", true, "DTE").clicked() {
                        choice = Some(Some(false));
                    }
                    if green_pill_btn(ui, &state.assets, "cancel", true, "Cancel").clicked() {
                        choice = Some(None);
                    }
                });
            });
        });

    if let Some(c) = choice {
        state.pending_serial_dce = None;
        if let Some(dce_is_src) = c {
            finalize_connection(
                state,
                sim,
                dlg.src_device,
                dlg.src_port,
                dlg.dst_device,
                dlg.dst_port,
                Some(dce_is_src),
            );
        }
    }
}

fn render_remove_conn_dialog(ctx: &egui::Context, state: &mut AppState, sim: &dyn SimulationOps) {
    let Some(dlg) = state.pending_remove_conn.clone() else {
        return;
    };
    let mut result: Option<bool> = None;
    egui::Window::new(egui::RichText::new("Remove Connection").color(egui::Color32::WHITE).strong())
        .order(egui::Order::Foreground)
        .collapsible(false)
        .resizable(false)
        .constrain(true)
        .auto_sized()
        .anchor(egui::Align2::CENTER_CENTER, egui::Vec2::ZERO)
        .frame(
            egui::Frame::window(&ctx.style())
                .fill(ROUTERSIM_STRIPE_DARK)
                .inner_margin(0.0),
        )
        .show(ctx, |ui| {
            blue_striped_panel(ui, 14.0, |ui| {
                ui.label(
                    egui::RichText::new(format!(
                        "Port {} of {} is not open.\nRemove this connection?",
                        dlg.port,
                        dlg.device.display_label()
                    ))
                    .color(egui::Color32::WHITE)
                    .strong(),
                );
                ui.add_space(10.0);
                ui.horizontal(|ui| {
                    if green_pill_btn(ui, &state.assets, "yes", true, "Yes").clicked() {
                        result = Some(true);
                    }
                    if green_pill_btn(ui, &state.assets, "no", true, "No").clicked() {
                        result = Some(false);
                    }
                });
            });
        });

    if let Some(remove) = result {
        state.pending_remove_conn = None;
        if remove {
            state.push_undo();
            state.network.remove_connection_on_port(&dlg.device, &dlg.port);
            let pkts = sim.recompute_all(&mut state.network);
            state.packets.extend(pkts);
            state.status_line = format!(
                "Removed connection on {} {}.",
                dlg.device.display_label(),
                dlg.port
            );
        }
    }
}
