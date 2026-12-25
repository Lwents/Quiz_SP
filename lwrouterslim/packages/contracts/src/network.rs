use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

use crate::config::{DeviceConfig, InterfaceConfig};
use crate::simulation::AssessmentCriteria;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum DeviceKind {
    Host,
    Router2600,
    Switch1900,
    Switch2950,
    Switch3550,
    Switch4000,
    NetConnect,
}

impl DeviceKind {
    pub fn xml_tag(self) -> &'static str {
        match self {
            Self::Host => "host",
            Self::Router2600 => "router2600",
            Self::Switch1900 => "switch1900",
            Self::Switch2950 => "switch2950",
            Self::Switch3550 => "switch3550",
            Self::Switch4000 => "switch4000",
            Self::NetConnect => "netConnect",
        }
    }

    pub fn display_type(self) -> &'static str {
        match self {
            Self::Host => "Host",
            Self::Router2600 => "2600 Router",
            Self::Switch1900 => "1900 Switch",
            Self::Switch2950 => "2950 Switch",
            Self::Switch3550 => "3550 Switch",
            Self::Switch4000 => "4000 Switch",
            Self::NetConnect => "Net Connect",
        }
    }

    pub fn default_hostname(self, id: &str) -> String {
        match self {
            Self::Host => format!("Host{}", id),
            Self::Router2600 => "Router".to_string(),
            Self::Switch1900 | Self::Switch2950 | Self::Switch3550 | Self::Switch4000 => {
                "Switch".to_string()
            }
            Self::NetConnect => format!("NetConnect{}", id),
        }
    }

    pub fn from_xml_tag(tag: &str) -> Option<Self> {
        match tag {
            "host" => Some(Self::Host),
            "router2600" => Some(Self::Router2600),
            "switch1900" => Some(Self::Switch1900),
            "switch2950" => Some(Self::Switch2950),
            "switch3550" => Some(Self::Switch3550),
            "switch4000" => Some(Self::Switch4000),
            "netConnect" => Some(Self::NetConnect),
            _ => None,
        }
    }

    pub fn from_display_type(ty: &str) -> Option<Self> {
        match ty {
            "Host" => Some(Self::Host),
            "2600 Router" => Some(Self::Router2600),
            "1900 Switch" => Some(Self::Switch1900),
            "2950 Switch" => Some(Self::Switch2950),
            "3550 Switch" => Some(Self::Switch3550),
            "4000 Switch" => Some(Self::Switch4000),
            "Net Connect" => Some(Self::NetConnect),
            _ => None,
        }
    }

    pub fn is_switch(self) -> bool {
        matches!(
            self,
            Self::Switch1900 | Self::Switch2950 | Self::Switch3550 | Self::Switch4000
        )
    }

    pub fn is_router(self) -> bool {
        matches!(self, Self::Router2600)
    }

    pub fn has_startup_config(self) -> bool {
        matches!(
            self,
            Self::Router2600 | Self::Switch2950 | Self::Switch3550
        )
    }
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct DeviceKey {
    pub kind: DeviceKind,
    pub id: String,
}

impl DeviceKey {
    pub fn new(kind: DeviceKind, id: impl Into<String>) -> Self {
        Self {
            kind,
            id: id.into(),
        }
    }

    pub fn display_label(&self) -> String {
        format!("{} {}", self.kind.display_type(), self.id)
    }

