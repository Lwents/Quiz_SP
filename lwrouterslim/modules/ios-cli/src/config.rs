use lw_contracts::{
    AccessList, AccessListEntry, BgpConfig, CommandOutput, ConsoleMode, ConsoleSessionState,
    DhcpPool, EigrpConfig, Encapsulation, FrameInterfaceType, FrameRelayRoute, IgrpConfig,
    InterfaceConfig, InterfaceKind, IpConfig, IsisConfig, LmiType, MacEntryType, MacTableEntry,
    NatDynamicRule, NatPool, NatStaticRule, Network, OspfConfig, OspfNetwork,
    PassiveProtocolEntry, RipConfig, RouteEntry, RouteSource, SimulationOps, SubInterfaceConfig,
    TrunkEncapsulation, TrunkMode, VlanConfig,
};
use lw_core::{format_cidr, is_valid_ipv4, is_valid_subnet_mask};

use crate::{invalid_input, prefix_match};

pub fn handle_config_modes(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    line: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return CommandOutput::default();
    }

    if prefix_match(parts[0], "exit") {
        session.mode = match session.mode {
            ConsoleMode::GlobalConfig | ConsoleMode::VlanDatabase => ConsoleMode::PrivilegedExec,
            _ => ConsoleMode::GlobalConfig,
        };
        return CommandOutput::default();
    }

    // Allow `do <show ...>` convenience in any config mode!
    if parts[0].eq_ignore_ascii_case("do") && parts.len() >= 2 {
        return crate::exec::handle_privileged_exec(network, session, &parts[1..].join(" "), sim);
    }

    // Cisco IOS allows jumping directly between config sub-modes (interface / line / router)
    // without typing `exit` first.
    if !matches!(session.mode, ConsoleMode::VlanDatabase) {
        if prefix_match(parts[0], "interface") && parts.len() >= 2 {
            let mut out = enter_interface_mode(network, session, &parts[1..]);
            if out.network_mutated {
                out.packets.extend(sim.recompute_all(network));
            }
            return out;
        }
        if prefix_match(parts[0], "router") && parts.len() >= 2 {
            let mut out = handle_router_enter(network, session, false, &parts[1..], line);
            if out.network_mutated {
                out.packets.extend(sim.recompute_all(network));
            }
            return out;
        }
        if prefix_match(parts[0], "line") && parts.len() >= 2 {
            let lt = parts[1].to_ascii_lowercase();
            let norm = if lt.starts_with("con") {
                "con"
            } else if lt.starts_with("aux") {
                "aux"
            } else {
                "vty"
            };
            session.mode = ConsoleMode::LineConfig(norm.into());
            return CommandOutput::default();
        }
    }

    let mut out = match session.mode.clone() {
        ConsoleMode::GlobalConfig => handle_global_config(network, session, &parts, line),
        ConsoleMode::InterfaceConfig(ifname) => {
            handle_interface_config(network, session, &ifname, &parts, line)
        }
        ConsoleMode::SubInterfaceConfig(subname) => {
            handle_subinterface_config(network, session, &subname, &parts, line)
        }
        ConsoleMode::LineConfig(line_type) => {
            handle_line_config(network, session, &line_type, &parts, line)
        }
        ConsoleMode::RouterRip => handle_router_rip(network, session, &parts, line),
        ConsoleMode::RouterIgrp(as_n) => handle_router_igrp(network, session, as_n, &parts, line),
        ConsoleMode::RouterEigrp(as_n) => handle_router_eigrp(network, session, as_n, &parts, line),
        ConsoleMode::RouterOspf(pid) => handle_router_ospf(network, session, pid, &parts, line),
        ConsoleMode::RouterIsis => handle_router_isis(network, session, &parts, line),
        ConsoleMode::RouterBgp(as_n) => handle_router_bgp(network, session, as_n, &parts, line),
        ConsoleMode::StandardNacl(acl_id) => {
            handle_nacl(network, session, &acl_id, false, &parts, line)
        }
        ConsoleMode::ExtendedNacl(acl_id) => {
            handle_nacl(network, session, &acl_id, true, &parts, line)
        }
        ConsoleMode::DhcpPool(pool_name) => {
            handle_dhcp_pool(network, session, &pool_name, &parts, line)
        }
        ConsoleMode::VlanDatabase => handle_vlan_database(network, session, &parts, line),
        ConsoleMode::ConfigVlan(vid) => handle_config_vlan(network, session, vid, &parts, line),
        ConsoleMode::InterfaceVlan(vid) => handle_interface_vlan(network, session, vid, &parts, line),
        _ => invalid_input(line),
    };

    if out.network_mutated {
        out.packets.extend(sim.recompute_all(network));
    }
    out
}

