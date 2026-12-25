pub mod assets;
pub mod menus;
pub mod ports;
pub mod theme;
#[cfg(target_arch = "wasm32")]
pub mod web_io;

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::path::PathBuf;

use eframe::egui;
use lw_contracts::{
    AssessmentReport, ConsoleSessionState, Device, DeviceKey, DeviceKind, Network, PacketLinkHop,
    PacketRecord, PacketType,
};

pub use assets::{load_window_icon, resolve_assets_dir, UiAssets};

#[derive(Debug, Clone)]
pub enum UiAction {
    NewNetwork,
    OpenDialog,
    Save,
    SaveAs,
    Print,
    CloseApp,
    ClearVisualizer,
    Undo,
    CutSelected,
    CopySelected,
    PasteDevice,
    DeleteSelected,
    InsertDevice(DeviceKind),
    LoadLabFile(String),
    OpenConsole(DeviceKey),
    OpenSupportedCommands,
    OpenHelpDocs,
    OpenHowToHelp,
    OpenAbout,
    RecomputeRoutes,
}

#[derive(Debug, Clone)]
pub struct ActivePacketFlight {
    pub links: Vec<PacketLinkHop>,
    pub packet_type: PacketType,
    pub started_at: f64,
    pub duration: f64,
    pub failed_at: Option<DeviceKey>,
}

#[derive(Debug, Clone)]
pub struct TelnetComplete {
    pub target_key: DeviceKey,
    pub needs_vty_pw: bool,
}

#[derive(Debug, Clone)]
pub struct ConsoleStreamStep {
    pub delay_secs: f64,
    pub append_text: String,
    pub emit_packets: Vec<PacketRecord>,
    pub launch_flight: Option<(Vec<PacketLinkHop>, PacketType, f64, Option<DeviceKey>)>,
}

#[derive(Debug, Clone)]
pub struct ActiveConsoleJob {
    pub next_at: f64,
    pub steps: VecDeque<ConsoleStreamStep>,
    pub finish_text: String,
    pub abort_text: String,
    pub on_complete_telnet: Option<TelnetComplete>,
}

#[derive(Debug, Clone)]
pub struct ConsoleTab {
    pub session: ConsoleSessionState,
    pub buffer: String,
    pub input: String,
    pub history_cursor: Option<usize>,
    pub open: bool,
    pub minimized: bool,
    pub maximized: bool,
    pub show_tb_file: bool,
    pub show_tb_edit: bool,
    pub show_tb_tools: bool,
    pub needs_initial_focus: bool,
    pub active_job: Option<ActiveConsoleJob>,
}

#[derive(Debug, Clone)]
pub struct PendingSerialDceDialog {
    pub src_device: DeviceKey,
    pub src_port: String,
    pub dst_device: DeviceKey,
    pub dst_port: String,
}

#[derive(Debug, Clone)]
pub struct PendingRemoveConnDialog {
    pub device: DeviceKey,
    pub port: String,
}

#[derive(Debug, Clone)]
pub struct HostConfigDialog {
    pub device_key: DeviceKey,
    pub hostname: String,
    pub ip_address: String,
    pub subnet_mask: String,
    pub default_gateway: String,
    pub auto_dhcp: bool,
    pub status_msg: Option<String>,
}

#[derive(Debug, Clone)]
pub struct PacketFilters {
    pub echo_request: bool,
    pub echo_reply: bool,
    pub telnet_request: bool,
    pub telnet_reply: bool,
    pub rip_update: bool,
    pub igrp_update: bool,
    pub eigrp_update: bool,
    pub ospf_update: bool,
}

impl Default for PacketFilters {
    fn default() -> Self {
        Self {
            echo_request: true,
            echo_reply: true,
            telnet_request: true,
            telnet_reply: true,
            rip_update: true,
            igrp_update: true,
            eigrp_update: true,
            ospf_update: true,
        }
    }
}

