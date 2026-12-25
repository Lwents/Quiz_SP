use lw_contracts::{
    CommandOutput, ConsoleSessionState, Device, DeviceConfig, DeviceKey, DeviceKind,
    InterfaceConfig, InterfaceKind, Network, RouteSource, SimulationOps,
};
use lw_core::{
    current_ios_clock, format_ios_password, format_ios_secret, mask_to_prefix, parse_ipv4,
};

use crate::{invalid_input, prefix_match};

pub fn handle_show(
    network: &Network,
    session: &ConsoleSessionState,
    args: &[&str],
    privileged: bool,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    if args.is_empty() {
        return invalid_input("show");
    }
    let Some(dev) = network.find_device(&session.device_key) else {
        return CommandOutput::default();
    };
    let a0 = args[0];

    let text = if prefix_match(a0, "running-config") || prefix_match(a0, "configuration") {
        if !privileged {
            return invalid_input(&format!("show {}", args.join(" ")));
        }
        format_config(dev, &dev.running_config, &dev.running_interfaces, "Running")
    } else if prefix_match(a0, "startup-config") {
        if !privileged {
            return invalid_input(&format!("show {}", args.join(" ")));
        }
        match (&dev.startup_config, &dev.startup_interfaces) {
            (Some(sc), Some(si)) if !dev.running_config.get_bool("IS_CONFIG_ERASED", false) => {
                format_config(dev, sc, si, "Startup")
            }
            _ => "startup-config is not present\n".into(),
        }
    } else if prefix_match(a0, "version") {
        format_show_version(dev)
    } else if prefix_match(a0, "ip") {
        handle_show_ip(network, dev, &args[1..], sim)
    } else if prefix_match(a0, "interfaces") {
        format_show_interfaces(network, dev, &args[1..])
    } else if prefix_match(a0, "cdp") {
        format_show_cdp(network, dev, &args[1..], sim)
    } else if prefix_match(a0, "vlan") {
        format_show_vlan(dev)
    } else if prefix_match(a0, "vtp") {
        format_show_vtp(dev)
    } else if prefix_match(a0, "mac-address-table") || prefix_match(a0, "mac") {
        format_show_mac_table(dev)
    } else if prefix_match(a0, "access-lists") {
        format_show_acls(dev, args.get(1).copied())
    } else if prefix_match(a0, "spanning-tree") {
        format_show_stp(dev)
    } else if prefix_match(a0, "frame-relay") {
        format_show_frame_relay(dev, args.get(1).copied().unwrap_or("pvc"))
    } else if prefix_match(a0, "controllers") {
        format_show_controllers(network, dev, &args[1..])
    } else if prefix_match(a0, "flash") {
        format_show_flash(dev)
    } else if prefix_match(a0, "arp") {
        show_arp(network, &session.device_key)
    } else if prefix_match(a0, "hosts") {
        format_show_hosts(dev)
    } else if prefix_match(a0, "history") {
        session
            .history
            .iter()
            .map(|h| format!("  {}\n", h))
            .collect::<String>()
    } else if prefix_match(a0, "clock") {
        format!("{}\n", current_ios_clock())
    } else if prefix_match(a0, "users") {
        format!(
            "    Line       User       Host(s)              Idle       Location\n*  0 con 0                idle                 00:00:00\n"
        )
    } else if prefix_match(a0, "sessions") {
        if session.telnet_sessions.is_empty() {
            "% No connections open\n".into()
        } else {
            let mut s = "Conn Host                Address             Byte  Idle Conn Name\n".to_string();
            for (i, h) in session.telnet_sessions.iter().enumerate() {
                s.push_str(&format!("{:<4} {:<19} {:<19} 0     0    {}\n", i + 1, h, h, h));
            }
            s
        }
    } else if prefix_match(a0, "terminal") {
        format!(
            "Line 0, Location: \"\", Type: \"\"\nLength: 24 lines, Width: 80 columns\nHistory is enabled, history size is {}.\nEditing is {}.\n",
            session.history_limit,
            if session.terminal_editing { "enabled" } else { "disabled" }
        )
    } else if prefix_match(a0, "protocols") {
        format_show_protocols(network, dev)
    } else if prefix_match(a0, "port-security") {
        format_show_port_security(dev)
    } else if prefix_match(a0, "trunk") {
        format_show_trunk(dev)
    } else {
        return invalid_input(&format!("show {}", args.join(" ")));
    };

    CommandOutput {
        text,
        ..Default::default()
    }
}

