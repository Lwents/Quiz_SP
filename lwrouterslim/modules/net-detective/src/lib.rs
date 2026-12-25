use std::collections::HashMap;

use lw_contracts::{
    Device, DeviceKey, DeviceKind, Encapsulation, FrameInterfaceType, InterfaceKind, Network,
};
use lw_core::{parse_ipv4, same_subnet};

/// RouterSim Net Detective engine: inspects a device and its neighborhood
/// and produces concise, RouterSim-authentic troubleshooting diagnostics.
pub fn diagnose_device(network: &Network, device_key: &DeviceKey) -> Vec<String> {
    if !network.nd_enabled {
        return vec!["Net Detective is not active in a Test network.".into()];
    }
    let Some(dev) = network.find_device(device_key) else {
        return vec!["Either there is no problem at this time, or no information is available.".into()];
    };

    let mut findings = Vec::new();
    // Include latest runtime ping/telnet diagnostics captured on the device
    for err in &dev.ping_errors {
        let trimmed = err.trim();
        if !trimmed.is_empty()
            && !trimmed.starts_with("Either there is no problem")
            && !findings.contains(&trimmed.to_string())
        {
            findings.push(trimmed.to_string());
        }
    }

    check_duplicate_ips(network, dev, &mut findings);
    check_interfaces_and_links(network, dev, &mut findings);
    check_protocols_and_routes(network, dev, &mut findings);
    check_acls_and_nat(dev, &mut findings);
    check_switch_vtp_and_vlan(network, dev, &mut findings);

    if findings.is_empty() {
        findings.push(
            "Either there is no problem at this time, or no information is available.".into(),
        );
    }
    findings
}

fn check_duplicate_ips(network: &Network, dev: &Device, findings: &mut Vec<String>) {
    let mut ip_owners: HashMap<String, Vec<String>> = HashMap::new();
    for d in &network.devices {
        for ic in d.running_interfaces.values() {
            if let Some(ip) = &ic.primary_ip.ip_address {
                ip_owners
                    .entry(ip.clone())
                    .or_default()
                    .push(d.display_name());
            }
        }
        if let Some(ip) = &d.running_config.switch_ip.ip_address {
            ip_owners
                .entry(ip.clone())
                .or_default()
                .push(d.display_name());
        }
    }
    for ic in dev.running_interfaces.values() {
        if let Some(ip) = &ic.primary_ip.ip_address {
            if let Some(owners) = ip_owners.get(ip) {
                if owners.len() > 1 {
                    push_unique(
                        findings,
                        format!(
                            "The IP address of {} was found assigned to more than one device on the network. Please make sure an IP address is assigned to only one device on a network.",
                            ip
                        ),
                    );
                }
            }
        }
    }
}

fn check_interfaces_and_links(network: &Network, dev: &Device, findings: &mut Vec<String>) {
    let key = dev.key();

    if dev.kind == DeviceKind::Host {
        let has_ip = dev
            .running_interfaces
            .values()
            .any(|ic| ic.primary_ip.ip_address.is_some());
        if !has_ip {
            push_unique(
                findings,
                "A host must have an IP address set up to ping or telnet.".into(),
            );
        }
    }

    for (ifname, ic) in &dev.running_interfaces {
        let Some(conn) = network.find_connection(&key, ifname) else {
            continue;
        };
        if ic.shutdown {
            push_unique(findings, format!("Interface {} is shut down.", ifname));
        }
        if dev.kind == DeviceKind::Router2600 && ic.primary_ip.ip_address.is_none() && ic.sub_interfaces.is_empty() && !ic.shutdown {
            push_unique(
                findings,
                format!(
                    "You probably have not set up an IP address for interface {} on {}.",
                    ifname,
                    dev.display_name()
                ),
            );
        }
        if ic.kind == InterfaceKind::Serial {
            let is_dce = ic.has_clock
                || conn
                    .clock_side
                    .as_deref()
                    .map(|cs| cs.contains(&dev.id) && cs.contains(ifname))
                    .unwrap_or(false);
            if is_dce && ic.clock_rate.unwrap_or(0) == 0 {
                push_unique(
                    findings,
                    format!(
                        "A router with a serial interface and the DCE side of the cable connection does not have a clock rate set ({} on {}).",
                        ifname,
                        dev.display_name()
                    ),
                );
            }
        }

        if let Some(peer_ref) = conn.peer_of(&key, ifname) {
            if let Some(peer) = network.find_device(&peer_ref.device_key()) {
                if let Some(peer_ic) = peer.find_interface(&peer_ref.interface) {
                    if ic.kind == InterfaceKind::Serial && peer_ic.kind == InterfaceKind::Serial {
                        if ic.encapsulation != peer_ic.encapsulation {
                            push_unique(
                                findings,
                                "The interfaces are not all running the same encapsulation method. The encapsulation must be the same on all interfaces.".into(),
                            );
                        }
                        if ic.encapsulation == Encapsulation::FrameRelay
                            && ic.frame_interface_type == FrameInterfaceType::Dte
                            && peer_ic.frame_interface_type == FrameInterfaceType::Dte
                        {
                            push_unique(
                                findings,
                                "The command 'frame-relay intf-type dce' may not have been entered.".into(),
                            );
                        }
                    }
                    if let (Some(ip1), Some(m1), Some(ip2), Some(m2)) = (
                        ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4),
                        ic.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4),
                        peer_ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4),
                        peer_ic.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4),
                    ) {
                        if !same_subnet(ip1, m1, ip2, m2) {
                            push_unique(
                                findings,
                                format!(
                                    "The subnets between interfaces {} ({}) and {} ({}) are not the same.",
                                    ifname,
                                    dev.hostname(),
                                    peer_ref.interface,
                                    peer.hostname()
                                ),
                            );
                        }
                    }
                }
            }
        }
    }
}