impl PacketFilters {
    pub fn allows(&self, ty: PacketType) -> bool {
        match ty {
            PacketType::EchoRequest => self.echo_request,
            PacketType::EchoReply => self.echo_reply,
            PacketType::TelnetRequest => self.telnet_request,
            PacketType::TelnetReply => self.telnet_reply,
            PacketType::RipUpdate => self.rip_update,
            PacketType::IgrpUpdate => self.igrp_update,
            PacketType::EigrpUpdate => self.eigrp_update,
            PacketType::OspfUpdate => self.ospf_update,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReportFilter {
    Both,
    Correct,
    Incorrect,
}

#[derive(Default)]
pub struct AssessmentUiState {
    pub master_path: Option<PathBuf>,
    pub master_net: Option<Network>,
    pub test_path: Option<PathBuf>,
    pub test_net: Option<Network>,
    pub report: Option<AssessmentReport>,
    pub filter: Option<ReportFilter>,
    pub status_msg: String,
}

pub struct AppState {
    pub network: Network,
    pub current_file: Option<PathBuf>,
    pub dirty: bool,
    pub assets_dir: PathBuf,
    pub assets: UiAssets,
    pub undo_stack: Vec<Network>,
    pub redo_stack: Vec<Network>,
    pub clipboard_device: Option<Device>,
    pub pending_actions: Vec<UiAction>,

    // View & Toolbar options (1:1 match to RouterSim View menu & nv.properties)
    pub show_main_launcher_bar: bool,
    pub show_tb_file: bool,
    pub show_tb_edit: bool,
    pub show_tb_insert: bool,
    pub show_tb_tools: bool,
    pub show_device_list: bool,
    pub show_port_numbers: bool,
    pub show_ip_addresses: bool,
    pub show_hostnames: bool,
    pub show_tooltips: bool,
    pub line_thickness: f32,
    pub canvas_bg: egui::Color32,
    pub canvas_offset: egui::Vec2,
    pub canvas_zoom: f32,

    // Canvas interaction
    pub selected_device: Option<DeviceKey>,
    pub expanded_devices: BTreeSet<DeviceKey>,
    pub pending_wire_start: Option<(DeviceKey, String)>,
    pub dragging_device: Option<DeviceKey>,
    pub pending_serial_dce: Option<PendingSerialDceDialog>,
    pub pending_remove_conn: Option<PendingRemoveConnDialog>,
    pub host_config_dialog: Option<HostConfigDialog>,

    // Floating RouterSim windows
    pub console_windows: BTreeMap<DeviceKey, ConsoleTab>,
    pub show_net_configs: bool,
    pub show_net_detective: bool,
    pub net_detective_target: Option<DeviceKey>,
    pub show_net_packet: bool,
    pub show_net_assessment: bool,
    pub show_net_connect_mgr: bool,
    pub show_preferences: bool,
    pub show_pref_custom_color: bool,
    pub show_how_to_help: bool,
    pub show_about: bool,

    // Packet monitor, live visualizer animations & assessment
    pub packets: Vec<PacketRecord>,
    pub active_flights: Vec<ActivePacketFlight>,
    pub packet_filters: PacketFilters,
    pub assessment: AssessmentUiState,
    pub status_line: String,
    #[cfg(target_arch = "wasm32")]
    pub web_events: web_io::WebEventQueue,
}

impl AppState {
    pub fn queue(&mut self, action: UiAction) {
        self.pending_actions.push(action);
    }

    pub fn push_undo(&mut self) {
        self.undo_stack.push(self.network.clone());
        if self.undo_stack.len() > 40 {
            self.undo_stack.remove(0);
        }
        self.redo_stack.clear();
        self.dirty = true;
    }

    pub fn undo(&mut self) {
        if let Some(prev) = self.undo_stack.pop() {
            self.redo_stack.push(self.network.clone());
            self.network = prev;
            self.dirty = true;
            self.status_line = "Undo applied.".into();
        }
    }

    pub fn open_console_for(&mut self, key: DeviceKey) {
        let tab = self.console_windows.entry(key.clone()).or_insert_with(|| {
            let session = ConsoleSessionState::new(key.clone());
            let banner = match key.kind {
                DeviceKind::Router2600 => {
                    "\n\nRouter Con0 is now available\n\n\nPress RETURN to get started!\n\n".into()
                }
                _ => lw_ios_cli::startup_banner(&self.network, &session),
            };
            ConsoleTab {
                session,
                buffer: banner,
                input: String::new(),
                history_cursor: None,
                open: true,
                minimized: false,
                maximized: false,
                show_tb_file: true,
                show_tb_edit: true,
                show_tb_tools: true,
                needs_initial_focus: true,
                active_job: None,
            }
        });
        tab.open = true;
        tab.minimized = false;
        tab.needs_initial_focus = true;
    }

    pub fn open_host_config_for(&mut self, key: DeviceKey) {
        if let Some(dev) = self.network.find_device(&key) {
            let ic = dev.find_interface("E0/0");
            self.host_config_dialog = Some(HostConfigDialog {
                device_key: key,
                hostname: dev.hostname(),
                ip_address: ic
                    .and_then(|i| i.primary_ip.ip_address.clone())
                    .unwrap_or_default(),
                subnet_mask: ic
                    .and_then(|i| i.primary_ip.subnet_mask.clone())
                    .unwrap_or_default(),
                default_gateway: ic
                    .and_then(|i| i.primary_ip.default_gateway.clone())
                    .unwrap_or_default(),
                auto_dhcp: dev
                    .running_config
                    .get_bool("OBTAIN_IP_ADDRESS_AUTO", false),
                status_msg: None,
            });
        }
    }

    pub fn load_network(&mut self, net: Network, path: Option<PathBuf>) {
        self.network = net;
        self.current_file = path;
        self.dirty = false;
        self.undo_stack.clear();
        self.redo_stack.clear();
        self.selected_device = None;
        self.expanded_devices.clear();
        self.pending_wire_start = None;
        self.console_windows.clear();
        self.active_flights.clear();
        self.canvas_offset = egui::Vec2::new(24.0, 24.0);
        self.canvas_zoom = 1.0;
        self.status_line = format!(
            "Loaded '{}' ({} devices, {} links) — Right-click blue area for menu, Right-click device for ports, Double-click for Console.",
            self.network.name,
            self.network.devices.len(),
            self.network.connections.len()
        );
    }
}