fn handle_show_ip(
    network: &Network,
    dev: &Device,
    args: &[&str],
    sim: &dyn SimulationOps,
) -> String {
    if args.is_empty() {
        return format!(
            "IP Address: {}\nSubnet Mask: {}\nDefault Gateway: {}\n",
            dev.running_config.switch_ip.ip_address.as_deref().unwrap_or("0.0.0.0"),
            dev.running_config.switch_ip.subnet_mask.as_deref().unwrap_or("0.0.0.0"),
            dev.running_config.switch_ip.default_gateway.as_deref().unwrap_or("0.0.0.0")
        );
    }
    let sub = args[0];
    if prefix_match(sub, "route") {
        format_show_ip_route(network, dev, args.get(1).copied(), sim)
    } else if prefix_match(sub, "interface") {
        if args.get(1).map(|a| prefix_match(a, "brief")).unwrap_or(false) {
            format_show_ip_int_brief(network, dev)
        } else {
            format_show_interfaces(network, dev, &args[1..])
        }
    } else if prefix_match(sub, "protocols") {
        format_show_ip_protocols(dev)
    } else if prefix_match(sub, "ospf") {
        format_show_ip_ospf(dev, args.get(1).copied())
    } else if prefix_match(sub, "eigrp") {
        format_show_ip_eigrp(dev, args.get(1).copied())
    } else if prefix_match(sub, "nat") {
        format_show_ip_nat(dev, args.get(1).copied().unwrap_or("translations"))
    } else if prefix_match(sub, "access-lists") {
        format_show_acls(dev, args.get(1).copied())
    } else if prefix_match(sub, "arp") {
        show_arp(network, &dev.key())
    } else if prefix_match(sub, "dhcp") {
        let mut s = "IP address       Hardware address        Lease expiration        Type\n".to_string();
        for (ip, mac) in &dev.running_config.dhcp_bindings {
            s.push_str(&format!("{:<16} {:<23} Infinite                Automatic\n", ip, mac));
        }
        s
    } else if prefix_match(sub, "rip") {
        format_show_ip_route(network, dev, Some("rip"), sim)
    } else if prefix_match(sub, "bgp") {
        if let Some(bgp) = &dev.running_config.protocols.bgp {
            format!(
                "BGP router identifier {}, local AS number {}\nNeighbors: {}\n",
                dev.hostname(),
                bgp.autonomous_system,
                bgp.neighbors.join(", ")
            )
        } else {
            "% BGP not active\n".into()
        }
    } else {
        format!("% Invalid show ip subcommand '{}'\n", sub)
    }
}

