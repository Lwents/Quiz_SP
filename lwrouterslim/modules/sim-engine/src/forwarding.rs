use std::collections::HashSet;
use std::net::Ipv4Addr;

use lw_contracts::{
    Device, DeviceKey, DeviceKind, Network, PacketLinkHop, PacketRecord, PacketType, PingResult,
    RouteEntry, TracerouteHop, TracerouteResult,
};
use lw_core::{current_time_string, ip_in_subnet, parse_ipv4, same_subnet};

use crate::acl_nat::{apply_nat_inside_to_outside, evaluate_acl, TrafficProto};
use crate::link::{find_l2_reachable_endpoints, refresh_switch_mac_tables};
use crate::routing::{compute_all_routing_tables, device_active_l3_subnets, is_l3_router, lookup_route};

#[derive(Debug)]
struct TracePathResult {
    reached_device: Option<DeviceKey>,
    hops: Vec<(DeviceKey, String, Ipv4Addr)>,
    links: Vec<PacketLinkHop>,
    hop_links: Vec<Vec<PacketLinkHop>>,
    failed_at: Option<DeviceKey>,
    diagnostics: Vec<String>,
    blocked_by_acl: bool,
    ttl_exceeded: bool,
}

/// Resolves hostname (via `ip host` table or device hostnames) or parses IPv4 directly.
pub fn resolve_target_ip(network: &Network, source: &Device, target: &str) -> Option<Ipv4Addr> {
    if let Some(ip) = parse_ipv4(target) {
        return Some(ip);
    }
    // Check source ip host map
    if let Some(addrs) = source.running_config.ip_host_map.get(target) {
        if let Some(first) = addrs.first().and_then(|s| parse_ipv4(s)) {
            return Some(first);
        }
    }
    // Case-insensitive lookup
    for (name, addrs) in &source.running_config.ip_host_map {
        if name.eq_ignore_ascii_case(target) {
            if let Some(first) = addrs.first().and_then(|s| parse_ipv4(s)) {
                return Some(first);
            }
        }
    }
    // Also check if another device hostname matches if domain lookup enabled
    let _ = network;
    None
}

