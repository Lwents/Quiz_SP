use lw_contracts::{ConsoleMode, DeviceKind};

pub fn mode_commands(kind: DeviceKind, mode: &ConsoleMode) -> Vec<(&'static str, &'static str)> {
    match mode {
        ConsoleMode::Host => vec![
            ("ipconfig", "Display or configure host IP address / DHCP (/renew, /release)"),
            ("ping", "Send ICMP echo requests to destination IP or hostname"),
            ("tracert", "Trace route to destination IP address"),
            ("telnet", "Open a telnet session to a remote router or switch"),
            ("exit", "Close console session"),
        ],
        ConsoleMode::UserExec => vec![
            ("disable", "Turn off privileged commands"),
            ("disconnect", "Disconnect an existing telnet session"),
            ("enable", "Turn on privileged commands"),
            ("exit", "Exit from the EXEC"),
            ("logout", "Exit from the EXEC"),
            ("ping", "Send echo messages"),
            ("show", "Show running system information"),
            ("telnet", "Open a telnet connection"),
            ("terminal", "Set terminal line parameters"),
            ("traceroute", "Trace route to destination"),
        ],
        ConsoleMode::PrivilegedExec => {
            let mut cmds = vec![
                ("clear", "Reset functions (arp, cdp, ip route, ip nat, mac-address-table)"),
                ("clock", "Manage the system clock (clock set HH:MM:SS day month year)"),
                ("configure", "Enter configuration mode (configure terminal)"),
                ("copy", "Copy from one file to another (copy running-config startup-config)"),
                ("debug", "Debugging functions (cdp, ip rip, ip ospf, ip nat, ip packet, ppp)"),
                ("disable", "Turn off privileged commands"),
                ("disconnect", "Disconnect an existing network connection"),
                ("erase", "Erase startup-config / nvram"),
                ("exit", "Exit from the EXEC"),
                ("logout", "Exit from the EXEC"),
                ("no", "Negate a command or set its defaults (no debug all)"),
                ("ping", "Send echo messages"),
                ("reload", "Halt and perform a cold restart"),
                ("show", "Show running system information"),
                ("telnet", "Open a telnet connection"),
                ("terminal", "Set terminal line parameters"),
                ("traceroute", "Trace route to destination"),
                ("undebug", "Disable debugging functions (undebug all)"),
                ("write", "Write running configuration to memory"),
            ];
            if kind.is_switch() {
                cmds.push(("vlan", "Configure VLAN parameters (vlan database)"));
                cmds.push(("delete", "Delete flash:vlan.dat or nvram"));
            }
            cmds
        }
        ConsoleMode::GlobalConfig => {
            let mut cmds = vec![
                ("access-list", "Add an access list entry (1-99 standard, 100-199 extended)"),
                ("banner", "Define a login or motd banner"),
                ("cdp", "Global CDP configuration (cdp run, cdp timer, cdp holdtime)"),
                ("config-register", "Define the configuration register (0x2102, 0x2142)"),
                ("enable", "Modify enable password / secret parameters"),
                ("end", "Exit from configure mode"),
                ("exit", "Exit from configure mode"),
                ("frame-relay", "Global Frame Relay configuration (frame-relay switching)"),
                ("hostname", "Set system's network name"),
                ("interface", "Select an interface to configure (f0/0, s0/0, loopback0, vlan1)"),
                ("ip", "Global IP configuration (route, classless, nat, dhcp, host, routing, access-list)"),
                ("line", "Configure a terminal line (console 0, aux 0, vty 0 4)"),
                ("no", "Negate a command or set its defaults"),
                ("router", "Enable a routing process (rip, igrp, eigrp, ospf, isis, bgp)"),
                ("service", "Modify use of network based services (password-encryption)"),
                ("username", "Establish user name authentication"),
            ];
            if kind.is_switch() {
                cmds.push(("vlan", "Configure a VLAN (vlan <id>)"));
                cmds.push(("vtp", "Configure global VTP state (domain, mode, password)"));
                cmds.push(("mac-address-table", "Configure static MAC address table entries"));
                cmds.push(("spanning-tree", "Spanning Tree subsystem"));
            }
            cmds
        }
        ConsoleMode::InterfaceConfig(_) | ConsoleMode::SubInterfaceConfig(_) => vec![
            ("bandwidth", "Set bandwidth informational parameter (kbps)"),
            ("cdp", "CDP interface subcommands (cdp enable)"),
            ("clock", "Configure serial interface clock (clock rate <bps>)"),
            ("description", "Interface specific description"),
            ("duplex", "Configure duplex operation (auto, full, half)"),
            ("encapsulation", "Set encapsulation type (hdlc, ppp, frame-relay, dot1q, isl)"),
            ("end", "Exit from configure mode"),
            ("exit", "Exit from interface configuration mode"),
            ("frame-relay", "Frame relay interface commands (lmi-type, intf-type, interface-dlci, map, route)"),
            ("ip", "Interface Internet Protocol config (address, access-group, nat inside/outside, ospf, helper-address)"),
            ("keepalive", "Enable/configure keepalive"),
            ("no", "Negate a command or set its defaults (no shutdown)"),
            ("ppp", "Point-to-Point Protocol (ppp authentication chap)"),
            ("shutdown", "Shutdown the selected interface"),
            ("speed", "Configure speed operation (10, 100, auto)"),
            ("switchport", "Set switching mode characteristics (mode, access vlan, trunk, port-security)"),
            ("spanning-tree", "Spanning Tree subsystem (portfast)"),
            ("trunk", "Switch 1900 trunk mode (on, off, auto, desirable)"),
            ("vlan-membership", "Switch 1900 VLAN membership (static <id>)"),
        ],
        ConsoleMode::LineConfig(_) => vec![
            ("access-class", "Filter connections based on an IP access list"),
            ("end", "Exit from configure mode"),
            ("exec-timeout", "Set the EXEC timeout"),
            ("exit", "Exit from line configuration mode"),
            ("logging", "Modify message logging facilities (logging synchronous)"),
            ("login", "Enable password checking"),
            ("no", "Negate a command or set its defaults"),
            ("password", "Set a password"),
        ],
        ConsoleMode::RouterRip
        | ConsoleMode::RouterIgrp(_)
        | ConsoleMode::RouterEigrp(_)
        | ConsoleMode::RouterOspf(_)
        | ConsoleMode::RouterIsis
        | ConsoleMode::RouterBgp(_) => vec![
            ("area", "OSPF area parameters (stub, nssa, authentication, range)"),
            ("auto-summary", "Enable automatic network number summarization"),
            ("default-information", "Control distribution of default information (originate)"),
            ("end", "Exit from configure mode"),
            ("exit", "Exit from routing protocol configuration mode"),
            ("neighbor", "Specify a neighbor router (BGP)"),
            ("network", "Enable routing on an IP network"),
            ("no", "Negate a command or set its defaults (no auto-summary)"),
            ("passive-interface", "Suppress routing updates on an interface"),
            ("redistribute", "Redistribute information from another routing protocol"),
            ("variance", "Control load balancing variance"),
            ("version", "Set routing protocol version (RIP: 1 or 2)"),
        ],
        ConsoleMode::StandardNacl(_) | ConsoleMode::ExtendedNacl(_) => vec![
            ("deny", "Specify packets to reject"),
            ("end", "Exit from configure mode"),
            ("exit", "Exit from access-list configuration mode"),
            ("no", "Negate a command"),
            ("permit", "Specify packets to forward"),
        ],
        ConsoleMode::DhcpPool(_) => vec![
            ("default-router", "Default routers"),
            ("dns-server", "DNS servers"),
            ("domain-name", "Domain name"),
            ("end", "Exit from configure mode"),
            ("exit", "Exit from DHCP pool configuration mode"),
            ("netbios-name-server", "NetBIOS (WINS) name servers"),
            ("network", "Network number and mask"),
            ("no", "Negate a command"),
        ],
        ConsoleMode::VlanDatabase => vec![
            ("apply", "Apply current changes and bump revision number"),
            ("exit", "Apply changes, bump revision number, and exit mode"),
            ("no", "Negate a command"),
            ("vlan", "Add, delete, or modify values associated with a single VLAN"),
            ("vtp", "Perform VTP administrative functions"),
        ],
        ConsoleMode::ConfigVlan(_) => vec![
            ("end", "Exit from configure mode"),
            ("exit", "Apply changes and exit VLAN configuration mode"),
            ("name", "ASCII name of the VLAN"),
            ("no", "Negate a command"),
        ],
        ConsoleMode::InterfaceVlan(_) => vec![
            ("description", "Interface specific description"),
            ("end", "Exit from configure mode"),
            ("exit", "Exit from interface VLAN mode"),
            ("ip", "Interface IP config (ip address <ip> <mask>)"),
            ("no", "Negate a command (no shutdown)"),
            ("shutdown", "Shutdown VLAN interface"),
        ],
        ConsoleMode::RomMonitor => vec![
            ("confreg", "Configuration register utility (confreg 0x2142 / 0x2102)"),
            ("reset", "System reset"),
        ],
        ConsoleMode::Switch1900Menu => vec![("K", "Command Line Interface")],
    }
}