fn handle_global_config(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    if args.is_empty() {
        return invalid_input(line);
    }
    let cmd = args[0];

    // Jump to interface / line / router modes
    if !negated && prefix_match(cmd, "interface") && args.len() >= 2 {
        return enter_interface_mode(network, session, &args[1..]);
    }
    if !negated && prefix_match(cmd, "line") && args.len() >= 2 {
        let lt = args[1].to_ascii_lowercase();
        let norm = if lt.starts_with("con") {
            "con"
        } else if lt.starts_with("aux") {
            "aux"
        } else {
            "vty"
        };
        session.mode = ConsoleMode::LineConfig(norm.into());
        return CommandOutput::default();
    }
    if prefix_match(cmd, "router") && args.len() >= 2 {
        return handle_router_enter(network, session, negated, &args[1..], line);
    }

    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };

    if prefix_match(cmd, "hostname") {
        if negated {
            let def = dev.kind.default_hostname(&dev.id);
            dev.running_config.set_string("HOSTNAME", def);
        } else if let Some(name) = args.get(1) {
            dev.running_config.set_string("HOSTNAME", *name);
        } else {
            return invalid_input(line);
        }
        return mutated();
    }

    if prefix_match(cmd, "enable") && args.len() >= 2 {
        if prefix_match(args[1], "secret") {
            if negated {
                dev.running_config.parms.remove("ENABLE_SECRET");
            } else if let Some(pw) = args.get(2) {
                dev.running_config.set_password("ENABLE_SECRET", *pw);
            }
            return mutated();
        }
        if prefix_match(args[1], "password") {
            if negated {
                dev.running_config.parms.remove("ENABLE_PASSWORD");
            } else if let Some(pw) = args.get(2) {
                dev.running_config.set_password("ENABLE_PASSWORD", *pw);
            }
            return mutated();
        }
    }

    if prefix_match(cmd, "banner") && args.len() >= 2 {
        if negated {
            dev.running_config.parms.remove("BANNER_MOTD");
        } else {
            let rest = args[2..].join(" ");
            let cleaned = rest.trim_matches(|c: char| c == '#' || c == '%' || c == '"' || c == '$');
            dev.running_config.set_string("BANNER_MOTD", cleaned);
        }
        return mutated();
    }

    if prefix_match(cmd, "service") && args.get(1).map(|a| prefix_match(a, "password-encryption")).unwrap_or(false) {
        dev.running_config.set_bool("PWD_ENCRYPTION", !negated);
        return mutated();
    }

    if prefix_match(cmd, "cdp") && args.len() >= 2 {
        if prefix_match(args[1], "run") {
            dev.running_config.set_bool("IS_CDP_RUNNING", !negated);
            return mutated();
        }
        if prefix_match(args[1], "timer") {
            let v = if negated { 60 } else { args.get(2).and_then(|s| s.parse().ok()).unwrap_or(60) };
            dev.running_config.set_int("CDP_TIMER", v);
            return mutated();
        }
        if prefix_match(args[1], "holdtime") {
            let v = if negated { 180 } else { args.get(2).and_then(|s| s.parse().ok()).unwrap_or(180) };
            dev.running_config.set_int("CDP_HOLDTIME", v);
            return mutated();
        }
    }

    if prefix_match(cmd, "config-register") && args.len() >= 2 {
        let hex_s = args[1].trim_start_matches("0x").trim_start_matches("0X");
        if let Ok(v) = i64::from_str_radix(hex_s, 16) {
            dev.running_config.set_int("CONFIG_REGISTER", v);
            return mutated();
        }
    }

    if prefix_match(cmd, "frame-relay") && args.get(1).map(|a| prefix_match(a, "switching")).unwrap_or(false) {
        dev.running_config.frame_relay_switching = !negated;
        return mutated();
    }

    if prefix_match(cmd, "username") && args.len() >= 2 {
        if negated {
            dev.running_config.usernames.remove(args[1]);
        } else if args.len() >= 4 {
            dev.running_config
                .usernames
                .insert(args[1].to_string(), args[3].to_string());
        }
        return mutated();
    }

    if prefix_match(cmd, "access-list") && args.len() >= 2 {
        let id = args[1].to_string();
        if negated {
            dev.running_config.access_lists.remove(&id);
            return mutated();
        }
        return parse_inline_acl(dev, &id, &args[2..], line);
    }

    if prefix_match(cmd, "vlan") && args.len() >= 2 {
        if let Ok(vid) = args[1].parse::<u16>() {
            if negated {
                dev.running_config.vlans.remove(&vid);
            } else {
                dev.running_config.vlans.entry(vid).or_insert(VlanConfig {
                    id: vid,
                    name: format!("VLAN{:04}", vid),
                    ip_config: IpConfig::default(),
                });
                session.mode = ConsoleMode::ConfigVlan(vid);
            }
            return mutated();
        }
    }

    if prefix_match(cmd, "vtp") && args.len() >= 2 {
        if prefix_match(args[1], "domain") && args.len() >= 3 {
            dev.running_config.set_string("VTP_DOMAIN", args[2]);
            return mutated();
        }
        if prefix_match(args[1], "mode") && args.len() >= 3 {
            dev.running_config
                .set_bool("VTP_CLIENT", prefix_match(args[2], "client"));
            return mutated();
        }
        if prefix_match(args[1], "client") {
            dev.running_config.set_bool("VTP_CLIENT", !negated);
            return mutated();
        }
        if prefix_match(args[1], "server") {
            dev.running_config.set_bool("VTP_CLIENT", false);
            return mutated();
        }
        if prefix_match(args[1], "password") && args.len() >= 3 {
            dev.running_config.set_password("VTP_PASSWORD", args[2]);
            return mutated();
        }
    }

    if prefix_match(cmd, "mac-address-table") && args.len() >= 5 {
        // mac-address-table static <mac> vlan <id> interface <port>
        let mac = args[2].to_string();
        let vid = args.get(4).and_then(|s| s.parse().ok()).unwrap_or(1);
        let port = args.last().copied().unwrap_or("F0/1").to_string();
        if negated {
            dev.running_config.mac_table.remove(&mac);
        } else {
            dev.running_config.mac_table.insert(
                mac.clone(),
                MacTableEntry {
                    mac_address: mac,
                    entry_type: MacEntryType::Static,
                    vlan_id: vid,
                    port,
                },
            );
        }
        return mutated();
    }

    if prefix_match(cmd, "ip") && args.len() >= 2 {
        return handle_global_ip(network, session, negated, &args[1..], line);
    }

    invalid_input(line)
}

