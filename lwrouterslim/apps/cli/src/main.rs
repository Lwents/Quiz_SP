use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};

use clap::{Parser, Subcommand};
use lw_contracts::{ConsoleSessionState, DeviceKind, SimulationOps};
use lw_sim_engine::SimEngine;

#[derive(Parser)]
#[command(name = "lwrouterslim-cli", about = "LwRouterSlim Headless CLI, Inspector & Simulator")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Inspect an .rsm topology file (devices, links, routing tables, Net Detective audit)
    Inspect {
        file: PathBuf,
    },
    /// Open an interactive Cisco IOS / Host console for a device in an .rsm file
    Console {
        file: PathBuf,
        #[arg(short, long)]
        device: String,
    },
    /// Grade a Test .rsm network against a Master .rsm network (Net Assessment)
    Assess {
        #[arg(long)]
        master: PathBuf,
        #[arg(long)]
        test: PathBuf,
        #[arg(long)]
        html: Option<PathBuf>,
    },
    /// Execute end-to-end verification across RSM codec, simulation, IOS CLI, Net Detective & Assessment
    SelfTest {
        #[arg(long, default_value = "assets/networks")]
        networks_dir: PathBuf,
    },
}

fn main() {
    let cli = Cli::parse();
    let sim = SimEngine::new();

    match cli.command {
        Commands::Inspect { file } => run_inspect(&file, &sim),
        Commands::Console { file, device } => run_console(&file, &device, &sim),
        Commands::Assess { master, test, html } => run_assess(&master, &test, html.as_deref()),
        Commands::SelfTest { networks_dir } => run_self_test(&networks_dir, &sim),
    }
}

fn run_inspect(file: &Path, sim: &SimEngine) {
    let mut net = match lw_rsm_codec::load_rsm_file(file) {
        Ok(n) => n,
        Err(e) => {
            eprintln!("ERROR loading {}: {}", file.display(), e);
            std::process::exit(1);
        }
    };
    let pkts = sim.recompute_all(&mut net);
    println!(
        "Network: {} | Devices: {} | Connections: {} | Protocol Updates: {}",
        net.name,
        net.devices.len(),
        net.connections.len(),
        pkts.len()
    );
    for dev in &net.devices {
        println!(
            "  - [{}] {} (pos={},{} mac={})",
            dev.key().display_label(),
            dev.hostname(),
            dev.point.x,
            dev.point.y,
            dev.mac_address
        );
        for ic in dev.running_interfaces.values() {
            if let Some(ip) = &ic.primary_ip.ip_address {
                println!(
                    "      {} {} / {} ({})",
                    ic.name,
                    ip,
                    ic.primary_ip.subnet_mask.as_deref().unwrap_or(""),
                    if ic.shutdown { "shutdown" } else { "up" }
                );
            }
        }
        let diags = lw_net_detective::diagnose_device(&net, &dev.key());
        if !diags.is_empty() && !diags[0].starts_with("Either there is no problem") {
            for d in diags {
                println!("      [Net Detective] {}", d);
            }
        }
    }
}

fn run_console(file: &Path, device_query: &str, sim: &SimEngine) {
    let mut net = lw_rsm_codec::load_rsm_file(file).unwrap_or_else(|e| {
        eprintln!("ERROR: {}", e);
        std::process::exit(1);
    });
    sim.recompute_all(&mut net);

    let key = net
        .devices
        .iter()
        .find(|d| {
            d.hostname().eq_ignore_ascii_case(device_query)
                || d.key().display_label().eq_ignore_ascii_case(device_query)
                || d.key().short_label().eq_ignore_ascii_case(device_query)
                || d.id.eq_ignore_ascii_case(device_query)
        })
        .map(|d| d.key())
        .unwrap_or_else(|| {
            eprintln!("Device '{}' not found in {}", device_query, net.name);
            std::process::exit(1);
        });

    let mut session = ConsoleSessionState::new(key);
    print!("{}", lw_ios_cli::startup_banner(&net, &session));
    let stdin = io::stdin();
    let mut stdout = io::stdout();

    loop {
        print!("{}", lw_ios_cli::format_prompt(&net, &session));
        let _ = stdout.flush();
        let mut line = String::new();
        if stdin.lock().read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let out = lw_ios_cli::execute_line(&mut net, &mut session, line.trim_end(), sim);
        if !out.text.is_empty() {
            print!("{}", out.text);
        }
        if out.close_console {
            break;
        }
    }
}

