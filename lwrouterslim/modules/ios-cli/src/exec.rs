use lw_contracts::{
    CommandOutput, ConsoleMode, ConsoleSessionState, DeviceKind, Network, PendingAuth,
    SimulationOps,
};

use crate::{invalid_input, prefix_match, show};

pub fn handle_host(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    line: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return CommandOutput::default();
    }
    let cmd = parts[0].to_ascii_lowercase();
    match cmd.as_str() {
        "exit" | "quit" => CommandOutput {
            close_console: true,
            ..Default::default()
        },
        "ipconfig" => handle_host_ipconfig(network, session, &parts[1..], sim),
        "ping" => {
            if parts.len() < 2 {
                return CommandOutput {
                    text: "Usage: ping <ip_address | hostname>\n".into(),
                    ..Default::default()
                };
            }
            let res = sim.ping(network, &session.device_key, parts[1], 4);
            let mut text = format!("\nPinging {} with 32 bytes of data:\n\n", res.target_ip);
            if res.received > 0 {
                for _ in 0..res.received {
                    text.push_str(&format!(
                        "Reply from {} : bytes=32 time=22ms TTL=254\n",
                        res.target_ip
                    ));
                }
                text.push_str(&format!(
                    "\nPing Statistics for {}:\n    Packets: Sent = {}, Received = {}, Lost = 0 (0% loss),\nApproximate round trip times in milli-seconds:\n    Minimum = 22ms, Maximum = 23ms, Average = 22ms\n",
                    res.target_ip, res.sent, res.received
                ));
            } else {
                for _ in 0..res.sent.max(4) {
                    text.push_str("Request timed out.\n");
                }
                text.push_str(&format!(
                    "\nPing Statistics for {}:\n    Packets: Sent = {}, Received = 0, Lost = {} (100% loss),\nApproximate round trip times in milli-seconds:\n    Minimum = 0ms, Maximum = 0ms, Average = 0ms\n",
                    res.target_ip,
                    res.sent.max(4),
                    res.sent.max(4)
                ));
            }
            CommandOutput {
                text,
                packets: res.packets,
                ..Default::default()
            }
        }
        "tracert" | "traceroute" => {
            if parts.len() < 2 {
                return CommandOutput {
                    text: "Usage: tracert <ip_address>\n".into(),
                    ..Default::default()
                };
            }
            format_traceroute(network, session, parts[1], sim)
        }
        "telnet" => {
            if parts.len() < 2 {
                return CommandOutput {
                    text: "Usage: telnet <ip_address>\n".into(),
                    ..Default::default()
                };
            }
            handle_telnet(network, session, parts[1], sim)
        }
        "arp" => {
            let text = show::show_arp(network, &session.device_key);
            CommandOutput {
                text,
                ..Default::default()
            }
        }
        "ver" => CommandOutput {
            text: "\nMicrosoft Windows 2000 [Version 5.00.2195]\n\n".into(),
            ..Default::default()
        },
        "hostname" => {
            let h = network
                .find_device(&session.device_key)
                .map(|d| d.hostname())
                .unwrap_or_else(|| "Host".into());
            CommandOutput {
                text: format!("{}\n", h),
                ..Default::default()
            }
        }
        "help" => CommandOutput {
            text: crate::help::context_help(DeviceKind::Host, &ConsoleMode::Host, "?"),
            ..Default::default()
        },
        _ => CommandOutput {
            text: format!(
                "'{}' is not recognized as an internal or external command.\n",
                parts[0]
            ),
            ..Default::default()
        },
    }
}