fn handle_global_ip(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    negated: bool,
    args: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let sub = args[0];

    if prefix_match(sub, "route") && args.len() >= 4 {
        let dest = args[1];
        let mask = args[2];
        let nh_or_if = args[3];
        if !is_valid_ipv4(dest) || !is_valid_subnet_mask(mask) {
            return invalid_input(line);
        }
        if negated {
            dev.running_config
                .routing_table
                .retain(|r| !(r.destination_network == dest && r.destination_subnet == mask));
            return mutated();
        }
        let is_ip = is_valid_ipv4(nh_or_if);
        let ad = args.get(4).and_then(|s| s.parse().ok()).unwrap_or(1);
        let entry = RouteEntry {
            key: format_cidr(dest, mask),
            destination_network: dest.into(),
            destination_subnet: mask.into(),
            next_hop: if is_ip { Some(nh_or_if.into()) } else { None },
            out_interface: if is_ip {
                None
            } else {
                Some(lw_contracts::normalize_iface_key(nh_or_if))
            },
            admin_distance: ad,
            metric: 0,
            source: RouteSource::Static,
            is_default_candidate: dest == "0.0.0.0" && mask == "0.0.0.0",
        };
        dev.running_config.routing_table.push(entry);
        return mutated();
    }

    if prefix_match(sub, "classless") {
        dev.running_config.set_bool("IS_CLASSLESS", !negated);
        return mutated();
    }
    if prefix_match(sub, "subnet-zero") {
        dev.running_config.set_bool("IS_IP_SUBNETZERO", !negated);
        return mutated();
    }
    if prefix_match(sub, "domain-lookup") {
        dev.running_config.set_bool("IP_DOMAIN_LOOKUP", !negated);
        return mutated();
    }
    if prefix_match(sub, "http") {
        dev.running_config.set_bool("IS_HTTP_SERVER", !negated);
        return mutated();
    }
    if prefix_match(sub, "routing") {
        dev.running_config.set_bool("IS_IP_ROUTING", !negated);
        return mutated();
    }
    if prefix_match(sub, "default-gateway") && args.len() >= 2 {
        if negated {
            dev.running_config.switch_ip.default_gateway = None;
        } else if is_valid_ipv4(args[1]) {
            dev.running_config.switch_ip.default_gateway = Some(args[1].to_string());
        }
        return mutated();
    }
    if prefix_match(sub, "address") && args.len() >= 3 && dev.kind.is_switch() {
        // Switch 1900 global `ip address <ip> <mask>`
        if negated {
            dev.running_config.switch_ip.ip_address = None;
            dev.running_config.switch_ip.subnet_mask = None;
        } else if is_valid_ipv4(args[1]) && is_valid_subnet_mask(args[2]) {
            dev.running_config.switch_ip.ip_address = Some(args[1].to_string());
            dev.running_config.switch_ip.subnet_mask = Some(args[2].to_string());
        }
        return mutated();
    }
    if prefix_match(sub, "default-network") && args.len() >= 2 {
        if negated {
            dev.running_config.default_networks.retain(|x| x != args[1]);
        } else {
            dev.running_config.default_networks.push(args[1].to_string());
        }
        return mutated();
    }
    if prefix_match(sub, "host") && args.len() >= 2 {
        if negated {
            dev.running_config.ip_host_map.remove(args[1]);
        } else if args.len() >= 3 {
            let ips: Vec<String> = args[2..]
                .iter()
                .filter(|s| is_valid_ipv4(s))
                .map(|s| s.to_string())
                .collect();
            if !ips.is_empty() {
                dev.running_config.ip_host_map.insert(args[1].to_string(), ips);
            }
        }
        return mutated();
    }
    if prefix_match(sub, "access-list") && args.len() >= 3 {
        let is_ext = prefix_match(args[1], "extended");
        let name = args[2].to_string();
        if negated {
            dev.running_config.access_lists.remove(&name);
        } else {
            dev.running_config
                .access_lists
                .entry(name.clone())
                .or_insert(AccessList {
                    id: name.clone(),
                    acl_type: if is_ext { 2 } else { 1 },
                    entries: Vec::new(),
                });
            session.mode = if is_ext {
                ConsoleMode::ExtendedNacl(name)
            } else {
                ConsoleMode::StandardNacl(name)
            };
        }
        return mutated();
    }
    if prefix_match(sub, "nat") && args.len() >= 2 {
        return handle_global_nat(dev, negated, &args[1..], line);
    }
    if prefix_match(sub, "dhcp") && args.len() >= 3 {
        if prefix_match(args[1], "pool") {
            let pname = args[2].to_string();
            if negated {
                dev.running_config.dhcp_pools.remove(&pname);
            } else {
                dev.running_config
                    .dhcp_pools
                    .entry(pname.clone())
                    .or_insert(DhcpPool {
                        name: pname.clone(),
                        ..Default::default()
                    });
                session.mode = ConsoleMode::DhcpPool(pname);
            }
            return mutated();
        }
        if prefix_match(args[1], "excluded-address") {
            let lo = args[2].to_string();
            let hi = args.get(3).copied().unwrap_or(args[2]).to_string();
            if negated {
                dev.running_config.dhcp_excluded.remove(&lo);
            } else {
                dev.running_config.dhcp_excluded.insert(lo, hi);
            }
            return mutated();
        }
    }

    invalid_input(line)
}

fn handle_global_nat(
    dev: &mut lw_contracts::Device,
    negated: bool,
    args: &[&str],
    line: &str,
) -> CommandOutput {
    if prefix_match(args[0], "pool") && args.len() >= 2 {
        let name = args[1].to_string();
        if negated {
            dev.running_config.nat.pools.remove(&name);
            return mutated();
        }
        if args.len() >= 6 {
            dev.running_config.nat.pools.insert(
                name.clone(),
                NatPool {
                    name,
                    start_ip: args[2].into(),
                    end_ip: args[3].into(),
                    netmask: args[5].into(),
                },
            );
            return mutated();
        }
    }
    if prefix_match(args[0], "inside") && args.len() >= 5 && prefix_match(args[1], "source") {
        if prefix_match(args[2], "static") && args.len() >= 5 {
            if negated {
                dev.running_config
                    .nat
                    .static_rules
                    .retain(|r| !(r.inside_local == args[3] && r.inside_global == args[4]));
            } else {
                dev.running_config.nat.static_rules.push(NatStaticRule {
                    inside_local: args[3].into(),
                    inside_global: args[4].into(),
                });
            }
            return mutated();
        }
        if prefix_match(args[2], "list") && args.len() >= 6 {
            let acl_id = args[3].to_string();
            let overload = args.iter().any(|a| prefix_match(a, "overload"));
            if negated {
                dev.running_config
                    .nat
                    .dynamic_rules
                    .retain(|r| r.acl_id != acl_id);
            } else if prefix_match(args[4], "pool") {
                dev.running_config.nat.dynamic_rules.push(NatDynamicRule {
                    acl_id,
                    pool_name: Some(args[5].into()),
                    interface_name: None,
                    overload,
                });
            } else if prefix_match(args[4], "interface") {
                let ifn = lw_contracts::normalize_iface_key(&args[5..].iter().take_while(|a| !prefix_match(a, "overload")).copied().collect::<Vec<_>>().join(""));
                dev.running_config.nat.dynamic_rules.push(NatDynamicRule {
                    acl_id,
                    pool_name: None,
                    interface_name: Some(ifn),
                    overload,
                });
            }
            return mutated();
        }
    }
    invalid_input(line)
}