pub fn execute_ping(
    network: &mut Network,
    source_key: &DeviceKey,
    target_str: &str,
    count: u32,
) -> PingResult {
    refresh_switch_mac_tables(network);
    let mut packets = Vec::new();
    let ts = current_time_string();

    let Some(src_dev) = network.find_device(source_key).cloned() else {
        return PingResult {
            target_ip: target_str.into(),
            sent: count,
            received: 0,
            symbols: ".".repeat(count as usize),
            diagnostics: vec!["Source device not found.".into()],
            packets,
            ttl_exceeded: false,
            blocked_by_acl: false,
            forward_links: Vec::new(),
            reply_links: Vec::new(),
            failed_at: None,
        };
    };

    let Some(dest_ip) = resolve_target_ip(network, &src_dev, target_str) else {
        return PingResult {
            target_ip: target_str.into(),
            sent: 0,
            received: 0,
            symbols: String::new(),
            diagnostics: vec![format!("Unrecognized host or address: {}", target_str)],
            packets,
            ttl_exceeded: false,
            blocked_by_acl: false,
            forward_links: Vec::new(),
            reply_links: Vec::new(),
            failed_at: Some(source_key.clone()),
        };
    };

    // Switch 1900 self-ping quirk from RouterSim network.properties
    if src_dev.kind == DeviceKind::Switch1900
        && device_owns_ip(network, &src_dev, dest_ip)
    {
        let msg = format!(
            "By design, 1900 series switches cannot ping themselves. Switch {} cannot successfully ping itself.",
            src_dev.id
        );
        save_ping_errors(network, source_key, vec![msg.clone()]);
        return PingResult {
            target_ip: dest_ip.to_string(),
            sent: count,
            received: 0,
            symbols: ".".repeat(count as usize),
            diagnostics: vec![msg],
            packets,
            ttl_exceeded: false,
            blocked_by_acl: false,
            forward_links: Vec::new(),
            reply_links: Vec::new(),
            failed_at: Some(source_key.clone()),
        };
    }

    // Self-ping on Router/Host/2950/3550 succeeds if interface is UP
    if device_owns_ip(network, &src_dev, dest_ip) {
        save_ping_errors(network, source_key, Vec::new());
        return PingResult {
            target_ip: dest_ip.to_string(),
            sent: count,
            received: count,
            symbols: "!".repeat(count as usize),
            diagnostics: Vec::new(),
            packets,
            ttl_exceeded: false,
            blocked_by_acl: false,
            forward_links: Vec::new(),
            reply_links: Vec::new(),
            failed_at: None,
        };
    }

    let tables = compute_all_routing_tables(network);
    let forward = trace_packet(
        network,
        &tables,
        source_key,
        dest_ip,
        TrafficProto::Icmp,
        &mut packets,
        PacketType::EchoRequest,
        &ts,
    );

    if let Some(dest_key) = &forward.reached_device {
        // Verify return path (Echo Reply) back to source IP!
        let src_ip_used = pick_source_ip(network, Some(&tables), &src_dev, dest_ip);
        if let Some(reply_ip) = src_ip_used {
            let ret = trace_packet(
                network,
                &tables,
                dest_key,
                reply_ip,
                TrafficProto::Icmp,
                &mut packets,
                PacketType::EchoReply,
                &ts,
            );
            if ret.reached_device.as_ref() == Some(source_key) {
                save_ping_errors(network, source_key, Vec::new());
                return PingResult {
                    target_ip: dest_ip.to_string(),
                    sent: count,
                    received: count,
                    symbols: "!".repeat(count as usize),
                    diagnostics: Vec::new(),
                    packets,
                    ttl_exceeded: false,
                    blocked_by_acl: false,
                    forward_links: forward.links,
                    reply_links: ret.links,
                    failed_at: None,
                };
            } else {
                let mut diags = ret.diagnostics;
                if diags.is_empty() {
                    diags.push(format!(
                        "Echo Request reached {}, but Echo Reply failed to return to {}.",
                        dest_ip, reply_ip
                    ));
                }
                save_ping_errors(network, source_key, diags.clone());
                let sym = if ret.blocked_by_acl { "U" } else { "." };
                return PingResult {
                    target_ip: dest_ip.to_string(),
                    sent: count,
                    received: 0,
                    symbols: sym.repeat(count as usize),
                    diagnostics: diags,
                    packets,
                    ttl_exceeded: ret.ttl_exceeded,
                    blocked_by_acl: ret.blocked_by_acl,
                    forward_links: forward.links,
                    reply_links: ret.links,
                    failed_at: ret.failed_at.or_else(|| Some(dest_key.clone())),
                };
            }
        }
    }

    save_ping_errors(network, source_key, forward.diagnostics.clone());
    let sym = if forward.blocked_by_acl { "U" } else { "." };
    PingResult {
        target_ip: dest_ip.to_string(),
        sent: count,
        received: 0,
        symbols: sym.repeat(count as usize),
        diagnostics: forward.diagnostics,
        packets,
        ttl_exceeded: forward.ttl_exceeded,
        blocked_by_acl: forward.blocked_by_acl,
        forward_links: forward.links,
        reply_links: Vec::new(),
        failed_at: forward.failed_at.or_else(|| Some(source_key.clone())),
    }
}