fn handle_host_ipconfig(
    network: &mut Network,
    session: &ConsoleSessionState,
    args: &[&str],
    sim: &dyn SimulationOps,
) -> CommandOutput {
    if let Some(first) = args.first() {
        if first.eq_ignore_ascii_case("/release") {
            if let Some(dev) = network.find_device_mut(&session.device_key) {
                if let Some(ic) = dev.find_interface_mut("E0/0") {
                    ic.primary_ip.ip_address = None;
                    ic.primary_ip.subnet_mask = None;
                    ic.primary_ip.default_gateway = None;
                }
            }
            return CommandOutput {
                text: "IP configuration released.\n".into(),
                network_mutated: true,
                ..Default::default()
            };
        }
        if first.eq_ignore_ascii_case("/renew") {
            return match sim.request_dhcp(network, &session.device_key) {
                Ok((ip, mask, gw)) => CommandOutput {
                    text: format!(
                        "DHCP renewal succeeded:\n  IP Address. . . . . . . . : {}\n  Subnet Mask . . . . . . . : {}\n  Default Gateway . . . . . : {}\n",
                        ip, mask, gw
                    ),
                    network_mutated: true,
                    ..Default::default()
                },
                Err(e) => CommandOutput {
                    text: format!("{}\n", e),
                    ..Default::default()
                },
            };
        }
        // Optional inline static assignment: ipconfig <ip> <mask> [gw]
        if args.len() >= 2 && lw_core::is_valid_ipv4(args[0]) && lw_core::is_valid_subnet_mask(args[1]) {
            let gw = args.get(2).copied().filter(|g| lw_core::is_valid_ipv4(g));
            if let Some(dev) = network.find_device_mut(&session.device_key) {
                if let Some(ic) = dev.find_interface_mut("E0/0") {
                    ic.primary_ip.ip_address = Some(args[0].to_string());
                    ic.primary_ip.subnet_mask = Some(args[1].to_string());
                    ic.primary_ip.default_gateway = gw.map(ToOwned::to_owned);
                }
            }
            return CommandOutput {
                text: "Host IP configuration updated.\n".into(),
                network_mutated: true,
                ..Default::default()
            };
        }
    }

    let Some(dev) = network.find_device(&session.device_key) else {
        return CommandOutput::default();
    };
    let ic = dev.find_interface("E0/0");
    let ip = ic
        .and_then(|i| i.primary_ip.ip_address.as_deref())
        .unwrap_or("0.0.0.0");
    let mask = ic
        .and_then(|i| i.primary_ip.subnet_mask.as_deref())
        .unwrap_or("0.0.0.0");
    let gw = ic
        .and_then(|i| i.primary_ip.default_gateway.as_deref())
        .unwrap_or("");
    let all = args.first().map(|a| a.eq_ignore_ascii_case("/all")).unwrap_or(false);
    let mut text = String::from(
        "\nWindows 2000 IP Configuration\n\nEthernet adapter Local Area Connection:\n\n",
    );
    if all {
        text.push_str(&format!("   Physical Address. . . . . . . . . : {}\n", dev.mac_address));
    }
    text.push_str(&format!(
        "   IP Address. . . . . . . . . . . . : {}\n   Subnet Mask . . . . . . . . . . . : {}\n   Default Gateway . . . . . . . . . : {}\n",
        ip, mask, gw
    ));
    CommandOutput {
        text,
        ..Default::default()
    }
}

pub fn handle_user_exec(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    line: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return CommandOutput::default();
    }
    let cmd = parts[0];

    if prefix_match(cmd, "enable") {
        let needs_pw = network
            .find_device(&session.device_key)
            .map(|d| {
                d.running_config.get_string("ENABLE_SECRET").is_some()
                    || d.running_config.get_string("ENABLE_PASSWORD").is_some()
            })
            .unwrap_or(false);
        if needs_pw {
            session.pending_password = Some(PendingAuth::EnablePassword);
        } else {
            session.mode = ConsoleMode::PrivilegedExec;
        }
        return CommandOutput::default();
    }
    if prefix_match(cmd, "disable") {
        return CommandOutput::default();
    }
    if prefix_match(cmd, "exit") || prefix_match(cmd, "logout") || prefix_match(cmd, "disconnect") {
        if let Some(prev) = session.telnet_stack.pop() {
            session.device_key = prev;
            session.mode = if session.device_key.kind == DeviceKind::Host {
                ConsoleMode::Host
            } else {
                ConsoleMode::PrivilegedExec
            };
            return CommandOutput {
                text: "[Connection closed by foreign host]\n".into(),
                ..Default::default()
            };
        }
        return CommandOutput {
            close_console: true,
            ..Default::default()
        };
    }
    if prefix_match(cmd, "show") {
        return show::handle_show(network, session, &parts[1..], false, sim);
    }
    if prefix_match(cmd, "ping") {
        return handle_ios_ping(network, session, &parts[1..], sim);
    }
    if prefix_match(cmd, "traceroute") {
        let target = parts.get(2).or_else(|| parts.get(1)).copied().unwrap_or("");
        if target.is_empty() {
            return invalid_input(line);
        }
        return format_traceroute(network, session, target, sim);
    }
    if prefix_match(cmd, "telnet") {
        if let Some(t) = parts.get(1) {
            return handle_telnet(network, session, t, sim);
        }
        return invalid_input(line);
    }
    if prefix_match(cmd, "terminal") {
        return handle_terminal_cmd(session, &parts[1..]);
    }

    invalid_input(line)
}

