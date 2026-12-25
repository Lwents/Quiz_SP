mod config;
mod exec;
pub mod help;
mod show;

use lw_contracts::{
    CommandOutput, ConsoleMode, ConsoleSessionState, DeviceKind, Network, PendingAuth,
    SimulationOps,
};

pub fn startup_banner(network: &Network, session: &ConsoleSessionState) -> String {
    let Some(dev) = network.find_device(&session.device_key) else {
        return String::new();
    };
    let motd = dev
        .running_config
        .get_string("BANNER_MOTD")
        .map(|s| format!("{}\n\n", s))
        .unwrap_or_default();

    match dev.kind {
        DeviceKind::Host => {
            "Microsoft Windows 2000 [Version 5.00.2195]\n(C) Copyright 1985-1999 Microsoft Corp.\n\n"
                .into()
        }
        DeviceKind::Router2600 => format!(
            "{}Cisco 2621 Router Console ({})\nPress RETURN or enter commands. Type '?' for contextual help.\n",
            motd,
            dev.display_name()
        ),
        DeviceKind::Switch1900 => format!(
            "{}Catalyst 1900 Management Console\nEnterprise Edition Software — Model WS-C1912-A\nEthernet Address: {}\n",
            motd, dev.mac_address
        ),
        DeviceKind::Switch2950 => format!(
            "{}Cisco Catalyst 2950 Switch Console ({})\n",
            motd,
            dev.display_name()
        ),
        DeviceKind::Switch3550 => format!(
            "{}Cisco Catalyst 3550 Multilayer Switch Console ({})\n",
            motd,
            dev.display_name()
        ),
        DeviceKind::Switch4000 => format!(
            "{}Cisco Catalyst 4000 Switch Console ({})\n",
            motd,
            dev.display_name()
        ),
        DeviceKind::NetConnect => "Net Connect Virtual Bridge\n".into(),
    }
}

pub fn format_prompt(network: &Network, session: &ConsoleSessionState) -> String {
    if session.pending_password.is_some() {
        return "Password: ".into();
    }
    let host = network
        .find_device(&session.device_key)
        .map(|d| d.hostname())
        .unwrap_or_else(|| "Device".into());

    match &session.mode {
        ConsoleMode::Host => "C:\\>".into(),
        ConsoleMode::UserExec => format!("{}>", host),
        ConsoleMode::PrivilegedExec => format!("{}#", host),
        ConsoleMode::GlobalConfig => format!("{}(config)#", host),
        ConsoleMode::InterfaceConfig(_) => format!("{}(config-if)#", host),
        ConsoleMode::SubInterfaceConfig(_) => format!("{}(config-subif)#", host),
        ConsoleMode::LineConfig(_) => format!("{}(config-line)#", host),
        ConsoleMode::RouterRip
        | ConsoleMode::RouterIgrp(_)
        | ConsoleMode::RouterEigrp(_)
        | ConsoleMode::RouterOspf(_)
        | ConsoleMode::RouterIsis
        | ConsoleMode::RouterBgp(_) => format!("{}(config-router)#", host),
        ConsoleMode::StandardNacl(_) => format!("{}(config-std-nacl)#", host),
        ConsoleMode::ExtendedNacl(_) => format!("{}(config-ext-nacl)#", host),
        ConsoleMode::DhcpPool(_) => format!("{}(dhcp-config)#", host),
        ConsoleMode::VlanDatabase => format!("{}(vlan)#", host),
        ConsoleMode::ConfigVlan(_) => format!("{}(config-vlan)#", host),
        ConsoleMode::InterfaceVlan(_) => format!("{}(config-if)#", host),
        ConsoleMode::RomMonitor => "rommon 1 > ".into(),
        ConsoleMode::Switch1900Menu => "Enter Selection: ".into(),
    }
}

pub fn tab_complete(network: &Network, session: &ConsoleSessionState, input: &str) -> String {
    let kind = network
        .find_device(&session.device_key)
        .map(|d| d.kind)
        .unwrap_or(DeviceKind::Router2600);
    help::tab_complete(kind, &session.mode, input)
}

pub fn execute_line(
    network: &mut Network,
    session: &mut ConsoleSessionState,
    raw_line: &str,
    sim: &dyn SimulationOps,
) -> CommandOutput {
    let line = raw_line.trim();

    // Handle pending password prompt
    if let Some(auth) = session.pending_password.clone() {
        return handle_pending_password(network, session, auth, line);
    }

    if line.is_empty() {
        return CommandOutput::default();
    }

    // Record history (skip '?')
    if !line.ends_with('?') {
        if session.history.last().map(String::as_str) != Some(line) {
            session.history.push(line.to_string());
            if session.history.len() > session.history_limit.max(1) {
                session.history.remove(0);
            }
        }
    }

    // Contextual '?' help
    if line == "?" || line.ends_with('?') {
        let kind = network
            .find_device(&session.device_key)
            .map(|d| d.kind)
            .unwrap_or(DeviceKind::Router2600);
        let text = help::context_help(kind, &session.mode, line);
        return CommandOutput {
            text,
            ..Default::default()
        };
    }

    // Ctrl+Z shortcut text representation
    if line.eq_ignore_ascii_case("end") || line == "\x1a" {
        if !matches!(
            session.mode,
            ConsoleMode::Host | ConsoleMode::UserExec | ConsoleMode::RomMonitor
        ) {
            session.mode = ConsoleMode::PrivilegedExec;
            return CommandOutput {
                text: "%SYS-5-CONFIG_I: Configured from console by console\n".into(),
                ..Default::default()
            };
        }
    }

    // Dispatch by mode
    match session.mode.clone() {
        ConsoleMode::Host => exec::handle_host(network, session, line, sim),
        ConsoleMode::UserExec => exec::handle_user_exec(network, session, line, sim),
        ConsoleMode::PrivilegedExec => exec::handle_privileged_exec(network, session, line, sim),
        ConsoleMode::RomMonitor => exec::handle_rommon(network, session, line),
        ConsoleMode::Switch1900Menu => {
            session.mode = ConsoleMode::UserExec;
            CommandOutput::default()
        }
        _ => config::handle_config_modes(network, session, line, sim),
    }
}

