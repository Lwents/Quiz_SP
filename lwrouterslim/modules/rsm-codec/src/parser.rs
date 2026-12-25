use std::collections::BTreeMap;
use std::path::Path;

use lw_contracts::{
    AccessList, AccessListEntry, ApplicationInfo, Attachment, BgpConfig, CableColor, Connection,
    Device, DeviceConfig, DeviceInterfaceRef, DeviceKind, DhcpPool, Dimension, EigrpConfig,
    Encapsulation, FrameInterfaceType, FrameRelayRoute, IgrpConfig, InterfaceConfig, InterfaceKind,
    IpConfig, IsisConfig, LmiType, MacEntryType, MacTableEntry, NatConfig, NatDynamicRule, NatPool,
    NatStaticRule, Network, OspfConfig, OspfLsaDatabase, OspfNeighbor, OspfNetwork, ParmValue,
    PassiveProtocolEntry, Point, ProtocolsConfig, RipConfig, RouteEntry, RouteSource,
    SubInterfaceConfig, TrunkEncapsulation, TrunkMode, VlanConfig,
};
use quick_xml::events::Event;
use quick_xml::Reader;

use crate::CodecError;

#[derive(Debug, Default)]
struct XmlNode {
    tag: String,
    attrs: BTreeMap<String, String>,
    text: String,
    children: Vec<XmlNode>,
}

impl XmlNode {
    fn attr(&self, k: &str) -> Option<&str> {
        self.attrs.get(k).map(String::as_str)
    }

    fn child(&self, tag: &str) -> Option<&XmlNode> {
        self.children.iter().find(|c| c.tag == tag)
    }

    fn child_text(&self, tag: &str) -> Option<String> {
        self.child(tag)
            .map(|c| c.text.trim().to_string())
            .filter(|s| !s.is_empty())
    }

    fn children_by<'a>(&'a self, tag: &'a str) -> impl Iterator<Item = &'a XmlNode> {
        self.children.iter().filter(move |c| c.tag == tag)
    }
}

fn parse_dom(xml: &str) -> Result<XmlNode, CodecError> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);
    let mut stack: Vec<XmlNode> = Vec::new();
    let mut root: Option<XmlNode> = None;

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                let tag = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let mut attrs = BTreeMap::new();
                for a in e.attributes().flatten() {
                    let k = String::from_utf8_lossy(a.key.as_ref()).to_string();
                    let v = a
                        .unescape_value()
                        .map(|c| c.into_owned())
                        .unwrap_or_else(|_| String::from_utf8_lossy(&a.value).to_string());
                    attrs.insert(k, v);
                }
                stack.push(XmlNode {
                    tag,
                    attrs,
                    text: String::new(),
                    children: Vec::new(),
                });
            }
            Ok(Event::Empty(e)) => {
                let tag = String::from_utf8_lossy(e.name().as_ref()).to_string();
                let mut attrs = BTreeMap::new();
                for a in e.attributes().flatten() {
                    let k = String::from_utf8_lossy(a.key.as_ref()).to_string();
                    let v = a
                        .unescape_value()
                        .map(|c| c.into_owned())
                        .unwrap_or_else(|_| String::from_utf8_lossy(&a.value).to_string());
                    attrs.insert(k, v);
                }
                let node = XmlNode {
                    tag,
                    attrs,
                    text: String::new(),
                    children: Vec::new(),
                };
                if let Some(parent) = stack.last_mut() {
                    parent.children.push(node);
                } else {
                    root = Some(node);
                }
            }
            Ok(Event::Text(e)) => {
                if let Some(top) = stack.last_mut() {
                    if let Ok(s) = e.unescape() {
                        top.text.push_str(&s);
                    }
                }
            }
            Ok(Event::CData(e)) => {
                if let Some(top) = stack.last_mut() {
                    top.text.push_str(&String::from_utf8_lossy(e.as_ref()));
                }
            }
            Ok(Event::End(_)) => {
                if let Some(node) = stack.pop() {
                    if let Some(parent) = stack.last_mut() {
                        parent.children.push(node);
                    } else {
                        root = Some(node);
                    }
                }
            }
            Ok(Event::Eof) => break,
            Err(err) => return Err(CodecError(format!("XML parse error: {}", err))),
            _ => {}
        }
    }

    root.ok_or_else(|| CodecError("Empty RSM XML document".into()))
}

pub fn load_rsm_file(path: &Path) -> Result<Network, CodecError> {
    let bytes = std::fs::read(path)
        .map_err(|e| CodecError(format!("Unable to read {}: {}", path.display(), e)))?;
    let text = String::from_utf8_lossy(&bytes);
    parse_rsm_xml(&text)
}