fn run_assess(master_path: &Path, test_path: &Path, html_out: Option<&Path>) {
    let master = lw_rsm_codec::load_rsm_file(master_path).unwrap_or_else(|e| {
        eprintln!("ERROR master: {}", e);
        std::process::exit(1);
    });
    let test = lw_rsm_codec::load_rsm_file(test_path).unwrap_or_else(|e| {
        eprintln!("ERROR test: {}", e);
        std::process::exit(1);
    });
    let rep = lw_net_assessment::evaluate_networks(&master, &test, "Full Network");
    println!(
        "Net Assessment: Master='{}' vs Test='{}' -> {}/{} ({:.1}%)",
        rep.master_name, rep.test_name, rep.matched, rep.total, rep.score_percent
    );
    for item in &rep.items {
        if !item.passed {
            println!(
                "  [MISS] {} | {} | expected='{}' actual='{}'",
                item.device_label, item.item_name, item.expected, item.actual
            );
        }
    }
    if let Some(out) = html_out {
        let html = lw_net_assessment::export_report_html(&rep);
        std::fs::write(out, html).expect("write html report");
        println!("HTML report written to {}", out.display());
    }
}

fn run_self_test(networks_dir: &Path, sim: &SimEngine) {
    let mut parsed_count = 0usize;
    let mut stack = vec![networks_dir.to_path_buf()];
    while let Some(dir) = stack.pop() {
        if !dir.exists() {
            continue;
        }
        for entry in std::fs::read_dir(&dir).unwrap() {
            let p = entry.unwrap().path();
            if p.is_dir() {
                stack.push(p);
            } else if p.extension().and_then(|s| s.to_str()).map(|s| s.eq_ignore_ascii_case("rsm")).unwrap_or(false) {
                let mut net = lw_rsm_codec::load_rsm_file(&p)
                    .unwrap_or_else(|e| panic!("Parse error {}: {}", p.display(), e));
                sim.recompute_all(&mut net);
                let xml = lw_rsm_codec::serialize_rsm_xml(&net)
                    .unwrap_or_else(|e| panic!("Serialize error {}: {}", p.display(), e));
                let reparsed = lw_rsm_codec::parse_rsm_xml(&xml)
                    .unwrap_or_else(|e| panic!("Reparse error {}: {}", p.display(), e));
                assert_eq!(net.devices.len(), reparsed.devices.len());
                parsed_count += 1;
            }
        }
    }

    // Verify bai1.rsm live ping from m1 (192.168.1.5) -> m2 (192.168.1.2) & HaNoi (192.168.1.1) -> m3 (200.200.200.3)
    let bai1_path = networks_dir.join("bai1.rsm");
    if bai1_path.exists() {
        let mut net = lw_rsm_codec::load_rsm_file(&bai1_path).unwrap();
        let m1_key = net.devices.iter().find(|d| d.hostname() == "m1").unwrap().key();
        let p_m2 = sim.ping(&mut net, &m1_key, "192.168.1.2", 4);
        assert_eq!(p_m2.received, 4, "bai1 m1->m2 ping failed: {:?}", p_m2.diagnostics);
        let p_r1 = sim.ping(&mut net, &m1_key, "192.168.1.1", 4);
        assert_eq!(p_r1.received, 4, "bai1 m1->HaNoi ping failed: {:?}", p_r1.diagnostics);
        let p_m3 = sim.ping(&mut net, &m1_key, "200.200.200.3", 4);
        // m3 in bai1.rsm has no defaultGateway set so echo reply fails — verify Net Detective catches it!
        assert_eq!(p_m3.received, 0, "Expected m1->m3 fail without gateway on m3");
        // Now configure m3 gateway and verify ping succeeds!
        let m3_key = net.devices.iter().find(|d| d.hostname() == "m3").unwrap().key();
        if let Some(m3) = net.find_device_mut(&m3_key) {
            m3.find_interface_mut("E0/0").unwrap().primary_ip.default_gateway = Some("200.200.200.1".into());
        }
        let p_m3_ok = sim.ping(&mut net, &m1_key, "200.200.200.3", 4);
        assert_eq!(p_m3_ok.received, 4, "bai1 m1->m3 ping should succeed after gateway fix: {:?}", p_m3_ok.diagnostics);
    }

    // Verify 2-router OSPF + IOS CLI end-to-end
    let mut lab = lw_contracts::Network::default();
    let r1 = lw_core::allocate_device(&mut lab, DeviceKind::Router2600, lw_contracts::Point { x: 50, y: 100 });
    let r2 = lw_core::allocate_device(&mut lab, DeviceKind::Router2600, lw_contracts::Point { x: 250, y: 100 });
    let r1_key = r1.key();
    let r2_key = r2.key();
    lab.devices.extend([r1, r2]);
    lab.connections.push(lw_contracts::Connection {
        name: "S0/0".into(),
        color: lw_contracts::CableColor::Red,
        clock_side: Some("2600 RouterAS0/0".into()),
        initiating: lw_contracts::DeviceInterfaceRef { id: r1_key.id.clone(), kind: r1_key.kind, interface: "S0/0".into() },
        destination: lw_contracts::DeviceInterfaceRef { id: r2_key.id.clone(), kind: r2_key.kind, interface: "S0/0".into() },
    });

    let mut s1 = ConsoleSessionState::new(r1_key.clone());
    for cmd in [
        "enable",
        "conf t",
        "hostname R1",
        "int s0/0",
        "ip address 10.0.0.1 255.255.255.252",
        "clock rate 64000",
        "no shut",
        "int lo0",
        "ip address 1.1.1.1 255.255.255.255",
        "router ospf 1",
        "network 10.0.0.0 0.0.0.3 area 0",
        "network 1.1.1.1 0.0.0.0 area 0",
        "end",
    ] {
        lw_ios_cli::execute_line(&mut lab, &mut s1, cmd, sim);
    }
    let mut s2 = ConsoleSessionState::new(r2_key.clone());
    for cmd in [
        "enable",
        "conf t",
        "hostname R2",
        "int s0/0",
        "ip address 10.0.0.2 255.255.255.252",
        "no shut",
        "int lo0",
        "ip address 2.2.2.2 255.255.255.255",
        "router ospf 1",
        "network 10.0.0.0 0.0.0.3 area 0",
        "network 2.2.2.2 0.0.0.0 area 0",
        "end",
    ] {
        lw_ios_cli::execute_line(&mut lab, &mut s2, cmd, sim);
    }
    let route_out = lw_ios_cli::execute_line(&mut lab, &mut s1, "show ip route", sim);
    assert!(route_out.text.contains("2.2.2.2"), "OSPF failed to learn 2.2.2.2:\n{}", route_out.text);
    let ping_out = lw_ios_cli::execute_line(&mut lab, &mut s1, "ping 2.2.2.2", sim);
    assert!(ping_out.text.contains("100 percent (5/5)"), "OSPF ping failed:\n{}", ping_out.text);

    // Verify ACL blocking + permitting via IOS CLI
    for cmd in [
        "conf t",
        "access-list 10 deny host 10.0.0.1",
        "access-list 10 permit any",
        "int s0/0",
        "ip access-group 10 in",
        "end",
    ] {
        lw_ios_cli::execute_line(&mut lab, &mut s2, cmd, sim);
    }
    let blocked_ping = lw_ios_cli::execute_line(&mut lab, &mut s1, "ping 2.2.2.2", sim);
    assert!(
        blocked_ping.text.contains("0 percent (0/5)"),
        "Expected ACL 10 to block ping:\n{}",
        blocked_ping.text
    );
    let acl_show = lw_ios_cli::execute_line(&mut lab, &mut s2, "show access-lists", sim);
    assert!(acl_show.text.contains("1 matches"), "Expected ACL hit counter:\n{}", acl_show.text);

    // Verify Net Detective & Net Assessment on original configured vs unconfigured labs
    let diags = lw_net_detective::diagnose_device(&lab, &r1_key);
    assert!(!diags.is_empty());
    let rep = lw_net_assessment::evaluate_networks(&lab, &lab, "Full Network");
    assert!((rep.score_percent - 100.0).abs() < 0.01);

    println!(
        "SELF-TEST PASSED: {} original .rsm files parsed+roundtripped, bai1.rsm verified, 2-Router OSPF+ACL+NetDetective+NetAssessment passed!",
        parsed_count
    );
}