pub fn execute_traceroute(
    network: &mut Network,
    source_key: &DeviceKey,
    target_str: &str,
) -> TracerouteResult {
    let mut packets = Vec::new();
    let ts = current_time_string();
    let Some(src_dev) = network.find_device(source_key).cloned() else {
        return TracerouteResult {
            target_ip: target_str.into(),
            hops: Vec::new(),
            reached: false,
            diagnostics: vec!["Source device not found.".into()],
            packets,
            hop_links: Vec::new(),
            failed_at: None,
        };
    };
    let Some(dest_ip) = resolve_target_ip(network, &src_dev, target_str) else {
        return TracerouteResult {
            target_ip: target_str.into(),
            hops: Vec::new(),
            reached: false,
            diagnostics: vec![format!("Unrecognized host or address: {}", target_str)],
            packets,
            hop_links: Vec::new(),
            failed_at: Some(source_key.clone()),
        };
    };

    let tables = compute_all_routing_tables(network);
    let tr = trace_packet(
        network,
        &tables,
        source_key,
        dest_ip,
        TrafficProto::Icmp,
        &mut packets,
        PacketType::EchoRequest,
        &ts,
    );

    let mut hops = Vec::new();
    for (i, (_, _, hip)) in tr.hops.iter().enumerate() {
        let base_rtt = 6 + (i as u32) * 8;
        hops.push(TracerouteHop {
            hop_num: (i + 1) as u8,
            ip_address: Some(hip.to_string()),
            rtt_ms: [base_rtt, base_rtt + 1, base_rtt],
            timed_out: false,
        });
    }
    let reached = tr.reached_device.is_some();
    let mut hop_links = tr.hop_links;
    if !reached {
        hops.push(TracerouteHop {
            hop_num: (hops.len() + 1) as u8,
            ip_address: None,
            rtt_ms: [0, 0, 0],
            timed_out: true,
        });
        hop_links.push(tr.links);
    }

    TracerouteResult {
        target_ip: dest_ip.to_string(),
        hops,
        reached,
        diagnostics: tr.diagnostics,
        packets,
        hop_links,
        failed_at: tr.failed_at,
    }
}

pub fn check_telnet_reachability(
    network: &mut Network,
    source_key: &DeviceKey,
    target_str: &str,
) -> Result<DeviceKey, Vec<String>> {
    let Some(src_dev) = network.find_device(source_key).cloned() else {
        return Err(vec!["Source device not found.".into()]);
    };
    let Some(dest_ip) = resolve_target_ip(network, &src_dev, target_str) else {
        return Err(vec![format!("Unrecognized host or address: {}", target_str)]);
    };
    if device_owns_ip(network, &src_dev, dest_ip) {
        return Err(vec!["A device cannot telnet into itself.".into()]);
    }
    let tables = compute_all_routing_tables(network);
    let mut packets = Vec::new();
    let ts = current_time_string();
    let tr = trace_packet(
        network,
        &tables,
        source_key,
        dest_ip,
        TrafficProto::Tcp(23),
        &mut packets,
        PacketType::TelnetRequest,
        &ts,
    );
    let Some(dest_key) = tr.reached_device else {
        save_ping_errors(network, source_key, tr.diagnostics.clone());
        return Err(tr.diagnostics);
    };
    if dest_key.kind == DeviceKind::Host {
        let msg = "Telnet into a host did not succeed because the host is not set up with a telnet daemon.".to_string();
        save_ping_errors(network, source_key, vec![msg.clone()]);
        return Err(vec![msg]);
    }
    // Check VTY access-class if configured
    if let Some(src_ip) = pick_source_ip(network, Some(&tables), &src_dev, dest_ip) {
        if let Some(target_dev) = network.find_device_mut(&dest_key) {
            if let Some(vty_acl) = target_dev.running_config.line_vty_acl_in.clone() {
                if !evaluate_acl(target_dev, &vty_acl, TrafficProto::Tcp(23), src_ip, dest_ip) {
                    let msg = format!(
                        "This device encountered an access list when a telnet was executed. IP address {} was not permitted through.",
                        src_ip
                    );
                    return Err(vec![msg]);
                }
            }
        }
    }
    Ok(dest_key)
}

