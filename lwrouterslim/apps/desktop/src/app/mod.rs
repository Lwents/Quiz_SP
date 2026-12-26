use std::collections::{BTreeMap, BTreeSet};

use eframe::egui;
use lw_contracts::{DeviceKind, Network, Point, SimulationOps};
use lw_sim_engine::SimEngine;
use serde::{Deserialize, Serialize};

use crate::features;
use crate::shared::menus::{
    render_console_submenu, render_edit_items, render_help_items, render_insert_items,
    render_labs_submenu, render_line_thickness_submenu,
};
use crate::shared::theme::{
    apply_routersim_visuals, blue_striped_panel, blue_striped_shapes, green_pill_btn,
    toolbar_divider, toolbar_icon_btn, ROUTERSIM_NAVY, ROUTERSIM_STRIPE_DARK,
};
use crate::shared::{
    resolve_assets_dir, AppState, AssessmentUiState, PacketFilters, UiAction, UiAssets,
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct PersistedUiPrefs {
    show_main_launcher_bar: bool,
    show_tb_file: bool,
    show_tb_edit: bool,
    show_tb_insert: bool,
    show_tb_tools: bool,
    show_device_list: bool,
    show_port_numbers: bool,
    show_ip_addresses: bool,
    show_hostnames: bool,
    show_tooltips: bool,
    line_thickness: f32,
    canvas_bg: [u8; 3],
}

impl PersistedUiPrefs {
    fn from_state(s: &AppState) -> Self {
        Self {
            show_main_launcher_bar: s.show_main_launcher_bar,
            show_tb_file: s.show_tb_file,
            show_tb_edit: s.show_tb_edit,
            show_tb_insert: s.show_tb_insert,
            show_tb_tools: s.show_tb_tools,
            show_device_list: s.show_device_list,
            show_port_numbers: s.show_port_numbers,
            show_ip_addresses: s.show_ip_addresses,
            show_hostnames: s.show_hostnames,
            show_tooltips: s.show_tooltips,
            line_thickness: s.line_thickness,
            canvas_bg: [s.canvas_bg.r(), s.canvas_bg.g(), s.canvas_bg.b()],
        }
    }

    fn apply_to(&self, s: &mut AppState) {
        s.show_main_launcher_bar = self.show_main_launcher_bar;
        s.show_tb_file = self.show_tb_file;
        s.show_tb_edit = self.show_tb_edit;
        s.show_tb_insert = self.show_tb_insert;
        s.show_tb_tools = self.show_tb_tools;
        s.show_device_list = self.show_device_list;
        s.show_port_numbers = self.show_port_numbers;
        s.show_ip_addresses = self.show_ip_addresses;
        s.show_hostnames = self.show_hostnames;
        s.show_tooltips = self.show_tooltips;
        s.line_thickness = self.line_thickness.clamp(1.0, 4.0);
        s.canvas_bg = egui::Color32::from_rgb(self.canvas_bg[0], self.canvas_bg[1], self.canvas_bg[2]);
    }
}

#[cfg(target_arch = "wasm32")]
pub(crate) mod mobile;

pub struct LwRouterSlimApp {
    #[cfg(target_arch = "wasm32")]
    pub(crate) mobile: mobile::Mobile,
    state: AppState,
    sim: SimEngine,
    startup_frames: u8,
    prefs_storage_key: String,
    last_saved_prefs: PersistedUiPrefs,
}

impl LwRouterSlimApp {
    pub fn new(cc: &eframe::CreationContext<'_>) -> Self {
        Self::new_for_user(cc, "local".to_string())
    }

    pub fn new_for_user(cc: &eframe::CreationContext<'_>, user_id: String) -> Self {
        apply_routersim_visuals(&cc.egui_ctx);

        let assets_dir = resolve_assets_dir();
        let assets = UiAssets::load(&cc.egui_ctx, &assets_dir);
        let sim = SimEngine::new();

        let _default_rsm = assets_dir.join("networks").join("bai1.rsm");
        let (mut network, current_file, status_line) = {
            #[cfg(target_arch = "wasm32")]
            {
                match lw_rsm_codec::parse_rsm_xml(crate::shared::assets::EMBEDDED_DEFAULT_RSM) {
                    Ok(n) => {
                        let s = format!(
                            "Loaded '{}' — Right-click blue canvas for menu, Right-click device for ports, Double-click for Console.",
                            n.name
                        );
                        (n, Some(std::path::PathBuf::from("bai1.rsm")), s)
                    }
                    Err(e) => (Network::default(), None, format!("Load warning: {}", e)),
                }
            }
            #[cfg(not(target_arch = "wasm32"))]
            {
                if _default_rsm.exists() {
                    match lw_rsm_codec::load_rsm_file(&_default_rsm) {
                        Ok(n) => {
                            let s = format!(
                                "Loaded '{}' — Right-click blue canvas for menu, Right-click device for ports, Double-click for Console.",
                                n.name
                            );
                            (n, Some(_default_rsm), s)
                        }
                        Err(e) => (Network::default(), None, format!("Load warning: {}", e)),
                    }
                } else {
                    (
                        Network::default(),
                        None,
                        "Ready — Insert devices from toolbar or File -> Open (.rsm).".into(),
                    )
                }
            }
        };

        let init_packets = sim.recompute_all(&mut network);
        #[cfg(not(target_arch = "wasm32"))]
        let audit_mode = std::env::args().any(|a| a == "--audit-ui");
        #[cfg(target_arch = "wasm32")]
        let audit_mode = false;

        let mut state = AppState {
            network,
            current_file,
            dirty: false,
            assets_dir,
            assets,
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            clipboard_device: None,
            pending_actions: Vec::new(),
            show_main_launcher_bar: false,
            show_tb_file: true,
            show_tb_edit: true,
            show_tb_insert: true,
            show_tb_tools: true,
            show_device_list: false,
            show_port_numbers: false,
            show_ip_addresses: false,
            show_hostnames: false,
            show_tooltips: true,
            line_thickness: 1.0,
            canvas_bg: ROUTERSIM_NAVY,
            canvas_offset: egui::Vec2::new(20.0, 20.0),
            canvas_zoom: 1.0,
            selected_device: None,
            expanded_devices: BTreeSet::new(),
            pending_wire_start: None,
            dragging_device: None,
            pending_serial_dce: None,
            pending_remove_conn: None,
            host_config_dialog: None,
            console_windows: BTreeMap::new(),
            show_net_configs: false,
            show_net_detective: false,
            net_detective_target: None,
            show_net_packet: false,
            show_net_assessment: false,
            show_net_connect_mgr: false,
            show_preferences: false,
            show_pref_custom_color: false,
            show_how_to_help: false,
            show_about: false,
            packets: init_packets,
            active_flights: Vec::new(),
            packet_filters: PacketFilters::default(),
            assessment: AssessmentUiState::default(),
            status_line,
            #[cfg(target_arch = "wasm32")]
            web_events: crate::shared::web_io::WebEventQueue::default(),
        };

        if audit_mode {
            // Visual QA mode showing View overlays + Net Configs + expanded 2600 Router B (exact user scenario!)
            state.show_port_numbers = true;
            state.show_ip_addresses = true;
            state.show_net_configs = true;
            if let Some(r2) = state
                .network
                .devices
                .iter()
                .filter(|d| d.kind == DeviceKind::Router2600)
                .nth(1)
                .map(|d| d.key())
            {
                state.expanded_devices.insert(r2);
            }
        }

        let prefs_storage_key = format!("lwrouterslim_prefs_v1:{}", user_id);
        #[cfg(target_arch = "wasm32")]
        if let Some(raw) = crate::shared::web_io::load_storage(&prefs_storage_key) {
            if let Ok(saved) = serde_json::from_str::<PersistedUiPrefs>(&raw) {
                saved.apply_to(&mut state);
            }
        }
        let last_saved_prefs = PersistedUiPrefs::from_state(&state);

        Self {
            state,
            sim,
            #[cfg(target_arch = "wasm32")]
            mobile: mobile::Mobile::default(),
            startup_frames: 0,
            prefs_storage_key,
            last_saved_prefs,
        }
    }

    fn handle_actions(&mut self, ctx: &egui::Context) {
        let actions: Vec<UiAction> = self.state.pending_actions.drain(..).collect();
        for act in actions {
            match act {
                UiAction::NewNetwork => self.state.load_network(Network::default(), None),
                UiAction::OpenDialog => self.open_rsm_dialog(ctx),
                UiAction::Save => self.save_rsm(false),
                UiAction::SaveAs => self.save_rsm(true),
                UiAction::Print => {
                    self.state.show_net_configs = true;
                    self.state.status_line = "Opened Net Configs summary for printing.".into();
                }
                UiAction::CloseApp => ctx.send_viewport_cmd(egui::ViewportCommand::Close),
                UiAction::ClearVisualizer => {
                    self.state.push_undo();
                    self.state.network.devices.clear();
                    self.state.network.connections.clear();
                    self.state.expanded_devices.clear();
                    self.state.console_windows.clear();
                    self.state.selected_device = None;
                }
                UiAction::Undo => self.state.undo(),
                UiAction::CopySelected => {
                    if let Some(key) = &self.state.selected_device {
                        if let Some(dev) = self.state.network.find_device(key).cloned() {
                            self.state.clipboard_device = Some(dev);
                            self.state.status_line = format!("Copied {}.", key.display_label());
                        }
                    }
                }
                UiAction::CutSelected => {
                    if let Some(key) = self.state.selected_device.clone() {
                        if let Some(dev) = self.state.network.find_device(&key).cloned() {
                            self.state.clipboard_device = Some(dev);
                        }
                        self.delete_selected();
                    }
                }
                UiAction::PasteDevice => {
                    if let Some(template) = self.state.clipboard_device.clone() {
                        self.state.push_undo();
                        let pt = Point {
                            x: template.point.x + 35,
                            y: template.point.y + 35,
                        };
                        let mut fresh = lw_core::allocate_device(&mut self.state.network, template.kind, pt);
                        fresh.running_config = template.running_config;
                        fresh.running_interfaces = template.running_interfaces;
                        fresh.startup_config = template.startup_config;
                        fresh.startup_interfaces = template.startup_interfaces;
                        let key = fresh.key();
                        self.state.network.devices.push(fresh);
                        self.state.selected_device = Some(key.clone());
                        self.state.status_line = format!("Pasted {}.", key.display_label());
                    }
                }
                UiAction::DeleteSelected => self.delete_selected(),
                UiAction::InsertDevice(kind) => self.insert_device(kind),
                UiAction::LoadLabFile(rel) => {
                    #[cfg(not(target_arch = "wasm32"))]
                    {
                        let p = self.state.assets_dir.join("networks").join(&rel);
                        if p.exists() {
                            match lw_rsm_codec::load_rsm_file(&p) {
                                Ok(mut net) => {
                                    let pkts = self.sim.recompute_all(&mut net);
                                    self.state.packets.extend(pkts);
                                    self.mobile.fit = true;
                            self.state.load_network(net, Some(p));
                                }
                                Err(e) => {
                                    self.state.status_line = format!("Lab load error: {}", e);
                                }
                            }
                        } else {
                            self.state.status_line = format!("Lab file not found: {}", rel);
                        }
                    }
                    #[cfg(target_arch = "wasm32")]
                    {
                        self.state.status_line = format!("Loading lab '{}'...", rel);
                        crate::shared::web_io::fetch_lab_rsm(
                            rel,
                            self.state.web_events.clone(),
                            ctx.clone(),
                        );
                    }
                }
                UiAction::OpenConsole(key) => self.state.open_console_for(key),
                UiAction::OpenSupportedCommands => {
                    #[cfg(not(target_arch = "wasm32"))]
                    {
                        let p = self.state.assets_dir.join("docs").join("supported_commands.html");
                        if p.exists() {
                            let _ = std::process::Command::new("cmd")
                                .args(["/C", "start", "", &p.to_string_lossy()])
                                .spawn();
                        }
                    }
                    #[cfg(target_arch = "wasm32")]
                    {
                        crate::shared::web_io::open_url("/lwrouterslim/docs/supported_commands.html");
                    }
                }
                UiAction::OpenHelpDocs => {
                    #[cfg(not(target_arch = "wasm32"))]
                    {
                        let orig_help = std::path::Path::new(r"D:\QuanTriMang\RouterSim\RouterSim\CCNA5\docs\help\CCNA5.htm");
                        let fallback = self.state.assets_dir.join("docs").join("supported_commands.html");
                        let target = if orig_help.exists() { orig_help } else { fallback.as_path() };
                        if target.exists() {
                            let _ = std::process::Command::new("cmd")
                                .args(["/C", "start", "", &target.to_string_lossy()])
                                .spawn();
                        }
                    }
                    #[cfg(target_arch = "wasm32")]
                    {
                        crate::shared::web_io::open_url("/lwrouterslim/docs/supported_commands.html");
                    }
                }
                UiAction::OpenHowToHelp => self.state.show_how_to_help = true,
                UiAction::OpenAbout => self.state.show_about = true,
                UiAction::RecomputeRoutes => {
                    let pkts = self.sim.recompute_all(&mut self.state.network);
                    self.state.packets.extend(pkts);
                    self.state.status_line = "Recomputed routing tables & CDP neighbors.".into();
                }
            }
        }
    }

    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        if ctx.wants_keyboard_input() {
            return;
        }
        ctx.input(|i| {
            if i.key_pressed(egui::Key::F1) {
                self.state.queue(UiAction::OpenHelpDocs);
            }
            if i.key_pressed(egui::Key::Delete) {
                self.state.queue(UiAction::DeleteSelected);
            }
            if i.modifiers.ctrl {
                if i.key_pressed(egui::Key::N) {
                    self.state.queue(UiAction::NewNetwork);
                } else if i.key_pressed(egui::Key::O) {
                    self.state.queue(UiAction::OpenDialog);
                } else if i.key_pressed(egui::Key::S) {
                    self.state.queue(UiAction::Save);
                } else if i.key_pressed(egui::Key::P) {
                    self.state.queue(UiAction::Print);
                } else if i.key_pressed(egui::Key::Z) {
                    self.state.queue(UiAction::Undo);
                } else if i.key_pressed(egui::Key::X) {
                    self.state.queue(UiAction::CutSelected);
                } else if i.key_pressed(egui::Key::C) {
                    self.state.queue(UiAction::CopySelected);
                } else if i.key_pressed(egui::Key::V) {
                    self.state.queue(UiAction::PasteDevice);
                } else if i.key_pressed(egui::Key::D) {
                    self.state.show_device_list = !self.state.show_device_list;
                } else if i.key_pressed(egui::Key::A) {
                    self.state.show_net_assessment = !self.state.show_net_assessment;
                } else if i.key_pressed(egui::Key::F) {
                    self.state.show_net_configs = !self.state.show_net_configs;
                } else if i.key_pressed(egui::Key::M) {
                    self.state.show_net_connect_mgr = !self.state.show_net_connect_mgr;
                } else if i.key_pressed(egui::Key::T) {
                    self.state.show_net_packet = !self.state.show_net_packet;
                }
            }
            if i.modifiers.alt {
                if i.key_pressed(egui::Key::F) {
                    self.state.queue(UiAction::OpenDialog);
                } else if i.key_pressed(egui::Key::H) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::Host));
                } else if i.key_pressed(egui::Key::N) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::NetConnect));
                } else if i.key_pressed(egui::Key::R) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::Router2600));
                } else if i.key_pressed(egui::Key::S) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::Switch1900));
                } else if i.key_pressed(egui::Key::T) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::Switch2950));
                } else if i.key_pressed(egui::Key::U) {
                    self.state.queue(UiAction::InsertDevice(DeviceKind::Switch3550));
                }
            }
        });
    }

    fn open_rsm_dialog(&mut self, ctx: &egui::Context) {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let _ = ctx;
            let start_dir = self.state.assets_dir.join("networks");
            let mut dlg = rfd::FileDialog::new().add_filter("RouterSim Network Files", &["rsm"]);
            if start_dir.exists() {
                dlg = dlg.set_directory(&start_dir);
            }
            if let Some(path) = dlg.pick_file() {
                match lw_rsm_codec::load_rsm_file(&path) {
                    Ok(mut net) => {
                        let pkts = self.sim.recompute_all(&mut net);
                        self.state.packets.extend(pkts);
                        self.state.load_network(net, Some(path));
                    }
                    Err(e) => {
                        self.state.status_line = format!("Failed to open file: {}", e);
                    }
                }
            }
        }
        #[cfg(target_arch = "wasm32")]
        {
            let q = self.state.web_events.clone();
            crate::shared::web_io::pick_file_text(".rsm", ctx.clone(), move |name, xml| {
                q.push(crate::shared::web_io::WebEvent::OpenWorkspaceRsm { name, xml });
            });
        }
    }

    fn save_rsm(&mut self, save_as: bool) {
        #[cfg(not(target_arch = "wasm32"))]
        {
            let target = if !save_as {
                self.state.current_file.clone()
            } else {
                None
            }
            .or_else(|| {
                rfd::FileDialog::new()
                    .add_filter("RouterSim Network Files", &["rsm"])
                    .set_file_name(format!("{}.rsm", self.state.network.name))
                    .save_file()
            });

            if let Some(path) = target {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    self.state.network.name = stem.to_string();
                }
                match lw_rsm_codec::save_rsm_file(&path, &self.state.network) {
                    Ok(()) => {
                        self.state.current_file = Some(path.clone());
                        self.state.dirty = false;
                        self.state.status_line = format!("Saved to {}", path.display());
                    }
                    Err(e) => {
                        self.state.status_line = format!("Save failed: {}", e);
                    }
                }
            }
        }
        #[cfg(target_arch = "wasm32")]
        {
            let _ = save_as;
            match lw_rsm_codec::serialize_rsm_xml(&self.state.network) {
                Ok(xml) => {
                    let filename = format!("{}.rsm", self.state.network.name);
                    crate::shared::web_io::download_text_file(
                        &filename,
                        &xml,
                        "application/xml;charset=utf-8",
                    );
                    self.state.dirty = false;
                    self.state.status_line = format!("Downloaded {}", filename);
                }
                Err(e) => {
                    self.state.status_line = format!("Save failed: {}", e);
                }
            }
        }
    }

    #[cfg(target_arch = "wasm32")]
    fn drain_web_events(&mut self) {
        for ev in self.state.web_events.drain() {
            match ev {
                crate::shared::web_io::WebEvent::OpenWorkspaceRsm { name, xml } => {
                    match lw_rsm_codec::parse_rsm_xml(&xml) {
                        Ok(mut net) => {
                            let pkts = self.sim.recompute_all(&mut net);
                            self.state.packets.extend(pkts);
                            self.state.load_network(net, Some(std::path::PathBuf::from(name)));
                        }
                        Err(e) => {
                            self.state.status_line = format!("Failed to parse '{}': {}", name, e);
                        }
                    }
                }
                crate::shared::web_io::WebEvent::OpenMasterRsm { name, xml } => {
                    match lw_rsm_codec::parse_rsm_xml(&xml) {
                        Ok(net) => {
                            self.state.assessment.master_net = Some(net);
                            self.state.assessment.master_path = Some(std::path::PathBuf::from(&name));
                            self.state.assessment.status_msg = format!("Master '{}' loaded.", name);
                        }
                        Err(e) => {
                            self.state.assessment.status_msg = format!("Master parse error: {}", e);
                        }
                    }
                }
                crate::shared::web_io::WebEvent::OpenTestRsm { name, xml } => {
                    match lw_rsm_codec::parse_rsm_xml(&xml) {
                        Ok(net) => {
                            self.state.assessment.test_net = Some(net);
                            self.state.assessment.test_path = Some(std::path::PathBuf::from(&name));
                            self.state.assessment.status_msg = format!("Test '{}' loaded.", name);
                        }
                        Err(e) => {
                            self.state.assessment.status_msg = format!("Test parse error: {}", e);
                        }
                    }
                }
                crate::shared::web_io::WebEvent::PasteConsoleText { device_key, text } => {
                    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
                    if let Some(mut tab) = self.state.console_windows.remove(&device_key) {
                        if normalized.contains('\n') {
                            for line in normalized.lines() {
                                let prompt = lw_ios_cli::format_prompt(&self.state.network, &tab.session);
                                tab.buffer.push_str(&format!("{}{}\n", prompt, line));
                                let out = lw_ios_cli::execute_line(
                                    &mut self.state.network,
                                    &mut tab.session,
                                    line,
                                    &self.sim,
                                );
                                if !out.text.is_empty() {
                                    tab.buffer.push_str(&out.text);
                                }
                                if !out.packets.is_empty() {
                                    self.state.packets.extend(out.packets);
                                }
                                if out.network_mutated {
                                    self.state.dirty = true;
                                }
                                if out.close_console {
                                    tab.open = false;
                                    break;
                                }
                            }
                            self.state.status_line =
                                format!("Pasted commands into {}.", device_key.display_label());
                        } else {
                            tab.input.push_str(&normalized);
                            tab.needs_initial_focus = true;
                            self.state.status_line =
                                format!("Pasted into {} prompt.", device_key.display_label());
                        }
                        self.state.console_windows.insert(device_key, tab);
                    }
                }
                crate::shared::web_io::WebEvent::StatusMessage(msg) => {
                    self.state.status_line = msg;
                }
            }
        }
    }

    fn insert_device(&mut self, kind: DeviceKind) {
        if kind == DeviceKind::NetConnect
            && self
                .state
                .network
                .devices
                .iter()
                .any(|d| d.kind == DeviceKind::NetConnect)
        {
            self.state.status_line = "Only one Net Connect device is allowed per network.".into();
            return;
        }
        self.state.push_undo();
        let n = self.state.network.devices.len() as i32;
        let pt = Point {
            x: 80 + (n % 4) * 185,
            y: 65 + (n / 4) * 115,
        };
        let dev = lw_core::allocate_device(&mut self.state.network, kind, pt);
        let key = dev.key();
        self.state.network.devices.push(dev);
        self.state.selected_device = Some(key.clone());
        self.state.status_line = format!("Inserted {}.", key.display_label());
    }

    fn delete_selected(&mut self) {
        if let Some(key) = self.state.selected_device.take() {
            self.state.push_undo();
            self.state.network.devices.retain(|d| d.key() != key);
            self.state.network.connections.retain(|c| {
                c.initiating.device_key() != key && c.destination.device_key() != key
            });
            self.state.expanded_devices.remove(&key);
            self.state.console_windows.remove(&key);
            self.state.status_line = format!("Deleted {}.", key.display_label());
        }
    }
}