pub fn parse_rsm_xml(xml: &str) -> Result<Network, CodecError> {
    let root = parse_dom(xml)?;
    if root.tag != "network" {
        return Err(CodecError(format!(
            "Expected <network> root element, found <{}>",
            root.tag
        )));
    }

    let mut net = Network::default();
    if let Some(name) = root.attr("networkName") {
        net.name = name.to_string();
    }
    net.password = root.attr("password").map(ToOwned::to_owned);
    if let Some(nd) = root.attr("ndEnabled") {
        net.nd_enabled = !nd.eq_ignore_ascii_case("false");
    }

    if let Some(ai) = root.child("applicationInformation") {
        net.app_info = ApplicationInfo {
            company: ai.child_text("company").unwrap_or_else(|| "routersim".into()),
            product: ai.child_text("product").unwrap_or_else(|| "ccna".into()),
            version: ai.child_text("version").unwrap_or_else(|| "5.0.03".into()),
            build: ai.child_text("build").unwrap_or_default(),
            user: ai.child_text("user").unwrap_or_else(|| "Lwent".into()),
        };
    }

    net.background_rgb = parse_i32_child(&root, "backgroundRGB", -1);
    net.host_counter = parse_u32_child(&root, "hostCounter", 0);
    net.router2600_counter = parse_u32_child(&root, "router2600Counter", 0);
    net.switch1900_counter = parse_u32_child(&root, "switch1900Counter", 0);
    net.switch2950_counter = parse_u32_child(&root, "switch2950Counter", 0);
    net.switch3550_counter = parse_u32_child(&root, "switch3550Counter", 0);
    net.switch4000_counter = parse_u32_child(&root, "switch4000Counter", 0);
    net.net_connect_counter = parse_u32_child(&root, "netConnectCounter", 0);

    if let Some(devs) = root.child("devices") {
        for (idx, dnode) in devs.children.iter().enumerate() {
            if let Some(dev) = parse_device(dnode, idx) {
                net.devices.push(dev);
            }
        }
    }

    if let Some(conns) = root.child("connections") {
        for cnode in conns.children_by("connection") {
            if let Some(c) = parse_connection(cnode) {
                net.connections.push(c);
            }
        }
    }

    if let Some(atts) = root.child("attachments") {
        for anode in atts.children_by("attachment") {
            let pt = anode
                .child("point")
                .map(parse_point)
                .unwrap_or_default();
            net.attachments.push(Attachment {
                name: anode.attr("name").unwrap_or("file").to_string(),
                kind: anode.attr("type").unwrap_or("txt").to_string(),
                point: pt,
                data_base64: anode.child_text("attachmentData").unwrap_or_default(),
            });
        }
    }

    Ok(net)
}