fn format_config(
    dev: &Device,
    cfg: &DeviceConfig,
    ifaces: &std::collections::BTreeMap<String, InterfaceConfig>,
    label: &str,
) -> String {
    let encrypt = cfg.get_bool("PWD_ENCRYPTION", false);
    let mut out = format!("Building configuration...\n\nCurrent configuration ({}):\n!\nversion 12.2\n", label);
    if encrypt {
        out.push_str("service password-encryption\n");
    } else {
        out.push_str("no service password-encryption\n");
    }
    out.push_str("!\n");
    out.push_str(&format!("hostname {}\n!\n", dev.hostname()));

    if let Some(sec) = cfg.get_string("ENABLE_SECRET") {
        out.push_str(&format!("enable secret {}\n", format_ios_secret(sec)));
    }
    if let Some(pw) = cfg.get_string("ENABLE_PASSWORD") {
        out.push_str(&format!("enable password {}\n", format_ios_password(pw, encrypt)));
    }
    if cfg.get_bool("IS_IP_SUBNETZERO", true) {
        out.push_str("ip subnet-zero\n");
    }
    if !cfg.get_bool("IP_DOMAIN_LOOKUP", true) {
        out.push_str("no ip domain-lookup\n");
    }
    if dev.kind == DeviceKind::Switch3550 && cfg.get_bool("IS_IP_ROUTING", false) {
        out.push_str("ip routing\n");
    }
    if cfg.frame_relay_switching {
        out.push_str("frame-relay switching\n");
    }
    for (u, p) in &cfg.usernames {
        out.push_str(&format!("username {} password {}\n", u, format_ios_password(p, encrypt)));
    }
    for (host, ips) in &cfg.ip_host_map {
        out.push_str(&format!("ip host {} {}\n", host, ips.join(" ")));
    }
    for (lo, hi) in &cfg.dhcp_excluded {
        out.push_str(&format!("ip dhcp excluded-address {} {}\n", lo, hi));
    }
    for pool in cfg.dhcp_pools.values() {
        out.push_str(&format!("ip dhcp pool {}\n", pool.name));
        if let (Some(n), Some(m)) = (&pool.network_number, &pool.network_mask) {
            out.push_str(&format!(" network {} {}\n", n, m));
        }
        if let Some(gw) = &pool.default_router {
            out.push_str(&format!(" default-router {}\n", gw));
        }
        if let Some(dns) = &pool.dns_server {
            out.push_str(&format!(" dns-server {}\n", dns));
        }
    }
    out.push_str("!\n");

    for ic in ifaces.values() {
        out.push_str(&format!("interface {}\n", full_iface_name(&ic.name)));
        if let Some(desc) = &ic.description {
            out.push_str(&format!(" description {}\n", desc));
        }
        if let (Some(ip), Some(mask)) = (&ic.primary_ip.ip_address, &ic.primary_ip.subnet_mask) {
            out.push_str(&format!(" ip address {} {}\n", ip, mask));
        } else if dev.kind == DeviceKind::Router2600 {
            out.push_str(" no ip address\n");
        }
        if let Some(in_acl) = &ic.ip_in_acl {
            out.push_str(&format!(" ip access-group {} in\n", in_acl));
        }
        if let Some(out_acl) = &ic.ip_out_acl {
            out.push_str(&format!(" ip access-group {} out\n", out_acl));
        }
        if let Some(ni) = ic.nat_inside {
            out.push_str(if ni { " ip nat inside\n" } else { " ip nat outside\n" });
        }
        if ic.kind == InterfaceKind::Serial {
            if ic.encapsulation != lw_contracts::Encapsulation::Hdlc {
                out.push_str(&format!(" encapsulation {}\n", ic.encapsulation.as_str()));
            }
            if ic.using_chap_auth {
                out.push_str(" ppp authentication chap\n");
            }
            if let Some(cr) = ic.clock_rate {
                out.push_str(&format!(" clock rate {}\n", cr));
            }
            if let Some(bw) = ic.bandwidth {
                out.push_str(&format!(" bandwidth {}\n", bw));
            }
            for r in &ic.frame_relay_routes {
                out.push_str(&format!(
                    " frame-relay route {} interface {} {}\n",
                    r.incoming_dlci, r.outgoing_port, r.outgoing_dlci
                ));
            }
        }
        if dev.kind.is_switch() {
            if let Some(vid) = ic.vlan_id {
                if vid != 1 {
                    out.push_str(&format!(" switchport access vlan {}\n", vid));
                }
            }
            if ic.trunk_mode == lw_contracts::TrunkMode::On {
                out.push_str(" switchport mode trunk\n");
            }
            if ic.port_fast {
                out.push_str(" spanning-tree portfast\n");
            }
        }
        if ic.shutdown {
            out.push_str(" shutdown\n");
        }
        out.push_str("!\n");

        for sub in ic.sub_interfaces.values() {
            out.push_str(&format!("interface {}\n", full_iface_name(&sub.name)));
            if let (Some(enc), Some(vid)) = (sub.trunk_encapsulation, sub.vlan_id) {
                let ename = match enc {
                    lw_contracts::TrunkEncapsulation::Isl => "isl",
                    _ => "dot1Q",
                };
                out.push_str(&format!(" encapsulation {} {}\n", ename, vid));
            }
            if let (Some(ip), Some(mask)) = (&sub.primary_ip.ip_address, &sub.primary_ip.subnet_mask) {
                out.push_str(&format!(" ip address {} {}\n", ip, mask));
            }
            if let Some(dlci) = sub.dlci {
                out.push_str(&format!(" frame-relay interface-dlci {}\n", dlci));
            }
            out.push_str("!\n");
        }
    }

    if dev.kind.is_switch() {
        for v in cfg.vlans.values() {
            if let (Some(ip), Some(mask)) = (&v.ip_config.ip_address, &v.ip_config.subnet_mask) {
                out.push_str(&format!("interface Vlan{}\n ip address {} {}\n", v.id, ip, mask));
                if v.id == 1 && cfg.get_bool("IS_INTERFACE_VLAN1_SHUTDOWN", false) {
                    out.push_str(" shutdown\n");
                }
                out.push_str("!\n");
            }
        }
        if let Some(gw) = &cfg.switch_ip.default_gateway {
            out.push_str(&format!("ip default-gateway {}\n!\n", gw));
        }
    }

    // Routing protocols
    if let Some(rip) = &cfg.protocols.rip {
        out.push_str("router rip\n");
        if rip.version == 2 {
            out.push_str(" version 2\n");
        }
        for n in rip.networks.values() {
            out.push_str(&format!(" network {}\n", n));
        }
        if !rip.auto_summary {
            out.push_str(" no auto-summary\n");
        }
        out.push_str("!\n");
    }
    for ig in &cfg.protocols.igrps {
        out.push_str(&format!("router igrp {}\n", ig.admin_sys));
        for n in ig.networks.values() {
            out.push_str(&format!(" network {}\n", n));
        }
        out.push_str("!\n");
    }
    for eg in &cfg.protocols.eigrps {
        out.push_str(&format!("router eigrp {}\n", eg.admin_sys));
        for n in eg.networks.values() {
            out.push_str(&format!(" network {}\n", n));
        }
        if !eg.auto_summary {
            out.push_str(" no auto-summary\n");
        }
        out.push_str("!\n");
    }
    for ospf in &cfg.protocols.ospfs {
        out.push_str(&format!("router ospf {}\n", ospf.process_id));
        for n in &ospf.networks {
            out.push_str(&format!(
                " network {} {} area {}\n",
                n.network_address, n.wildcard_address, n.area_number
            ));
        }
        out.push_str("!\n");
    }
    if let Some(bgp) = &cfg.protocols.bgp {
        out.push_str(&format!("router bgp {}\n", bgp.autonomous_system));
        for n in &bgp.networks {
            out.push_str(&format!(" network {}\n", n.network_address));
        }
        for nb in &bgp.neighbors {
            out.push_str(&format!(" neighbor {}\n", nb));
        }
        out.push_str("!\n");
    }

    if cfg.get_bool("IS_CLASSLESS", true) && dev.kind == DeviceKind::Router2600 {
        out.push_str("ip classless\n");
    }
    for r in &cfg.routing_table {
        if r.source == RouteSource::Static {
            let nh = r
                .next_hop
                .as_deref()
                .or(r.out_interface.as_deref())
                .unwrap_or("0.0.0.0");
            out.push_str(&format!(
                "ip route {} {} {}\n",
                r.destination_network, r.destination_subnet, nh
            ));
        }
    }
    for pool in cfg.nat.pools.values() {
        out.push_str(&format!(
            "ip nat pool {} {} {} netmask {}\n",
            pool.name, pool.start_ip, pool.end_ip, pool.netmask
        ));
    }
    for sr in &cfg.nat.static_rules {
        out.push_str(&format!(
            "ip nat inside source static {} {}\n",
            sr.inside_local, sr.inside_global
        ));
    }
    for dr in &cfg.nat.dynamic_rules {
        let ov = if dr.overload { " overload" } else { "" };
        if let Some(pn) = &dr.pool_name {
            out.push_str(&format!("ip nat inside source list {} pool {}{}\n", dr.acl_id, pn, ov));
        } else if let Some(ifn) = &dr.interface_name {
            out.push_str(&format!(
                "ip nat inside source list {} interface {}{}\n",
                dr.acl_id, ifn, ov
            ));
        }
    }
    for acl in cfg.access_lists.values() {
        for e in &acl.entries {
            let act = if e.is_permit { "permit" } else { "deny" };
            let proto = e.protocol.as_deref().map(|p| format!("{} ", p)).unwrap_or_default();
            let src = match (&e.source_address, &e.source_wildcard) {
                (Some(s), Some(w)) => format!("{} {}", s, w),
                (Some(s), None) => format!("host {}", s),
                _ => "any".into(),
            };
            let dst = match (&e.destination_address, &e.destination_wildcard) {
                (Some(d), Some(w)) => format!(" {} {}", d, w),
                (Some(d), None) => format!(" host {}", d),
                _ => {
                    if acl.acl_type >= 2 {
                        " any".into()
                    } else {
                        String::new()
                    }
                }
            };
            let port = e.port.as_deref().map(|p| format!(" eq {}", p)).unwrap_or_default();
            out.push_str(&format!(
                "access-list {} {} {}{}{}{}\n",
                acl.id, act, proto, src, dst, port
            ));
        }
    }
    if let Some(motd) = cfg.get_string("BANNER_MOTD") {
        out.push_str(&format!("banner motd ^C{}^C\n", motd));
    }
    out.push_str("!\nline con 0\n");
    if let Some(p) = cfg.get_string("LINE_CON_PASSWORD") {
        out.push_str(&format!(" password {}\n", format_ios_password(p, encrypt)));
    }
    if cfg.get_bool("LINE_CON_LOGIN", false) {
        out.push_str(" login\n");
    }
    out.push_str("line aux 0\n");
    if let Some(p) = cfg.get_string("LINE_AUX_PASSWORD") {
        out.push_str(&format!(" password {}\n", format_ios_password(p, encrypt)));
    }
    out.push_str("line vty 0 4\n");
    if let Some(acl) = &cfg.line_vty_acl_in {
        out.push_str(&format!(" access-class {} in\n", acl));
    }
    if let Some(p) = cfg.get_string("LINE_VTY_PASSWORD") {
        out.push_str(&format!(" password {}\n", format_ios_password(p, encrypt)));
    }
    if cfg.get_bool("LINE_VTY_LOGIN", true) {
        out.push_str(" login\n");
    }
    out.push_str("!\nend\n");
    out
}

