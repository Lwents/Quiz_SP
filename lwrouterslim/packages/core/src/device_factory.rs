use std::collections::BTreeMap;

use lw_contracts::{
    Device, DeviceConfig, DeviceKind, InterfaceConfig, InterfaceKind, IpConfig, Network, Point,
    TrunkEncapsulation, VlanConfig,
};

use crate::ipv4::generate_cisco_mac;

pub fn next_alpha_id(counter: u32) -> String {
    // RouterSim names devices A..Z, then AA..AZ, etc.
    let mut n = counter;
    let mut chars = Vec::new();
    loop {
        let rem = (n % 26) as u8;
        chars.push((b'A' + rem) as char);
        if n < 26 {
            break;
        }
        n = n / 26 - 1;
    }
    chars.reverse();
    chars.into_iter().collect()
}

pub fn allocate_device(network: &mut Network, kind: DeviceKind, point: Point) -> Device {
    let idx = match kind {
        DeviceKind::Host => {
            let v = network.host_counter;
            network.host_counter += 1;
            v
        }
        DeviceKind::Router2600 => {
            let v = network.router2600_counter;
            network.router2600_counter += 1;
            v
        }
        DeviceKind::Switch1900 => {
            let v = network.switch1900_counter;
            network.switch1900_counter += 1;
            v
        }
        DeviceKind::Switch2950 => {
            let v = network.switch2950_counter;
            network.switch2950_counter += 1;
            v
        }
        DeviceKind::Switch3550 => {
            let v = network.switch3550_counter;
            network.switch3550_counter += 1;
            v
        }
        DeviceKind::Switch4000 => {
            let v = network.switch4000_counter;
            network.switch4000_counter += 1;
            v
        }
        DeviceKind::NetConnect => {
            let v = network.net_connect_counter;
            network.net_connect_counter += 1;
            v
        }
    };

    let id = next_alpha_id(idx);
    let seed = ((kind as u64) + 1) * 9973 + (idx as u64 + 1) * 31337 + network.devices.len() as u64;
    let mac = generate_cisco_mac(seed);
    let (cfg, ifaces) = default_device_state(kind, &id);
    let startup_cfg = if kind.has_startup_config() {
        Some(cfg.clone())
    } else {
        None
    };
    let startup_ifaces = if kind.has_startup_config() {
        Some(ifaces.clone())
    } else {
        None
    };

    Device {
        id,
        kind,
        point,
        dimension: None,
        mac_address: mac,
        changed: true,
        ping_errors: Vec::new(),
        running_config: cfg,
        running_interfaces: ifaces,
        startup_config: startup_cfg,
        startup_interfaces: startup_ifaces,
        arp_cache: BTreeMap::new(),
    }
}