fn enter_interface_mode(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    args: &[&str],
) -> CommandOutput {
    let raw = args.join("");
    let upper = raw.to_ascii_uppercase();
    if let Some(rest) = upper.strip_prefix("VLAN") {
        if let Ok(vid) = rest.parse::<u16>() {
            if let Some(dev) = network.find_device_mut(&session.device_key) {
                dev.running_config.vlans.entry(vid).or_insert(VlanConfig {
                    id: vid,
                    name: if vid == 1 { "default".into() } else { format!("VLAN{:04}", vid) },
                    ip_config: IpConfig::default(),
                });
            }
            session.mode = ConsoleMode::InterfaceVlan(vid);
            return CommandOutput::default();
        }
    }

    // Handle sub-interface like `fa0/0.10` or `s0/0.100 point-to-point`
    let cleaned = args
        .iter()
        .take_while(|a| !a.eq_ignore_ascii_case("point-to-point") && !a.eq_ignore_ascii_case("multipoint"))
        .copied()
        .collect::<Vec<_>>()
        .join("");
    let norm = lw_contracts::normalize_iface_key(&cleaned);

    if let Some((parent, _sub)) = norm.split_once('.') {
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            if let Some(pic) = dev.find_interface_mut(parent) {
                pic.sub_interfaces
                    .entry(norm.clone())
                    .or_insert(SubInterfaceConfig {
                        name: norm.clone(),
                        shutdown: false,
                        isis_enabled: false,
                        description: None,
                        primary_ip: IpConfig::default(),
                        vlan_id: None,
                        dlci: None,
                        trunk_encapsulation: None,
                        ip_in_acl: None,
                        ip_out_acl: None,
                    });
                session.mode = ConsoleMode::SubInterfaceConfig(norm);
                return mutated();
            }
        }
        return invalid_input(&format!("interface {}", args.join(" ")));
    }

    // Handle Loopback creation dynamically
    if let Some(dev) = network.find_device_mut(&session.device_key) {
        if norm.starts_with('L') && dev.find_interface(&norm).is_none() {
            dev.running_interfaces.insert(
                norm.clone(),
                InterfaceConfig::new(&norm, InterfaceKind::Loopback, false),
            );
            session.mode = ConsoleMode::InterfaceConfig(norm);
            return mutated();
        }
        if let Some(actual_name) = dev.find_interface(&norm).map(|i| i.name.clone()) {
            session.mode = ConsoleMode::InterfaceConfig(actual_name);
            return CommandOutput::default();
        }
    }
    invalid_input(&format!("interface {}", args.join(" ")))
}

