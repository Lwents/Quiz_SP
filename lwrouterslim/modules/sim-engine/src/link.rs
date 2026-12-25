use std::collections::{HashSet, VecDeque};

use lw_contracts::{
    CdpNeighbor, Connection, Device, DeviceKey, DeviceKind, Encapsulation, InterfaceConfig,
    InterfaceKind, MacEntryType, MacTableEntry, Network, PacketLinkHop, TrunkMode,
};

#[derive(Debug, Clone)]
pub struct LinkCheckResult {
    pub is_up: bool,
    pub reason: Option<String>,
}

/// Checks whether the physical + data-link layer between two connected ports is UP.
pub fn check_link_up(network: &Network, conn: &Connection) -> LinkCheckResult {
    let d1 = match network.find_device(&conn.initiating.device_key()) {
        Some(d) => d,
        None => {
            return LinkCheckResult {
                is_up: false,
                reason: Some("Initiating device missing.".into()),
            }
        }
    };
    let d2 = match network.find_device(&conn.destination.device_key()) {
        Some(d) => d,
        None => {
            return LinkCheckResult {
                is_up: false,
                reason: Some("Destination device missing.".into()),
            }
        }
    };
    let i1 = match d1.find_interface(&conn.initiating.interface) {
        Some(i) => i,
        None => {
            return LinkCheckResult {
                is_up: false,
                reason: Some(format!("Interface {} missing.", conn.initiating.interface)),
            }
        }
    };
    let i2 = match d2.find_interface(&conn.destination.interface) {
        Some(i) => i,
        None => {
            return LinkCheckResult {
                is_up: false,
                reason: Some(format!("Interface {} missing.", conn.destination.interface)),
            }
        }
    };

    if i1.shutdown {
        return LinkCheckResult {
            is_up: false,
            reason: Some(format!("Interface {} on {} is shut down.", i1.name, d1.hostname())),
        };
    }
    if i2.shutdown {
        return LinkCheckResult {
            is_up: false,
            reason: Some(format!("Interface {} on {} is shut down.", i2.name, d2.hostname())),
        };
    }

    if i1.kind == InterfaceKind::Serial && i2.kind == InterfaceKind::Serial {
        if i1.encapsulation != i2.encapsulation {
            return LinkCheckResult {
                is_up: false,
                reason: Some(
                    "The interfaces are not all running the same encapsulation method. The encapsulation must be the same on all interfaces."
                        .into(),
                ),
            };
        }
        // Check DCE clock rate if either side is marked DCE
        let d1_dce = i1.has_clock
            || conn
                .clock_side
                .as_deref()
                .map(|cs| cs.contains(&d1.id) && cs.contains(&i1.name))
                .unwrap_or(false);
        let d2_dce = i2.has_clock
            || conn
                .clock_side
                .as_deref()
                .map(|cs| cs.contains(&d2.id) && cs.contains(&i2.name))
                .unwrap_or(false);

        if d1_dce && i1.clock_rate.unwrap_or(0) == 0 {
            return LinkCheckResult {
                is_up: false,
                reason: Some(format!(
                    "The clock rate has not been set for {} on {}.",
                    i1.name,
                    d1.hostname()
                )),
            };
        }
        if d2_dce && i2.clock_rate.unwrap_or(0) == 0 {
            return LinkCheckResult {
                is_up: false,
                reason: Some(format!(
                    "The clock rate has not been set for {} on {}.",
                    i2.name,
                    d2.hostname()
                )),
            };
        }

        // PPP CHAP check (when enabled on either side, verify matching username or password)
        if i1.encapsulation == Encapsulation::Ppp && (i1.using_chap_auth || i2.using_chap_auth) {
            let ok1 = !i1.using_chap_auth
                || d1.running_config.usernames.contains_key(&d2.hostname())
                || d1.running_config.usernames.is_empty();
            let ok2 = !i2.using_chap_auth
                || d2.running_config.usernames.contains_key(&d1.hostname())
                || d2.running_config.usernames.is_empty();
            if !ok1 || !ok2 {
                return LinkCheckResult {
                    is_up: false,
                    reason: Some("PPP CHAP authentication failed between serial peers.".into()),
                };
            }
        }
    }

    LinkCheckResult {
        is_up: true,
        reason: None,
    }
}

pub fn is_interface_line_protocol_up(network: &Network, dev: &Device, ic: &InterfaceConfig) -> bool {
    if ic.shutdown {
        return false;
    }
    if ic.kind == InterfaceKind::Loopback {
        return true;
    }
    let Some(conn) = network.find_connection(&dev.key(), &ic.name) else {
        return false;
    };
    check_link_up(network, conn).is_up
}