pub fn handle_privileged_exec(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    line: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return CommandOutput::default();
    }
    let cmd = parts[0];

    if prefix_match(cmd, "disable") {
        session.mode = ConsoleMode::UserExec;
        return CommandOutput::default();
    }
    if prefix_match(cmd, "exit") || prefix_match(cmd, "logout") || prefix_match(cmd, "disconnect") {
        if let Some(prev) = session.telnet_stack.pop() {
            session.device_key = prev;
            session.mode = if session.device_key.kind == DeviceKind::Host {
                ConsoleMode::Host
            } else {
                ConsoleMode::PrivilegedExec
            };
            return CommandOutput {
                text: "[Connection closed by foreign host]\n".into(),
                ..Default::default()
            };
        }
        session.mode = ConsoleMode::UserExec;
        return CommandOutput::default();
    }
    if prefix_match(cmd, "configure") {
        session.mode = ConsoleMode::GlobalConfig;
        return CommandOutput {
            text: "Enter configuration commands, one per line.  End with CNTL/Z.\n".into(),
            ..Default::default()
        };
    }
    if prefix_match(cmd, "show") {
        return show::handle_show(network, session, &parts[1..], true, sim);
    }
    if prefix_match(cmd, "ping") {
        return handle_ios_ping(network, session, &parts[1..], sim);
    }
    if prefix_match(cmd, "traceroute") {
        let target = parts.get(2).or_else(|| parts.get(1)).copied().unwrap_or("");
        if target.is_empty() {
            return invalid_input(line);
        }
        return format_traceroute(network, session, target, sim);
    }
    if prefix_match(cmd, "telnet") {
        if let Some(t) = parts.get(1) {
            return handle_telnet(network, session, t, sim);
        }
        return invalid_input(line);
    }
    if prefix_match(cmd, "copy") {
        return handle_copy(network, session, &parts[1..]);
    }
    if prefix_match(cmd, "write") {
        return copy_run_to_start(network, session);
    }
    if prefix_match(cmd, "erase") || prefix_match(cmd, "delete") {
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            dev.startup_config = None;
            dev.startup_interfaces = None;
            dev.running_config.set_bool("IS_CONFIG_ERASED", true);
        }
        return CommandOutput {
            text: "Erasing the nvram filesystem will remove all configuration files! [OK]\nErase of nvram: complete\n".into(),
            network_mutated: true,
            ..Default::default()
        };
    }
    if prefix_match(cmd, "reload") {
        if parts.get(1).map(|s| prefix_match(s, "cancel")).unwrap_or(false) {
            return CommandOutput {
                text: "Reload cancelled.\n".into(),
                ..Default::default()
            };
        }
        let mut msg = "Proceed with reload? [confirm]\nSystem reloaded from NVRAM.\n".to_string();
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            let reg = dev.running_config.get_int("CONFIG_REGISTER", 0x2102);
            if reg == 0x2142 {
                let (fresh_cfg, fresh_if) = lw_core::default_device_state(dev.kind, &dev.id);
                dev.running_config = fresh_cfg;
                dev.running_interfaces = fresh_if;
                msg.push_str("Config-register 0x2142: bypassed startup-config.\n");
            } else if let (Some(sc), Some(si)) = (dev.startup_config.clone(), dev.startup_interfaces.clone()) {
                dev.running_config = sc;
                dev.running_interfaces = si;
            }
        }
        session.mode = ConsoleMode::UserExec;
        let pkts = sim.recompute_all(network);
        return CommandOutput {
            text: msg,
            packets: pkts,
            network_mutated: true,
            ..Default::default()
        };
    }
    if prefix_match(cmd, "clear") {
        return handle_clear(network, session, &parts[1..], sim);
    }
    if prefix_match(cmd, "debug") {
        let flag = parts[1..].join(" ");
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            dev.running_config.debug_flags.insert(flag.clone());
        }
        return CommandOutput {
            text: format!("Debugging '{}' is on\n", flag),
            ..Default::default()
        };
    }
    if prefix_match(cmd, "undebug")
        || (prefix_match(cmd, "no") && parts.get(1).map(|p| prefix_match(p, "debug")).unwrap_or(false))
    {
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            dev.running_config.debug_flags.clear();
        }
        return CommandOutput {
            text: "All possible debugging has been turned off\n".into(),
            ..Default::default()
        };
    }
    if prefix_match(cmd, "clock") {
        return CommandOutput {
            text: format!("System clock updated: {}\n", parts[1..].join(" ")),
            network_mutated: true,
            ..Default::default()
        };
    }
    if prefix_match(cmd, "vlan") && parts.get(1).map(|p| prefix_match(p, "database")).unwrap_or(false) {
        session.mode = ConsoleMode::VlanDatabase;
        return CommandOutput {
            text: "% Warning: It is recommended to configure VLAN from config mode.\n".into(),
            ..Default::default()
        };
    }
    if prefix_match(cmd, "terminal") {
        return handle_terminal_cmd(session, &parts[1..]);
    }

    invalid_input(line)
}