    pub fn short_label(&self) -> String {
        let prefix = match self.kind {
            DeviceKind::Host => "Host",
            DeviceKind::Router2600 => "2600Router",
            DeviceKind::Switch1900 => "1900Switch",
            DeviceKind::Switch2950 => "2950Switch",
            DeviceKind::Switch3550 => "3550Switch",
            DeviceKind::Switch4000 => "4000Switch",
            DeviceKind::NetConnect => "NetConnect",
        };
        format!("{}{}", prefix, self.id)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Dimension {
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApplicationInfo {
    pub company: String,
    pub product: String,
    pub version: String,
    pub build: String,
    pub user: String,
}

impl Default for ApplicationInfo {
    fn default() -> Self {
        Self {
            company: "routersim".into(),
            product: "ccna".into(),
            version: "5.0.03".into(),
            build: "20261225000000".into(),
            user: "Lwent".into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Device {
    pub id: String,
    pub kind: DeviceKind,
    pub point: Point,
    pub dimension: Option<Dimension>,
    pub mac_address: String,
    pub changed: bool,
    pub ping_errors: Vec<String>,
    pub running_config: DeviceConfig,
    pub running_interfaces: BTreeMap<String, InterfaceConfig>,
    pub startup_config: Option<DeviceConfig>,
    pub startup_interfaces: Option<BTreeMap<String, InterfaceConfig>>,
    #[serde(skip)]
    pub arp_cache: BTreeMap<String, String>,
}

impl Device {
    pub fn key(&self) -> DeviceKey {
        DeviceKey::new(self.kind, self.id.clone())
    }

    pub fn hostname(&self) -> String {
        self.running_config
            .get_string("HOSTNAME")
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| self.kind.default_hostname(&self.id))
    }

    pub fn display_name(&self) -> String {
        let host = self.hostname();
        let default_h = self.kind.default_hostname(&self.id);
        if host != default_h && !host.is_empty() {
            format!("{} ({})", self.key().display_label(), host)
        } else {
            self.key().display_label()
        }
    }

    pub fn find_interface(&self, name: &str) -> Option<&InterfaceConfig> {
        let norm = normalize_iface_key(name);
        self.running_interfaces
            .iter()
            .find(|(k, _)| normalize_iface_key(k) == norm)
            .map(|(_, v)| v)
    }

    pub fn find_interface_mut(&mut self, name: &str) -> Option<&mut InterfaceConfig> {
        let norm = normalize_iface_key(name);
        let key = self
            .running_interfaces
            .keys()
            .find(|k| normalize_iface_key(k) == norm)
            .cloned()?;
        self.running_interfaces.get_mut(&key)
    }
}

pub fn normalize_iface_key(raw: &str) -> String {
    let s = raw.trim().to_ascii_uppercase().replace(' ', "");
    if let Some(rest) = s.strip_prefix("FASTETHERNET") {
        return format!("F{}", rest);
    }
    if let Some(rest) = s.strip_prefix("FA") {
        return format!("F{}", rest);
    }
    if let Some(rest) = s.strip_prefix("ETHERNET") {
        return format!("E{}", rest);
    }
    if let Some(rest) = s.strip_prefix("ETH") {
        return format!("E{}", rest);
    }
    if let Some(rest) = s.strip_prefix("SERIAL") {
        return format!("S{}", rest);
    }
    if let Some(rest) = s.strip_prefix("SER") {
        return format!("S{}", rest);
    }
    if let Some(rest) = s.strip_prefix("LOOPBACK") {
        return format!("L{}", rest);
    }
    if let Some(rest) = s.strip_prefix("LO") {
        return format!("L{}", rest);
    }
    s
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeviceInterfaceRef {
    pub id: String,
    pub kind: DeviceKind,
    pub interface: String,
}

impl DeviceInterfaceRef {
    pub fn device_key(&self) -> DeviceKey {
        DeviceKey::new(self.kind, self.id.clone())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CableColor {
    Red,
    Green,
    White,
}

impl CableColor {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Red => "red",
            Self::Green => "green",
            Self::White => "white",
        }
    }

    pub fn from_str_lossy(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "red" => Self::Red,
            "green" => Self::Green,
            _ => Self::White,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Connection {
    pub name: String,
    pub color: CableColor,
    pub clock_side: Option<String>,
    pub initiating: DeviceInterfaceRef,
    pub destination: DeviceInterfaceRef,
}

impl Connection {
    pub fn connects(&self, dev: &DeviceKey, iface: &str) -> bool {
        let norm = normalize_iface_key(iface);
        (self.initiating.device_key() == *dev
            && normalize_iface_key(&self.initiating.interface) == norm)
            || (self.destination.device_key() == *dev
                && normalize_iface_key(&self.destination.interface) == norm)
    }

    pub fn peer_of(&self, dev: &DeviceKey, iface: &str) -> Option<&DeviceInterfaceRef> {
        let norm = normalize_iface_key(iface);
        if self.initiating.device_key() == *dev
            && normalize_iface_key(&self.initiating.interface) == norm
        {
            Some(&self.destination)
        } else if self.destination.device_key() == *dev
            && normalize_iface_key(&self.destination.interface) == norm
        {
            Some(&self.initiating)
        } else {
            None
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub name: String,
    pub kind: String,
    pub point: Point,
    pub data_base64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Network {
    pub name: String,
    pub password: Option<String>,
    pub nd_enabled: bool,
    pub app_info: ApplicationInfo,
    pub background_rgb: i32,
    pub host_counter: u32,
    pub router2600_counter: u32,
    pub switch1900_counter: u32,
    pub switch2950_counter: u32,
    pub switch3550_counter: u32,
    pub switch4000_counter: u32,
    pub net_connect_counter: u32,
    pub devices: Vec<Device>,
    pub connections: Vec<Connection>,
    pub assessment_criteria: Vec<AssessmentCriteria>,
    pub attachments: Vec<Attachment>,
}

impl Default for Network {
    fn default() -> Self {
        Self {
            name: "new network".into(),
            password: None,
            nd_enabled: true,
            app_info: ApplicationInfo::default(),
            background_rgb: -1,
            host_counter: 0,
            router2600_counter: 0,
            switch1900_counter: 0,
            switch2950_counter: 0,
            switch3550_counter: 0,
            switch4000_counter: 0,
            net_connect_counter: 0,
            devices: Vec::new(),
            connections: Vec::new(),
            assessment_criteria: Vec::new(),
            attachments: Vec::new(),
        }
    }
}

impl Network {
    pub fn find_device(&self, key: &DeviceKey) -> Option<&Device> {
        self.devices
            .iter()
            .find(|d| d.kind == key.kind && d.id == key.id)
    }

    pub fn find_device_mut(&mut self, key: &DeviceKey) -> Option<&mut Device> {
        self.devices
            .iter_mut()
            .find(|d| d.kind == key.kind && d.id == key.id)
    }

    pub fn find_connection(&self, dev: &DeviceKey, iface: &str) -> Option<&Connection> {
        self.connections.iter().find(|c| c.connects(dev, iface))
    }

    pub fn is_port_connected(&self, dev: &DeviceKey, iface: &str) -> bool {
        self.find_connection(dev, iface).is_some()
    }

    pub fn remove_connection_on_port(&mut self, dev: &DeviceKey, iface: &str) -> bool {
        let before = self.connections.len();
        self.connections.retain(|c| !c.connects(dev, iface));
        self.connections.len() != before
    }
}