fn parse_device(node: &XmlNode, idx: usize) -> Option<Device> {
    let kind = DeviceKind::from_xml_tag(&node.tag)
        .or_else(|| node.attr("type").and_then(DeviceKind::from_display_type))?;
    let id = node.attr("id").unwrap_or("A").to_string();
    let point = node.child("point").map(parse_point).unwrap_or_default();
    let dimension = node.child("dimension").map(|d| Dimension {
        width: d.attr("width").and_then(|s| s.parse().ok()).unwrap_or(48),
        height: d.attr("height").and_then(|s| s.parse().ok()).unwrap_or(48),
    });
    let mac = node
        .child_text("macAddress")
        .unwrap_or_else(|| lw_core::generate_cisco_mac((idx as u64 + 1) * 7919));
    let changed = node
        .child_text("changed")
        .map(|s| s.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    let mut ping_errors = Vec::new();
    if let Some(pe) = node.child("pingErrors") {
        for item in pe.children_by("item") {
            let t = item.text.trim();
            if !t.is_empty() {
                ping_errors.push(t.to_string());
            }
        }
    }

    let (default_cfg, default_ifaces) = lw_core::default_device_state(kind, &id);
    let running_config = node
        .child("runningConfig")
        .map(|c| parse_device_config(c, kind, &default_cfg))
        .unwrap_or(default_cfg.clone());
    let running_interfaces = node
        .child("runningInterfaces")
        .map(parse_interfaces)
        .filter(|m| !m.is_empty())
        .unwrap_or(default_ifaces.clone());

    let startup_config = node
        .child("startupConfig")
        .map(|c| parse_device_config(c, kind, &default_cfg));
    let startup_interfaces = node.child("startupInterfaces").map(parse_interfaces);

    Some(Device {
        id,
        kind,
        point,
        dimension,
        mac_address: mac,
        changed,
        ping_errors,
        running_config,
        running_interfaces,
        startup_config,
        startup_interfaces,
        arp_cache: BTreeMap::new(),
    })
}

fn parse_device_config(node: &XmlNode, kind: DeviceKind, defaults: &DeviceConfig) -> DeviceConfig {
    let mut cfg = defaults.clone();

    for parms_group in node.children_by("parms") {
        for p in parms_group.children_by("parm") {
            if let Some(name) = p.attr("name") {
                let ty = p.attr("type").unwrap_or("string");
                cfg.parms
                    .insert(name.to_string(), ParmValue::from_typed(ty, &p.text));
            }
        }
    }

    if let Some(prots) = node.child("protocols") {
        cfg.protocols = parse_protocols(prots, &cfg);
    }

    if let Some(rt) = node.child("routingTable") {
        cfg.routing_table = parse_routing_table(rt);
    }

    if let Some(irt) = node.child("inactiveRoutingTable") {
        cfg.inactive_routing_table = parse_routing_table(irt);
    }

    if let Some(acls) = node.child("accessLists") {
        for a in acls.children_by("accessList") {
            if let Some(acl) = parse_access_list(a) {
                cfg.access_lists.insert(acl.id.clone(), acl);
            }
        }
    }

    if let Some(ihm) = node.child("ipHostMap") {
        for e in ihm.children_by("ipHostEntry") {
            if let Some(k) = e.attr("key") {
                let addrs: Vec<String> = e
                    .children_by("ipHostAddress")
                    .map(|x| x.text.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect();
                if !addrs.is_empty() {
                    cfg.ip_host_map.insert(k.to_string(), addrs);
                }
            }
        }
    }

    if let Some(iht) = node.child("ipHostTable") {
        for m in iht.children_by("map") {
            if let Some(k) = m.attr("key") {
                let ip = m.text.trim().to_string();
                if !ip.is_empty() {
                    cfg.ip_host_map.entry(k.to_string()).or_default().push(ip);
                }
            }
        }
    }

    if let Some(dnl) = node.child("defaultNetworkList") {
        for d in dnl.children_by("defaultNetwork") {
            let t = d.text.trim();
            if !t.is_empty() {
                cfg.default_networks.push(t.to_string());
            }
        }
    }

    if let Some(nat) = node.child("networkAddressTranslator") {
        cfg.nat = parse_nat(nat);
    }

    if let Some(dp) = node.child("dhcpPoolsMap") {
        for e in dp.children_by("dhcpPoolEntry") {
            if let Some(k) = e.attr("key") {
                cfg.dhcp_pools.insert(
                    k.to_string(),
                    DhcpPool {
                        name: k.to_string(),
                        network_number: e.child_text("networkNumber"),
                        network_mask: e.child_text("networkMask"),
                        default_router: e.child_text("defaultRouter"),
                        dns_server: e.child_text("dnsServer"),
                        domain_name: e.child_text("domainName"),
                        netbios_name_server: e.child_text("netbiosNameServer"),
                    },
                );
            }
        }
    }

    if let Some(de) = node.child("dhcpExcludedMap") {
        for e in de.children_by("dhcpExcludedEntry") {
            if let (Some(k), Some(v)) = (e.attr("key"), e.child_text("ipAddress")) {
                cfg.dhcp_excluded.insert(k.to_string(), v);
            }
        }
    }

    if let Some(db) = node.child("dhcpBindingsMap") {
        for e in db.children_by("dhcpBindingsEntry") {
            if let (Some(k), Some(v)) = (e.attr("key"), e.child_text("macAddress")) {
                cfg.dhcp_bindings.insert(k.to_string(), v);
            }
        }
    }

    if let Some(lsa) = node.child("ospfLsaDatabase") {
        let mut db = OspfLsaDatabase {
            dr: lsa.child_text("dr"),
            bdr: lsa.child_text("bdr"),
            neighbors: Vec::new(),
        };
        if let Some(nbs) = lsa.child("ospfNeighbors") {
            for nb in nbs.children_by("neighbor") {
                if let Some(k) = nb.attr("key") {
                    db.neighbors.push(OspfNeighbor {
                        neighbor_id: k.to_string(),
                        ip_address: k.to_string(),
                        interface: "F0/0".into(),
                        priority: parse_u32_child(nb, "ospfPriority", 1) as u8,
                        state: nb.child_text("ospfState").unwrap_or_else(|| "FULL".into()),
                    });
                }
            }
        }
        cfg.ospf_lsa_db = db;
    }

    if let Some(vlans) = node.child("vlans") {
        for v in vlans.children_by("vlan") {
            if let Some(id) = v.attr("id").and_then(|s| s.parse::<u16>().ok()) {
                let raw_name = v.attr("name").unwrap_or("").to_string();
                let name = if raw_name.is_empty() && id == 1 {
                    "default".to_string()
                } else if raw_name.is_empty() {
                    format!("VLAN{:04}", id)
                } else {
                    raw_name
                };
                let ip_config = v.child("ipConfig").map(parse_ip_config).unwrap_or_default();
                cfg.vlans.insert(id, VlanConfig { id, name, ip_config });
            }
        }
    }

    if let Some(ipcfg) = node.child("ipConfig") {
        cfg.switch_ip = parse_ip_config(ipcfg);
    }

    if let Some(mt) = node.child("macAddressTable") {
        for e in mt.children_by("macAddressTableEntry") {
            if let Some(mac) = e.child_text("macAddress").or_else(|| e.attr("key").map(ToOwned::to_owned)) {
                let ty = match parse_u32_child(e, "type", 2) {
                    1 => MacEntryType::Static,
                    _ => MacEntryType::Dynamic,
                };
                let vlan_id = parse_u32_child(e, "vlanId", 1) as u16;
                let port = e.child_text("port").unwrap_or_else(|| "F0/1".into());
                cfg.mac_table.insert(
                    mac.clone(),
                    MacTableEntry {
                        mac_address: mac,
                        entry_type: ty,
                        vlan_id,
                        port,
                    },
                );
            }
        }
    }

    if kind.is_switch() && !cfg.vlans.contains_key(&1) {
        cfg.vlans.insert(
            1,
            VlanConfig {
                id: 1,
                name: "default".into(),
                ip_config: IpConfig::default(),
            },
        );
    }

    cfg
}

fn parse_protocols(node: &XmlNode, cfg: &DeviceConfig) -> ProtocolsConfig {
    let mut p = ProtocolsConfig::default();

    if let Some(rip) = node.child("rip") {
        let mut networks = BTreeMap::new();
        if let Some(nm) = rip.child("networkMap") {
            for m in nm.children_by("map") {
                if let Some(k) = m.attr("key") {
                    let v = m.text.trim();
                    networks.insert(k.to_string(), if v.is_empty() { k.to_string() } else { v.to_string() });
                }
            }
        }
        let version = if cfg.get_bool("IS_RIP2_RUN", false) { 2 } else { 1 };
        p.rip = Some(RipConfig {
            enabled: true,
            version,
            networks,
            default_information_originate: parse_bool_child(rip, "defaultInformationOriginate", false),
            auto_summary: cfg.get_bool("IS_AUTO_SUMMARY", true),
        });
    }

    if let Some(igrps) = node.child("igrps") {
        for ig in igrps.children_by("igrp") {
            let as_num = ig.attr("adminSys").and_then(|s| s.parse().ok()).unwrap_or(100);
            let variance = ig.attr("variance").and_then(|s| s.parse().ok()).unwrap_or(1);
            let mut networks = BTreeMap::new();
            if let Some(nm) = ig.child("networkMap") {
                for m in nm.children_by("map") {
                    if let Some(k) = m.attr("key") {
                        networks.insert(k.to_string(), m.text.trim().to_string());
                    }
                }
            }
            p.igrps.push(IgrpConfig {
                admin_sys: as_num,
                networks,
                default_information_originate: parse_bool_child(ig, "defaultInformationOriginate", false),
                variance,
            });
        }
    }

    if let Some(eigrps) = node.child("eigrps") {
        for eg in eigrps.children_by("eigrp") {
            let as_num = eg.attr("adminSys").and_then(|s| s.parse().ok()).unwrap_or(100);
            let variance = eg.attr("variance").and_then(|s| s.parse().ok()).unwrap_or(1);
            let mut networks = BTreeMap::new();
            if let Some(nm) = eg.child("networkMap") {
                for m in nm.children_by("map") {
                    if let Some(k) = m.attr("key") {
                        networks.insert(k.to_string(), m.text.trim().to_string());
                    }
                }
            }
            p.eigrps.push(EigrpConfig {
                admin_sys: as_num,
                networks,
                default_information_originate: parse_bool_child(eg, "defaultInformationOriginate", false),
                auto_summary: cfg.get_bool("IS_AUTO_SUMMARY", true),
                variance,
            });
        }
    }

    if let Some(ospfs) = node.child("ospfs") {
        for o in ospfs.children_by("ospf") {
            let pid = o.attr("processId").and_then(|s| s.parse().ok()).unwrap_or(1);
            let mut nets = Vec::new();
            if let Some(nm) = o.child("networkMap") {
                for m in nm.children_by("map") {
                    if let (Some(na), Some(wa)) = (m.child_text("networkAddress"), m.child_text("wildcardAddress")) {
                        let area = parse_u32_child(m, "areaNumber", 0);
                        let key = m
                            .attr("key")
                            .map(ToOwned::to_owned)
                            .unwrap_or_else(|| format!("{}/{}", na, wa));
                        nets.push(OspfNetwork {
                            key,
                            network_address: na,
                            wildcard_address: wa,
                            area_number: area,
                        });
                    }
                }
            }
            let mut area_auth = Vec::new();
            if let Some(aa) = o.child("areaAuthenticationList") {
                for aid in aa.children_by("areaId") {
                    if let Ok(v) = aid.text.trim().parse::<u32>() {
                        area_auth.push(v);
                    }
                }
            }
            p.ospfs.push(OspfConfig {
                process_id: pid,
                networks: nets,
                default_information_originate: parse_bool_child(o, "defaultInformationOriginate", false),
                area_authentication: area_auth,
            });
        }
    }

    if let Some(isis) = node.child("isis") {
        p.isis = Some(IsisConfig {
            enabled: true,
            level: parse_u32_child(isis, "level", 3) as u8,
            system_id: isis.child_text("systemId"),
            nets: Vec::new(),
        });
    }

    if let Some(bgp) = node.child("bgp") {
        let mut nets = Vec::new();
        if let Some(nm) = bgp.child("networkMap") {
            for m in nm.children_by("map") {
                if let (Some(na), Some(wa)) = (m.child_text("networkAddress"), m.child_text("wildcardAddress")) {
                    nets.push(OspfNetwork {
                        key: m.attr("key").unwrap_or("").to_string(),
                        network_address: na,
                        wildcard_address: wa,
                        area_number: 0,
                    });
                }
            }
        }
        let mut neighbors = Vec::new();
        if let Some(nbs) = bgp.child("bgpNeighbors") {
            for nb in nbs.children_by("neighbor") {
                let t = nb.text.trim();
                if !t.is_empty() {
                    neighbors.push(t.to_string());
                }
            }
        }
        p.bgp = Some(BgpConfig {
            autonomous_system: bgp
                .attr("autonomousSystem")
                .and_then(|s| s.parse().ok())
                .unwrap_or(65000),
            is_auto_summary: bgp
                .attr("isAutoSummary")
                .map(|s| s.eq_ignore_ascii_case("true"))
                .unwrap_or(false),
            is_synchronization: bgp
                .attr("isSynchronization")
                .map(|s| s.eq_ignore_ascii_case("true"))
                .unwrap_or(false),
            networks: nets,
            neighbors,
            msg_received: parse_u32_child(bgp, "messageReceivedCounter", 0),
            msg_sent: parse_u32_child(bgp, "messageSentCounter", 0),
        });
    }

    p
}

fn parse_routing_table(node: &XmlNode) -> Vec<RouteEntry> {
    let mut routes = Vec::new();
    for r in node.children_by("route") {
        let dest = r
            .child_text("destinationNetwork")
            .unwrap_or_else(|| "0.0.0.0".into());
        let mask = r
            .child_text("destinationSubnet")
            .unwrap_or_else(|| "0.0.0.0".into());
        let next_hop = r.child_text("nextHop");
        let out_if = r
            .child("interfaces")
            .and_then(|i| i.child("deviceInterfaceReference"))
            .and_then(|d| d.attr("interface").map(ToOwned::to_owned));
        let ad = parse_u32_child(r, "administrativeDistance", 1);
        let metric = parse_u32_child(r, "metric", 0);
        let is_rip = r
            .attr("rip")
            .map(|s| s.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
        let source = if is_rip {
            RouteSource::Rip
        } else {
            match ad {
                0 => RouteSource::Connected,
                1 => RouteSource::Static,
                90 => RouteSource::Eigrp,
                100 => RouteSource::Igrp,
                110 => RouteSource::Ospf,
                115 => RouteSource::Isis,
                120 => RouteSource::Rip,
                20 | 200 => RouteSource::Bgp,
                _ => RouteSource::Static,
            }
        };
        let is_default = dest == "0.0.0.0" && mask == "0.0.0.0";
        routes.push(RouteEntry {
            key: r
                .attr("key")
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| lw_core::format_cidr(&dest, &mask)),
            destination_network: dest,
            destination_subnet: mask,
            next_hop,
            out_interface: out_if,
            admin_distance: ad,
            metric,
            source,
            is_default_candidate: is_default,
        });
    }
    routes
}

fn parse_access_list(node: &XmlNode) -> Option<AccessList> {
    let id = node.attr("id")?.to_string();
    let acl_type = node
        .attr("type")
        .and_then(|s| s.parse().ok())
        .unwrap_or_else(|| {
            id.parse::<u32>()
                .map(|n| if n >= 100 { 2 } else { 1 })
                .unwrap_or(1)
        });
    let mut entries = Vec::new();
    for e in node.children_by("accessListEntry") {
        let is_permit = e
            .attr("isPermit")
            .map(|s| s.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
        entries.push(AccessListEntry {
            is_permit,
            protocol: e.child_text("protocol"),
            source_address: e.child_text("sourceAddress"),
            source_wildcard: e.child_text("subnetMask"),
            destination_address: e.child_text("destinationAddress"),
            destination_wildcard: e.child_text("destinationSubnetMask"),
            is_host: parse_bool_child(e, "isHost", false),
            port: e.child_text("port"),
            is_echo_reply: parse_bool_child(e, "isEchoReply", false),
            is_established: parse_bool_child(e, "isEstablished", false),
            is_unreachable: parse_bool_child(e, "isUnreachable", false),
            match_count: 0,
        });
    }
    Some(AccessList {
        id,
        acl_type,
        entries,
    })
}

fn parse_nat(node: &XmlNode) -> NatConfig {
    let mut nat = NatConfig::default();
    if let Some(pm) = node.child("natPoolMap") {
        for pe in pm.children_by("natPoolEntry") {
            if let Some(name) = pe.attr("key") {
                let ips: Vec<String> = pe
                    .children_by("ipAddress")
                    .map(|x| x.text.trim().to_string())
                    .collect();
                if ips.len() >= 3 {
                    nat.pools.insert(
                        name.to_string(),
                        NatPool {
                            name: name.to_string(),
                            start_ip: ips[0].clone(),
                            end_ip: ips[1].clone(),
                            netmask: ips[2].clone(),
                        },
                    );
                }
            }
        }
    }
    if let Some(tm) = node.child("natInsideSourceTranslationMap") {
        for te in tm.children_by("natTranslationEntry") {
            let key = te.attr("key").unwrap_or("");
            if let Some(list) = te.child("natTranslationEntryList") {
                for item in list.children_by("item") {
                    let s = item.text.trim();
                    if key == "STATIC" {
                        let parts: Vec<&str> = s.split(&['&', ' ', ':'][..]).collect();
                        if parts.len() >= 2 {
                            nat.static_rules.push(NatStaticRule {
                                inside_local: parts[0].to_string(),
                                inside_global: parts[1].to_string(),
                            });
                        }
                    } else if key == "DYNAMIC" {
                        // RouterSim encodes "1&RouterSim" or "1&S0/0&overload"
                        let parts: Vec<&str> = s.split('&').collect();
                        if parts.len() >= 2 {
                            let acl_id = parts[0].to_string();
                            let target = parts[1].to_string();
                            let overload = parts
                                .get(2)
                                .map(|p| p.eq_ignore_ascii_case("overload") || p.eq_ignore_ascii_case("true"))
                                .unwrap_or(false);
                            let is_if = target.starts_with('S')
                                || target.starts_with('F')
                                || target.starts_with('E')
                                || target.to_ascii_lowercase().starts_with("serial");
                            nat.dynamic_rules.push(NatDynamicRule {
                                acl_id,
                                pool_name: if is_if { None } else { Some(target.clone()) },
                                interface_name: if is_if { Some(target) } else { None },
                                overload,
                            });
                        }
                    }
                }
            }
        }
    }
    nat.translation_counter = node
        .child_text("natTranslationCounter")
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);
    nat
}

fn parse_interfaces(node: &XmlNode) -> BTreeMap<String, InterfaceConfig> {
    let mut map = BTreeMap::new();
    for ch in &node.children {
        let kind = match ch.tag.as_str() {
            "ethernet" => InterfaceKind::Ethernet,
            "fastEthernet" => InterfaceKind::FastEthernet,
            "serial" => InterfaceKind::Serial,
            "loopback" => InterfaceKind::Loopback,
            _ => continue,
        };
        let name = ch.attr("type").unwrap_or("E0/0").to_string();
        let shutdown = ch
            .attr("shutdown")
            .map(|s| s.eq_ignore_ascii_case("true"))
            .unwrap_or(false);
        let mut ic = InterfaceConfig::new(&name, kind, shutdown);
        if let Some(cdp) = ch.attr("cdpEnabled") {
            ic.cdp_enabled = cdp.eq_ignore_ascii_case("true");
        }
        if let Some(isis) = ch.attr("isisEnabled") {
            ic.isis_enabled = isis.eq_ignore_ascii_case("true");
        }
        ic.description = ch.child_text("description");
        if let Some(p) = ch.child("primaryIpConfig") {
            ic.primary_ip = parse_ip_config(p);
        }
        if let Some(s) = ch.child("secondaryIpConfig") {
            ic.secondary_ip = parse_ip_config(s);
        }
        ic.ip_in_acl = ch.child_text("ipInAccessList").filter(|v| v != "0");
        ic.ip_out_acl = ch.child_text("ipOutAccessList").filter(|v| v != "0");
        if let Some(ps) = ch.child("passiveProtocolSet") {
            for pe in ps.children_by("passiveProtocolEntry") {
                if let Some(pt) = pe.attr("type") {
                    ic.passive_protocols.push(PassiveProtocolEntry {
                        protocol: pt.to_string(),
                        id: pe.attr("id").and_then(|s| s.parse().ok()).unwrap_or(0),
                    });
                }
            }
        }
        ic.fast_switching = parse_bool_child(ch, "fastSwitching", true);
        ic.flow_fast_switching = parse_bool_child(ch, "flowFastSwitching", false);
        ic.same_interface_fast_switching = parse_bool_child(ch, "sameInterfaceFastSwitching", true);
        ic.isis_priority_l1 = parse_u32_child(ch, "isisPriorityLevel1", 64) as u8;
        ic.isis_priority_l2 = parse_u32_child(ch, "isisPriorityLevel2", 64) as u8;
        ic.ospf_priority = ch.child_text("ospfPriority").and_then(|s| s.parse().ok());
        ic.nat_inside = ch
            .child_text("natInside")
            .map(|s| s.eq_ignore_ascii_case("true"));
        ic.ospf_hello_interval = ch.child_text("ospfHelloInterval").and_then(|s| s.parse().ok());
        ic.ospf_dead_interval = ch.child_text("ospfDeadInterval").and_then(|s| s.parse().ok());
        ic.ospf_cost = ch.child_text("ospfCost").and_then(|s| s.parse().ok());
        ic.security_enabled = parse_bool_child(ch, "securityEnabled", false);
        ic.max_secure_addresses = parse_u32_child(ch, "maxSecureAddresses", 132);
        ic.security_violation_counter = parse_u32_child(ch, "securityViolationCounter", 0);
        ic.mac_address_sticky = parse_bool_child(ch, "macAddressSticky", false);
        if let Some(sm) = ch.child("secureMacAddresses") {
            for m in sm.children_by("macAddress") {
                let t = m.text.trim();
                if !t.is_empty() {
                    ic.secure_mac_addresses.insert(t.to_string());
                }
            }
        }
        ic.keepalive = parse_i32_child(ch, "keepalive", 10);
        if let Some(ih) = ch.child("ipHelperAddresses") {
            for m in ih.children_by("map") {
                if let Some(k) = m.attr("key") {
                    ic.ip_helper_addresses.insert(k.to_string(), m.text.trim().to_string());
                }
            }
        }
        if let Some(frm) = ch.child("frameRelayMap") {
            for e in frm.children_by("frameRelayMapEntry") {
                if let Some(ip) = e.attr("key") {
                    let dlcis: Vec<u16> = e
                        .children_by("dlci")
                        .filter_map(|d| d.text.trim().parse().ok())
                        .collect();
                    if !dlcis.is_empty() {
                        ic.frame_relay_map.insert(ip.to_string(), dlcis);
                    }
                }
            }
        }

        ic.duplex_mode = parse_i32_child(ch, "duplexMode", ic.duplex_mode);
        ic.vlan_id = ch.child_text("vlanId").and_then(|s| s.parse().ok());
        if let Some(sp) = ch.child_text("speed") {
            ic.speed = sp;
        }
        if let Some(tm) = ch.child_text("trunkMode") {
            ic.trunk_mode = TrunkMode::from_str_lossy(&tm);
        }
        if let Some(te) = ch.child_text("trunkEncapsulation") {
            ic.trunk_encapsulation = Some(TrunkEncapsulation::from_str_lossy(&te));
        }
        ic.port_fast = parse_bool_child(ch, "portFast", false);
        if let Some(ev) = ch.child("excludedVlans") {
            for v in ev.children_by("vlan") {
                if let Some(id) = v.attr("id").and_then(|s| s.parse().ok()) {
                    ic.excluded_vlans.push(id);
                }
            }
        }
        if let Some(subs) = ch.child("subInterfaces") {
            for sub in subs.children_by("subInterface") {
                let sname = sub.attr("type").unwrap_or("").to_string();
                if !sname.is_empty() {
                    ic.sub_interfaces.insert(
                        sname.clone(),
                        SubInterfaceConfig {
                            name: sname,
                            shutdown: sub
                                .attr("shutdown")
                                .map(|s| s.eq_ignore_ascii_case("true"))
                                .unwrap_or(false),
                            isis_enabled: sub
                                .attr("isisEnabled")
                                .map(|s| s.eq_ignore_ascii_case("true"))
                                .unwrap_or(false),
                            description: sub.child_text("description"),
                            primary_ip: sub
                                .child("primaryIpConfig")
                                .map(parse_ip_config)
                                .unwrap_or_default(),
                            vlan_id: sub.child_text("vlanId").and_then(|s| s.parse().ok()),
                            dlci: sub.child_text("dlci").and_then(|s| s.parse().ok()),
                            trunk_encapsulation: sub
                                .child_text("trunkEncapsulation")
                                .map(|s| TrunkEncapsulation::from_str_lossy(&s)),
                            ip_in_acl: sub.child_text("ipInAccessList").filter(|v| v != "0"),
                            ip_out_acl: sub.child_text("ipOutAccessList").filter(|v| v != "0"),
                        },
                    );
                }
            }
        }

        ic.clock_rate = ch.child_text("clockRate").and_then(|s| s.parse().ok());
        ic.bandwidth = ch.child_text("bandwidth").and_then(|s| s.parse().ok());
        if let Some(enc) = ch.child_text("encapsulationProtocol") {
            ic.encapsulation = Encapsulation::from_str_lossy(&enc);
        }
        ic.using_chap_auth = parse_bool_child(ch, "usingChapAuth", false);
        if let Some(lmi) = ch.child_text("lmiType") {
            ic.lmi_type = LmiType::from_str_lossy(&lmi);
        }
        if let Some(fit) = ch.child_text("frameInterfaceType") {
            ic.frame_interface_type = FrameInterfaceType::from_str_lossy(&fit);
        }
        if let Some(dlcis) = ch.child("dlcis") {
            for d in dlcis.children_by("dlci") {
                if let Ok(v) = d.text.trim().parse() {
                    ic.dlcis.push(v);
                }
            }
        }
        if let Some(frr) = ch.child("frameRelayRoutes") {
            for r in frr.children_by("frameRelayRoute") {
                if let (Some(i), Some(o), Some(p)) = (
                    r.child_text("incomingDlci").and_then(|s| s.parse().ok()),
                    r.child_text("outgoingDlci").and_then(|s| s.parse().ok()),
                    r.child_text("outgoingPortName"),
                ) {
                    ic.frame_relay_routes.push(FrameRelayRoute {
                        incoming_dlci: i,
                        outgoing_dlci: o,
                        outgoing_port: p,
                    });
                }
            }
        }
        ic.has_clock = parse_bool_child(ch, "hasClock", false);

        map.insert(name, ic);
    }
    map
}

fn parse_ip_config(node: &XmlNode) -> IpConfig {
    IpConfig {
        ip_address: node.child_text("ipAddress"),
        subnet_mask: node.child_text("subnetMask"),
        default_gateway: node.child_text("defaultGateway"),
    }
}

fn parse_connection(node: &XmlNode) -> Option<Connection> {
    let init = node.child("initiatingDevice")?;
    let dest = node.child("destinationDevice")?;
    Some(Connection {
        name: node.attr("name").unwrap_or("conn").to_string(),
        color: CableColor::from_str_lossy(node.attr("color").unwrap_or("white")),
        clock_side: node.child_text("clockSide"),
        initiating: DeviceInterfaceRef {
            id: init.attr("id")?.to_string(),
            kind: DeviceKind::from_display_type(init.attr("type")?)?,
            interface: init.attr("interface")?.to_string(),
        },
        destination: DeviceInterfaceRef {
            id: dest.attr("id")?.to_string(),
            kind: DeviceKind::from_display_type(dest.attr("type")?)?,
            interface: dest.attr("interface")?.to_string(),
        },
    })
}

fn parse_point(node: &XmlNode) -> Point {
    Point {
        x: node.attr("x").and_then(|s| s.parse().ok()).unwrap_or(0),
        y: node.attr("y").and_then(|s| s.parse().ok()).unwrap_or(0),
    }
}

fn parse_i32_child(node: &XmlNode, tag: &str, default: i32) -> i32 {
    node.child_text(tag)
        .and_then(|s| s.parse().ok())
        .unwrap_or(default)
}

fn parse_u32_child(node: &XmlNode, tag: &str, default: u32) -> u32 {
    node.child_text(tag)
        .and_then(|s| s.parse().ok())
        .unwrap_or(default)
}

fn parse_bool_child(node: &XmlNode, tag: &str, default: bool) -> bool {
    node.child_text(tag)
        .map(|s| s.eq_ignore_ascii_case("true"))
        .unwrap_or(default)
}