fn handle_interface_config(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    ifname: &str,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    if prefix_match(parts[0], "interface") && parts.len() >= 2 {
        return enter_interface_mode(network, session, &parts[1..]);
    }
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    if args.is_empty() {
        return invalid_input(line);
    }
    let cmd = args[0];

    if prefix_match(cmd, "shutdown") {
        let dev_key = session.device_key.clone();
        let connected = network.is_port_connected(&dev_key, ifname);
        let peer_up = network
            .find_connection(&dev_key, ifname)
            .and_then(|c| c.peer_of(&dev_key, ifname))
            .and_then(|p| {
                network
                    .find_device(&p.device_key())
                    .and_then(|d| d.find_interface(&p.interface))
                    .map(|pic| !pic.shutdown)
            })
            .unwrap_or(false);
        let Some(dev) = network.find_device_mut(&dev_key) else {
            return CommandOutput::default();
        };
        let Some(ic) = dev.find_interface_mut(ifname) else {
            return invalid_input(line);
        };
        ic.shutdown = !negated;
        let full = crate::show::full_iface_name(ifname);
        let text = if ic.shutdown {
            format!(
                "%LINK-5-CHANGED: Interface {}, changed state to administratively down\n%LINEPROTO-5-UPDOWN: Line protocol on Interface {}, changed state to down\n",
                full, full
            )
        } else if connected && peer_up {
            format!(
                "%LINK-3-UPDOWN: Interface {}, changed state to up\n%LINEPROTO-5-UPDOWN: Line protocol on Interface {}, changed state to up\n",
                full, full
            )
        } else {
            format!(
                "%LINK-3-UPDOWN: Interface {}, changed state to up\n%LINEPROTO-5-UPDOWN: Line protocol on Interface {}, changed state to down\n",
                full, full
            )
        };
        return CommandOutput {
            text,
            network_mutated: true,
            ..Default::default()
        };
    }

    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let Some(ic) = dev.find_interface_mut(ifname) else {
        return invalid_input(line);
    };
    if prefix_match(cmd, "description") {
        ic.description = if negated { None } else { Some(args[1..].join(" ")) };
        return mutated();
    }
    if prefix_match(cmd, "clock") && args.len() >= 2 && prefix_match(args[1], "rate") {
        if negated {
            ic.clock_rate = None;
        } else if let Some(rate) = args.get(2).and_then(|s| s.parse().ok()) {
            ic.clock_rate = Some(rate);
            ic.has_clock = true;
        }
        return mutated();
    }
    if prefix_match(cmd, "bandwidth") {
        ic.bandwidth = if negated { None } else { args.get(1).and_then(|s| s.parse().ok()) };
        return mutated();
    }
    if prefix_match(cmd, "encapsulation") && args.len() >= 2 {
        if negated {
            ic.encapsulation = Encapsulation::Hdlc;
        } else {
            let enc = args[1..].join(" ");
            ic.encapsulation = Encapsulation::from_str_lossy(&enc);
        }
        return mutated();
    }
    if prefix_match(cmd, "ppp") && args.iter().any(|a| prefix_match(a, "chap")) {
        ic.using_chap_auth = !negated;
        return mutated();
    }
    if prefix_match(cmd, "cdp") && args.get(1).map(|a| prefix_match(a, "enable")).unwrap_or(false) {
        ic.cdp_enabled = !negated;
        return mutated();
    }
    if prefix_match(cmd, "keepalive") {
        ic.keepalive = if negated {
            -1
        } else {
            args.get(1).and_then(|s| s.parse().ok()).unwrap_or(10)
        };
        return mutated();
    }
    if prefix_match(cmd, "duplex") && args.len() >= 2 {
        ic.duplex_mode = match args[1].to_ascii_lowercase().as_str() {
            "full" => 2,
            "half" => 3,
            _ => 1,
        };
        return mutated();
    }
    if prefix_match(cmd, "speed") && args.len() >= 2 {
        ic.speed = args[1].to_string();
        return mutated();
    }
    if prefix_match(cmd, "trunk") && args.len() >= 2 {
        ic.trunk_mode = TrunkMode::from_str_lossy(args[1]);
        return mutated();
    }
    if prefix_match(cmd, "vlan-membership") && args.len() >= 3 {
        if let Ok(vid) = args[2].parse::<u16>() {
            ic.vlan_id = Some(vid);
            return mutated();
        }
    }
    if prefix_match(cmd, "spanning-tree") && args.get(1).map(|a| prefix_match(a, "portfast")).unwrap_or(false) {
        ic.port_fast = !negated;
        return mutated();
    }
    if prefix_match(cmd, "switchport") && args.len() >= 2 {
        if prefix_match(args[1], "mode") && args.len() >= 3 {
            if prefix_match(args[2], "trunk") {
                ic.trunk_mode = TrunkMode::On;
            } else if prefix_match(args[2], "access") {
                ic.trunk_mode = TrunkMode::Off;
            }
            return mutated();
        }
        if prefix_match(args[1], "access") && args.len() >= 4 && prefix_match(args[2], "vlan") {
            if let Ok(vid) = args[3].parse::<u16>() {
                ic.vlan_id = Some(vid);
                return mutated();
            }
        }
        if prefix_match(args[1], "trunk") && args.len() >= 4 {
            if prefix_match(args[2], "encapsulation") {
                ic.trunk_encapsulation = Some(TrunkEncapsulation::from_str_lossy(args[3]));
                return mutated();
            }
        }
        if prefix_match(args[1], "port-security") {
            ic.security_enabled = !negated;
            if args.get(2).map(|a| prefix_match(a, "maximum")).unwrap_or(false) {
                if let Some(m) = args.get(3).and_then(|s| s.parse().ok()) {
                    ic.max_secure_addresses = m;
                }
            }
            if args.iter().any(|a| prefix_match(a, "sticky")) {
                ic.mac_address_sticky = !negated;
            }
            return mutated();
        }
    }
    if prefix_match(cmd, "frame-relay") && args.len() >= 2 {
        if prefix_match(args[1], "lmi-type") && args.len() >= 3 {
            ic.lmi_type = LmiType::from_str_lossy(args[2]);
            return mutated();
        }
        if prefix_match(args[1], "intf-type") && args.len() >= 3 {
            ic.frame_interface_type = FrameInterfaceType::from_str_lossy(args[2]);
            return mutated();
        }
        if prefix_match(args[1], "interface-dlci") && args.len() >= 3 {
            if let Ok(d) = args[2].parse::<u16>() {
                if negated {
                    ic.dlcis.retain(|x| *x != d);
                } else if !ic.dlcis.contains(&d) {
                    ic.dlcis.push(d);
                }
                return mutated();
            }
        }
        if prefix_match(args[1], "map") && args.len() >= 5 {
            if let Ok(d) = args[4].parse::<u16>() {
                ic.frame_relay_map.entry(args[3].into()).or_default().push(d);
                return mutated();
            }
        }
        if prefix_match(args[1], "route") && args.len() >= 6 {
            if let (Ok(in_d), Ok(out_d)) = (args[2].parse::<u16>(), args[5].parse::<u16>()) {
                ic.frame_relay_routes.push(FrameRelayRoute {
                    incoming_dlci: in_d,
                    outgoing_dlci: out_d,
                    outgoing_port: lw_contracts::normalize_iface_key(args[4]),
                });
                return mutated();
            }
        }
    }
    if prefix_match(cmd, "ip") && args.len() >= 2 {
        if prefix_match(args[1], "address") {
            if negated {
                ic.primary_ip.ip_address = None;
                ic.primary_ip.subnet_mask = None;
                return mutated();
            }
            if args.len() >= 4 && is_valid_ipv4(args[2]) && is_valid_subnet_mask(args[3]) {
                let secondary = args.get(4).map(|a| prefix_match(a, "secondary")).unwrap_or(false);
                if secondary {
                    ic.secondary_ip.ip_address = Some(args[2].into());
                    ic.secondary_ip.subnet_mask = Some(args[3].into());
                } else {
                    ic.primary_ip.ip_address = Some(args[2].into());
                    ic.primary_ip.subnet_mask = Some(args[3].into());
                }
                return mutated();
            }
            return invalid_input(line);
        }
        if prefix_match(args[1], "access-group") && args.len() >= 4 {
            let acl_id = args[2].to_string();
            let is_in = prefix_match(args[3], "in");
            if is_in {
                ic.ip_in_acl = if negated { None } else { Some(acl_id) };
            } else {
                ic.ip_out_acl = if negated { None } else { Some(acl_id) };
            }
            return mutated();
        }
        if prefix_match(args[1], "nat") && args.len() >= 3 {
            if negated {
                ic.nat_inside = None;
            } else if prefix_match(args[2], "inside") {
                ic.nat_inside = Some(true);
            } else if prefix_match(args[2], "outside") {
                ic.nat_inside = Some(false);
            }
            return mutated();
        }
        if prefix_match(args[1], "ospf") && args.len() >= 4 {
            if prefix_match(args[2], "cost") {
                ic.ospf_cost = args[3].parse().ok();
                return mutated();
            }
            if prefix_match(args[2], "priority") {
                ic.ospf_priority = args[3].parse().ok();
                return mutated();
            }
            if prefix_match(args[2], "hello-interval") {
                ic.ospf_hello_interval = args[3].parse().ok();
                return mutated();
            }
            if prefix_match(args[2], "dead-interval") {
                ic.ospf_dead_interval = args[3].parse().ok();
                return mutated();
            }
        }
        if prefix_match(args[1], "helper-address") && args.len() >= 3 {
            if negated {
                ic.ip_helper_addresses.remove(args[2]);
            } else {
                ic.ip_helper_addresses.insert(args[2].into(), args[2].into());
            }
            return mutated();
        }
        if prefix_match(args[1], "router") && args.get(2).map(|a| prefix_match(a, "isis")).unwrap_or(false) {
            ic.isis_enabled = !negated;
            return mutated();
        }
    }

    invalid_input(line)
}