#[allow(clippy::too_many_arguments)]
fn trace_packet(
    network: &mut Network,
    tables: &std::collections::BTreeMap<DeviceKey, Vec<RouteEntry>>,
    source_key: &DeviceKey,
    dest_ip: Ipv4Addr,
    proto: TrafficProto,
    packets: &mut Vec<PacketRecord>,
    pkt_type: PacketType,
    ts: &str,
) -> TracePathResult {
    let mut hops = Vec::new();
    let mut links: Vec<PacketLinkHop> = Vec::new();
    let mut hop_links: Vec<Vec<PacketLinkHop>> = Vec::new();
    let mut visited_devs: HashSet<DeviceKey> = HashSet::new();

    let Some(src_dev) = network.find_device(source_key).cloned() else {
        return TracePathResult {
            reached_device: None,
            hops,
            links,
            hop_links,
            failed_at: None,
            diagnostics: vec!["Source device missing.".into()],
            blocked_by_acl: false,
            ttl_exceeded: false,
        };
    };

    let Some(mut cur_src_ip) = pick_source_ip(network, Some(tables), &src_dev, dest_ip) else {
        let msg = if src_dev.kind == DeviceKind::Host {
            "A host must have an IP address set up to ping or telnet.".into()
        } else {
            "You probably have not set up an IP address for the interface that you just tried to communicate with.".into()
        };
        return TracePathResult {
            reached_device: None,
            hops,
            links,
            hop_links,
            failed_at: Some(source_key.clone()),
            diagnostics: vec![msg],
            blocked_by_acl: false,
            ttl_exceeded: false,
        };
    };

    // Verify destination IP exists anywhere on the network
    let dest_exists = network
        .devices
        .iter()
        .any(|d| device_owns_ip(network, d, dest_ip));

    let mut cur_key = source_key.clone();
    let mut incoming_if: Option<String> = None;

    for ttl in 0..16 {
        if !visited_devs.insert(cur_key.clone()) {
            return TracePathResult {
                reached_device: None,
                hops,
                links,
                hop_links,
                failed_at: Some(cur_key),
                diagnostics: vec!["Time to live expired on a packet (routing loop detected).".into()],
                blocked_by_acl: false,
                ttl_exceeded: true,
            };
        }
        let Some(cur_dev) = network.find_device(&cur_key).cloned() else {
            break;
        };

        // Check inbound ACL on routers if arriving via an interface
        if let Some(in_if) = &incoming_if {
            if let Some(in_acl) = cur_dev
                .find_interface(in_if)
                .and_then(|i| i.ip_in_acl.clone())
            {
                if let Some(cur_mut) = network.find_device_mut(&cur_key) {
                    if !evaluate_acl(cur_mut, &in_acl, proto, cur_src_ip, dest_ip) {
                        return TracePathResult {
                            reached_device: None,
                            hops,
                            links,
                            hop_links,
                            failed_at: Some(cur_key),
                            diagnostics: vec![format!(
                                "The destination address {} was blocked by inbound access list {} on {} {}.",
                                dest_ip,
                                in_acl,
                                cur_dev.hostname(),
                                in_if
                            )],
                            blocked_by_acl: true,
                            ttl_exceeded: false,
                        };
                    }
                }
            }
        }

        // Did we reach the destination device?
        if cur_key != *source_key && device_owns_ip(network, &cur_dev, dest_ip) {
            return TracePathResult {
                reached_device: Some(cur_key),
                hops,
                links,
                hop_links,
                failed_at: None,
                diagnostics: Vec::new(),
                blocked_by_acl: false,
                ttl_exceeded: false,
            };
        }

        // Determine outgoing interface & next-hop IP
        let (out_if, next_hop_ip, out_vlan) = if is_l3_router(&cur_dev) {
            let routes = tables.get(&cur_key).map(|v| v.as_slice()).unwrap_or(&[]);
            let Some(route) = lookup_route(routes, dest_ip) else {
                let msg = if !dest_exists {
                    format!(
                        "The desired IP address of {} was not found. None of the interfaces in the current network have been configured with this IP address.",
                        dest_ip
                    )
                } else {
                    format!(
                        "Network for {} was not found in the routing table for {}.",
                        dest_ip,
                        cur_dev.display_name()
                    )
                };
                return TracePathResult {
                    reached_device: None,
                    hops,
                    links,
                    hop_links,
                    failed_at: Some(cur_key),
                    diagnostics: vec![msg],
                    blocked_by_acl: false,
                    ttl_exceeded: false,
                };
            };
            let Some(oif) = route.out_interface.clone() else {
                return TracePathResult {
                    reached_device: None,
                    hops,
                    links,
                    hop_links,
                    failed_at: Some(cur_key),
                    diagnostics: vec![format!(
                        "No active outgoing interface for route to {} on {}.",
                        dest_ip,
                        cur_dev.hostname()
                    )],
                    blocked_by_acl: false,
                    ttl_exceeded: false,
                };
            };
            // Resolve sub-interface parent physical interface and VLAN
            let (phys_if, vid) = if let Some((base, _)) = oif.split_once('.') {
                let vlan = cur_dev
                    .find_interface(base)
                    .and_then(|ic| ic.sub_interfaces.get(&oif))
                    .and_then(|s| s.vlan_id)
                    .unwrap_or(1);
                (base.to_string(), vlan)
            } else {
                let vlan = cur_dev
                    .find_interface(&oif)
                    .and_then(|ic| ic.vlan_id)
                    .unwrap_or(1);
                (oif.clone(), vlan)
            };
            let nh = route
                .next_hop
                .as_deref()
                .and_then(parse_ipv4)
                .unwrap_or(dest_ip);
            (phys_if, nh, vid)
        } else {
            // Host or L2 Switch: check local subnet or default gateway
            let Some((ifname, my_ip, my_mask, gw, vid)) = host_or_switch_egress(&cur_dev) else {
                return TracePathResult {
                    reached_device: None,
                    hops,
                    links,
                    hop_links,
                    failed_at: Some(cur_key),
                    diagnostics: vec!["No active IP interface configured on source device.".into()],
                    blocked_by_acl: false,
                    ttl_exceeded: false,
                };
            };
            if ip_in_subnet(dest_ip, lw_core::network_address(my_ip, my_mask), my_mask) {
                (ifname, dest_ip, vid)
            } else if let Some(gateway) = gw {
                (ifname, gateway, vid)
            } else {
                return TracePathResult {
                    reached_device: None,
                    hops,
                    links,
                    hop_links,
                    failed_at: Some(cur_key),
                    diagnostics: vec![format!(
                        "The destination address {} is not in a connected network and no default gateway is set on {}.",
                        dest_ip,
                        cur_dev.hostname()
                    )],
                    blocked_by_acl: false,
                    ttl_exceeded: false,
                };
            }
        };

        // Check outbound ACL & NAT on routers
        if is_l3_router(&cur_dev) {
            if let Some(out_acl) = cur_dev
                .find_interface(&out_if)
                .and_then(|i| i.ip_out_acl.clone())
            {
                if let Some(cur_mut) = network.find_device_mut(&cur_key) {
                    if !evaluate_acl(cur_mut, &out_acl, proto, cur_src_ip, dest_ip) {
                        return TracePathResult {
                            reached_device: None,
                            hops,
                            links,
                            hop_links,
                            failed_at: Some(cur_key),
                            diagnostics: vec![format!(
                                "The destination address {} was blocked by outbound access list {} on {} {}.",
                                dest_ip,
                                out_acl,
                                cur_dev.hostname(),
                                out_if
                            )],
                            blocked_by_acl: true,
                            ttl_exceeded: false,
                        };
                    }
                }
            }
            if let Some(in_if) = &incoming_if {
                if let Some(cur_mut) = network.find_device_mut(&cur_key) {
                    let pname = match proto {
                        TrafficProto::Icmp => "icmp",
                        TrafficProto::Tcp(_) => "tcp",
                        TrafficProto::Ip => "ip",
                    };
                    cur_src_ip =
                        apply_nat_inside_to_outside(cur_mut, in_if, &out_if, cur_src_ip, dest_ip, pname);
                }
            }
        }

        // Find L2 neighbor that owns `next_hop_ip`
        let candidates = find_l2_reachable_endpoints(network, &cur_key, &out_if, out_vlan);
        let mut next_target: Option<(DeviceKey, String, Vec<PacketLinkHop>)> = None;
        for ep in &candidates {
            let Some(pdev) = network.find_device(&ep.device_key) else {
                continue;
            };
            if device_interface_owns_ip(pdev, &ep.interface, ep.sub_interface.as_deref(), next_hop_ip)
                || (pdev.kind.is_switch() && device_owns_ip(network, pdev, next_hop_ip))
            {
                next_target = Some((
                    ep.device_key.clone(),
                    ep.interface.clone(),
                    ep.link_path.clone(),
                ));
                break;
            }
        }

        let Some((nkey, nif, seg_links)) = next_target else {
            // Still record outbound packet on current device so Net Packet Monitor shows the attempt!
            packets.push(PacketRecord {
                network_name: network.name.clone(),
                device_label: cur_dev.display_name(),
                interface: format!("OUT - {}", out_if),
                packet_type: pkt_type,
                detail: format!("{} -> {}", cur_src_ip, dest_ip),
                timestamp: ts.to_string(),
            });
            let msg = if candidates.is_empty() {
                format!(
                    "No active Layer-2 link available from {} interface {} (check cable, shutdown status, clock rate, encapsulation, or VLAN).",
                    cur_dev.hostname(),
                    out_if
                )
            } else if !dest_exists {
                format!(
                    "The desired IP address of {} was not found. None of the interfaces in the current network have been configured with this IP address.",
                    dest_ip
                )
            } else {
                format!(
                    "Next hop {} was unreachable from {} {} (check subnet masks, VLANs, or default gateway).",
                    next_hop_ip,
                    cur_dev.hostname(),
                    out_if
                )
            };
            return TracePathResult {
                reached_device: None,
                hops,
                links,
                hop_links,
                failed_at: Some(cur_key),
                diagnostics: vec![msg],
                blocked_by_acl: false,
                ttl_exceeded: false,
            };
        };

        // Emit authentic OUT + IN PacketRecord for EVERY physical cable traversed (including L2 Switches!)
        for lh in &seg_links {
            let from_label = network
                .find_device(&lh.from_device)
                .map(|d| d.display_name())
                .unwrap_or_else(|| lh.from_device.display_label());
            let to_label = network
                .find_device(&lh.to_device)
                .map(|d| d.display_name())
                .unwrap_or_else(|| lh.to_device.display_label());
            packets.push(PacketRecord {
                network_name: network.name.clone(),
                device_label: from_label,
                interface: format!("OUT - {}", lh.from_port),
                packet_type: pkt_type,
                detail: format!("{} -> {}", cur_src_ip, dest_ip),
                timestamp: ts.to_string(),
            });
            packets.push(PacketRecord {
                network_name: network.name.clone(),
                device_label: to_label,
                interface: format!("IN  - {}", lh.to_port),
                packet_type: pkt_type,
                detail: format!("{} -> {}", cur_src_ip, dest_ip),
                timestamp: ts.to_string(),
            });
        }
        links.extend(seg_links);
        hop_links.push(links.clone());

        // Populate ARP cache on current device
        if let Some(peer_mac) = network.find_device(&nkey).map(|d| d.mac_address.clone()) {
            if let Some(cur_mut) = network.find_device_mut(&cur_key) {
                cur_mut.arp_cache.insert(next_hop_ip.to_string(), peer_mac);
            }
        }

        hops.push((nkey.clone(), nif.clone(), next_hop_ip));
        cur_key = nkey;
        incoming_if = Some(nif);

        if ttl == 15 {
            return TracePathResult {
                reached_device: None,
                hops,
                links,
                hop_links,
                failed_at: Some(cur_key),
                diagnostics: vec!["Time to live expired on a packet.".into()],
                blocked_by_acl: false,
                ttl_exceeded: true,
            };
        }
    }

    TracePathResult {
        reached_device: None,
        hops,
        links,
        hop_links,
        failed_at: Some(cur_key),
        diagnostics: vec!["Packet forwarding terminated unexpectedly.".into()],
        blocked_by_acl: false,
        ttl_exceeded: false,
    }
}