pub fn handle_rommon(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    line: &str,
) -> CommandOutput {
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.is_empty() {
        return CommandOutput::default();
    }
    if parts[0].eq_ignore_ascii_case("confreg") {
        if let Some(hex_s) = parts.get(1) {
            let cleaned = hex_s.trim_start_matches("0x").trim_start_matches("0X");
            if let Ok(val) = i64::from_str_radix(cleaned, 16) {
                if let Some(dev) = network.find_device_mut(&session.device_key) {
                    dev.running_config.set_int("CONFIG_REGISTER", val);
                }
                return CommandOutput {
                    text: format!(
                        "You must reset or power cycle for new config to take effect (0x{:04x}).\n",
                        val
                    ),
                    network_mutated: true,
                    ..Default::default()
                };
            }
        }
        return invalid_input(line);
    }
    if parts[0].eq_ignore_ascii_case("reset") {
        session.mode = ConsoleMode::UserExec;
        return CommandOutput {
            text: "System Bootstrap resetting...\n".into(),
            ..Default::default()
        };
    }
    invalid_input(line)
}

fn handle_ios_ping(
    network: &mut Network,
    session: &ConsoleSessionState,
    args: &[&str],
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let target = match args {
        [ip] => *ip,
        [proto, ip] if proto.eq_ignore_ascii_case("ip") => *ip,
        _ => {
            return CommandOutput {
                text: "% Usage: ping <A.B.C.D | hostname>\n".into(),
                ..Default::default()
            }
        }
    };
    let res = sim.ping(network, &session.device_key, target, 5);
    if res.sent == 0 {
        return CommandOutput {
            text: "% Unrecognized host or address, or protocol not running.\n".into(),
            ..Default::default()
        };
    }
    let pct = (res.received * 100) / res.sent.max(1);
    let stats = if res.received > 0 {
        format!(
            "Success rate is {} percent ({}/{}), round-trip min/avg/max = 4/4/4 ms\n",
            pct, res.received, res.sent
        )
    } else {
        format!(
            "Success rate is 0 percent (0/{}), round-trip min/avg/max = 0/0/0 ms\n",
            res.sent
        )
    };
    let text = format!(
        "\nType escape sequence to abort.\nSending {}, 100-byte ICMP Echos to {}, timeout is 2 seconds:\n{}\n{}",
        res.sent, res.target_ip, res.symbols, stats
    );
    CommandOutput {
        text,
        packets: res.packets,
        ..Default::default()
    }
}

fn format_traceroute(
    network: &mut Network,
    session: &ConsoleSessionState,
    target: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let tr = sim.traceroute(network, &session.device_key, target);
    let mut text = format!(
        "\nType escape sequence to abort.\nTracing the route to {}\n\n",
        tr.target_ip
    );
    for hop in &tr.hops {
        if hop.timed_out {
            text.push_str(&format!(" {:2}  *  *  *\n", hop.hop_num));
        } else {
            text.push_str(&format!(
                " {:2}  {} {} msec {} msec {} msec\n",
                hop.hop_num,
                hop.ip_address.as_deref().unwrap_or("?"),
                hop.rtt_ms[0],
                hop.rtt_ms[1],
                hop.rtt_ms[2]
            ));
        }
    }
    CommandOutput {
        text,
        packets: tr.packets,
        ..Default::default()
    }
}

fn handle_telnet(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    target: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    match sim.can_telnet(network, &session.device_key, target) {
        Ok(dest_key) => {
            session.telnet_sessions.push(target.to_string());
            let needs_vty_pw = network
                .find_device(&dest_key)
                .map(|d| {
                    d.running_config.get_bool("LINE_VTY_LOGIN", true)
                        && d.running_config.get_string("LINE_VTY_PASSWORD").is_some()
                })
                .unwrap_or(false);
            if needs_vty_pw {
                session.pending_password = Some(PendingAuth::TelnetPassword { target: dest_key });
                CommandOutput {
                    text: format!("Trying {} ...Open\n\nUser Access Verification\n", target),
                    ..Default::default()
                }
            } else {
                let prev = session.device_key.clone();
                session.telnet_stack.push(prev);
                session.device_key = dest_key;
                session.mode = ConsoleMode::UserExec;
                CommandOutput {
                    text: format!("Trying {} ...Open\n", target),
                    ..Default::default()
                }
            }
        }
        Err(errs) => CommandOutput {
            text: format!(
                "Trying {} ...\n% Connection timed out; remote host not responding\n{}\n",
                target,
                errs.join("\n")
            ),
            ..Default::default()
        },
    }
}

