use std::net::Ipv4Addr;

use lw_contracts::{Device, DeviceKey, NatTranslation, Network};
use lw_core::{ip_in_subnet, ip_matches_wildcard, parse_ipv4};

use crate::link::find_l2_reachable_endpoints;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TrafficProto {
    Icmp,
    Tcp(u16),
    Ip,
}

/// Evaluates an interface's inbound or outbound ACL (returns `true` if permitted, `false` if denied).
pub fn evaluate_acl(
    dev: &mut Device,
    acl_id: &str,
    proto: TrafficProto,
    src_ip: Ipv4Addr,
    dst_ip: Ipv4Addr,
) -> bool {
    let Some(acl) = dev.running_config.access_lists.get_mut(acl_id) else {
        // Non-existent ACL permits traffic on Cisco IOS
        return true;
    };
    if acl.entries.is_empty() {
        return true;
    }

    for entry in &mut acl.entries {
        // Protocol check for extended ACLs
        if let Some(ep) = &entry.protocol {
            let ep_l = ep.to_ascii_lowercase();
            let proto_match = match proto {
                TrafficProto::Icmp => ep_l == "ip" || ep_l == "icmp",
                TrafficProto::Tcp(port) => {
                    if ep_l == "ip" {
                        true
                    } else if ep_l == "tcp" {
                        match &entry.port {
                            None => true,
                            Some(pstr) => port_matches(pstr, port),
                        }
                    } else {
                        false
                    }
                }
                TrafficProto::Ip => ep_l == "ip",
            };
            if !proto_match {
                continue;
            }
        }

        // Source match
        let src_ok = match (&entry.source_address, &entry.source_wildcard) {
            (None, _) => true,
            (Some(sa), Some(sw)) => {
                if let (Some(s_ip), Some(s_wc)) = (parse_ipv4(sa), parse_ipv4(sw)) {
                    ip_matches_wildcard(src_ip, s_ip, s_wc)
                } else {
                    false
                }
            }
            (Some(sa), None) => parse_ipv4(sa).map(|s| s == src_ip).unwrap_or(false),
        };
        if !src_ok {
            continue;
        }

        // Destination match (extended ACLs)
        let dst_ok = match (&entry.destination_address, &entry.destination_wildcard) {
            (None, _) => true,
            (Some(da), Some(dw)) => {
                if let (Some(d_ip), Some(d_wc)) = (parse_ipv4(da), parse_ipv4(dw)) {
                    ip_matches_wildcard(dst_ip, d_ip, d_wc)
                } else {
                    false
                }
            }
            (Some(da), None) => parse_ipv4(da).map(|d| d == dst_ip).unwrap_or(false),
        };
        if !dst_ok {
            continue;
        }

        entry.match_count += 1;
        return entry.is_permit;
    }

    // Implicit deny any
    false
}

fn port_matches(spec: &str, port: u16) -> bool {
    match spec.trim().to_ascii_lowercase().as_str() {
        "telnet" | "23" => port == 23,
        "www" | "http" | "80" => port == 80,
        "ftp" | "21" => port == 21,
        "ssh" | "22" => port == 22,
        "dns" | "domain" | "53" => port == 53,
        other => other.parse::<u16>().map(|p| p == port).unwrap_or(false),
    }
}

/// Applies NAT inside->outside translation if configured on router, recording active translation entry.
pub fn apply_nat_inside_to_outside(
    dev: &mut Device,
    in_if: &str,
    out_if: &str,
    src_ip: Ipv4Addr,
    dst_ip: Ipv4Addr,
    proto_name: &str,
) -> Ipv4Addr {
    let in_is_inside = dev
        .find_interface(in_if)
        .and_then(|i| i.nat_inside)
        .unwrap_or(false);
    let out_is_outside = dev
        .find_interface(out_if)
        .and_then(|i| i.nat_inside)
        .map(|b| !b)
        .unwrap_or(false);

    if !in_is_inside || !out_is_outside {
        return src_ip;
    }

    let src_str = src_ip.to_string();
    // 1. Static NAT
    if let Some(rule) = dev
        .running_config
        .nat
        .static_rules
        .iter()
        .find(|r| r.inside_local == src_str)
        .cloned()
    {
        if let Some(glob) = parse_ipv4(&rule.inside_global) {
            record_nat_translation(dev, proto_name, &rule.inside_global, &src_str, &dst_ip.to_string());
            return glob;
        }
    }

    // 2. Dynamic NAT / PAT
    let dyn_rules = dev.running_config.nat.dynamic_rules.clone();
    for rule in dyn_rules {
        if !evaluate_acl(dev, &rule.acl_id, TrafficProto::Ip, src_ip, dst_ip) {
            continue;
        }
        // Pool translation
        if let Some(pool_name) = &rule.pool_name {
            if let Some(pool) = dev.running_config.nat.pools.get(pool_name).cloned() {
                if let Some(start) = parse_ipv4(&pool.start_ip) {
                    let translated = start;
                    record_nat_translation(
                        dev,
                        proto_name,
                        &translated.to_string(),
                        &src_str,
                        &dst_ip.to_string(),
                    );
                    return translated;
                }
            }
        }
        // Interface overload (PAT)
        if let Some(ifname) = &rule.interface_name {
            if let Some(ip_str) = dev
                .find_interface(ifname)
                .and_then(|i| i.primary_ip.ip_address.clone())
            {
                if let Some(ip) = parse_ipv4(&ip_str) {
                    record_nat_translation(dev, proto_name, &ip_str, &src_str, &dst_ip.to_string());
                    return ip;
                }
            }
        }
    }

    src_ip
}