pub fn context_help(kind: DeviceKind, mode: &ConsoleMode, raw: &str) -> String {
    let trimmed = raw.trim_end_matches('?').trim();
    let cmds = mode_commands(kind, mode);
    let mut out = String::new();

    if trimmed.is_empty() {
        for (name, desc) in cmds {
            out.push_str(&format!("  {:<22} {}\n", name, desc));
        }
        return out;
    }

    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    if parts.len() == 1 && !raw.ends_with(" ?") {
        let p = parts[0].to_ascii_lowercase();
        let matches: Vec<_> = cmds
            .into_iter()
            .filter(|(n, _)| n.starts_with(&p))
            .collect();
        if matches.is_empty() {
            return format!("% Unrecognized command \"{}\"\n", parts[0]);
        }
        for (n, d) in matches {
            out.push_str(&format!("  {:<22} {}\n", n, d));
        }
        return out;
    }

    // Subcommand contextual help for key commands
    let first = parts[0].to_ascii_lowercase();
    if "show".starts_with(&first) {
        for (sub, desc) in [
            ("access-lists", "List access lists"),
            ("arp", "ARP table"),
            ("cdp", "CDP information (neighbors, neighbors detail, traffic, interface)"),
            ("clock", "Display the system clock"),
            ("controllers", "Interface controller status"),
            ("flash", "Display information about flash: file system"),
            ("frame-relay", "Frame-Relay information (lmi, map, pvc, route)"),
            ("history", "Display the session command history"),
            ("hosts", "IP domain-name, lookup style, nameservers, and host table"),
            ("interfaces", "Interface status and configuration"),
            ("ip", "IP information (route, protocols, interface brief, ospf, eigrp, nat, access-lists, arp, dhcp)"),
            ("mac-address-table", "MAC forwarding table"),
            ("port-security", "Show secure port information"),
            ("protocols", "Active network routing protocols"),
            ("running-config", "Current operating configuration"),
            ("sessions", "Information about Telnet connections"),
            ("spanning-tree", "Spanning tree topology"),
            ("startup-config", "Contents of startup configuration"),
            ("terminal", "Display terminal configuration parameters"),
            ("users", "Display information about terminal lines"),
            ("version", "System hardware and software status"),
            ("vlan", "Catalyst VLAN status"),
            ("vtp", "VTP status"),
        ] {
            out.push_str(&format!("  {:<22} {}\n", sub, desc));
        }
        return out;
    }

    format!("  <cr>                   Execute command '{}'\n", trimmed)
}

pub fn tab_complete(kind: DeviceKind, mode: &ConsoleMode, input: &str) -> String {
    let parts: Vec<&str> = input.split_whitespace().collect();
    if parts.len() != 1 || input.ends_with(' ') {
        return input.to_string();
    }
    let p = parts[0].to_ascii_lowercase();
    let matches: Vec<&str> = mode_commands(kind, mode)
        .into_iter()
        .map(|(n, _)| n)
        .filter(|n| n.starts_with(&p))
        .collect();
    if matches.len() == 1 {
        format!("{} ", matches[0])
    } else {
        input.to_string()
    }
}
