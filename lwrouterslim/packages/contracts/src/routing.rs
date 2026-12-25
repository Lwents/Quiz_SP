use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

use crate::config::IpConfig;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RouteSource {
    Connected,
    Static,
    Rip,
    Igrp,
    Eigrp,
    Ospf,
    Isis,
    Bgp,
}

impl RouteSource {
    pub fn code(self) -> &'static str {
        match self {
            Self::Connected => "C",
            Self::Static => "S",
            Self::Rip => "R",
            Self::Igrp => "I",
            Self::Eigrp => "D",
            Self::Ospf => "O",
            Self::Isis => "i",
            Self::Bgp => "B",
        }
    }

    pub fn default_ad(self) -> u32 {
        match self {
            Self::Connected => 0,
            Self::Static => 1,
            Self::Bgp => 20,
            Self::Eigrp => 90,
            Self::Igrp => 100,
            Self::Ospf => 110,
            Self::Isis => 115,
            Self::Rip => 120,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RouteEntry {
    pub key: String,
    pub destination_network: String,
    pub destination_subnet: String,
    pub next_hop: Option<String>,
    pub out_interface: Option<String>,
    pub admin_distance: u32,
    pub metric: u32,
    pub source: RouteSource,
    pub is_default_candidate: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct RipConfig {
    pub enabled: bool,
    pub version: u8,
    pub networks: BTreeMap<String, String>,
    pub default_information_originate: bool,
    pub auto_summary: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct IgrpConfig {
    pub admin_sys: u32,
    pub networks: BTreeMap<String, String>,
    pub default_information_originate: bool,
    pub variance: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EigrpConfig {
    pub admin_sys: u32,
    pub networks: BTreeMap<String, String>,
    pub default_information_originate: bool,
    pub auto_summary: bool,
    pub variance: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OspfNetwork {
    pub key: String,
    pub network_address: String,
    pub wildcard_address: String,
    pub area_number: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct OspfConfig {
    pub process_id: u32,
    pub networks: Vec<OspfNetwork>,
    pub default_information_originate: bool,
    pub area_authentication: Vec<u32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct IsisConfig {
    pub enabled: bool,
    pub level: u8,
    pub system_id: Option<String>,
    pub nets: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BgpConfig {
    pub autonomous_system: u32,
    pub is_auto_summary: bool,
    pub is_synchronization: bool,
    pub networks: Vec<OspfNetwork>,
    pub neighbors: Vec<String>,
    pub msg_received: u32,
    pub msg_sent: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ProtocolsConfig {
    pub rip: Option<RipConfig>,
    pub igrps: Vec<IgrpConfig>,
    pub eigrps: Vec<EigrpConfig>,
    pub ospfs: Vec<OspfConfig>,
    pub isis: Option<IsisConfig>,
    pub bgp: Option<BgpConfig>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OspfNeighbor {
    pub neighbor_id: String,
    pub ip_address: String,
    pub interface: String,
    pub priority: u8,
    pub state: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct OspfLsaDatabase {
    pub dr: Option<String>,
    pub bdr: Option<String>,
    pub neighbors: Vec<OspfNeighbor>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccessListEntry {
    pub is_permit: bool,
    pub protocol: Option<String>,
    pub source_address: Option<String>,
    pub source_wildcard: Option<String>,
    pub destination_address: Option<String>,
    pub destination_wildcard: Option<String>,
    pub is_host: bool,
    pub port: Option<String>,
    pub is_echo_reply: bool,
    pub is_established: bool,
    pub is_unreachable: bool,
    pub match_count: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccessList {
    pub id: String,
    pub acl_type: i32, // 1 = standard, 2 = extended
    pub entries: Vec<AccessListEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NatPool {
    pub name: String,
    pub start_ip: String,
    pub end_ip: String,
    pub netmask: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NatStaticRule {
    pub inside_local: String,
    pub inside_global: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NatDynamicRule {
    pub acl_id: String,
    pub pool_name: Option<String>,
    pub interface_name: Option<String>,
    pub overload: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NatTranslation {
    pub protocol: String,
    pub inside_global: String,
    pub inside_local: String,
    pub outside_local: String,
    pub outside_global: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct NatConfig {
    pub pools: BTreeMap<String, NatPool>,
    pub static_rules: Vec<NatStaticRule>,
    pub dynamic_rules: Vec<NatDynamicRule>,
    pub active_translations: Vec<NatTranslation>,
    pub translation_counter: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DhcpPool {
    pub name: String,
    pub network_number: Option<String>,
    pub network_mask: Option<String>,
    pub default_router: Option<String>,
    pub dns_server: Option<String>,
    pub domain_name: Option<String>,
    pub netbios_name_server: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VlanConfig {
    pub id: u16,
    pub name: String,
    pub ip_config: IpConfig,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MacEntryType {
    Static = 1,
    Dynamic = 2,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MacTableEntry {
    pub mac_address: String,
    pub entry_type: MacEntryType,
    pub vlan_id: u16,
    pub port: String,
}