fn format_show_version(dev: &Device) -> String {
    let reg = dev.running_config.get_int("CONFIG_REGISTER", 0x2102);
    match dev.kind {
        DeviceKind::Router2600 => format!(
            "Cisco Internetwork Operating System Software\nIOS (tm) C2600 Software (C2600-BIN-M), Version 12.2(13)T1, RELEASE SOFTWARE (fc1)\n{} uptime is 3 days, 3 hours, 3 minutes\ncisco 2621 (MPC860) processor with 27648K/5120K bytes of memory.\n2 FastEthernet/IEEE 802.3 interface(s)\n2 Serial network interface(s)\n32K bytes of non-volatile configuration memory.\n8192K bytes of processor board System flash (Read/Write)\n\nConfiguration register is 0x{:X}\n",
            dev.hostname(),
            reg
        ),
        DeviceKind::Switch1900 => format!(
            "Cisco Catalyst 1900/2820 Enterprise Edition Software\nVersion V9.00.04\nBase Ethernet Address: {}\nModel: WS-C1912-A (12 Ethernet, 2 FastEthernet)\n",
            dev.mac_address
        ),
        DeviceKind::Switch2950 => format!(
            "Cisco Internetwork Operating System Software\nIOS (tm) C2950 Software (C2950-I6Q4L2-M), Version 12.1(19)EA1c\n{} uptime is 1 day, 4 hours, 12 minutes\ncisco WS-C2950-12 (RC32300) processor with 19911K bytes of memory.\n12 FastEthernet/IEEE 802.3 interface(s)\nBase ethernet MAC Address: {}\n",
            dev.hostname(),
            dev.mac_address
        ),
        DeviceKind::Switch3550 => format!(
            "Cisco Internetwork Operating System Software\nIOS (tm) C3550 Software (C3550-I5Q3L2-M), Version 12.1(19)EA1c\n{} uptime is 1 day, 4 hours, 12 minutes\ncisco WS-C3550-12G (PowerPC) processor with 65526K/8192K bytes of memory.\n10 FastEthernet/IEEE 802.3 interface(s)\nBase ethernet MAC Address: {}\n",
            dev.hostname(),
            dev.mac_address
        ),
        _ => format!("LwRouterSlim Device {} ({})\n", dev.hostname(), dev.kind.display_type()),
    }
}

fn format_show_ip_route(
    network: &Network,
    dev: &Device,
    filter: Option<&str>,
    sim: &dyn SimulationOps,
) -> String {
    let routes = sim.compute_routing_table(network, &dev.key());
    let mut out = String::from(
        "Codes: C - connected, S - static, I - IGRP, R - RIP, M - mobile, B - BGP\n       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area\n       i - IS-IS, * - candidate default\n\n",
    );
    if let Some(def) = routes.iter().find(|r| r.destination_network == "0.0.0.0") {
        out.push_str(&format!(
            "Gateway of last resort is {} to network 0.0.0.0\n\n",
            def.next_hop.as_deref().unwrap_or("0.0.0.0")
        ));
    } else {
        out.push_str("Gateway of last resort is not set\n\n");
    }

    for r in &routes {
        if let Some(f) = filter {
            let fl = f.to_ascii_lowercase();
            let keep = match fl.as_str() {
                "connected" => r.source == RouteSource::Connected,
                "static" => r.source == RouteSource::Static,
                "rip" => r.source == RouteSource::Rip,
                "igrp" => r.source == RouteSource::Igrp,
                "eigrp" => r.source == RouteSource::Eigrp,
                "ospf" => r.source == RouteSource::Ospf,
                "bgp" => r.source == RouteSource::Bgp,
                _ => r.destination_network.starts_with(f),
            };
            if !keep {
                continue;
            }
        }
        let pref = parse_ipv4(&r.destination_subnet)
            .map(mask_to_prefix)
            .unwrap_or(24);
        let star = if r.is_default_candidate { "*" } else { " " };
        if r.source == RouteSource::Connected {
            out.push_str(&format!(
                "{}{}   {}/{} is directly connected, {}\n",
                r.source.code(),
                star,
                r.destination_network,
                pref,
                r.out_interface.as_deref().unwrap_or("")
            ));
        } else {
            out.push_str(&format!(
                "{}{}   {}/{} [{}/{}] via {}{}\n",
                r.source.code(),
                star,
                r.destination_network,
                pref,
                r.admin_distance,
                r.metric,
                r.next_hop.as_deref().unwrap_or("0.0.0.0"),
                r.out_interface
                    .as_deref()
                    .map(|i| format!(", {}", i))
                    .unwrap_or_default()
            ));
        }
    }
    out
}