fn handle_copy(
    network: &mut Network,
    session: &ConsoleSessionState,
    args: &[&str],
) -> CommandOutput {
    if args.len() >= 2 && prefix_match(args[0], "running-config") && prefix_match(args[1], "startup-config") {
        return copy_run_to_start(network, session);
    }
    if args.len() >= 2 && prefix_match(args[0], "startup-config") && prefix_match(args[1], "running-config") {
        if let Some(dev) = network.find_device_mut(&session.device_key) {
            if let (Some(sc), Some(si)) = (dev.startup_config.clone(), dev.startup_interfaces.clone()) {
                dev.running_config = sc;
                dev.running_interfaces = si;
            }
        }
        return CommandOutput {
            text: "Destination filename [running-config]?\n[OK]\n".into(),
            network_mutated: true,
            ..Default::default()
        };
    }
    if args.len() >= 2 && (prefix_match(args[0], "tftp") || prefix_match(args[1], "tftp")) {
        return CommandOutput {
            text: "Address or name of remote host []? [Simulated TFTP transfer complete — OK]\n".into(),
            ..Default::default()
        };
    }
    invalid_input(&format!("copy {}", args.join(" ")))
}

fn copy_run_to_start(network: &mut Network, session: &ConsoleSessionState) -> CommandOutput {
    if let Some(dev) = network.find_device_mut(&session.device_key) {
        dev.startup_config = Some(dev.running_config.clone());
        dev.startup_interfaces = Some(dev.running_interfaces.clone());
        dev.running_config.set_bool("IS_CONFIG_ERASED", false);
    }
    CommandOutput {
        text: "Destination filename [startup-config]?\nBuilding configuration...\n[OK]\n".into(),
        network_mutated: true,
        ..Default::default()
    }
}

fn handle_clear(
    network: &mut Network,
    session: &ConsoleSessionState,
    args: &[&str],
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let joined = args.join(" ").to_ascii_lowercase();
    if let Some(dev) = network.find_device_mut(&session.device_key) {
        if joined.contains("nat") {
            dev.running_config.nat.active_translations.clear();
            dev.running_config.nat.translation_counter = 0;
        } else if joined.contains("access-list") {
            for acl in dev.running_config.access_lists.values_mut() {
                for e in &mut acl.entries {
                    e.match_count = 0;
                }
            }
        } else if joined.contains("mac") {
            dev.running_config.mac_table.clear();
        } else if joined.contains("arp") {
            dev.arp_cache.clear();
        } else if joined.contains("cdp") {
            dev.running_config.set_int("CDP_PACKETS_INPUT_COUNTER", 0);
            dev.running_config.set_int("CDP_PACKETS_OUTPUT_COUNTER", 0);
        }
    }
    let pkts = if joined.contains("route") {
        sim.recompute_all(network)
    } else {
        Vec::new()
    };
    CommandOutput {
        packets: pkts,
        network_mutated: true,
        ..Default::default()
    }
}

fn handle_terminal_cmd(session: &mut ConsoleSessionState, args: &[&str]) -> CommandOutput {
    if args.len() >= 3 && prefix_match(args[0], "history") && prefix_match(args[1], "size") {
        if let Ok(sz) = args[2].parse::<usize>() {
            session.history_limit = sz.clamp(1, 256);
            return CommandOutput::default();
        }
    }
    if args.first().map(|a| prefix_match(a, "monitor")).unwrap_or(false) {
        session.terminal_monitor = true;
        return CommandOutput::default();
    }
    if args.first().map(|a| prefix_match(a, "editing")).unwrap_or(false) {
        session.terminal_editing = true;
        return CommandOutput::default();
    }
    if args.len() >= 2 && args[0].eq_ignore_ascii_case("no") {
        if prefix_match(args[1], "monitor") {
            session.terminal_monitor = false;
            return CommandOutput::default();
        }
        if prefix_match(args[1], "editing") {
            session.terminal_editing = false;
            return CommandOutput::default();
        }
    }
    CommandOutput::default()
}