fn handle_subinterface_config(
    network: &mut Network,
    session: &ConsoleSessionState,
    subname: &str,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    if args.is_empty() {
        return invalid_input(line);
    }
    let Some((parent, _)) = subname.split_once('.') else {
        return invalid_input(line);
    };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let Some(sub) = dev
        .find_interface_mut(parent)
        .and_then(|ic| ic.sub_interfaces.get_mut(subname))
    else {
        return invalid_input(line);
    };

    if prefix_match(args[0], "encapsulation") && args.len() >= 3 {
        let enc = if prefix_match(args[1], "isl") {
            TrunkEncapsulation::Isl
        } else {
            TrunkEncapsulation::Dot1q
        };
        if let Ok(vid) = args[2].parse::<u16>() {
            sub.trunk_encapsulation = Some(enc);
            sub.vlan_id = Some(vid);
            return mutated();
        }
    }
    if prefix_match(args[0], "ip") && args.len() >= 4 && prefix_match(args[1], "address") {
        if is_valid_ipv4(args[2]) && is_valid_subnet_mask(args[3]) {
            sub.primary_ip.ip_address = Some(args[2].into());
            sub.primary_ip.subnet_mask = Some(args[3].into());
            return mutated();
        }
    }
    if prefix_match(args[0], "frame-relay") && args.len() >= 3 && prefix_match(args[1], "interface-dlci") {
        if let Ok(d) = args[2].parse::<u16>() {
            sub.dlci = Some(d);
            return mutated();
        }
    }
    if prefix_match(args[0], "shutdown") {
        sub.shutdown = !negated;
        return mutated();
    }
    invalid_input(line)
}

fn handle_line_config(
    network: &mut Network,
    session: &ConsoleSessionState,
    line_type: &str,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    if args.is_empty() {
        return invalid_input(line);
    }
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let (pw_key, login_key) = match line_type {
        "con" => ("LINE_CON_PASSWORD", "LINE_CON_LOGIN"),
        "aux" => ("LINE_AUX_PASSWORD", "LINE_AUX_LOGIN"),
        _ => ("LINE_VTY_PASSWORD", "LINE_VTY_LOGIN"),
    };
    if prefix_match(args[0], "password") {
        if negated {
            dev.running_config.parms.remove(pw_key);
        } else if let Some(pw) = args.get(1) {
            dev.running_config.set_password(pw_key, *pw);
        }
        return mutated();
    }
    if prefix_match(args[0], "login") {
        dev.running_config.set_bool(login_key, !negated);
        return mutated();
    }
    if prefix_match(args[0], "access-class") && args.len() >= 3 {
        if prefix_match(args[2], "in") {
            dev.running_config.line_vty_acl_in = if negated { None } else { Some(args[1].into()) };
        } else {
            dev.running_config.line_vty_acl_out = if negated { None } else { Some(args[1].into()) };
        }
        return mutated();
    }
    if prefix_match(args[0], "exec-timeout") {
        let mins = args.get(1).and_then(|s| s.parse().ok()).unwrap_or(10);
        dev.running_config.set_int("EXEC_TIMEOUT", mins);
        return mutated();
    }
    if prefix_match(args[0], "logging") {
        return mutated();
    }
    invalid_input(line)
}

fn handle_router_enter(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    negated: bool,
    args: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let proto = args[0].to_ascii_lowercase();
    match proto.as_str() {
        "rip" => {
            if negated {
                dev.running_config.protocols.rip = None;
                dev.running_config.set_bool("IS_RIP_RUN", false);
                dev.running_config.set_bool("IS_RIP2_RUN", false);
            } else {
                dev.running_config.protocols.rip.get_or_insert(RipConfig {
                    enabled: true,
                    version: 1,
                    networks: Default::default(),
                    default_information_originate: false,
                    auto_summary: true,
                });
                dev.running_config.set_bool("IS_RIP_RUN", true);
                session.mode = ConsoleMode::RouterRip;
            }
            mutated()
        }
        "igrp" => {
            let Some(as_n) = args.get(1).and_then(|s| s.parse::<u32>().ok()) else {
                return invalid_input(line);
            };
            if negated {
                dev.running_config.protocols.igrps.retain(|i| i.admin_sys != as_n);
            } else {
                if !dev.running_config.protocols.igrps.iter().any(|i| i.admin_sys == as_n) {
                    dev.running_config.protocols.igrps.push(IgrpConfig {
                        admin_sys: as_n,
                        variance: 1,
                        ..Default::default()
                    });
                }
                dev.running_config.set_bool("IS_IGRP_RUN", true);
                session.mode = ConsoleMode::RouterIgrp(as_n);
            }
            mutated()
        }
        "eigrp" => {
            let Some(as_n) = args.get(1).and_then(|s| s.parse::<u32>().ok()) else {
                return invalid_input(line);
            };
            if negated {
                dev.running_config.protocols.eigrps.retain(|e| e.admin_sys != as_n);
            } else {
                if !dev.running_config.protocols.eigrps.iter().any(|e| e.admin_sys == as_n) {
                    dev.running_config.protocols.eigrps.push(EigrpConfig {
                        admin_sys: as_n,
                        auto_summary: true,
                        variance: 1,
                        ..Default::default()
                    });
                }
                dev.running_config.set_bool("IS_EIGRP_RUN", true);
                session.mode = ConsoleMode::RouterEigrp(as_n);
            }
            mutated()
        }
        "ospf" => {
            let Some(pid) = args.get(1).and_then(|s| s.parse::<u32>().ok()) else {
                return invalid_input(line);
            };
            if negated {
                dev.running_config.protocols.ospfs.retain(|o| o.process_id != pid);
            } else {
                if !dev.running_config.protocols.ospfs.iter().any(|o| o.process_id == pid) {
                    dev.running_config.protocols.ospfs.push(OspfConfig {
                        process_id: pid,
                        ..Default::default()
                    });
                }
                dev.running_config.set_bool("IS_OSPF_RUN", true);
                session.mode = ConsoleMode::RouterOspf(pid);
            }
            mutated()
        }
        "isis" => {
            if negated {
                dev.running_config.protocols.isis = None;
            } else {
                dev.running_config.protocols.isis.get_or_insert(IsisConfig {
                    enabled: true,
                    level: 3,
                    ..Default::default()
                });
                dev.running_config.set_bool("IS_ISIS_RUN", true);
                session.mode = ConsoleMode::RouterIsis;
            }
            mutated()
        }
        "bgp" => {
            let Some(as_n) = args.get(1).and_then(|s| s.parse::<u32>().ok()) else {
                return invalid_input(line);
            };
            if negated {
                dev.running_config.protocols.bgp = None;
            } else {
                dev.running_config.protocols.bgp.get_or_insert(BgpConfig {
                    autonomous_system: as_n,
                    ..Default::default()
                });
                session.mode = ConsoleMode::RouterBgp(as_n);
            }
            mutated()
        }
        _ => invalid_input(line),
    }
}