fn format_show_ip_int_brief(network: &Network, dev: &Device) -> String {
    let mut out = format!(
        "{:<24} {:<16} {:<6} {:<8} {:<22} {}\n",
        "Interface", "IP-Address", "OK?", "Method", "Status", "Protocol"
    );
    let key = dev.key();
    for ic in dev.running_interfaces.values() {
        let ip = ic.primary_ip.ip_address.as_deref().unwrap_or("unassigned");
        let connected = ic.kind == InterfaceKind::Loopback || network.is_port_connected(&key, &ic.name);
        let (st, proto) = if ic.shutdown {
            ("administratively down", "down")
        } else if connected {
            ("up", "up")
        } else {
            ("down", "down")
        };
        out.push_str(&format!(
            "{:<24} {:<16} YES    manual   {:<22} {}\n",
            full_iface_name(&ic.name),
            ip,
            st,
            proto
        ));
        for sub in ic.sub_interfaces.values() {
            let sip = sub.primary_ip.ip_address.as_deref().unwrap_or("unassigned");
            out.push_str(&format!(
                "{:<24} {:<16} YES    manual   {:<22} {}\n",
                full_iface_name(&sub.name),
                sip,
                if sub.shutdown { "administratively down" } else { st },
                if sub.shutdown { "down" } else { proto }
            ));
        }
    }
    out
}

fn format_show_interfaces(network: &Network, dev: &Device, args: &[&str]) -> String {
    let filter = args.join("").to_ascii_uppercase();
    let key = dev.key();
    let mut out = String::new();
    for ic in dev.running_interfaces.values() {
        if !filter.is_empty()
            && lw_contracts::normalize_iface_key(&ic.name) != lw_contracts::normalize_iface_key(&filter)
        {
            continue;
        }
        let connected = ic.kind == InterfaceKind::Loopback || network.is_port_connected(&key, &ic.name);
        let (st, proto) = if ic.shutdown {
            ("administratively down", "down")
        } else if connected {
            ("up", "up")
        } else {
            ("down", "down")
        };
        out.push_str(&format!(
            "{} is {}, line protocol is {}\n",
            full_iface_name(&ic.name),
            st,
            proto
        ));
        if let Some(desc) = &ic.description {
            out.push_str(&format!("  Description: {}\n", desc));
        }
        if let (Some(ip), Some(mask)) = (&ic.primary_ip.ip_address, &ic.primary_ip.subnet_mask) {
            let pref = parse_ipv4(mask).map(mask_to_prefix).unwrap_or(24);
            out.push_str(&format!("  Internet address is {}/{}\n", ip, pref));
        }
        let bw = ic.bandwidth.unwrap_or(match ic.kind {
            InterfaceKind::FastEthernet => 100_000,
            InterfaceKind::Ethernet => 10_000,
            InterfaceKind::Serial => 1544,
            InterfaceKind::Loopback => 8_000_000,
        });
        out.push_str(&format!(
            "  MTU 1500 bytes, BW {} Kbit, DLY 100 usec\n  Encapsulation {}, loopback not set\n",
            bw,
            if ic.kind == InterfaceKind::Serial {
                ic.encapsulation.as_str().to_ascii_uppercase()
            } else {
                "ARPA".into()
            }
        ));
        if ic.kind == InterfaceKind::Serial {
            out.push_str(&format!(
                "  LMI type {}, Frame-Relay role {}, Clock rate {}\n",
                ic.lmi_type.as_str(),
                ic.frame_interface_type.as_str(),
                ic.clock_rate
                    .map(|c| c.to_string())
                    .unwrap_or_else(|| "none".into())
            ));
        }
    }
    if out.is_empty() {
        out = "% Interface not found.\n".into();
    }
    out
}

