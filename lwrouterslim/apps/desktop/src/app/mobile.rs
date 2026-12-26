use crate::features::{console, host_config, visualizer};
use crate::shared::{ports::large_port_hitboxes, AppState, UiAction};
use eframe::egui;
use lw_contracts::{DeviceKind, SimulationOps};
use serde_json::json;
use std::{cell::RefCell, rc::Rc, time::Duration};

#[derive(Default, Clone)]
pub(crate) struct Controls {
    queue: Rc<RefCell<Vec<(String, String)>>>,
    ctx: Rc<RefCell<Option<egui::Context>>>,
}
impl Controls {
    pub fn send(&self, action: String, value: String) {
        self.queue.borrow_mut().push((action, value));
        if let Some(ctx) = self.ctx.borrow().as_ref() {
            ctx.request_repaint()
        }
    }
}

#[derive(Default)]
pub(crate) struct Mobile {
    controls: Controls,
    notify: Option<js_sys::Function>,
    enabled: bool,
    compact_desktop: bool,
    pub fit: bool,
    last_size: egui::Vec2,
    css_width: f32,
    vertical: f32,
    after_action: bool,
    origin: Option<egui::Vec2>,
    last: String,
}
impl Mobile {
    pub fn connect(
        &mut self,
        controls: Controls,
        notify: Option<js_sys::Function>,
        ctx: &egui::Context,
    ) {
        *controls.ctx.borrow_mut() = Some(ctx.clone());
        self.controls = controls;
        self.notify = notify;
    }
    pub fn update(
        &mut self,
        ctx: &egui::Context,
        s: &mut AppState,
        sim: &dyn SimulationOps,
    ) -> bool {
        let size = ctx.screen_rect().size();
        let now = ctx.input(|i| i.time);
        let mut line = None;
        if self.after_action {
            self.fit = true;
            self.after_action = false;
        }
        if !self.controls.queue.borrow().is_empty() {
            ctx.request_repaint();
        }
        for (action, arg) in self.controls.queue.take() {
            if action == "desktop-fit" {
                self.compact_desktop = arg == "on";
                self.fit = self.compact_desktop;
                if !self.compact_desktop {
                    ctx.set_zoom_factor(1.);
                    s.canvas_zoom = 1.;
                    s.canvas_offset = egui::vec2(20., 20.);
                }
                continue;
            }
            if action == "mode" {
                if self.enabled == (arg == "mobile") {
                    continue;
                }
                self.enabled = arg == "mobile";
                self.fit = true;
                self.last.clear();
                s.expanded_devices.clear();
                if !self.enabled {
                    ctx.set_zoom_factor(1.);
                    s.canvas_zoom = 1.;
                    s.canvas_offset = egui::vec2(20., 20.);
                }
                continue;
            }
            // Send only simulator labels and cable endpoints, on an explicit user request.
            if action == "diagram" {
                let data = json!({
                    "diagram": {
                        "devices": s.network.devices.iter().map(|d|json!({"id":d.key().short_label(),"name":d.key().display_label()})).collect::<Vec<_>>(),
                        "links": s.network.connections.iter().map(|c|format!("{} {} ↔ {} {}", c.initiating.device_key().display_label(),c.initiating.interface,c.destination.device_key().display_label(),c.destination.interface)).collect::<Vec<_>>(),
                        "selected":s.selected_device.as_ref().map(|k|k.display_label())
                    }
                });
                if let Some(cb) = &self.notify {
                    let _ = cb.call1(&wasm_bindgen::JsValue::NULL, &data.to_string().into());
                }
                continue;
            }
            if action == "highlight" {
                if let Some(d) = s
                    .network
                    .devices
                    .iter()
                    .find(|d| d.key().short_label() == arg)
                {
                    s.selected_device = Some(d.key());
                    let y = if self.enabled {
                        self.vertical.max(1.)
                    } else {
                        1.
                    };
                    s.canvas_offset = size * 0.5
                        - egui::vec2(d.point.x as f32, d.point.y as f32 * y) * s.canvas_zoom
                        - egui::vec2(25., 18.);
                }
                continue;
            }
            if !self.enabled {
                continue;
            }
            let selected = s.selected_device.clone();
            match action.as_str() {
                "width" => self.css_width = arg.parse().unwrap_or_default(),
                "drag" => {
                    self.origin = selected
                        .and_then(|k| s.network.find_device(&k))
                        .map(|d| egui::vec2(d.point.x as f32, d.point.y as f32));
                    if self.origin.is_some() {
                        s.push_undo();
                    }
                }
                "move" | "pan" | "pinch" => {
                    if let Ok([x, y, scale]) = serde_json::from_str::<[f32; 3]>(&arg) {
                        let delta = egui::vec2(x * size.x, y * size.y);
                        if action == "pan" {
                            s.canvas_offset += delta;
                        } else if action == "pinch" {
                            let z = s.canvas_zoom;
                            s.canvas_zoom = (z * scale).clamp(0.08, 3.);
                            s.canvas_offset =
                                delta + (s.canvas_offset - delta) * (s.canvas_zoom / z);
                        } else if let (Some(origin), Some(k)) = (self.origin, selected) {
                            if let Some(d) = s.network.find_device_mut(&k) {
                                let pt = origin
                                    + egui::vec2(delta.x, delta.y / self.vertical.max(1.))
                                        / s.canvas_zoom;
                                d.point.x = pt.x.round() as i32;
                                d.point.y = pt.y.round() as i32;
                                s.dirty = true;
                            }
                        }
                    }
                }
                "fit" => self.fit = true,
                "zoom" => {
                    let old = s.canvas_zoom;
                    let factor = if arg == "+" { 1.3 } else { 1. / 1.3 };
                    s.canvas_zoom = (old * factor).clamp(0.08, 3.);
                    s.canvas_offset =
                        size * 0.5 + (s.canvas_offset - size * 0.5) * (s.canvas_zoom / old);
                }
                "select" => {
                    s.selected_device = s
                        .network
                        .devices
                        .iter()
                        .find(|d| d.key().short_label() == arg)
                        .map(|d| d.key())
                }
                "console" => {
                    if let Some(k) = selected {
                        s.open_console_for(k)
                    }
                }
                "close" => {
                    for t in s.console_windows.values_mut() {
                        t.open = false;
                        t.active_job = None;
                    }
                }
                "line" => line = Some(arg),
                "stop" => {
                    for t in s.console_windows.values_mut() {
                        if let Some(job) = t.active_job.take() {
                            t.buffer.push_str(&job.abort_text)
                        }
                    }
                }
                "open" => s.queue(UiAction::OpenDialog),
                "save" => s.queue(UiAction::SaveAs),
                "undo" => {
                    s.queue(UiAction::Undo);
                    self.after_action = true
                }
                "delete" => s.queue(UiAction::DeleteSelected),
                "add" => {
                    let kind = match arg.as_str() {
                        "host" => DeviceKind::Host,
                        "2600" => DeviceKind::Router2600,
                        "1900" => DeviceKind::Switch1900,
                        "2950" => DeviceKind::Switch2950,
                        "3550" => DeviceKind::Switch3550,
                        _ => continue,
                    };
                    s.queue(UiAction::InsertDevice(kind));
                    self.after_action = true;
                }
                "port" => {
                    if let Some(k) = selected {
                        if let Some(port) = large_port_hitboxes(k.kind)
                            .into_iter()
                            .find(|p| p.name == arg)
                        {
                            visualizer::handle_port_click(s, sim, k, arg, port.is_serial)
                        }
                    }
                }
                "cancel" => {
                    s.pending_wire_start = None;
                    s.pending_serial_dce = None;
                    s.pending_remove_conn = None;
                    s.host_config_dialog = None;
                }
                "serial" => {
                    if let Some(d) = s.pending_serial_dce.take() {
                        visualizer::finalize_connection(
                            s,
                            sim,
                            d.src_device,
                            d.src_port,
                            d.dst_device,
                            d.dst_port,
                            Some(arg == "src"),
                        );
                    }
                }
                "remove" => {
                    if let Some(d) = s.pending_remove_conn.take() {
                        s.push_undo();
                        s.network.remove_connection_on_port(&d.device, &d.port);
                        s.packets.extend(sim.recompute_all(&mut s.network));
                    }
                }
                "host" => {
                    if let Some(k) = selected.filter(|k| k.kind == DeviceKind::Host) {
                        s.open_host_config_for(k)
                    }
                }
                "apply" | "dhcp" => {
                    if let Some(mut dlg) = s.host_config_dialog.clone() {
                        if let Ok([name, ip, mask, gw]) = serde_json::from_str::<[String; 4]>(&arg)
                        {
                            dlg.hostname = name;
                            dlg.ip_address = ip;
                            dlg.subnet_mask = mask;
                            dlg.default_gateway = gw;
                            dlg.auto_dhcp = action == "dhcp";
                            if dlg.auto_dhcp {
                                host_config::finish(s, sim, dlg, true, false, false);
                                if let Some(mut renewed) =
                                    s.host_config_dialog.clone().filter(|d| {
                                        d.status_msg.as_deref() == Some("DHCP lease acquired.")
                                    })
                                {
                                    renewed.auto_dhcp = true;
                                    host_config::finish(s, sim, renewed, false, true, false);
                                }
                            } else {
                                host_config::finish(s, sim, dlg, false, true, false);
                            }
                        }
                    }
                }
                _ => {}
            }
        }
        // Keep native menus, dialogs and hit testing in the same egui coordinate space.
        if self.compact_desktop {
            let native = size * ctx.zoom_factor();
            let zoom = (native.y / 530.).min(native.x / 680.).clamp(0.25, 1.);
            if native.x > 1. && native.y > 1. && (ctx.zoom_factor() - zoom).abs() > 0.002 {
                ctx.set_zoom_factor(zoom);
                ctx.request_repaint();
            }
        } else if !self.enabled {
            return false;
        }
        if self.css_width > 0. && (size.x - self.css_width).abs() > 1. && size.x > 1. {
            let factor = (ctx.zoom_factor() * size.x / self.css_width).clamp(0.2, 4.);
            if (factor - ctx.zoom_factor()).abs() > 0.001 {
                ctx.set_zoom_factor(factor);
            }
        }
        if self.fit || self.last_size != size {
            self.last_size = size;
            self.fit = false;
            let mut bounds = egui::Rect::NOTHING;
            for d in &s.network.devices {
                bounds.extend_with(egui::pos2(d.point.x as f32, d.point.y as f32));
            }
            if !s.network.devices.is_empty() {
                let width = (size.x - 74.).max(1.);
                let height = (size.y - if self.compact_desktop { 175. } else { 84. }).max(1.);
                let scale_x = width / bounds.width().max(1.);
                let scale_y = height / bounds.height().max(1.);
                s.canvas_zoom = scale_x.min(scale_y).clamp(0.05, 1.45);
                // Preserve the saved graph coordinates. Use extra vertical room on portrait phones.
                self.vertical = if !self.compact_desktop && size.y > size.x {
                    (scale_y / s.canvas_zoom).clamp(1., 2.5)
                } else {
                    1.
                };
                let center = bounds.center();
                s.canvas_offset = size * 0.5
                    - egui::vec2(center.x, center.y * self.vertical) * s.canvas_zoom
                    - egui::vec2(15., 18.);
                let mut extents = egui::Rect::NOTHING;
                for d in &s.network.devices {
                    let anchor = egui::pos2(
                        d.point.x as f32 * s.canvas_zoom,
                        d.point.y as f32 * self.vertical * s.canvas_zoom,
                    );
                    let dim = crate::shared::ports::small_native_size(d.kind)
                        * s.canvas_zoom.clamp(0.58, 1.65);
                    extents.extend_with(anchor);
                    extents.extend_with(anchor + dim + egui::vec2(0., 16.));
                }
                s.canvas_offset = size * 0.5 - extents.center().to_vec2();
                if self.compact_desktop {
                    // Native desktop draws relative to the area below both toolbars.
                    s.canvas_offset.y -= 65.;
                }
            }
        }
        if self.compact_desktop {
            return false;
        }
        let rects = egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ctx, |ui| {
                visualizer::render_visualizer(ui, s, sim, Some(self.vertical))
            })
            .inner;
        let mut terminal = None;
        let key = s
            .console_windows
            .iter()
            .filter(|(_, t)| t.open)
            .max_by_key(|(_, t)| t.needs_initial_focus)
            .map(|(k, _)| k.clone());
        if let Some(k) = key {
            for (id, t) in &mut s.console_windows {
                if id != &k {
                    t.open = false;
                    t.active_job = None;
                }
            }
            if let Some(mut t) = s.console_windows.remove(&k) {
                t.needs_initial_focus = false;
                if t.active_job.is_some() {
                    console::advance_console_job(now, &mut t, s)
                }
                if let Some(cmd) = line.filter(|_| t.active_job.is_none()) {
                    let prompt = lw_ios_cli::format_prompt(&s.network, &t.session);
                    console::dispatch_console_command(now, &prompt, &cmd, &mut t, s, sim);
                }
                if t.active_job.is_some() {
                    ctx.request_repaint_after(Duration::from_millis(80))
                }
                if t.open {
                    terminal = Some(
                        json!({"name":k.display_label(),"prompt":lw_ios_cli::format_prompt(&s.network,&t.session),"output":t.buffer,"busy":t.active_job.is_some(),"secret":t.session.pending_password.is_some()}),
                    );
                }
                s.console_windows.insert(k, t);
            }
        }
        let selected = s
            .selected_device
            .as_ref()
            .filter(|k| s.network.find_device(k).is_some());
        let snapshot = json!({
            "name":s.network.name,
            "devices":s.network.devices.iter().zip(rects).map(|(d,r)|json!({"x":r.center().x/size.x,"y":r.center().y/size.y,"w":r.width()/size.x,"h":r.height()/size.y,"id":d.key().short_label(),"label":d.key().display_label(),"host":d.kind==DeviceKind::Host,"cli":d.kind!=DeviceKind::NetConnect})).collect::<Vec<_>>(),
            "selected":selected.map(|k|k.short_label()),
            "ports":selected.map(|k|large_port_hitboxes(k.kind).into_iter().map(|p|json!({"name":p.name,"used":s.network.is_port_connected(k,p.name)})).collect::<Vec<_>>()),
            "wire":s.pending_wire_start.as_ref().map(|(k,p)|format!("{} · {}",k.display_label(),p)),
            "serial":s.pending_serial_dce.as_ref().map(|d|[d.src_device.display_label(),d.dst_device.display_label()]),
            "remove":s.pending_remove_conn.as_ref().map(|d|format!("{} · {}",d.device.display_label(),d.port)),
            "host":s.host_config_dialog.as_ref().map(|d|json!({"values":[d.hostname,d.ip_address,d.subnet_mask,d.default_gateway],"error":d.status_msg})),
            "terminal":terminal,"status":s.status_line
        }).to_string();
        if snapshot != self.last {
            if let Some(cb) = &self.notify {
                let _ = cb.call1(&wasm_bindgen::JsValue::NULL, &snapshot.as_str().into());
            }
            self.last = snapshot;
        }
        true
    }
}