fn device_owns_ip(network: &Network, dev: &Device, target: Ipv4Addr) -> bool {
    device_active_l3_subnets(network, dev)
        .into_iter()
        .any(|(_, ip, _, _)| ip == target)
}

fn device_interface_owns_ip(
    dev: &Device,
    ifname: &str,
    sub_if: Option<&str>,
    target: Ipv4Addr,
) -> bool {
    let Some(ic) = dev.find_interface(ifname) else {
        return false;
    };
    if ic.shutdown {
        return false;
    }
    if let Some(sname) = sub_if {
        if let Some(sub) = ic.sub_interfaces.get(sname) {
            if !sub.shutdown
                && sub.primary_ip.ip_address.as_deref().and_then(parse_ipv4) == Some(target)
            {
                return true;
            }
        }
    }
    if ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4) == Some(target) {
        return true;
    }
    if ic.secondary_ip.ip_address.as_deref().and_then(parse_ipv4) == Some(target) {
        return true;
    }
    for sub in ic.sub_interfaces.values() {
        if !sub.shutdown
            && sub.primary_ip.ip_address.as_deref().and_then(parse_ipv4) == Some(target)
        {
            return true;
        }
    }
    false
}

fn pick_source_ip(
    network: &Network,
    tables: Option<&std::collections::BTreeMap<DeviceKey, Vec<RouteEntry>>>,
    dev: &Device,
    dest_ip: Ipv4Addr,
) -> Option<Ipv4Addr> {
    // Cisco IOS rule: router uses the IP address of the outgoing interface selected by routing table
    if is_l3_router(dev) {
        if let Some(tab) = tables.and_then(|t| t.get(&dev.key())) {
            if let Some(route) = lookup_route(tab, dest_ip) {
                if let Some(oif) = &route.out_interface {
                    if let Some((base, _)) = oif.split_once('.') {
                        if let Some(ip) = dev
                            .find_interface(base)
                            .and_then(|ic| ic.sub_interfaces.get(oif))
                            .and_then(|s| s.primary_ip.ip_address.as_deref())
                            .and_then(parse_ipv4)
                        {
                            return Some(ip);
                        }
                    } else if let Some(ip) = dev
                        .find_interface(oif)
                        .and_then(|ic| ic.primary_ip.ip_address.as_deref())
                        .and_then(parse_ipv4)
                    {
                        return Some(ip);
                    }
                }
            }
        }
    }
    let subnets = device_active_l3_subnets(network, dev);
    // Prefer an IP on the same subnet as dest_ip
    for (_, ip, mask, _) in &subnets {
        if same_subnet(*ip, *mask, dest_ip, *mask) {
            return Some(*ip);
        }
    }
    subnets.first().map(|(_, ip, _, _)| *ip)
}

