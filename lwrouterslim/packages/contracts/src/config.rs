use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

use crate::routing::{
    AccessList, DhcpPool, MacTableEntry, NatConfig, OspfLsaDatabase, ProtocolsConfig, RouteEntry,
    VlanConfig,
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ParmValue {
    String(String),
    Boolean(bool),
    Int(i64),
    Date(i64),
    Password(String),
}

impl ParmValue {
    pub fn type_name(&self) -> &'static str {
        match self {
            Self::String(_) => "string",
            Self::Boolean(_) => "boolean",
            Self::Int(_) => "int",
            Self::Date(_) => "date",
            Self::Password(_) => "password",
        }
    }

    pub fn as_xml_text(&self) -> String {
        match self {
            Self::String(s) | Self::Password(s) => s.clone(),
            Self::Boolean(b) => b.to_string(),
            Self::Int(n) | Self::Date(n) => n.to_string(),
        }
    }

    pub fn from_typed(ty: &str, text: &str) -> Self {
        match ty {
            "boolean" => Self::Boolean(text.trim().eq_ignore_ascii_case("true")),
            "int" => Self::Int(text.trim().parse().unwrap_or(0)),
            "date" => Self::Date(text.trim().parse().unwrap_or(0)),
            "password" => Self::Password(text.to_string()),
            _ => Self::String(text.to_string()),
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct IpConfig {
    pub ip_address: Option<String>,
    pub subnet_mask: Option<String>,
    pub default_gateway: Option<String>,
}

impl IpConfig {
    pub fn is_empty(&self) -> bool {
        self.ip_address.is_none() && self.subnet_mask.is_none() && self.default_gateway.is_none()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum InterfaceKind {
    Ethernet,
    FastEthernet,
    Serial,
    Loopback,
}

impl InterfaceKind {
    pub fn xml_tag(self) -> &'static str {
        match self {
            Self::Ethernet => "ethernet",
            Self::FastEthernet => "fastEthernet",
            Self::Serial => "serial",
            Self::Loopback => "loopback",
        }
    }

    pub fn is_serial(self) -> bool {
        matches!(self, Self::Serial)
    }

    pub fn is_ethernet_like(self) -> bool {
        matches!(self, Self::Ethernet | Self::FastEthernet)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Encapsulation {
    Hdlc,
    Ppp,
    FrameRelay,
    FrameRelayIetf,
}

impl Default for Encapsulation {
    fn default() -> Self {
        Self::Hdlc
    }
}

impl Encapsulation {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Hdlc => "hdlc",
            Self::Ppp => "ppp",
            Self::FrameRelay => "frame-relay",
            Self::FrameRelayIetf => "frame-relay ietf",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "ppp" => Self::Ppp,
            "frame-relay" => Self::FrameRelay,
            "frame-relay ietf" => Self::FrameRelayIetf,
            _ => Self::Hdlc,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum LmiType {
    Cisco,
    Ansi,
    Q933a,
}

impl Default for LmiType {
    fn default() -> Self {
        Self::Cisco
    }
}

impl LmiType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cisco => "CISCO",
            Self::Ansi => "ANSI",
            Self::Q933a => "Q933A",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_uppercase().as_str() {
            "ANSI" => Self::Ansi,
            "Q933A" => Self::Q933a,
            _ => Self::Cisco,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FrameInterfaceType {
    Dte,
    Dce,
    Nni,
}

impl Default for FrameInterfaceType {
    fn default() -> Self {
        Self::Dte
    }
}

impl FrameInterfaceType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Dte => "dte",
            Self::Dce => "dce",
            Self::Nni => "nni",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "dce" => Self::Dce,
            "nni" => Self::Nni,
            _ => Self::Dte,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrunkMode {
    Auto,
    Desirable,
    Nonegotiate,
    On,
    Off,
}

impl Default for TrunkMode {
    fn default() -> Self {
        Self::Desirable
    }
}

impl TrunkMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "Auto",
            Self::Desirable => "Desirable",
            Self::Nonegotiate => "Nonegotiate",
            Self::On => "On",
            Self::Off => "Off",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "auto" => Self::Auto,
            "nonegotiate" => Self::Nonegotiate,
            "on" => Self::On,
            "off" => Self::Off,
            _ => Self::Desirable,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrunkEncapsulation {
    Default,
    Isl,
    Dot1q,
}

impl TrunkEncapsulation {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Default => "DEFAULT",
            Self::Isl => "ISL",
            Self::Dot1q => "802.1q",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "isl" => Self::Isl,
            "802.1q" | "dot1q" => Self::Dot1q,
            _ => Self::Default,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FrameRelayRoute {
    pub incoming_dlci: u16,
    pub outgoing_dlci: u16,
    pub outgoing_port: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PassiveProtocolEntry {
    pub protocol: String,
    pub id: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SubInterfaceConfig {
    pub name: String,
    pub shutdown: bool,
    pub isis_enabled: bool,
    pub description: Option<String>,
    pub primary_ip: IpConfig,
    pub vlan_id: Option<u16>,
    pub dlci: Option<u16>,
    pub trunk_encapsulation: Option<TrunkEncapsulation>,
    pub ip_in_acl: Option<String>,
    pub ip_out_acl: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InterfaceConfig {
    pub name: String,
    pub kind: InterfaceKind,
    pub shutdown: bool,
    pub cdp_enabled: bool,
    pub isis_enabled: bool,
    pub description: Option<String>,
    pub primary_ip: IpConfig,
    pub secondary_ip: IpConfig,
    pub ip_in_acl: Option<String>,
    pub ip_out_acl: Option<String>,
    pub passive_protocols: Vec<PassiveProtocolEntry>,
    pub fast_switching: bool,
    pub flow_fast_switching: bool,
    pub same_interface_fast_switching: bool,
    pub isis_priority_l1: u8,
    pub isis_priority_l2: u8,
    pub ospf_priority: Option<u8>,
    pub nat_inside: Option<bool>,
    pub ospf_hello_interval: Option<u16>,
    pub ospf_dead_interval: Option<u16>,
    pub ospf_retransmit_interval: Option<u16>,
    pub ospf_transmit_delay: Option<u16>,
    pub ospf_cost: Option<u16>,
    pub ospf_auth_keys: BTreeMap<u8, (u8, String)>,
    pub security_enabled: bool,
    pub max_secure_addresses: u32,
    pub current_secure_address_counter: u32,
    pub security_violation_counter: u32,
    pub mac_address_sticky: bool,
    pub secure_mac_addresses: BTreeSet<String>,
    pub keepalive: i32,
    pub ip_helper_addresses: BTreeMap<String, String>,
    pub frame_relay_map: BTreeMap<String, Vec<u16>>,

    // Ethernet / FastEthernet specific
    pub duplex_mode: i32,
    pub vlan_id: Option<u16>,
    pub speed: String,
    pub trunk_mode: TrunkMode,
    pub trunk_encapsulation: Option<TrunkEncapsulation>,
    pub port_fast: bool,
    pub excluded_vlans: Vec<u16>,
    pub sub_interfaces: BTreeMap<String, SubInterfaceConfig>,

    // Serial specific
    pub clock_rate: Option<u32>,
    pub bandwidth: Option<u32>,
    pub encapsulation: Encapsulation,
    pub using_chap_auth: bool,
    pub lmi_type: LmiType,
    pub frame_interface_type: FrameInterfaceType,
    pub dlcis: Vec<u16>,
    pub frame_relay_routes: Vec<FrameRelayRoute>,
    pub has_clock: bool,
}

impl InterfaceConfig {
    pub fn new(name: impl Into<String>, kind: InterfaceKind, shutdown: bool) -> Self {
        Self {
            name: name.into(),
            kind,
            shutdown,
            cdp_enabled: true,
            isis_enabled: false,
            description: None,
            primary_ip: IpConfig::default(),
            secondary_ip: IpConfig::default(),
            ip_in_acl: None,
            ip_out_acl: None,
            passive_protocols: Vec::new(),
            fast_switching: true,
            flow_fast_switching: false,
            same_interface_fast_switching: true,
            isis_priority_l1: 64,
            isis_priority_l2: 64,
            ospf_priority: None,
            nat_inside: None,
            ospf_hello_interval: None,
            ospf_dead_interval: None,
            ospf_retransmit_interval: None,
            ospf_transmit_delay: None,
            ospf_cost: None,
            ospf_auth_keys: BTreeMap::new(),
            security_enabled: false,
            max_secure_addresses: 132,
            current_secure_address_counter: 0,
            security_violation_counter: 0,
            mac_address_sticky: false,
            secure_mac_addresses: BTreeSet::new(),
            keepalive: 10,
            ip_helper_addresses: BTreeMap::new(),
            frame_relay_map: BTreeMap::new(),
            duplex_mode: if kind == InterfaceKind::Ethernet { 4 } else { 1 },
            vlan_id: None,
            speed: "auto".into(),
            trunk_mode: TrunkMode::Desirable,
            trunk_encapsulation: None,
            port_fast: false,
            excluded_vlans: Vec::new(),
            sub_interfaces: BTreeMap::new(),
            clock_rate: None,
            bandwidth: None,
            encapsulation: Encapsulation::Hdlc,
            using_chap_auth: false,
            lmi_type: LmiType::Cisco,
            frame_interface_type: FrameInterfaceType::Dte,
            dlcis: Vec::new(),
            frame_relay_routes: Vec::new(),
            has_clock: false,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct DeviceConfig {
    pub parms: BTreeMap<String, ParmValue>,
    pub protocols: ProtocolsConfig,
    pub routing_table: Vec<RouteEntry>,
    pub inactive_routing_table: Vec<RouteEntry>,
    pub access_lists: BTreeMap<String, AccessList>,
    pub ip_host_map: BTreeMap<String, Vec<String>>,
    pub default_networks: Vec<String>,
    pub ospf_stub_map: BTreeMap<u32, Option<bool>>,
    pub nat: NatConfig,
    pub dhcp_pools: BTreeMap<String, DhcpPool>,
    pub dhcp_excluded: BTreeMap<String, String>,
    pub dhcp_bindings: BTreeMap<String, String>,
    pub ospf_lsa_db: OspfLsaDatabase,
    pub vlans: BTreeMap<u16, VlanConfig>,
    pub switch_ip: IpConfig,
    pub mac_table: BTreeMap<String, MacTableEntry>,
    pub usernames: BTreeMap<String, String>,
    pub line_vty_acl_in: Option<String>,
    pub line_vty_acl_out: Option<String>,
    pub frame_relay_switching: bool,
    pub debug_flags: BTreeSet<String>,
}

impl DeviceConfig {
    pub fn get_string(&self, name: &str) -> Option<&str> {
        match self.parms.get(name) {
            Some(ParmValue::String(s)) | Some(ParmValue::Password(s)) => Some(s.as_str()),
            _ => None,
        }
    }

    pub fn get_bool(&self, name: &str, default: bool) -> bool {
        match self.parms.get(name) {
            Some(ParmValue::Boolean(b)) => *b,
            _ => default,
        }
    }

    pub fn get_int(&self, name: &str, default: i64) -> i64 {
        match self.parms.get(name) {
            Some(ParmValue::Int(n)) | Some(ParmValue::Date(n)) => *n,
            _ => default,
        }
    }

    pub fn set_string(&mut self, name: &str, val: impl Into<String>) {
        self.parms
            .insert(name.to_string(), ParmValue::String(val.into()));
    }

    pub fn set_password(&mut self, name: &str, val: impl Into<String>) {
        self.parms
            .insert(name.to_string(), ParmValue::Password(val.into()));
    }

    pub fn set_bool(&mut self, name: &str, val: bool) {
        self.parms
            .insert(name.to_string(), ParmValue::Boolean(val));
    }

    pub fn set_int(&mut self, name: &str, val: i64) {
        self.parms.insert(name.to_string(), ParmValue::Int(val));
    }
}
