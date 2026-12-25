use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

use crate::network::{DeviceKey, Network};
use crate::routing::RouteEntry;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum PacketType {
    EchoRequest,
    EchoReply,
    TelnetRequest,
    TelnetReply,
    RipUpdate,
    IgrpUpdate,
    EigrpUpdate,
    OspfUpdate,
}

impl PacketType {
    pub fn display_name(self) -> &'static str {
        match self {
            Self::EchoRequest => "Echo Request",
            Self::EchoReply => "Echo Reply",
            Self::TelnetRequest => "Telnet Request",
            Self::TelnetReply => "Telnet Reply",
            Self::RipUpdate => "RIP Update",
            Self::IgrpUpdate => "IGRP Update",
            Self::EigrpUpdate => "EIGRP Update",
            Self::OspfUpdate => "OSPF Update",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PacketRecord {
    pub network_name: String,
    pub device_label: String,
    pub interface: String,
    pub packet_type: PacketType,
    pub detail: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PacketLinkHop {
    pub from_device: DeviceKey,
    pub from_port: String,
    pub to_device: DeviceKey,
    pub to_port: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PingResult {
    pub target_ip: String,
    pub sent: u32,
    pub received: u32,
    pub symbols: String,
    pub diagnostics: Vec<String>,
    pub packets: Vec<PacketRecord>,
    pub ttl_exceeded: bool,
    pub blocked_by_acl: bool,
    #[serde(default)]
    pub forward_links: Vec<PacketLinkHop>,
    #[serde(default)]
    pub reply_links: Vec<PacketLinkHop>,
    #[serde(default)]
    pub failed_at: Option<DeviceKey>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TracerouteHop {
    pub hop_num: u8,
    pub ip_address: Option<String>,
    pub rtt_ms: [u32; 3],
    pub timed_out: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TracerouteResult {
    pub target_ip: String,
    pub hops: Vec<TracerouteHop>,
    pub reached: bool,
    pub diagnostics: Vec<String>,
    pub packets: Vec<PacketRecord>,
    #[serde(default)]
    pub hop_links: Vec<Vec<PacketLinkHop>>,
    #[serde(default)]
    pub failed_at: Option<DeviceKey>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CdpNeighbor {
    pub device_id: String,
    pub local_interface: String,
    pub holdtime: u16,
    pub capability: String,
    pub platform: String,
    pub port_id: String,
    pub ip_address: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ConsoleMode {
    Host,
    UserExec,
    PrivilegedExec,
    GlobalConfig,
    InterfaceConfig(String),
    SubInterfaceConfig(String),
    LineConfig(String),
    RouterRip,
    RouterIgrp(u32),
    RouterEigrp(u32),
    RouterOspf(u32),
    RouterIsis,
    RouterBgp(u32),
    StandardNacl(String),
    ExtendedNacl(String),
    DhcpPool(String),
    VlanDatabase,
    ConfigVlan(u16),
    InterfaceVlan(u16),
    RomMonitor,
    Switch1900Menu,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsoleSessionState {
    pub device_key: DeviceKey,
    pub mode: ConsoleMode,
    pub history: Vec<String>,
    pub history_limit: usize,
    pub terminal_monitor: bool,
    pub terminal_editing: bool,
    pub pending_password: Option<PendingAuth>,
    pub telnet_stack: Vec<DeviceKey>,
    pub telnet_sessions: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum PendingAuth {
    EnablePassword,
    LinePassword { target_mode: ConsoleMode },
    TelnetPassword { target: DeviceKey },
}

impl ConsoleSessionState {
    pub fn new(device_key: DeviceKey) -> Self {
        let mode = match device_key.kind {
            crate::network::DeviceKind::Host => ConsoleMode::Host,
            crate::network::DeviceKind::Switch1900 => ConsoleMode::UserExec,
            _ => ConsoleMode::UserExec,
        };
        Self {
            device_key,
            mode,
            history: Vec::new(),
            history_limit: 10,
            terminal_monitor: true,
            terminal_editing: true,
            pending_password: None,
            telnet_stack: Vec::new(),
            telnet_sessions: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct CommandOutput {
    pub text: String,
    pub packets: Vec<PacketRecord>,
    pub network_mutated: bool,
    pub close_console: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssessmentCriteriaItem {
    pub id: i32,
    pub assess: Option<bool>,
    pub label: String,
    pub config_key: String,
    pub data_type: i32,
    pub value_text: Option<String>,
    pub children: Vec<AssessmentCriteriaItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssessmentCriteria {
    pub name: String,
    pub description: String,
    pub random_changes: u32,
    pub remove_changes: u32,
    pub items_by_device: BTreeMap<String, Vec<AssessmentCriteriaItem>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssessmentReportItem {
    pub device_label: String,
    pub item_name: String,
    pub expected: String,
    pub actual: String,
    pub passed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssessmentReport {
    pub master_name: String,
    pub test_name: String,
    pub template_name: String,
    pub matched: usize,
    pub total: usize,
    pub score_percent: f64,
    pub items: Vec<AssessmentReportItem>,
}

/// Cross-module simulation contract implemented by `modules/sim-engine`
/// and injected into `modules/ios-cli` by `apps/*` to preserve strict 3-tier peer isolation.
pub trait SimulationOps {
    fn compute_routing_table(&self, network: &Network, device: &DeviceKey) -> Vec<RouteEntry>;
    fn recompute_all(&self, network: &mut Network) -> Vec<PacketRecord>;
    fn ping(&self, network: &mut Network, source: &DeviceKey, target_ip: &str, count: u32) -> PingResult;
    fn traceroute(&self, network: &mut Network, source: &DeviceKey, target_ip: &str) -> TracerouteResult;
    fn can_telnet(&self, network: &mut Network, source: &DeviceKey, target_ip: &str) -> Result<DeviceKey, Vec<String>>;
    fn cdp_neighbors(&self, network: &Network, device: &DeviceKey) -> Vec<CdpNeighbor>;
    fn request_dhcp(&self, network: &mut Network, host: &DeviceKey) -> Result<(String, String, String), String>;
    fn diagnose_device(&self, network: &Network, device: &DeviceKey) -> Vec<String>;
}