#[derive(Debug, Clone)]
pub struct L2PeerEndpoint {
    pub device_key: DeviceKey,
    pub interface: String,
    pub vlan_id: u16,
    pub sub_interface: Option<String>,
    pub link_path: Vec<PacketLinkHop>,
}

/// Traverses through L2 switches (respecting VLAN access ports and trunk ports)
/// starting from `(start_dev, start_if)` in `vlan_id` to find all reachable L3/Host/Switch endpoints.
pub fn find_l2_reachable_endpoints(
    network: &Network,
    start_dev: &DeviceKey,
    start_if: &str,
    vlan_id: u16,
) -> Vec<L2PeerEndpoint> {
    let mut results = Vec::new();
    let mut visited: HashSet<(DeviceKey, String)> = HashSet::new();
    let mut queue: VecDeque<(DeviceKey, String, u16, Vec<PacketLinkHop>)> = VecDeque::new();

    visited.insert((start_dev.clone(), start_if.to_string()));
    queue.push_back((start_dev.clone(), start_if.to_string(), vlan_id, Vec::new()));

    while let Some((cur_dev, cur_if, cur_vlan, path)) = queue.pop_front() {
        let Some(conn) = network.find_connection(&cur_dev, &cur_if) else {
            continue;
        };
        if !check_link_up(network, conn).is_up {
            continue;
        }
        let Some(peer_ref) = conn.peer_of(&cur_dev, &cur_if) else {
            continue;
        };
        let peer_key = peer_ref.device_key();
        if !visited.insert((peer_key.clone(), peer_ref.interface.clone())) {
            continue;
        }
        let Some(peer_dev) = network.find_device(&peer_key) else {
            continue;
        };
        let Some(peer_ic) = peer_dev.find_interface(&peer_ref.interface) else {
            continue;
        };

        let mut next_path = path;
        next_path.push(PacketLinkHop {
            from_device: cur_dev.clone(),
            from_port: cur_if.clone(),
            to_device: peer_key.clone(),
            to_port: peer_ref.interface.clone(),
        });

        // Determine if peer port accepts this VLAN
        if peer_dev.kind.is_switch() {
            let is_trunk = is_port_trunk(peer_ic);
            let port_vlan = peer_ic.vlan_id.unwrap_or(1);
            let allowed = if is_trunk {
                !peer_ic.excluded_vlans.contains(&cur_vlan)
            } else {
                port_vlan == cur_vlan
            };
            if !allowed {
                continue;
            }
            // Switch itself is an endpoint for management/SVI
            results.push(L2PeerEndpoint {
                device_key: peer_key.clone(),
                interface: peer_ref.interface.clone(),
                vlan_id: cur_vlan,
                sub_interface: None,
                link_path: next_path.clone(),
            });

            // Flood out all other UP ports on the switch that carry `cur_vlan`
            for (other_name, other_ic) in &peer_dev.running_interfaces {
                if other_name == &peer_ref.interface || other_ic.shutdown {
                    continue;
                }
                let out_trunk = is_port_trunk(other_ic);
                let out_allowed = if out_trunk {
                    !other_ic.excluded_vlans.contains(&cur_vlan)
                } else {
                    other_ic.vlan_id.unwrap_or(1) == cur_vlan
                };
                if out_allowed && visited.insert((peer_key.clone(), other_name.clone())) {
                    queue.push_back((
                        peer_key.clone(),
                        other_name.clone(),
                        cur_vlan,
                        next_path.clone(),
                    ));
                }
            }
        } else {
            // Router or Host or NetConnect
            // Check Router-on-a-Stick subinterfaces matching cur_vlan
            let mut matched_sub = None;
            for (sname, sub) in &peer_ic.sub_interfaces {
                if !sub.shutdown && sub.vlan_id == Some(cur_vlan) {
                    matched_sub = Some(sname.clone());
                    break;
                }
            }
            results.push(L2PeerEndpoint {
                device_key: peer_key,
                interface: peer_ref.interface.clone(),
                vlan_id: cur_vlan,
                sub_interface: matched_sub,
                link_path: next_path,
            });
        }
    }

    results
}