fn handle_router_rip(
    network: &mut Network,
    session: &ConsoleSessionState,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if args.is_empty() {
        return invalid_input(line);
    }
    if prefix_match(args[0], "network") && args.len() >= 2 && is_valid_ipv4(args[1]) {
        if let Some(rip) = &mut dev.running_config.protocols.rip {
            if negated {
                rip.networks.remove(args[1]);
            } else {
                rip.networks.insert(args[1].into(), args[1].into());
            }
        }
        return mutated();
    }
    if prefix_match(args[0], "version") && args.len() >= 2 {
        let v = args[1].parse::<u8>().unwrap_or(1);
        if let Some(rip) = &mut dev.running_config.protocols.rip {
            rip.version = v;
        }
        dev.running_config.set_bool("IS_RIP2_RUN", v == 2);
        return mutated();
    }
    if prefix_match(args[0], "auto-summary") {
        if let Some(rip) = &mut dev.running_config.protocols.rip {
            rip.auto_summary = !negated;
        }
        dev.running_config.set_bool("IS_AUTO_SUMMARY", !negated);
        return mutated();
    }
    if prefix_match(args[0], "passive-interface") && args.len() >= 2 {
        let ifn = lw_contracts::normalize_iface_key(&args[1..].join(""));
        if let Some(ic) = dev.find_interface_mut(&ifn) {
            if negated {
                ic.passive_protocols.retain(|p| p.protocol != "RIP");
            } else {
                ic.passive_protocols.push(PassiveProtocolEntry {
                    protocol: "RIP".into(),
                    id: 0,
                });
            }
        }
        return mutated();
    }
    if prefix_match(args[0], "default-information") {
        if let Some(rip) = &mut dev.running_config.protocols.rip {
            rip.default_information_originate = !negated;
        }
        return mutated();
    }
    invalid_input(line)
}

fn handle_router_igrp(
    network: &mut Network,
    session: &ConsoleSessionState,
    as_n: u32,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if args.len() >= 2 && prefix_match(args[0], "network") && is_valid_ipv4(args[1]) {
        if let Some(ig) = dev.running_config.protocols.igrps.iter_mut().find(|i| i.admin_sys == as_n) {
            if negated {
                ig.networks.remove(args[1]);
            } else {
                ig.networks.insert(args[1].into(), args[1].into());
            }
        }
        return mutated();
    }
    invalid_input(line)
}

fn handle_router_eigrp(
    network: &mut Network,
    session: &ConsoleSessionState,
    as_n: u32,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if args.is_empty() {
        return invalid_input(line);
    }
    if prefix_match(args[0], "network") && args.len() >= 2 && is_valid_ipv4(args[1]) {
        if let Some(eg) = dev.running_config.protocols.eigrps.iter_mut().find(|e| e.admin_sys == as_n) {
            if negated {
                eg.networks.remove(args[1]);
            } else {
                eg.networks.insert(args[1].into(), args[1].into());
            }
        }
        return mutated();
    }
    if prefix_match(args[0], "auto-summary") {
        if let Some(eg) = dev.running_config.protocols.eigrps.iter_mut().find(|e| e.admin_sys == as_n) {
            eg.auto_summary = !negated;
        }
        return mutated();
    }
    invalid_input(line)
}

fn handle_router_ospf(
    network: &mut Network,
    session: &ConsoleSessionState,
    pid: u32,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if args.len() >= 5 && prefix_match(args[0], "network") && prefix_match(args[3], "area") {
        let net_a = args[1];
        let wc = args[2];
        let area: u32 = args[4].parse().unwrap_or(0);
        if !is_valid_ipv4(net_a) || !is_valid_ipv4(wc) {
            return invalid_input(line);
        }
        if let Some(o) = dev.running_config.protocols.ospfs.iter_mut().find(|o| o.process_id == pid) {
            let key = format!("{}/{}", net_a, wc);
            if negated {
                o.networks.retain(|n| n.key != key);
            } else if !o.networks.iter().any(|n| n.key == key) {
                o.networks.push(OspfNetwork {
                    key,
                    network_address: net_a.into(),
                    wildcard_address: wc.into(),
                    area_number: area,
                });
            }
        }
        return mutated();
    }
    if args.first().map(|a| prefix_match(a, "default-information")).unwrap_or(false) {
        if let Some(o) = dev.running_config.protocols.ospfs.iter_mut().find(|o| o.process_id == pid) {
            o.default_information_originate = !negated;
        }
        return mutated();
    }
    invalid_input(line)
}

fn handle_router_isis(
    network: &mut Network,
    session: &ConsoleSessionState,
    parts: &[&str],
    _line: &str,
) -> CommandOutput {
    if let Some(dev) = network.find_device_mut(&session.device_key) {
        if let Some(isis) = &mut dev.running_config.protocols.isis {
            if prefix_match(parts[0], "net") && parts.len() >= 2 {
                isis.nets.push(parts[1].into());
                return mutated();
            }
        }
    }
    mutated()
}

fn handle_router_bgp(
    network: &mut Network,
    session: &ConsoleSessionState,
    _as_n: u32,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let Some(bgp) = &mut dev.running_config.protocols.bgp else {
        return invalid_input(line);
    };
    if prefix_match(parts[0], "network") && parts.len() >= 2 {
        bgp.networks.push(OspfNetwork {
            key: parts[1].into(),
            network_address: parts[1].into(),
            wildcard_address: "0.0.0.255".into(),
            area_number: 0,
        });
        return mutated();
    }
    if prefix_match(parts[0], "neighbor") && parts.len() >= 2 {
        bgp.neighbors.push(parts[1..].join(" "));
        return mutated();
    }
    invalid_input(line)
}

fn parse_inline_acl(
    dev: &mut lw_contracts::Device,
    id: &str,
    args: &[&str],
    line: &str,
) -> CommandOutput {
    if args.is_empty() {
        return invalid_input(line);
    }
    let is_permit = if prefix_match(args[0], "permit") {
        true
    } else if prefix_match(args[0], "deny") {
        false
    } else {
        return invalid_input(line);
    };
    let is_ext = id.parse::<u32>().map(|n| n >= 100).unwrap_or(false);
    let acl = dev
        .running_config
        .access_lists
        .entry(id.to_string())
        .or_insert(AccessList {
            id: id.to_string(),
            acl_type: if is_ext { 2 } else { 1 },
            entries: Vec::new(),
        });

    let entry = build_acl_entry(is_permit, is_ext, &args[1..]);
    acl.entries.push(entry);
    mutated()
}

