use std::collections::{BTreeMap, HashMap};
use std::net::Ipv4Addr;

use lw_contracts::{
    Device, DeviceKey, DeviceKind, InterfaceKind, Network, OspfNeighbor, PacketRecord, PacketType,
    RouteEntry, RouteSource,
};
use lw_core::{
    classful_mask, classful_network, current_time_string, format_cidr, ip_in_subnet,
    ip_matches_wildcard, mask_to_prefix, network_address, parse_ipv4,
};

use crate::link::{find_l2_reachable_endpoints, is_interface_line_protocol_up, refresh_switch_mac_tables};

/// Collects all active L3 IP/mask endpoints owned by a device (physical interfaces, subinterfaces, loopbacks, switch SVI).
pub fn device_active_l3_subnets(network: &Network, dev: &Device) -> Vec<(String, Ipv4Addr, Ipv4Addr, u16)> {
    let mut out = Vec::new();
    for (ifname, ic) in &dev.running_interfaces {
        if ic.shutdown {
            continue;
        }
        let up = is_interface_line_protocol_up(network, dev, ic);
        if !up {
            continue;
        }
        if let (Some(ip), Some(mask)) = (
            ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4),
            ic.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4),
        ) {
            out.push((ifname.clone(), ip, mask, ic.vlan_id.unwrap_or(1)));
        }
        for (sname, sub) in &ic.sub_interfaces {
            if sub.shutdown {
                continue;
            }
            if let (Some(ip), Some(mask)) = (
                sub.primary_ip.ip_address.as_deref().and_then(parse_ipv4),
                sub.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4),
            ) {
                out.push((sname.clone(), ip, mask, sub.vlan_id.unwrap_or(1)));
            }
        }
    }
    // Switch management / SVI VLAN IPs
    if dev.kind.is_switch() {
        for (vid, vlan) in &dev.running_config.vlans {
            if *vid == 1 && dev.running_config.get_bool("IS_INTERFACE_VLAN1_SHUTDOWN", false) {
                continue;
            }
            if let (Some(ip), Some(mask)) = (
                vlan.ip_config.ip_address.as_deref().and_then(parse_ipv4),
                vlan.ip_config.subnet_mask.as_deref().and_then(parse_ipv4),
            ) {
                out.push((format!("Vlan{}", vid), ip, mask, *vid));
            }
        }
        if let (Some(ip), Some(mask)) = (
            dev.running_config
                .switch_ip
                .ip_address
                .as_deref()
                .and_then(parse_ipv4),
            dev.running_config
                .switch_ip
                .subnet_mask
                .as_deref()
                .and_then(parse_ipv4),
        ) {
            out.push(("Vlan1".into(), ip, mask, 1));
        }
    }
    out
}

pub fn is_l3_router(dev: &Device) -> bool {
    dev.kind == DeviceKind::Router2600
        || (dev.kind == DeviceKind::Switch3550
            && dev.running_config.get_bool("IS_IP_ROUTING", false))
}

#[derive(Debug, Clone)]
struct L3NeighborLink {
    local_if: String,
    peer_key: DeviceKey,
    peer_ip: Ipv4Addr,
    cost: u32,
}

fn find_l3_neighbors(network: &Network, dev: &Device) -> Vec<L3NeighborLink> {
    let mut links = Vec::new();
    let dev_key = dev.key();
    for (ifname, ic) in &dev.running_interfaces {
        if ic.shutdown || ic.kind == InterfaceKind::Loopback {
            continue;
        }
        if !is_interface_line_protocol_up(network, dev, ic) {
            continue;
        }
        let cost = ic.ospf_cost.map(|c| c as u32).unwrap_or_else(|| {
            match ic.kind {
                InterfaceKind::FastEthernet => 1,
                InterfaceKind::Ethernet => 10,
                InterfaceKind::Serial => {
                    let bw = ic.bandwidth.unwrap_or(1544).max(1);
                    (100_000 / bw).max(1)
                }
                InterfaceKind::Loopback => 1,
            }
        });

        let local_ip = ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4);
        let local_mask = ic.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4);

        let peers = find_l2_reachable_endpoints(network, &dev_key, ifname, ic.vlan_id.unwrap_or(1));
        for ep in peers {
            if ep.device_key == dev_key {
                continue;
            }
            let Some(peer_dev) = network.find_device(&ep.device_key) else {
                continue;
            };
            if !is_l3_router(peer_dev) {
                continue;
            }
            let peer_ip = peer_dev
                .find_interface(&ep.interface)
                .and_then(|pic| pic.primary_ip.ip_address.as_deref())
                .and_then(parse_ipv4);
            let peer_mask = peer_dev
                .find_interface(&ep.interface)
                .and_then(|pic| pic.primary_ip.subnet_mask.as_deref())
                .and_then(parse_ipv4);

            if let (Some(lip), Some(lm), Some(pip), Some(pm)) = (local_ip, local_mask, peer_ip, peer_mask) {
                if lw_core::same_subnet(lip, lm, pip, pm) {
                    links.push(L3NeighborLink {
                        local_if: ifname.clone(),
                        peer_key: ep.device_key,
                        peer_ip: pip,
                        cost,
                    });
                }
            }
        }
    }
    links
}