pub fn default_device_state(
    kind: DeviceKind,
    id: &str,
) -> (DeviceConfig, BTreeMap<String, InterfaceConfig>) {
    let mut cfg = DeviceConfig::default();
    let mut ifaces = BTreeMap::new();

    match kind {
        DeviceKind::Host => {
            cfg.set_string("HOSTNAME", format!("Host{}", id));
            cfg.set_bool("IS_DHCP_SEARCH_RUNNING", false);
            cfg.set_bool("OBTAIN_IP_ADDRESS_AUTO", false);
            ifaces.insert(
                "E0/0".into(),
                InterfaceConfig::new("E0/0", InterfaceKind::Ethernet, false),
            );
        }
        DeviceKind::Router2600 => {
            cfg.set_string("HOSTNAME", "Router");
            cfg.set_int("CDP_HOLDTIME", 180);
            cfg.set_int("CDP_TIMER", 60);
            cfg.set_int("CDP_PACKETS_OUTPUT_COUNTER", 0);
            cfg.set_int("CDP_PACKETS_INPUT_COUNTER", 0);
            cfg.set_int("CONFIG_REGISTER", 0x2102);
            cfg.set_bool("IP_DOMAIN_LOOKUP", true);
            cfg.set_bool("IS_AUTO_SUMMARY", true);
            cfg.set_bool("IS_CDP_RUNNING", true);
            cfg.set_bool("IS_CLASSLESS", true);
            cfg.set_bool("IS_CONFIG_ERASED", false);
            cfg.set_bool("IS_IP_SUBNETZERO", true);
            cfg.set_bool("LINE_AUX_LOGIN", false);
            cfg.set_bool("LINE_CON_LOGIN", false);
            cfg.set_bool("LINE_VTY_LOGIN", true);
            cfg.set_bool("PWD_ENCRYPTION", false);
            for name in ["F0/0", "F0/1"] {
                ifaces.insert(
                    name.into(),
                    InterfaceConfig::new(name, InterfaceKind::FastEthernet, true),
                );
            }
            for name in ["S0/0", "S0/1"] {
                ifaces.insert(
                    name.into(),
                    InterfaceConfig::new(name, InterfaceKind::Serial, true),
                );
            }
        }
        DeviceKind::Switch1900 => {
            cfg.set_string("HOSTNAME", "Switch");
            cfg.set_int("CDP_HOLDTIME", 180);
            cfg.set_int("CDP_TIMER", 60);
            cfg.set_bool("IS_CDP_RUNNING", true);
            cfg.set_bool("VTP_CLIENT", false);
            cfg.set_int("VTP_REV_NUM", 0);
            insert_default_vlans(&mut cfg);
            for i in 1..=12 {
                let n = format!("E0/{}", i);
                let mut ic = InterfaceConfig::new(&n, InterfaceKind::Ethernet, false);
                ic.vlan_id = Some(1);
                ifaces.insert(n, ic);
            }
            for n in ["F0/26", "F0/27"] {
                let mut ic = InterfaceConfig::new(n, InterfaceKind::FastEthernet, false);
                ic.trunk_encapsulation = Some(TrunkEncapsulation::Isl);
                ifaces.insert(n.into(), ic);
            }
        }
        DeviceKind::Switch2950 => {
            cfg.set_string("HOSTNAME", "Switch");
            cfg.set_int("CDP_HOLDTIME", 180);
            cfg.set_int("CDP_TIMER", 60);
            cfg.set_bool("IS_CDP_RUNNING", true);
            cfg.set_bool("IS_INTERFACE_VLAN1_SHUTDOWN", true);
            cfg.set_bool("IP_DOMAIN_LOOKUP", true);
            cfg.set_bool("VTP_CLIENT", false);
            cfg.set_int("VTP_REV_NUM", 0);
            insert_default_vlans(&mut cfg);
            for i in 1..=12 {
                let n = format!("F0/{}", i);
                let mut ic = InterfaceConfig::new(&n, InterfaceKind::FastEthernet, false);
                ic.vlan_id = Some(1);
                ifaces.insert(n, ic);
            }
        }
        DeviceKind::Switch3550 => {
            cfg.set_string("HOSTNAME", "Switch");
            cfg.set_int("CDP_HOLDTIME", 180);
            cfg.set_int("CDP_TIMER", 60);
            cfg.set_bool("IS_CDP_RUNNING", true);
            cfg.set_bool("IS_INTERFACE_VLAN1_SHUTDOWN", true);
            cfg.set_bool("IS_IP_ROUTING", false);
            cfg.set_bool("IP_DOMAIN_LOOKUP", true);
            cfg.set_bool("VTP_CLIENT", false);
            cfg.set_int("VTP_REV_NUM", 0);
            insert_default_vlans(&mut cfg);
            for i in 1..=10 {
                let n = format!("F0/{}", i);
                let mut ic = InterfaceConfig::new(&n, InterfaceKind::FastEthernet, false);
                ic.vlan_id = Some(1);
                ifaces.insert(n, ic);
            }
        }
        DeviceKind::Switch4000 => {
            cfg.set_string("HOSTNAME", "Switch");
            cfg.set_bool("IS_CDP_RUNNING", true);
            insert_default_vlans(&mut cfg);
            for i in 1..=16 {
                let n = format!("F0/{}", i);
                let mut ic = InterfaceConfig::new(&n, InterfaceKind::FastEthernet, false);
                ic.vlan_id = Some(1);
                ifaces.insert(n, ic);
            }
        }
        DeviceKind::NetConnect => {
            cfg.set_string("HOSTNAME", format!("NetConnect{}", id));
            ifaces.insert(
                "F0/0".into(),
                InterfaceConfig::new("F0/0", InterfaceKind::FastEthernet, false),
            );
            ifaces.insert(
                "S0/0".into(),
                InterfaceConfig::new("S0/0", InterfaceKind::Serial, false),
            );
        }
    }

    (cfg, ifaces)
}

fn insert_default_vlans(cfg: &mut DeviceConfig) {
    for (id, name) in [
        (1, "default"),
        (1002, "fddi-default"),
        (1003, "token-ring-default"),
        (1004, "fddinet-default"),
        (1005, "trnet-default"),
    ] {
        cfg.vlans.insert(
            id,
            VlanConfig {
                id,
                name: name.into(),
                ip_config: IpConfig::default(),
            },
        );
    }
}