pub fn is_port_trunk(ic: &InterfaceConfig) -> bool {
    matches!(ic.trunk_mode, TrunkMode::On | TrunkMode::Nonegotiate)
        || (ic.trunk_encapsulation.is_some()
            && matches!(ic.trunk_mode, TrunkMode::Desirable | TrunkMode::Auto)
            && ic.vlan_id.is_none())
}

/// Learns dynamic MAC addresses onto directly connected switches (used during simulation updates & pings).
pub fn refresh_switch_mac_tables(network: &mut Network) {
    let mut updates: Vec<(DeviceKey, MacTableEntry)> = Vec::new();
    for dev in &network.devices {
        if dev.kind.is_switch() {
            continue;
        }
        let dev_key = dev.key();
        for (ifname, ic) in &dev.running_interfaces {
            if ic.shutdown {
                continue;
            }
            if let Some(conn) = network.find_connection(&dev_key, ifname) {
                if !check_link_up(network, conn).is_up {
                    continue;
                }
                if let Some(peer_ref) = conn.peer_of(&dev_key, ifname) {
                    if peer_ref.kind.is_switch() {
                        let vid = network
                            .find_device(&peer_ref.device_key())
                            .and_then(|sw| sw.find_interface(&peer_ref.interface))
                            .and_then(|pic| pic.vlan_id)
                            .unwrap_or(1);
                        updates.push((
                            peer_ref.device_key(),
                            MacTableEntry {
                                mac_address: dev.mac_address.clone(),
                                entry_type: MacEntryType::Dynamic,
                                vlan_id: vid,
                                port: peer_ref.interface.clone(),
                            },
                        ));
                    }
                }
            }
        }
    }
    for (sw_key, entry) in updates {
        if let Some(sw) = network.find_device_mut(&sw_key) {
            sw.running_config
                .mac_table
                .entry(entry.mac_address.clone())
                .or_insert(entry);
        }
    }
}

/// Discovers direct CDP neighbors on all UP interfaces with CDP enabled.
pub fn discover_cdp_neighbors(network: &Network, dev_key: &DeviceKey) -> Vec<CdpNeighbor> {
    let Some(dev) = network.find_device(dev_key) else {
        return Vec::new();
    };
    if !dev.running_config.get_bool("IS_CDP_RUNNING", true) {
        return Vec::new();
    }
    let mut neighbors = Vec::new();
    for (ifname, ic) in &dev.running_interfaces {
        if !ic.cdp_enabled || ic.shutdown {
            continue;
        }
        let Some(conn) = network.find_connection(dev_key, ifname) else {
            continue;
        };
        if !check_link_up(network, conn).is_up {
            continue;
        }
        let Some(peer_ref) = conn.peer_of(dev_key, ifname) else {
            continue;
        };
        let Some(peer) = network.find_device(&peer_ref.device_key()) else {
            continue;
        };
        if peer.kind == DeviceKind::Host || !peer.running_config.get_bool("IS_CDP_RUNNING", true) {
            continue;
        }
        let Some(peer_ic) = peer.find_interface(&peer_ref.interface) else {
            continue;
        };
        if !peer_ic.cdp_enabled {
            continue;
        }
        let capability = match peer.kind {
            DeviceKind::Router2600 => "R",
            DeviceKind::Switch3550 => {
                if peer.running_config.get_bool("IS_IP_ROUTING", false) {
                    "R S I"
                } else {
                    "S I"
                }
            }
            DeviceKind::Switch1900 | DeviceKind::Switch2950 | DeviceKind::Switch4000 => "T S",
            _ => "H",
        };
        let platform = match peer.kind {
            DeviceKind::Router2600 => "cisco 2621",
            DeviceKind::Switch1900 => "cisco 1900",
            DeviceKind::Switch2950 => "cisco WS-C2950-12",
            DeviceKind::Switch3550 => "cisco WS-C3550-12",
            DeviceKind::Switch4000 => "cisco WS-C4000",
            _ => "Host",
        };
        let ip = peer_ic
            .primary_ip
            .ip_address
            .clone()
            .or_else(|| peer.running_config.switch_ip.ip_address.clone())
            .or_else(|| {
                peer.running_config
                    .vlans
                    .get(&1)
                    .and_then(|v| v.ip_config.ip_address.clone())
            });
        neighbors.push(CdpNeighbor {
            device_id: peer.hostname(),
            local_interface: ifname.clone(),
            holdtime: peer.running_config.get_int("CDP_HOLDTIME", 180) as u16,
            capability: capability.into(),
            platform: platform.into(),
            port_id: peer_ref.interface.clone(),
            ip_address: ip,
        });
    }
    neighbors
}