/// Computes full converged routing tables (Connected + Static + RIP + IGRP + EIGRP + OSPF + BGP) for all routers.
pub fn compute_all_routing_tables(network: &Network) -> BTreeMap<DeviceKey, Vec<RouteEntry>> {
    let mut tables: BTreeMap<DeviceKey, Vec<RouteEntry>> = BTreeMap::new();
    let mut neighbor_map: HashMap<DeviceKey, Vec<L3NeighborLink>> = HashMap::new();

    // 1. Seed Connected & Static routes
    for dev in &network.devices {
        if !is_l3_router(dev) {
            continue;
        }
        let key = dev.key();
        let mut routes = Vec::new();
        for (ifname, ip, mask, _) in device_active_l3_subnets(network, dev) {
            let net_ip = network_address(ip, mask);
            routes.push(RouteEntry {
                key: format_cidr(&net_ip.to_string(), &mask.to_string()),
                destination_network: net_ip.to_string(),
                destination_subnet: mask.to_string(),
                next_hop: None,
                out_interface: Some(ifname),
                admin_distance: 0,
                metric: 0,
                source: RouteSource::Connected,
                is_default_candidate: false,
            });
        }
        // Static routes configured on the device
        for sr in &dev.running_config.routing_table {
            if sr.source == RouteSource::Static {
                let mut cloned = sr.clone();
                if cloned.out_interface.is_none() {
                    if let Some(nh) = cloned.next_hop.as_deref().and_then(parse_ipv4) {
                        cloned.out_interface = find_connected_out_if(&routes, nh);
                    }
                }
                if cloned.out_interface.is_some() || cloned.next_hop.is_some() {
                    insert_best_route(&mut routes, cloned);
                }
            }
        }
        tables.insert(key.clone(), routes);
        neighbor_map.insert(key, find_l3_neighbors(network, dev));
    }

    // 2. Bellman-Ford convergence passes for RIP, IGRP, EIGRP, OSPF, BGP
    let router_keys: Vec<DeviceKey> = tables.keys().cloned().collect();
    for _round in 0..12 {
        let mut changed = false;
        let snapshot = tables.clone();

        for rkey in &router_keys {
            let Some(dev) = network.find_device(rkey) else {
                continue;
            };
            let Some(links) = neighbor_map.get(rkey) else {
                continue;
            };
            for link in links {
                let Some(peer_dev) = network.find_device(&link.peer_key) else {
                    continue;
                };
                let Some(peer_routes) = snapshot.get(&link.peer_key) else {
                    continue;
                };

                // Check passive-interface suppression on local or peer
                let local_ic = dev.find_interface(&link.local_if);

                // RIP exchange
                if let (Some(my_rip), Some(peer_rip)) = (
                    &dev.running_config.protocols.rip,
                    &peer_dev.running_config.protocols.rip,
                ) {
                    let is_passive = local_ic
                        .map(|ic| ic.passive_protocols.iter().any(|p| p.protocol.eq_ignore_ascii_case("RIP")))
                        .unwrap_or(false);
                    if my_rip.enabled && peer_rip.enabled && !is_passive {
                        for pr in peer_routes {
                            if !matches!(pr.source, RouteSource::Connected | RouteSource::Rip) {
                                continue;
                            }
                            if !rip_advertises(peer_rip, pr) {
                                continue;
                            }
                            let hop = pr.metric + 1;
                            if hop >= 16 {
                                continue;
                            }
                            let mut cand = pr.clone();
                            cand.source = RouteSource::Rip;
                            cand.admin_distance = 120;
                            cand.metric = hop;
                            cand.next_hop = Some(link.peer_ip.to_string());
                            cand.out_interface = Some(link.local_if.clone());
                            // RIPv1 / auto-summary classful summarization across major network boundaries
                            if peer_rip.version == 1 {
                                if let Some(d_ip) = parse_ipv4(&cand.destination_network) {
                                    let cm = classful_mask(d_ip);
                                    let cn = classful_network(d_ip);
                                    cand.destination_network = cn.to_string();
                                    cand.destination_subnet = cm.to_string();
                                    cand.key = format_cidr(&cand.destination_network, &cand.destination_subnet);
                                }
                            }
                            if let Some(my_tab) = tables.get_mut(rkey) {
                                if insert_best_route(my_tab, cand) {
                                    changed = true;
                                }
                            }
                        }
                    }
                }

                // IGRP exchange (matching AS)
                for my_ig in &dev.running_config.protocols.igrps {
                    if let Some(peer_ig) = peer_dev
                        .running_config
                        .protocols
                        .igrps
                        .iter()
                        .find(|p| p.admin_sys == my_ig.admin_sys)
                    {
                        for pr in peer_routes {
                            if !matches!(pr.source, RouteSource::Connected | RouteSource::Igrp) {
                                continue;
                            }
                            if !classful_map_matches(&peer_ig.networks, &pr.destination_network) {
                                continue;
                            }
                            let mut cand = pr.clone();
                            cand.source = RouteSource::Igrp;
                            cand.admin_distance = 100;
                            cand.metric = pr.metric + 8476 + link.cost * 100;
                            cand.next_hop = Some(link.peer_ip.to_string());
                            cand.out_interface = Some(link.local_if.clone());
                            if let Some(my_tab) = tables.get_mut(rkey) {
                                if insert_best_route(my_tab, cand) {
                                    changed = true;
                                }
                            }
                        }
                    }
                }

                // EIGRP exchange (matching AS)
                for my_eg in &dev.running_config.protocols.eigrps {
                    if let Some(peer_eg) = peer_dev
                        .running_config
                        .protocols
                        .eigrps
                        .iter()
                        .find(|p| p.admin_sys == my_eg.admin_sys)
                    {
                        for pr in peer_routes {
                            if !matches!(pr.source, RouteSource::Connected | RouteSource::Eigrp) {
                                continue;
                            }
                            if !classful_map_matches(&peer_eg.networks, &pr.destination_network) {
                                continue;
                            }
                            let mut cand = pr.clone();
                            cand.source = RouteSource::Eigrp;
                            cand.admin_distance = 90;
                            cand.metric = pr.metric + 28160 + link.cost * 256;
                            cand.next_hop = Some(link.peer_ip.to_string());
                            cand.out_interface = Some(link.local_if.clone());
                            if let Some(my_tab) = tables.get_mut(rkey) {
                                if insert_best_route(my_tab, cand) {
                                    changed = true;
                                }
                            }
                        }
                    }
                }

                // OSPF exchange (check matching area on link + peer network statements)
                for my_o in &dev.running_config.protocols.ospfs {
                    for peer_o in &peer_dev.running_config.protocols.ospfs {
                        let my_area = ospf_interface_area(my_o, local_ic);
                        let peer_area = ospf_ip_area(peer_o, link.peer_ip);
                        if my_area.is_some() && my_area == peer_area {
                            for pr in peer_routes {
                                if !matches!(pr.source, RouteSource::Connected | RouteSource::Ospf) {
                                    continue;
                                }
                                if pr.source == RouteSource::Connected {
                                    let Some(d_ip) = parse_ipv4(&pr.destination_network) else {
                                        continue;
                                    };
                                    if ospf_ip_area(peer_o, d_ip).is_none() {
                                        continue;
                                    }
                                }
                                let mut cand = pr.clone();
                                cand.source = RouteSource::Ospf;
                                cand.admin_distance = 110;
                                cand.metric = pr.metric + link.cost;
                                cand.next_hop = Some(link.peer_ip.to_string());
                                cand.out_interface = Some(link.local_if.clone());
                                if let Some(my_tab) = tables.get_mut(rkey) {
                                    if insert_best_route(my_tab, cand) {
                                        changed = true;
                                    }
                                }
                            }
                        }
                    }
                }

                // BGP exchange
                if let (Some(_my_b), Some(peer_b)) = (
                    &dev.running_config.protocols.bgp,
                    &peer_dev.running_config.protocols.bgp,
                ) {
                    for pr in peer_routes {
                        if !matches!(pr.source, RouteSource::Connected | RouteSource::Bgp) {
                            continue;
                        }
                        let advertised = peer_b.networks.is_empty()
                            || peer_b
                                .networks
                                .iter()
                                .any(|n| n.network_address == pr.destination_network);
                        if !advertised {
                            continue;
                        }
                        let mut cand = pr.clone();
                        cand.source = RouteSource::Bgp;
                        cand.admin_distance = 20;
                        cand.metric = pr.metric;
                        cand.next_hop = Some(link.peer_ip.to_string());
                        cand.out_interface = Some(link.local_if.clone());
                        if let Some(my_tab) = tables.get_mut(rkey) {
                            if insert_best_route(my_tab, cand) {
                                changed = true;
                            }
                        }
                    }
                }
            }
        }
        if !changed {
            break;
        }
    }

    tables
}