impl eframe::App for LwRouterSlimApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        #[cfg(target_arch = "wasm32")]
        {
            self.drain_web_events();
            let current_prefs = PersistedUiPrefs::from_state(&self.state);
            if current_prefs != self.last_saved_prefs {
                if let Ok(json) = serde_json::to_string(&current_prefs) {
                    crate::shared::web_io::save_storage(&self.prefs_storage_key, &json);
                }
                self.last_saved_prefs = current_prefs;
            }
        }

        if self.startup_frames < 10 {
            self.startup_frames += 1;
            ctx.request_repaint();
        }
        #[cfg(not(target_arch = "wasm32"))]
        ctx.send_viewport_cmd(egui::ViewportCommand::Title(format!(
            "RouterSim Network Visualizer - {}{}",
            self.state.network.name,
            if self.state.dirty { " *" } else { "" }
        )));

        #[cfg(target_arch = "wasm32")]
        if self.mobile.update(ctx, &mut self.state, &self.sim) {
            self.handle_actions(ctx);
            return;
        }
        self.handle_shortcuts(ctx);

        // Optional CCNA 5.0 Main Launcher Strip (main_menu.gif)
        if self.state.show_main_launcher_bar {
            egui::TopBottomPanel::top("ccna_launcher_bar")
                .frame(egui::Frame::NONE.fill(egui::Color32::from_rgb(212, 208, 200)))
                .show(ctx, |ui| {
                    let h = 64.0;
                    let rect = ui.allocate_space(egui::vec2(ui.available_width(), h)).1;
                    if let Some(bg) = &self.state.assets.main_bg {
                        ui.painter().image(
                            bg.id(),
                            rect,
                            egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
                            egui::Color32::WHITE,
                        );
                    } else {
                        ui.painter().add(blue_striped_shapes(rect));
                    }
                    let mut child = ui.new_child(
                        egui::UiBuilder::new().max_rect(rect.shrink2(egui::vec2(12.0, 14.0))),
                    );
                    child.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if green_pill_btn(ui, &self.state.assets, "exit", true, "Exit").clicked() {
                            self.state.queue(UiAction::CloseApp);
                        }
                        if green_pill_btn(ui, &self.state.assets, "help", true, "Help").clicked() {
                            self.state.queue(UiAction::OpenHelpDocs);
                        }
                        if green_pill_btn(
                            ui,
                            &self.state.assets,
                            "netvis",
                            true,
                            "Net Visualizer Screen",
                        )
                        .clicked()
                        {
                            self.state.show_main_launcher_bar = false;
                        }
                    });
                });
        }

        // Exact 1:1 White Menu Bar + 16-Icon RouterSim Toolbar
        egui::TopBottomPanel::top("routersim_top_bar")
            .frame(
                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .inner_margin(egui::Margin::symmetric(4, 2)),
            )
            .show(ctx, |ui| {
                egui::menu::bar(ui, |ui| {
                    ui.menu_button("File", |ui| {
                        if ui.button("New...     Ctrl+N").clicked() {
                            self.state.queue(UiAction::NewNetwork);
                            ui.close_menu();
                        }
                        ui.separator();
                        if ui.button("Open...    Ctrl+O").clicked() {
                            self.state.queue(UiAction::OpenDialog);
                            ui.close_menu();
                        }
                        if ui.button("Save...    Ctrl+S").clicked() {
                            self.state.queue(UiAction::Save);
                            ui.close_menu();
                        }
                        if ui.button("Save As...").clicked() {
                            self.state.queue(UiAction::SaveAs);
                            ui.close_menu();
                        }
                        ui.separator();
                        if ui.button("Print...   Ctrl+P").clicked() {
                            self.state.queue(UiAction::Print);
                            ui.close_menu();
                        }
                        ui.separator();
                        if ui.button("Close").clicked() {
                            self.state.queue(UiAction::CloseApp);
                            ui.close_menu();
                        }
                    });

                    ui.menu_button("Edit", |ui| {
                        render_edit_items(ui, &mut self.state);
                    });

                    ui.menu_button("View", |ui| {
                        render_labs_submenu(ui, &mut self.state);
                        render_console_submenu(ui, &mut self.state);
                        ui.separator();
                        ui.menu_button("Toolbars", |ui| {
                            ui.checkbox(&mut self.state.show_tb_file, "File");
                            ui.checkbox(&mut self.state.show_tb_edit, "Edit");
                            ui.checkbox(&mut self.state.show_tb_insert, "Insert");
                            ui.checkbox(&mut self.state.show_tb_tools, "Tools");
                            ui.separator();
                            ui.checkbox(&mut self.state.show_main_launcher_bar, "CCNA 5.0 Main Banner");
                        });
                        ui.separator();
                        ui.checkbox(&mut self.state.show_ip_addresses, "IP Addresses");
                        ui.checkbox(&mut self.state.show_port_numbers, "Port Numbers");
                        ui.checkbox(&mut self.state.show_hostnames, "Hostnames");
                        ui.checkbox(&mut self.state.show_tooltips, "Tooltips");
                        render_line_thickness_submenu(ui, &mut self.state);
                    });

                    ui.menu_button("Insert", |ui| {
                        render_insert_items(ui, &mut self.state);
                    });

                    ui.menu_button("Tools", |ui| {
                        if ui.button("Device List            Ctrl+D").clicked() {
                            self.state.show_device_list = !self.state.show_device_list;
                            ui.close_menu();
                        }
                        if ui.button("Net Assessment         Ctrl+A").clicked() {
                            self.state.show_net_assessment = !self.state.show_net_assessment;
                            ui.close_menu();
                        }
                        if ui.button("Net Configs            Ctrl+F").clicked() {
                            self.state.show_net_configs = !self.state.show_net_configs;
                            ui.close_menu();
                        }
                        if ui.button("Net Connect Manager    Ctrl+M").clicked() {
                            self.state.show_net_connect_mgr = !self.state.show_net_connect_mgr;
                            ui.close_menu();
                        }
                        if ui.button("Net Packet Monitor     Ctrl+T").clicked() {
                            self.state.show_net_packet = !self.state.show_net_packet;
                            ui.close_menu();
                        }
                        if ui.button("Net Detective").clicked() {
                            self.state.show_net_detective = !self.state.show_net_detective;
                            ui.close_menu();
                        }
                        ui.separator();
                        if ui.button("Preferences").clicked() {
                            self.state.show_preferences = true;
                            ui.close_menu();
                        }
                    });

                    ui.menu_button("Help", |ui| {
                        render_help_items(ui, &mut self.state);
                    });
                });

                let sep_rect = ui.available_rect_before_wrap();
                ui.painter().line_segment(
                    [
                        egui::pos2(sep_rect.min.x - 4.0, sep_rect.min.y),
                        egui::pos2(sep_rect.max.x + 4.0, sep_rect.min.y),
                    ],
                    egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(200, 200, 200)),
                );
                ui.add_space(2.0);

                // Row 2: EXACT 16-Icon RouterSim Toolbar (toggleable by group via View -> Toolbars!)
                if self.state.show_tb_file
                    || self.state.show_tb_edit
                    || self.state.show_tb_insert
                    || self.state.show_tb_tools
                {
                    ui.horizontal(|ui| {
                        ui.spacing_mut().item_spacing.x = 3.0;
                        let mut drew_any = false;

                        if self.state.show_tb_file {
                            if toolbar_icon_btn(ui, &self.state.assets, "newnetvis", true, "New Network Visualizer", "New").clicked() {
                                self.state.queue(UiAction::NewNetwork);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "open", true, "Open", "Open").clicked() {
                                self.state.queue(UiAction::OpenDialog);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "save", true, "Save", "Save").clicked() {
                                self.state.queue(UiAction::Save);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "printer", true, "Print", "Print").clicked() {
                                self.state.queue(UiAction::Print);
                            }
                            drew_any = true;
                        }

                        if self.state.show_tb_edit {
                            if drew_any {
                                toolbar_divider(ui);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "clear", true, "Clear Network Visualizer", "Clear").clicked() {
                                self.state.queue(UiAction::ClearVisualizer);
                            }
                            drew_any = true;
                        }

                        if self.state.show_tb_insert {
                            if drew_any {
                                toolbar_divider(ui);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "file", true, "Insert File", "File").clicked() {
                                self.state.queue(UiAction::OpenDialog);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "host", true, "Insert Host", "Host").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::Host));
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "netconnect", true, "Insert Net Connect", "NetConn").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::NetConnect));
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "router2600", true, "Insert 2600 Router", "2600").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::Router2600));
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "switch1900", true, "Insert 1900 Switch", "1900").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::Switch1900));
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "switch2950", true, "Insert 2950 Switch", "2950").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::Switch2950));
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "switch3550", true, "Insert 3550 Switch", "3550").clicked() {
                                self.state.queue(UiAction::InsertDevice(DeviceKind::Switch3550));
                            }
                            drew_any = true;
                        }

                        if self.state.show_tb_tools {
                            if drew_any {
                                toolbar_divider(ui);
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "netassessment", true, "Net Assessment", "Assess").clicked() {
                                self.state.show_net_assessment = !self.state.show_net_assessment;
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "netconfigs", true, "Net Configs", "Configs").clicked() {
                                self.state.show_net_configs = !self.state.show_net_configs;
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "netconnectmgr", true, "Net Connect Manager", "NetConnMgr").clicked() {
                                self.state.show_net_connect_mgr = !self.state.show_net_connect_mgr;
                            }
                            if toolbar_icon_btn(ui, &self.state.assets, "netpacketmon", true, "Net Packet Monitor", "Packets").clicked() {
                                self.state.show_net_packet = !self.state.show_net_packet;
                            }
                        }
                    });
                }
            });

        // Bottom Classic Windows Status Strip
        egui::TopBottomPanel::bottom("status_bar")
            .exact_height(22.0)
            .frame(
                egui::Frame::NONE
                    .fill(egui::Color32::from_rgb(236, 233, 216))
                    .inner_margin(egui::Margin::symmetric(6, 3)),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    ui.label(
                        egui::RichText::new(&self.state.status_line)
                            .color(egui::Color32::BLACK)
                            .size(11.5),
                    );
                    if let Some((ref d, ref p)) = self.state.pending_wire_start {
                        ui.separator();
                        ui.colored_label(
                            egui::Color32::from_rgb(180, 20, 20),
                            format!(
                                "Wiring from {} [{}] — Click an open port on another expanded device (Esc to cancel)",
                                d.display_label(),
                                p
                            ),
                        );
                    }
                });
            });

        // Main Deep-Navy RouterSim Network Visualizer Canvas
        egui::CentralPanel::default()
            .frame(egui::Frame::NONE)
            .show(ctx, |ui| {
                features::visualizer::render_visualizer(ui, &mut self.state, &self.sim, None);
            });

        // Floating RouterSim Windows
        features::device_list::render_device_list_window(ctx, &mut self.state);
        features::console::render_console_windows(ctx, &mut self.state, &self.sim);
        features::host_config::render_host_config_dialog(ctx, &mut self.state, &self.sim);
        features::net_configs::render_net_configs_window(ctx, &mut self.state, &self.sim);
        features::net_detective::render_net_detective_window(ctx, &mut self.state);
        features::net_packet::render_net_packet_window(ctx, &mut self.state);
        features::net_assessment::render_net_assessment_window(ctx, &mut self.state);
        self.render_preferences_dialog(ctx);
        self.render_how_to_help_dialog(ctx);
        self.render_net_connect_mgr_dialog(ctx);
        self.render_about_dialog(ctx);

        // Execute queued menu / shortcut actions cleanly at end of frame
        self.handle_actions(ctx);
    }
}