fn handle_pending_password(
    network: &Network,
    session: &mut ConsoleSessionState,
    auth: PendingAuth,
    entered: &str,
) -> CommandOutput {
    session.pending_password = None;
    match auth {
        PendingAuth::EnablePassword => {
            let expected = network.find_device(&session.device_key).and_then(|d| {
                d.running_config
                    .get_string("ENABLE_SECRET")
                    .or_else(|| d.running_config.get_string("ENABLE_PASSWORD"))
                    .map(ToOwned::to_owned)
            });
            if expected.as_deref() == Some(entered) || expected.is_none() {
                session.mode = ConsoleMode::PrivilegedExec;
                CommandOutput::default()
            } else {
                CommandOutput {
                    text: "% Bad secrets\n".into(),
                    ..Default::default()
                }
            }
        }
        PendingAuth::LinePassword { target_mode } => {
            session.mode = target_mode;
            CommandOutput::default()
        }
        PendingAuth::TelnetPassword { target } => {
            let expected = network.find_device(&target).and_then(|d| {
                d.running_config
                    .get_string("LINE_VTY_PASSWORD")
                    .map(ToOwned::to_owned)
            });
            if expected.as_deref() == Some(entered) || expected.is_none() {
                let prev = session.device_key.clone();
                session.telnet_stack.push(prev);
                session.device_key = target;
                session.mode = ConsoleMode::UserExec;
                CommandOutput {
                    text: "Open\n".into(),
                    ..Default::default()
                }
            } else {
                CommandOutput {
                    text: "% Password incorrect; connection closed by foreign host.\n".into(),
                    ..Default::default()
                }
            }
        }
    }
}

pub(crate) fn prefix_match(token: &str, full: &str) -> bool {
    let t = token.to_ascii_lowercase();
    let f = full.to_ascii_lowercase();
    !t.is_empty() && f.starts_with(&t)
}

pub(crate) fn invalid_input(cmd: &str) -> CommandOutput {
    CommandOutput {
        text: format!("% Invalid input detected at '^' marker ({}).\n", cmd),
        ..Default::default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use lw_contracts::{
        CdpNeighbor, DeviceKey, PingResult, Point, RouteEntry, TracerouteResult,
    };

    struct DummySim;
    impl SimulationOps for DummySim {
        fn compute_routing_table(&self, _: &Network, _: &DeviceKey) -> Vec<RouteEntry> {
            vec![]
        }
        fn recompute_all(&self, _: &mut Network) -> Vec<lw_contracts::PacketRecord> {
            vec![]
        }
        fn ping(&self, _: &mut Network, _: &DeviceKey, ip: &str, c: u32) -> PingResult {
            PingResult {
                target_ip: ip.into(),
                sent: c,
                received: c,
                symbols: "!".repeat(c as usize),
                diagnostics: vec![],
                packets: vec![],
                ttl_exceeded: false,
                blocked_by_acl: false,
                forward_links: vec![],
                reply_links: vec![],
                failed_at: None,
            }
        }
        fn traceroute(&self, _: &mut Network, _: &DeviceKey, ip: &str) -> TracerouteResult {
            TracerouteResult {
                target_ip: ip.into(),
                hops: vec![],
                reached: true,
                diagnostics: vec![],
                packets: vec![],
                hop_links: vec![],
                failed_at: None,
            }
        }
        fn can_telnet(&self, _: &mut Network, _: &DeviceKey, _: &str) -> Result<DeviceKey, Vec<String>> {
            Err(vec!["unreachable".into()])
        }
        fn cdp_neighbors(&self, _: &Network, _: &DeviceKey) -> Vec<CdpNeighbor> {
            vec![]
        }
        fn request_dhcp(&self, _: &mut Network, _: &DeviceKey) -> Result<(String, String, String), String> {
            Err("no dhcp".into())
        }
        fn diagnose_device(&self, _: &Network, _: &DeviceKey) -> Vec<String> {
            vec![]
        }
    }

    #[test]
    fn test_router_ios_config_and_show_run() {
        let mut net = Network::default();
        let r = lw_core::allocate_device(&mut net, DeviceKind::Router2600, Point { x: 10, y: 10 });
        let rkey = r.key();
        net.devices.push(r);
        let mut sess = ConsoleSessionState::new(rkey.clone());
        let sim = DummySim;

        execute_line(&mut net, &mut sess, "en", &sim);
        assert_eq!(sess.mode, ConsoleMode::PrivilegedExec);
        execute_line(&mut net, &mut sess, "conf t", &sim);
        assert_eq!(sess.mode, ConsoleMode::GlobalConfig);
        execute_line(&mut net, &mut sess, "hostname HaNoi", &sim);
        execute_line(&mut net, &mut sess, "int fa0/0", &sim);
        execute_line(&mut net, &mut sess, "ip add 192.168.1.1 255.255.255.0", &sim);
        execute_line(&mut net, &mut sess, "no sh", &sim);
        execute_line(&mut net, &mut sess, "end", &sim);
        let out = execute_line(&mut net, &mut sess, "sh run", &sim);
        assert!(out.text.contains("hostname HaNoi"));
        assert!(out.text.contains("ip address 192.168.1.1 255.255.255.0"));
        assert!(!out.text.contains("FastEthernet0/0\n ip address 192.168.1.1 255.255.255.0\n shutdown"));
    }
}