/// Recomputes switch MAC tables, OSPF neighbors/DR/BDR, and returns protocol update packets for Net Packet Monitor.
pub fn recompute_network_state(network: &mut Network) -> Vec<PacketRecord> {
    refresh_switch_mac_tables(network);
    let mut packets = Vec::new();
    let ts = current_time_string();
    let net_name = network.name.clone();

    // Update OSPF neighbors & emit protocol update records
    let mut ospf_updates: Vec<(DeviceKey, Vec<OspfNeighbor>, Option<String>, Option<String>)> =
        Vec::new();

    for dev in &network.devices {
        if !is_l3_router(dev) {
            continue;
        }
        let links = find_l3_neighbors(network, dev);
        let p = &dev.running_config.protocols;

        if p.rip.is_some() {
            for l in &links {
                packets.push(PacketRecord {
                    network_name: net_name.clone(),
                    device_label: dev.display_name(),
                    interface: l.local_if.clone(),
                    packet_type: PacketType::RipUpdate,
                    detail: format!("RIP update -> {}", l.peer_ip),
                    timestamp: ts.clone(),
                });
            }
        }
        if !p.igrps.is_empty() {
            for l in &links {
                packets.push(PacketRecord {
                    network_name: net_name.clone(),
                    device_label: dev.display_name(),
                    interface: l.local_if.clone(),
                    packet_type: PacketType::IgrpUpdate,
                    detail: format!("IGRP update -> {}", l.peer_ip),
                    timestamp: ts.clone(),
                });
            }
        }
        if !p.eigrps.is_empty() {
            for l in &links {
                packets.push(PacketRecord {
                    network_name: net_name.clone(),
                    device_label: dev.display_name(),
                    interface: l.local_if.clone(),
                    packet_type: PacketType::EigrpUpdate,
                    detail: format!("EIGRP hello/update -> {}", l.peer_ip),
                    timestamp: ts.clone(),
                });
            }
        }
        if !p.ospfs.is_empty() {
            let mut nbs = Vec::new();
            let mut highest_ip = None;
            let mut second_ip = None;
            for l in &links {
                if let Some(peer) = network.find_device(&l.peer_key) {
                    if !peer.running_config.protocols.ospfs.is_empty() {
                        let prio = peer
                            .find_interface(&l.local_if)
                            .and_then(|i| i.ospf_priority)
                            .unwrap_or(1);
                        let rid = router_id(peer).unwrap_or(l.peer_ip);
                        nbs.push(OspfNeighbor {
                            neighbor_id: rid.to_string(),
                            ip_address: l.peer_ip.to_string(),
                            interface: l.local_if.clone(),
                            priority: prio,
                            state: "FULL/DR".into(),
                        });
                        if highest_ip.map(|h| rid > h).unwrap_or(true) {
                            second_ip = highest_ip;
                            highest_ip = Some(rid);
                        } else if second_ip.map(|s| rid > s).unwrap_or(true) {
                            second_ip = Some(rid);
                        }
                        packets.push(PacketRecord {
                            network_name: net_name.clone(),
                            device_label: dev.display_name(),
                            interface: l.local_if.clone(),
                            packet_type: PacketType::OspfUpdate,
                            detail: format!("OSPF LSU -> {}", l.peer_ip),
                            timestamp: ts.clone(),
                        });
                    }
                }
            }
            ospf_updates.push((
                dev.key(),
                nbs,
                highest_ip.map(|x| x.to_string()),
                second_ip.map(|x| x.to_string()),
            ));
        }
    }

    for (key, nbs, dr, bdr) in ospf_updates {
        if let Some(dev) = network.find_device_mut(&key) {
            dev.running_config.ospf_lsa_db.neighbors = nbs;
            if dr.is_some() {
                dev.running_config.ospf_lsa_db.dr = dr;
            }
            if bdr.is_some() {
                dev.running_config.ospf_lsa_db.bdr = bdr;
            }
        }
    }

    packets
}