fn record_nat_translation(
    dev: &mut Device,
    proto: &str,
    inside_global: &str,
    inside_local: &str,
    outside: &str,
) {
    dev.running_config.nat.translation_counter += 1;
    let exists = dev.running_config.nat.active_translations.iter().any(|t| {
        t.inside_local == inside_local
            && t.inside_global == inside_global
            && t.outside_global == outside
    });
    if !exists {
        dev.running_config
            .nat
            .active_translations
            .push(NatTranslation {
                protocol: proto.to_string(),
                inside_global: inside_global.to_string(),
                inside_local: inside_local.to_string(),
                outside_local: outside.to_string(),
                outside_global: outside.to_string(),
            });
    }
}

/// Simulates DHCP Discover/Offer/Request/Ack for a Host seeking an automatic IP address.
pub fn request_dhcp_lease(
    network: &mut Network,
    host_key: &DeviceKey,
) -> Result<(String, String, String), String> {
    let host_mac = network
        .find_device(host_key)
        .map(|d| d.mac_address.clone())
        .ok_or_else(|| "Host not found.".to_string())?;

    let peers = find_l2_reachable_endpoints(network, host_key, "E0/0", 1);
    for ep in peers {
        let Some(server) = network.find_device(&ep.device_key) else {
            continue;
        };
        if server.running_config.dhcp_pools.is_empty() {
            continue;
        }
        // Find a pool matching the server interface subnet
        let srv_ip = server
            .find_interface(&ep.interface)
            .and_then(|i| i.primary_ip.ip_address.as_deref())
            .and_then(parse_ipv4);
        let srv_mask = server
            .find_interface(&ep.interface)
            .and_then(|i| i.primary_ip.subnet_mask.as_deref())
            .and_then(parse_ipv4);

        for pool in server.running_config.dhcp_pools.values() {
            let (Some(pnet), Some(pmask)) = (
                pool.network_number.as_deref().and_then(parse_ipv4),
                pool.network_mask.as_deref().and_then(parse_ipv4),
            ) else {
                continue;
            };
            if let (Some(sip), Some(_sm)) = (srv_ip, srv_mask) {
                if !ip_in_subnet(sip, pnet, pmask) {
                    continue;
                }
            }
            // Pick first unallocated, non-excluded host IP in pool
            let base = u32::from(pnet);
            let mask_u = u32::from(pmask);
            let bcast = base | !mask_u;
            let gw = pool
                .default_router
                .clone()
                .or_else(|| srv_ip.map(|i| i.to_string()))
                .unwrap_or_default();

            for cand_u in (base + 1)..bcast {
                let cand_ip = Ipv4Addr::from(cand_u).to_string();
                if cand_ip == gw {
                    continue;
                }
                if server.running_config.dhcp_bindings.contains_key(&cand_ip) {
                    continue;
                }
                if is_excluded(&server.running_config.dhcp_excluded, cand_u) {
                    continue;
                }
                let mask_str = pmask.to_string();
                let srv_key = ep.device_key.clone();
                if let Some(srv_mut) = network.find_device_mut(&srv_key) {
                    srv_mut
                        .running_config
                        .dhcp_bindings
                        .insert(cand_ip.clone(), host_mac.clone());
                }
                if let Some(host_mut) = network.find_device_mut(host_key) {
                    if let Some(ic) = host_mut.find_interface_mut("E0/0") {
                        ic.primary_ip.ip_address = Some(cand_ip.clone());
                        ic.primary_ip.subnet_mask = Some(mask_str.clone());
                        ic.primary_ip.default_gateway = if gw.is_empty() { None } else { Some(gw.clone()) };
                    }
                }
                return Ok((cand_ip, mask_str, gw));
            }
        }
    }

    Err("Either no DHCP server was found or the server could not assign an IP address.".into())
}

fn is_excluded(excluded: &std::collections::BTreeMap<String, String>, ip: u32) -> bool {
    for (lo_s, hi_s) in excluded {
        if let Some(lo) = parse_ipv4(lo_s).map(u32::from) {
            let hi = parse_ipv4(hi_s).map(u32::from).unwrap_or(lo);
            if ip >= lo && ip <= hi {
                return true;
            }
        }
    }
    false
}