fn host_or_switch_egress(dev: &Device) -> Option<(String, Ipv4Addr, Ipv4Addr, Option<Ipv4Addr>, u16)> {
    if dev.kind == DeviceKind::Host {
        let ic = dev.find_interface("E0/0")?;
        if ic.shutdown {
            return None;
        }
        let ip = ic.primary_ip.ip_address.as_deref().and_then(parse_ipv4)?;
        let mask = ic.primary_ip.subnet_mask.as_deref().and_then(parse_ipv4)?;
        let gw = ic.primary_ip.default_gateway.as_deref().and_then(parse_ipv4);
        return Some(("E0/0".into(), ip, mask, gw, ic.vlan_id.unwrap_or(1)));
    }
    // Switch management egress via first UP interface
    let ip_cfg = dev
        .running_config
        .vlans
        .get(&1)
        .filter(|v| v.ip_config.ip_address.is_some())
        .map(|v| &v.ip_config)
        .unwrap_or(&dev.running_config.switch_ip);
    let ip = ip_cfg.ip_address.as_deref().and_then(parse_ipv4)?;
    let mask = ip_cfg.subnet_mask.as_deref().and_then(parse_ipv4)?;
    let gw = ip_cfg.default_gateway.as_deref().and_then(parse_ipv4);
    let up_if = dev
        .running_interfaces
        .values()
        .find(|i| !i.shutdown)
        .map(|i| i.name.clone())?;
    Some((up_if, ip, mask, gw, 1))
}

fn save_ping_errors(network: &mut Network, dev_key: &DeviceKey, errs: Vec<String>) {
    if let Some(d) = network.find_device_mut(dev_key) {
        d.ping_errors = errs;
    }
}