pub fn router_id(dev: &Device) -> Option<Ipv4Addr> {
    // Cisco rule: highest Loopback IP, else highest physical interface IP
    let mut best_lo: Option<Ipv4Addr> = None;
    let mut best_phys: Option<Ipv4Addr> = None;
    for ic in dev.running_interfaces.values() {
        if ic.shutdown {
            continue;
        }
        if let Some(ip) = ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4) {
            if ic.kind == InterfaceKind::Loopback {
                if best_lo.map(|b| ip > b).unwrap_or(true) {
                    best_lo = Some(ip);
                }
            } else if best_phys.map(|b| ip > b).unwrap_or(true) {
                best_phys = Some(ip);
            }
        }
    }
    best_lo.or(best_phys)
}

/// Longest-prefix-match lookup in a computed routing table.
pub fn lookup_route<'a>(routes: &'a [RouteEntry], dest_ip: Ipv4Addr) -> Option<&'a RouteEntry> {
    let mut best: Option<(&'a RouteEntry, u8)> = None;
    for r in routes {
        let Some(net) = parse_ipv4(&r.destination_network) else {
            continue;
        };
        let Some(mask) = parse_ipv4(&r.destination_subnet) else {
            continue;
        };
        if ip_in_subnet(dest_ip, net, mask) {
            let prefix = mask_to_prefix(mask);
            let better = match best {
                None => true,
                Some((prev, prev_p)) => {
                    prefix > prev_p
                        || (prefix == prev_p && r.admin_distance < prev.admin_distance)
                        || (prefix == prev_p
                            && r.admin_distance == prev.admin_distance
                            && r.metric < prev.metric)
                }
            };
            if better {
                best = Some((r, prefix));
            }
        }
    }
    best.map(|(r, _)| r)
}