fn format_show_cdp(
    network: &Network,
    dev: &Device,
    args: &[&str],
    sim: &dyn SimulationOps,
) -> String {
    if !dev.running_config.get_bool("IS_CDP_RUNNING", true) {
        return "% CDP is not enabled\n".into();
    }
    if args.is_empty() {
        return format!(
            "Global CDP information:\n        Sending CDP packets every {} seconds\n        Sending a holdtime value of {} seconds\n",
            dev.running_config.get_int("CDP_TIMER", 60),
            dev.running_config.get_int("CDP_HOLDTIME", 180)
        );
    }
    if prefix_match(args[0], "traffic") {
        return format!(
            "CDP counters:\n        Total packets output: {}, Input: {}\n",
            dev.running_config.get_int("CDP_PACKETS_OUTPUT_COUNTER", 10),
            dev.running_config.get_int("CDP_PACKETS_INPUT_COUNTER", 10)
        );
    }
    let neighbors = sim.cdp_neighbors(network, &dev.key());
    let detail = args.iter().any(|a| prefix_match(a, "detail") || *a == "*");
    if detail {
        let mut out = String::new();
        for n in neighbors {
            out.push_str(&format!(
                "-------------------------\nDevice ID: {}\nEntry address(es):\n  IP address: {}\nPlatform: {}, Capabilities: {}\nInterface: {},  Port ID (outgoing port): {}\nHoldtime : {} sec\n",
                n.device_id,
                n.ip_address.as_deref().unwrap_or("unassigned"),
                n.platform,
                n.capability,
                n.local_interface,
                n.port_id,
                n.holdtime
            ));
        }
        return if out.is_empty() {
            "No CDP neighbors found.\n".into()
        } else {
            out
        };
    }

    let mut out = String::from(
        "Capability Codes: R - Router, T - Trans Bridge, S - Switch, H - Host, I - IGMP\n\nDevice ID        Local Intrfce     Holdtme    Capability  Platform  Port ID\n",
    );
    for n in neighbors {
        out.push_str(&format!(
            "{:<16} {:<17} {:<10} {:<11} {:<9} {}\n",
            n.device_id, n.local_interface, n.holdtime, n.capability, n.platform, n.port_id
        ));
    }
    out
}

fn format_show_ip_protocols(dev: &Device) -> String {
    let p = &dev.running_config.protocols;
    let mut out = String::new();
    if let Some(rip) = &p.rip {
        out.push_str(&format!(
            "Routing Protocol is \"rip\"\n  Sending updates every 30 seconds\n  Invalid after 180 seconds, hold down 180, flushed after 240\n  Default version control: send version {}, receive {}\n  Automatic network summarization is {}\n  Routing for Networks:\n",
            rip.version,
            if rip.version == 2 { "2" } else { "any version" },
            if rip.auto_summary { "in effect" } else { "not in effect" }
        ));
        for n in rip.networks.values() {
            out.push_str(&format!("    {}\n", n));
        }
        out.push_str("  Distance: (default is 120)\n\n");
    }
    for ig in &p.igrps {
        out.push_str(&format!(
            "Routing Protocol is \"igrp {}\"\n  Sending updates every 90 seconds\n  Routing for Networks:\n",
            ig.admin_sys
        ));
        for n in ig.networks.values() {
            out.push_str(&format!("    {}\n", n));
        }
        out.push_str("  Distance: (default is 100)\n\n");
    }
    for eg in &p.eigrps {
        out.push_str(&format!(
            "Routing Protocol is \"eigrp {}\"\n  Automatic network summarization is {}\n  Routing for Networks:\n",
            eg.admin_sys,
            if eg.auto_summary { "in effect" } else { "not in effect" }
        ));
        for n in eg.networks.values() {
            out.push_str(&format!("    {}\n", n));
        }
        out.push_str("  Distance: internal 90 external 170\n\n");
    }
    for o in &p.ospfs {
        out.push_str(&format!(
            "Routing Protocol is \"ospf {}\"\n  Routing for Networks:\n",
            o.process_id
        ));
        for n in &o.networks {
            out.push_str(&format!(
                "    {} {} area {}\n",
                n.network_address, n.wildcard_address, n.area_number
            ));
        }
        out.push_str("  Distance: (default is 110)\n\n");
    }
    if out.is_empty() {
        out.push_str("No dynamic routing protocols are currently active.\n");
    }
    out
}

fn format_show_ip_ospf(dev: &Device, sub: Option<&str>) -> String {
    if dev.running_config.protocols.ospfs.is_empty() {
        return "% OSPF is not enabled.\n".into();
    }
    match sub.unwrap_or("") {
        s if prefix_match(s, "neighbor") => {
            let mut out = String::from("Neighbor ID     Pri   State           Dead Time   Address         Interface\n");
            for nb in &dev.running_config.ospf_lsa_db.neighbors {
                out.push_str(&format!(
                    "{:<15} {:<5} {:<15} 00:00:35    {:<15} {}\n",
                    nb.neighbor_id, nb.priority, nb.state, nb.ip_address, nb.interface
                ));
            }
            out
        }
        s if prefix_match(s, "database") => {
            format!(
                "            OSPF Router with ID ({})\n\n  DR: {}\n  BDR: {}\n  Active Neighbors: {}\n",
                dev.hostname(),
                dev.running_config.ospf_lsa_db.dr.as_deref().unwrap_or("none"),
                dev.running_config.ospf_lsa_db.bdr.as_deref().unwrap_or("none"),
                dev.running_config.ospf_lsa_db.neighbors.len()
            )
        }
        _ => {
            let mut out = String::new();
            for o in &dev.running_config.protocols.ospfs {
                out.push_str(&format!(
                    "Routing Process \"ospf {}\" with ID {}\n  Configured networks: {}\n",
                    o.process_id,
                    dev.hostname(),
                    o.networks.len()
                ));
            }
            out
        }
    }
}

fn format_show_ip_eigrp(dev: &Device, sub: Option<&str>) -> String {
    if dev.running_config.protocols.eigrps.is_empty() {
        return "% EIGRP is not active.\n".into();
    }
    let as_n = dev.running_config.protocols.eigrps[0].admin_sys;
    format!(
        "IP-EIGRP {} ({}) — {} configured network(s)\n",
        sub.unwrap_or("neighbors"),
        as_n,
        dev.running_config.protocols.eigrps[0].networks.len()
    )
}