impl LwRouterSlimApp {
    fn render_preferences_dialog(&mut self, ctx: &egui::Context) {
        if !self.state.show_preferences {
            return;
        }
        let mut keep_open = true;
        let mut close_now = ctx.input(|i| i.key_pressed(egui::Key::Escape));

        // Exact 18-color RouterSim CCNA 5.0 palette from options1.gif (row 1: 10, row 2: 8)
        let row1: [egui::Color32; 10] = [
            egui::Color32::from_rgb(255, 255, 255), // White
            egui::Color32::from_rgb(0, 0, 0),       // Black
            egui::Color32::from_rgb(0, 0, 255),     // Bright Blue
            egui::Color32::from_rgb(0, 255, 255),   // Cyan
            egui::Color32::from_rgb(204, 204, 255), // Lavender
            egui::Color32::from_rgb(64, 64, 64),    // Dark Gray
            egui::Color32::from_rgb(128, 128, 128), // Medium Gray
            egui::Color32::from_rgb(0, 140, 48),    // Forest Green
            egui::Color32::from_rgb(0, 255, 0),     // Lime
            egui::Color32::from_rgb(192, 192, 192), // Light Gray
        ];
        let row2: [egui::Color32; 8] = [
            egui::Color32::from_rgb(255, 0, 255),   // Magenta
            egui::Color32::from_rgb(255, 200, 0),   // Gold
            egui::Color32::from_rgb(255, 175, 175), // Pink
            egui::Color32::from_rgb(255, 0, 0),     // Red
            egui::Color32::from_rgb(255, 255, 0),   // Yellow
            egui::Color32::from_rgb(255, 255, 204), // Cream
            egui::Color32::from_rgb(204, 255, 204), // Pale Green
            egui::Color32::from_rgb(0, 148, 148),   // Teal
        ];

        egui::Window::new(
            egui::RichText::new("Preferences")
                .color(egui::Color32::BLACK)
                .strong()
                .size(13.0),
        )
        .id(egui::Id::new("preferences_dialog"))
        .open(&mut keep_open)
        .order(egui::Order::Foreground)
        .collapsible(false)
        .resizable(false)
        .constrain(true)
        .fixed_size([366.0, if self.state.show_pref_custom_color { 296.0 } else { 264.0 }])
        .anchor(egui::Align2::CENTER_CENTER, egui::Vec2::ZERO)
        .frame(
            egui::Frame::window(&ctx.style())
                .fill(egui::Color32::WHITE)
                .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(145, 155, 175)))
                .corner_radius(egui::CornerRadius::same(6))
                .inner_margin(egui::Margin::symmetric(14, 10)),
        )
        .show(ctx, |ui| {
            ui.set_width(338.0);
            ui.label(
                egui::RichText::new("Background Color")
                    .color(egui::Color32::BLACK)
                    .strong()
                    .size(12.5),
            );
            ui.label(
                egui::RichText::new(
                    "Click on a color below to change the background color of the Network Visualizer screen.",
                )
                .color(egui::Color32::BLACK)
                .size(11.5),
            );
            ui.add_space(6.0);

            let mut draw_swatch_row = |ui: &mut egui::Ui, swatches: &[egui::Color32]| {
                ui.horizontal(|ui| {
                    ui.spacing_mut().item_spacing.x = 8.0;
                    for &col in swatches {
                        let (rect, resp) =
                            ui.allocate_exact_size(egui::vec2(22.0, 22.0), egui::Sense::click());
                        if resp.hovered() {
                            ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
                        }
                        // Classic 3D sunken swatch bezel matching options1.gif
                        ui.painter().rect_filled(rect, 0.0, col);
                        ui.painter().line_segment(
                            [rect.left_top(), rect.right_top()],
                            egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(120, 120, 120)),
                        );
                        ui.painter().line_segment(
                            [rect.left_top(), rect.left_bottom()],
                            egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(120, 120, 120)),
                        );
                        if self.state.canvas_bg == col {
                            ui.painter().rect_stroke(
                                rect.expand(1.5),
                                0.0,
                                egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(15, 145, 6)),
                                egui::StrokeKind::Outside,
                            );
                        }
                        if resp.clicked() {
                            self.state.canvas_bg = col;
                        }
                    }
                });
            };

            draw_swatch_row(ui, &row1);
            ui.add_space(6.0);
            draw_swatch_row(ui, &row2);
            ui.add_space(10.0);

            // Right-aligned glossy Default + Other buttons + active color preview square (options1.gif)
            ui.horizontal(|ui| {
                ui.add_space(92.0);
                ui.spacing_mut().item_spacing.x = 10.0;
                if green_pill_btn(ui, &self.state.assets, "default", true, "Default").clicked() {
                    self.state.canvas_bg = ROUTERSIM_NAVY;
                }
                if green_pill_btn(ui, &self.state.assets, "other", true, "Other").clicked() {
                    self.state.show_pref_custom_color = !self.state.show_pref_custom_color;
                }
                // Active color preview box framed in black + white inset
                let (prev_r, _) =
                    ui.allocate_exact_size(egui::vec2(30.0, 30.0), egui::Sense::hover());
                ui.painter().rect_filled(prev_r, 0.0, egui::Color32::BLACK);
                ui.painter()
                    .rect_filled(prev_r.shrink(3.5), 0.0, egui::Color32::WHITE);
                ui.painter()
                    .rect_filled(prev_r.shrink(5.0), 0.0, self.state.canvas_bg);
            });

            if self.state.show_pref_custom_color {
                ui.add_space(6.0);
                ui.horizontal(|ui| {
                    ui.label("Custom Color:");
                    ui.color_edit_button_srgba(&mut self.state.canvas_bg);
                });
            }

            ui.add_space(8.0);
            ui.checkbox(
                &mut self.state.show_device_list,
                "Show Device List with Network Visualizer window.",
            );
            ui.horizontal(|ui| {
                ui.checkbox(&mut self.state.show_port_numbers, "Port Numbers");
                ui.checkbox(&mut self.state.show_ip_addresses, "IP Addresses");
                ui.checkbox(&mut self.state.show_hostnames, "Hostnames");
                ui.checkbox(&mut self.state.show_tooltips, "Tooltips");
            });

            ui.add_space(10.0);
            ui.horizontal(|ui| {
                ui.add_space(126.0);
                if green_pill_btn(ui, &self.state.assets, "close", true, "Close").clicked() {
                    close_now = true;
                }
            });
        });

        if close_now || !keep_open {
            self.state.show_preferences = false;
            self.state.show_pref_custom_color = false;
        }
    }

    fn render_how_to_help_dialog(&mut self, ctx: &egui::Context) {
        if !self.state.show_how_to_help {
            return;
        }
        let mut close_now = false;
        #[cfg(not(target_arch = "wasm32"))]
        let text = {
            let howto_path = self.state.assets_dir.join("docs").join("howToHelp.txt");
            std::fs::read_to_string(&howto_path)
                .unwrap_or_else(|_| crate::shared::assets::EMBEDDED_HOW_TO_HELP.to_string())
        };
        #[cfg(target_arch = "wasm32")]
        let text = crate::shared::assets::EMBEDDED_HOW_TO_HELP.to_string();
        egui::Window::new(egui::RichText::new("How do I ...").color(egui::Color32::WHITE).strong())
            .order(egui::Order::Foreground)
            .collapsible(false)
            .resizable(true)
            .constrain(true)
            .default_size([520.0, 360.0])
            .frame(
                egui::Frame::window(&ctx.style())
                    .fill(ROUTERSIM_STRIPE_DARK)
                    .inner_margin(0.0),
            )
            .show(ctx, |ui| {
                blue_striped_panel(ui, 12.0, |ui| {
                    egui::Frame::NONE
                        .fill(egui::Color32::WHITE)
                        .inner_margin(10.0)
                        .show(ui, |ui| {
                            egui::ScrollArea::vertical()
                                .auto_shrink([false, false])
                                .max_height(260.0)
                                .show(ui, |ui| {
                                ui.label(egui::RichText::new(&text).color(egui::Color32::BLACK).size(12.0));
                            });
                        });
                    ui.add_space(8.0);
                    if green_pill_btn(ui, &self.state.assets, "close", true, "Close").clicked() {
                        close_now = true;
                    }
                });
            });
        if close_now {
            self.state.show_how_to_help = false;
        }
    }

    fn render_net_connect_mgr_dialog(&mut self, ctx: &egui::Context) {
        if !self.state.show_net_connect_mgr {
            return;
        }
        let mut close_now = false;
        egui::Window::new(
            egui::RichText::new("Net Connect Manager")
                .color(egui::Color32::WHITE)
                .strong(),
        )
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
            blue_striped_panel(ui, 12.0, |ui| {
                ui.label(
                    egui::RichText::new("Local Network Bridge & Simulation Tools")
                        .color(egui::Color32::WHITE)
                        .strong(),
                );
                ui.add_space(6.0);
                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .inner_margin(10.0)
                    .show(ui, |ui| {
                        ui.label("Local Mode (<Local>): Offline simulation active.");
                        ui.label(format!(
                            "Active Topology: {} ({} devices, {} links)",
                            self.state.network.name,
                            self.state.network.devices.len(),
                            self.state.network.connections.len()
                        ));
                        ui.add_space(6.0);
                        ui.horizontal(|ui| {
                            if ui.button("Recompute Routing & CDP").clicked() {
                                self.state.queue(UiAction::RecomputeRoutes);
                            }
                            if ui.button("Open Net Detective").clicked() {
                                self.state.show_net_detective = true;
                                close_now = true;
                            }
                        });
                    });
                ui.add_space(8.0);
                if green_pill_btn(ui, &self.state.assets, "close", true, "Close").clicked() {
                    close_now = true;
                }
            });
        });
        if close_now {
            self.state.show_net_connect_mgr = false;
        }
    }

    fn render_about_dialog(&mut self, ctx: &egui::Context) {
        if !self.state.show_about {
            return;
        }
        let mut close_now = false;
        egui::Window::new(
            egui::RichText::new("About CCNA Network Visualizer 5.0")
                .color(egui::Color32::WHITE)
                .strong(),
        )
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
                    egui::RichText::new("CCNA Network Visualizer 5.0 — LwRouterSlim (Rust)")
                        .color(egui::Color32::WHITE)
                        .strong()
                        .size(14.0),
                );
                ui.add_space(6.0);
                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .inner_margin(10.0)
                    .show(ui, |ui| {
                        ui.label("Version: 5.0.03 (Native Rust Edition)");
                        ui.label("Full NV4 / NV5 .rsm compatibility (101 labs verified).");
                        ui.label("Right-click blue background -> Full RouterSim Context Menu.");
                        ui.label("Right-click any device -> Large Back View to wire ports.");
                        ui.label("Double-click any device -> Open Cisco IOS / Host Console.");
                    });
                ui.add_space(8.0);
                if green_pill_btn(ui, &self.state.assets, "ok", true, "OK").clicked() {
                    close_now = true;
                }
            });
        });
        if close_now {
            self.state.show_about = false;
        }
    }
}