fn check_protocols_and_routes(network: &Network, dev: &Device, findings: &mut Vec<String>) {
    if dev.kind != DeviceKind::Router2600 {
        return;
    }
    let cfg = &dev.running_config;
    let p = &cfg.protocols;
    let has_routing = p.rip.is_some()
        || !p.igrps.is_empty()
        || !p.eigrps.is_empty()
        || !p.ospfs.is_empty()
        || p.isis.is_some()
        || p.bgp.is_some()
        || !cfg.routing_table.is_empty();

    let multi_router = network
        .devices
        .iter()
        .filter(|d| d.kind == DeviceKind::Router2600)
        .count()
        > 1;
    if multi_router && !has_routing {
        push_unique(
            findings,
            format!(
                "No communication protocol is present for router {}. You need either default/static routes established, RIP, IGRP, EIGRP, or OSPF running.",
                dev.display_name()
            ),
        );
    }

    // Check OSPF Area 0 across the network if OSPF is enabled
    if !p.ospfs.is_empty() {
        let has_area0 = network.devices.iter().any(|d| {
            d.running_config
                .protocols
                .ospfs
                .iter()
                .any(|o| o.networks.iter().any(|n| n.area_number == 0))
        });
        if !has_area0 {
            push_unique(findings, "This OSPF network has no area 0.".into());
        }
    }

    // Check IGRP AS consistency across routers
    if let Some(my_igrp) = p.igrps.first() {
        for other in &network.devices {
            if other.key() != dev.key() {
                if let Some(o_igrp) = other.running_config.protocols.igrps.first() {
                    if o_igrp.admin_sys != my_igrp.admin_sys {
                        push_unique(
                            findings,
                            "IGRP must be running and IGRP autonomous system numbers must be the same on all routers in order for communication to succeed.".into(),
                        );
                    }
                }
            }
        }
    }
}

fn check_acls_and_nat(dev: &Device, findings: &mut Vec<String>) {
    for acl in dev.running_config.access_lists.values() {
        if !acl.entries.is_empty() && acl.entries.iter().all(|e| !e.is_permit) {
            push_unique(
                findings,
                format!(
                    "Access list {} has all 'deny' statements. You must have at least one 'permit' statement in an access list.",
                    acl.id
                ),
            );
        }
    }
    let nat = &dev.running_config.nat;
    for rule in &nat.dynamic_rules {
        if !dev.running_config.access_lists.contains_key(&rule.acl_id) {
            push_unique(
                findings,
                format!(
                    "Router: {} is NAT enabled but access list {} does not exist.",
                    dev.display_name(),
                    rule.acl_id
                ),
            );
        }
        if let Some(pool) = &rule.pool_name {
            if !nat.pools.contains_key(pool) {
                push_unique(
                    findings,
                    format!(
                        "Router: {} is NAT enabled but has no NAT pool named {}.",
                        dev.display_name(),
                        pool
                    ),
                );
            }
        }
    }
}

fn check_switch_vtp_and_vlan(network: &Network, dev: &Device, findings: &mut Vec<String>) {
    if !dev.kind.is_switch() {
        return;
    }
    if dev.running_config.get_bool("IS_INTERFACE_VLAN1_SHUTDOWN", false)
        && dev.running_config.vlans.get(&1).and_then(|v| v.ip_config.ip_address.as_ref()).is_some()
    {
        push_unique(
            findings,
            format!("Interface vlan 1 is shutdown on {}.", dev.display_name()),
        );
    }
    if let Some(dom) = dev.running_config.get_string("VTP_DOMAIN") {
        if !dom.is_empty() {
            for other in &network.devices {
                if other.kind.is_switch() && other.key() != dev.key() {
                    if let Some(odom) = other.running_config.get_string("VTP_DOMAIN") {
                        if !odom.is_empty() && odom != dom {
                            push_unique(
                                findings,
                                format!(
                                    "The VTP domain name are not the same for {} ({}) and {} ({}).",
                                    dev.display_name(),
                                    dom,
                                    other.display_name(),
                                    odom
                                ),
                            );
                        }
                    }
                }
            }
        }
    }
}

fn push_unique(list: &mut Vec<String>, msg: String) {
    if !list.contains(&msg) {
        list.push(msg);
    }
}