fn format_show_ip_nat(dev: &Device, sub: &str) -> String {
    let nat = &dev.running_config.nat;
    if prefix_match(sub, "statistics") {
        format!(
            "Total active translations: {} ({} static, {} dynamic)\nHits: {}  Misses: 0\nPools: {}\n",
            nat.active_translations.len(),
            nat.static_rules.len(),
            nat.dynamic_rules.len(),
            nat.translation_counter,
            nat.pools.len()
        )
    } else {
        let mut out = String::from("Pro Inside global      Inside local       Outside local      Outside global\n");
        for t in &nat.active_translations {
            out.push_str(&format!(
                "{:<3} {:<18} {:<18} {:<18} {}\n",
                t.protocol, t.inside_global, t.inside_local, t.outside_local, t.outside_global
            ));
        }
        for sr in &nat.static_rules {
            out.push_str(&format!(
                "--- {:<18} {:<18} ---                ---\n",
                sr.inside_global, sr.inside_local
            ));
        }
        out
    }
}

fn format_show_vlan(dev: &Device) -> String {
    let mut out = String::from(
        "VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n",
    );
    for (vid, v) in &dev.running_config.vlans {
        let ports: Vec<String> = dev
            .running_interfaces
            .values()
            .filter(|ic| ic.vlan_id.unwrap_or(1) == *vid)
            .map(|ic| ic.name.clone())
            .collect();
        out.push_str(&format!(
            "{:<4} {:<32} active    {}\n",
            vid,
            v.name,
            ports.join(", ")
        ));
    }
    out
}

fn format_show_vtp(dev: &Device) -> String {
    let mode = if dev.running_config.get_bool("VTP_CLIENT", false) {
        "Client"
    } else {
        "Server"
    };
    format!(
        "VTP Version                     : 2\nConfiguration Revision          : {}\nMaximum VLANs supported locally : 255\nNumber of existing VLANs        : {}\nVTP Operating Mode              : {}\nVTP Domain Name                 : {}\n",
        dev.running_config.get_int("VTP_REV_NUM", 0),
        dev.running_config.vlans.len(),
        mode,
        dev.running_config.get_string("VTP_DOMAIN").unwrap_or("")
    )
}

fn format_show_mac_table(dev: &Device) -> String {
    let mut out = String::from(
        "          Mac Address Table\n-------------------------------------------\n\nVlan    Mac Address       Type        Ports\n----    -----------       --------    -----\n",
    );
    for e in dev.running_config.mac_table.values() {
        let ty = match e.entry_type {
            lw_contracts::MacEntryType::Static => "STATIC",
            lw_contracts::MacEntryType::Dynamic => "DYNAMIC",
        };
        out.push_str(&format!(
            "{:<7} {:<17} {:<11} {}\n",
            e.vlan_id, e.mac_address, ty, e.port
        ));
    }
    out
}

fn format_show_acls(dev: &Device, filter: Option<&str>) -> String {
    if dev.running_config.access_lists.is_empty() {
        return "No access lists configured.\n".into();
    }
    let mut out = String::new();
    for acl in dev.running_config.access_lists.values() {
        if let Some(f) = filter {
            if acl.id != f {
                continue;
            }
        }
        let kind = if acl.acl_type >= 2 { "Extended" } else { "Standard" };
        out.push_str(&format!("{} IP access list {}\n", kind, acl.id));
        for e in &acl.entries {
            let act = if e.is_permit { "permit" } else { "deny" };
            let src = e.source_address.as_deref().unwrap_or("any");
            out.push_str(&format!(
                "    {} {} {} ({} matches)\n",
                act,
                e.protocol.as_deref().unwrap_or(""),
                src,
                e.match_count
            ));
        }
    }
    out
}

fn format_show_stp(dev: &Device) -> String {
    let mut out = format!(
        "VLAN0001\n  Spanning tree enabled protocol ieee\n  Root ID    Priority    32769\n             Address     {}\n  Bridge ID  Priority    32769\n             Address     {}\n\nInterface        Role Sts Cost      Prio.Nbr Type\n---------------- ---- --- --------- -------- --------------------------------\n",
        dev.mac_address, dev.mac_address
    );
    for ic in dev.running_interfaces.values() {
        if !ic.shutdown {
            out.push_str(&format!(
                "{:<16} Desg FWD 19        128.1    P2p{}\n",
                ic.name,
                if ic.port_fast { " Edge" } else { "" }
            ));
        }
    }
    out
}

fn format_show_frame_relay(dev: &Device, sub: &str) -> String {
    let mut out = String::new();
    for ic in dev.running_interfaces.values() {
        if ic.kind != InterfaceKind::Serial {
            continue;
        }
        if prefix_match(sub, "lmi") {
            out.push_str(&format!(
                "LMI Statistics for interface {} (Frame Relay {})\n  LMI type = {}\n",
                ic.name,
                ic.frame_interface_type.as_str(),
                ic.lmi_type.as_str()
            ));
        } else if prefix_match(sub, "route") {
            for r in &ic.frame_relay_routes {
                out.push_str(&format!(
                    "{:<12} {:<8} {:<12} {:<8} active\n",
                    ic.name, r.incoming_dlci, r.outgoing_port, r.outgoing_dlci
                ));
            }
        } else if prefix_match(sub, "map") {
            for (ip, dlcis) in &ic.frame_relay_map {
                out.push_str(&format!(
                    "{}: ip {} dlci {:?}, static, broadcast, active\n",
                    ic.name, ip, dlcis
                ));
            }
        } else {
            for d in &ic.dlcis {
                out.push_str(&format!(
                    "PVC Statistics for interface {} (Frame Relay)\n  DLCI = {}, PVC STATUS = ACTIVE\n",
                    ic.name, d
                ));
            }
            for s in ic.sub_interfaces.values() {
                if let Some(d) = s.dlci {
                    out.push_str(&format!(
                        "PVC Statistics for interface {} (Frame Relay)\n  DLCI = {}, PVC STATUS = ACTIVE\n",
                        s.name, d
                    ));
                }
            }
        }
    }
    if out.is_empty() {
        out = "No Frame Relay entries configured.\n".into();
    }
    out
}