fn handle_nacl(
    network: &mut Network,
    session: &ConsoleSessionState,
    acl_id: &str,
    is_ext: bool,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let is_permit = if prefix_match(parts[0], "permit") {
        true
    } else if prefix_match(parts[0], "deny") {
        false
    } else {
        return invalid_input(line);
    };
    let entry = build_acl_entry(is_permit, is_ext, &parts[1..]);
    if let Some(acl) = dev.running_config.access_lists.get_mut(acl_id) {
        acl.entries.push(entry);
    }
    mutated()
}

fn build_acl_entry(is_permit: bool, is_ext: bool, tokens: &[&str]) -> AccessListEntry {
    let mut idx = 0usize;
    let protocol = if is_ext && idx < tokens.len() {
        let p = tokens[idx].to_ascii_lowercase();
        idx += 1;
        Some(p)
    } else {
        None
    };

    let (src_ip, src_wc, is_host) = parse_addr_spec(tokens, &mut idx);
    let (dst_ip, dst_wc, _) = if is_ext && idx < tokens.len() {
        parse_addr_spec(tokens, &mut idx)
    } else {
        (None, None, false)
    };
    let mut port = None;
    let mut is_established = false;
    let mut is_echo_reply = false;
    while idx < tokens.len() {
        if tokens[idx].eq_ignore_ascii_case("eq") && idx + 1 < tokens.len() {
            port = Some(tokens[idx + 1].to_string());
            idx += 2;
        } else if tokens[idx].eq_ignore_ascii_case("established") {
            is_established = true;
            idx += 1;
        } else if tokens[idx].eq_ignore_ascii_case("echo-reply") {
            is_echo_reply = true;
            idx += 1;
        } else {
            idx += 1;
        }
    }
    AccessListEntry {
        is_permit,
        protocol,
        source_address: src_ip,
        source_wildcard: src_wc,
        destination_address: dst_ip,
        destination_wildcard: dst_wc,
        is_host,
        port,
        is_echo_reply,
        is_established,
        is_unreachable: false,
        match_count: 0,
    }
}

fn parse_addr_spec(tokens: &[&str], idx: &mut usize) -> (Option<String>, Option<String>, bool) {
    if *idx >= tokens.len() {
        return (None, None, false);
    }
    if tokens[*idx].eq_ignore_ascii_case("any") {
        *idx += 1;
        return (None, None, false);
    }
    if tokens[*idx].eq_ignore_ascii_case("host") && *idx + 1 < tokens.len() {
        let ip = tokens[*idx + 1].to_string();
        *idx += 2;
        return (Some(ip), Some("0.0.0.0".into()), true);
    }
    let ip = tokens[*idx].to_string();
    *idx += 1;
    if *idx < tokens.len() && is_valid_ipv4(tokens[*idx]) {
        let wc = tokens[*idx].to_string();
        *idx += 1;
        (Some(ip), Some(wc), false)
    } else {
        (Some(ip), Some("0.0.0.0".into()), true)
    }
}

fn handle_dhcp_pool(
    network: &mut Network,
    session: &ConsoleSessionState,
    pool_name: &str,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    let Some(pool) = dev.running_config.dhcp_pools.get_mut(pool_name) else {
        return invalid_input(line);
    };
    if prefix_match(parts[0], "network") && parts.len() >= 3 {
        pool.network_number = Some(parts[1].into());
        pool.network_mask = Some(parts[2].into());
        return mutated();
    }
    if prefix_match(parts[0], "default-router") && parts.len() >= 2 {
        pool.default_router = Some(parts[1].into());
        return mutated();
    }
    if prefix_match(parts[0], "dns-server") && parts.len() >= 2 {
        pool.dns_server = Some(parts[1].into());
        return mutated();
    }
    if prefix_match(parts[0], "domain-name") && parts.len() >= 2 {
        pool.domain_name = Some(parts[1].into());
        return mutated();
    }
    invalid_input(line)
}

fn handle_vlan_database(
    network: &mut Network,
    session: &ConsoleSessionState,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if prefix_match(parts[0], "vlan") && parts.len() >= 2 {
        if let Ok(vid) = parts[1].parse::<u16>() {
            let name = if parts.len() >= 4 && prefix_match(parts[2], "name") {
                parts[3].to_string()
            } else {
                format!("VLAN{:04}", vid)
            };
            dev.running_config.vlans.insert(
                vid,
                VlanConfig {
                    id: vid,
                    name: name.clone(),
                    ip_config: IpConfig::default(),
                },
            );
            return CommandOutput {
                text: format!("VLAN {} added:\n    Name: {}\n", vid, name),
                network_mutated: true,
                ..Default::default()
            };
        }
    }
    if prefix_match(parts[0], "apply") {
        return CommandOutput {
            text: "APPLY completed.\n".into(),
            ..Default::default()
        };
    }
    invalid_input(line)
}

fn handle_config_vlan(
    network: &mut Network,
    session: &ConsoleSessionState,
    vid: u16,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    if prefix_match(parts[0], "name") && parts.len() >= 2 {
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            if let Some(v) = dev.running_config.vlans.get_mut(&vid) {
                v.name = parts[1].to_string();
            }
        }
        return mutated();
    }
    invalid_input(line)
}

fn handle_interface_vlan(
    network: &mut Network,
    session: &ConsoleSessionState,
    vid: u16,
    parts: &[&str],
    line: &str,
) -> CommandOutput {
    let negated = parts[0].eq_ignore_ascii_case("no");
    let args = if negated { &parts[1..] } else { parts };
    let Some(dev) = network.find_device_mut(&session.device_key) else {
        return CommandOutput::default();
    };
    if args.is_empty() {
        return invalid_input(line);
    }
    if prefix_match(args[0], "shutdown") {
        if vid == 1 {
            dev.running_config
                .set_bool("IS_INTERFACE_VLAN1_SHUTDOWN", !negated);
        }
        return mutated();
    }
    if prefix_match(args[0], "ip") && args.len() >= 4 && prefix_match(args[1], "address") {
        if let Some(v) = dev.running_config.vlans.get_mut(&vid) {
            v.ip_config.ip_address = Some(args[2].into());
            v.ip_config.subnet_mask = Some(args[3].into());
        }
        return mutated();
    }
    invalid_input(line)
}

fn mutated() -> CommandOutput {
    CommandOutput {
        network_mutated: true,
        ..Default::default()
    }
}