fn insert_best_route(table: &mut Vec<RouteEntry>, cand: RouteEntry) -> bool {
    if let Some(existing) = table.iter_mut().find(|r| {
        r.destination_network == cand.destination_network
            && r.destination_subnet == cand.destination_subnet
    }) {
        if cand.admin_distance < existing.admin_distance
            || (cand.admin_distance == existing.admin_distance && cand.metric < existing.metric)
        {
            *existing = cand;
            return true;
        }
        return false;
    }
    table.push(cand);
    true
}

fn find_connected_out_if(routes: &[RouteEntry], next_hop: Ipv4Addr) -> Option<String> {
    for r in routes {
        if r.source != RouteSource::Connected {
            continue;
        }
        if let (Some(net), Some(mask)) = (
            parse_ipv4(&r.destination_network),
            parse_ipv4(&r.destination_subnet),
        ) {
            if ip_in_subnet(next_hop, net, mask) {
                return r.out_interface.clone();
            }
        }
    }
    None
}

fn rip_advertises(rip: &lw_contracts::RipConfig, route: &RouteEntry) -> bool {
    if route.source == RouteSource::Rip {
        return true;
    }
    classful_map_matches(&rip.networks, &route.destination_network)
}

fn classful_map_matches(networks: &BTreeMap<String, String>, dest: &str) -> bool {
    let Some(d_ip) = parse_ipv4(dest) else {
        return false;
    };
    let d_cls = classful_network(d_ip);
    for net_str in networks.values().chain(networks.keys()) {
        if let Some(n_ip) = parse_ipv4(net_str) {
            if classful_network(n_ip) == d_cls {
                return true;
            }
        }
    }
    false
}

fn ospf_interface_area(
    ospf: &lw_contracts::OspfConfig,
    ic: Option<&lw_contracts::InterfaceConfig>,
) -> Option<u32> {
    let ip = ic?.primary_ip.ip_address.as_deref().and_then(parse_ipv4)?;
    ospf_ip_area(ospf, ip)
}

fn ospf_ip_area(ospf: &lw_contracts::OspfConfig, ip: Ipv4Addr) -> Option<u32> {
    for n in &ospf.networks {
        if let (Some(na), Some(wc)) = (parse_ipv4(&n.network_address), parse_ipv4(&n.wildcard_address)) {
            if ip_matches_wildcard(ip, na, wc) {
                return Some(n.area_number);
            }
        }
    }
    None
}