fn format_show_controllers(network: &Network, dev: &Device, args: &[&str]) -> String {
    let filter = args.join("");
    let key = dev.key();
    let mut out = String::new();
    for ic in dev.running_interfaces.values() {
        if !filter.is_empty()
            && lw_contracts::normalize_iface_key(&ic.name) != lw_contracts::normalize_iface_key(&filter)
        {
            continue;
        }
        if ic.kind == InterfaceKind::Serial {
            let role = if ic.has_clock { "DCE V.35" } else { "DTE V.35" };
            let cable = if network.is_port_connected(&key, &ic.name) {
                role
            } else {
                "No cable attached"
            };
            out.push_str(&format!(
                "Interface {}\nHardware is PowerQUICC MPC860\n{} clock rate {}\n",
                full_iface_name(&ic.name),
                cable,
                ic.clock_rate.unwrap_or(0)
            ));
        } else {
            out.push_str(&format!(
                "Interface {}\nHardware is AmdFE, address is {}\n",
                full_iface_name(&ic.name),
                dev.mac_address
            ));
        }
    }
    out
}

fn format_show_flash(dev: &Device) -> String {
    match dev.kind {
        DeviceKind::Router2600 => "System flash directory:\nFile  Length   Name/status\n  1   5463208  c2600-bin-mz.122-13.T1.bin\n[5463272 bytes used, 2925336 available, 8388608 total]\n".into(),
        _ => "Directory of flash:/\n  1  -rwx     3058048  c2950-i6q4l2-mz.121-19.EA1c.bin\n  2  -rwx         676  vlan.dat\n7741440 bytes total (4682716 bytes free)\n".into(),
    }
}

pub fn show_arp(network: &Network, dev_key: &DeviceKey) -> String {
    let Some(dev) = network.find_device(dev_key) else {
        return String::new();
    };
    let mut out = String::from("Protocol  Address          Age (min)  Hardware Addr   Type   Interface\n");
    for ic in dev.running_interfaces.values() {
        if let Some(ip) = &ic.primary_ip.ip_address {
            out.push_str(&format!(
                "Internet  {:<16} -          {}  ARPA   {}\n",
                ip, dev.mac_address, ic.name
            ));
        }
    }
    for (ip, mac) in &dev.arp_cache {
        out.push_str(&format!(
            "Internet  {:<16} 0          {}  ARPA   FastEthernet0/0\n",
            ip, mac
        ));
    }
    out
}

fn format_show_hosts(dev: &Device) -> String {
    let mut out = String::from("Host                      Port  Flags      Age Type   Address(es)\n");
    for (name, ips) in &dev.running_config.ip_host_map {
        out.push_str(&format!(
            "{:<25} None  (perm, OK)  0   IP     {}\n",
            name,
            ips.join(" ")
        ));
    }
    out
}

fn format_show_protocols(network: &Network, dev: &Device) -> String {
    let mut out = String::from("Global values:\n  Internet Protocol routing is enabled\n");
    let key = dev.key();
    for ic in dev.running_interfaces.values() {
        let up = !ic.shutdown && (ic.kind == InterfaceKind::Loopback || network.is_port_connected(&key, &ic.name));
        out.push_str(&format!(
            "{} is {}, line protocol is {}\n",
            full_iface_name(&ic.name),
            if ic.shutdown { "administratively down" } else if up { "up" } else { "down" },
            if up { "up" } else { "down" }
        ));
        if let (Some(ip), Some(mask)) = (&ic.primary_ip.ip_address, &ic.primary_ip.subnet_mask) {
            let pref = parse_ipv4(mask).map(mask_to_prefix).unwrap_or(24);
            out.push_str(&format!("  Internet address is {}/{}\n", ip, pref));
        }
    }
    out
}

fn format_show_port_security(dev: &Device) -> String {
    let mut out = String::from("Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation\n----------------------------------------------------------\n");
    for ic in dev.running_interfaces.values() {
        if ic.security_enabled {
            out.push_str(&format!(
                "{:<12} {:<14} {:<12} {}\n",
                ic.name,
                ic.max_secure_addresses,
                ic.secure_mac_addresses.len(),
                ic.security_violation_counter
            ));
        }
    }
    out
}

fn format_show_trunk(dev: &Device) -> String {
    let mut out = String::from("Port        Mode         Encapsulation  Status\n");
    for ic in dev.running_interfaces.values() {
        if ic.kind == InterfaceKind::FastEthernet {
            out.push_str(&format!(
                "{:<11} {:<12} {:<14} {}\n",
                ic.name,
                ic.trunk_mode.as_str(),
                ic.trunk_encapsulation
                    .map(|e| e.as_str())
                    .unwrap_or("802.1q"),
                if ic.trunk_mode == lw_contracts::TrunkMode::On {
                    "trunking"
                } else {
                    "not-trunking"
                }
            ));
        }
    }
    out
}

pub fn full_iface_name(short: &str) -> String {
    if let Some(rest) = short.strip_prefix('F') {
        format!("FastEthernet{}", rest)
    } else if let Some(rest) = short.strip_prefix('E') {
        format!("Ethernet{}", rest)
    } else if let Some(rest) = short.strip_prefix('S') {
        format!("Serial{}", rest)
    } else if let Some(rest) = short.strip_prefix('L') {
        format!("Loopback{}", rest)
    } else {
        short.to_string()
    }
}
