use std::collections::BTreeMap;
use std::io::Cursor;
use std::path::Path;

use lw_contracts::{
    Device, DeviceConfig, InterfaceConfig, InterfaceKind, IpConfig, Network, RouteSource,
};
use quick_xml::events::{BytesDecl, BytesEnd, BytesStart, BytesText, Event};
use quick_xml::Writer;

use crate::CodecError;

pub fn save_rsm_file(path: &Path, network: &Network) -> Result<(), CodecError> {
    let xml = serialize_rsm_xml(network)?;
    std::fs::write(path, xml)
        .map_err(|e| CodecError(format!("Unable to write {}: {}", path.display(), e)))
}

pub fn serialize_rsm_xml(network: &Network) -> Result<String, CodecError> {
    let mut w = Writer::new(Cursor::new(Vec::new()));
    w.write_event(Event::Decl(BytesDecl::new("1.0", Some("UTF-8"), None)))
        .map_err(xml_err)?;

    let mut root = BytesStart::new("network");
    root.push_attribute(("xmlns:xsi", "http://www.w3.org/2001/XMLSchema-instance"));
    root.push_attribute(("networkName", network.name.as_str()));
    if let Some(pw) = &network.password {
        root.push_attribute(("password", pw.as_str()));
    }
    if !network.nd_enabled {
        root.push_attribute(("ndEnabled", "false"));
    }
    root.push_attribute(("xsi:noNamespaceSchemaLocation", "nv5.xsd"));
    w.write_event(Event::Start(root)).map_err(xml_err)?;

    w.write_event(Event::Start(BytesStart::new("applicationInformation")))
        .map_err(xml_err)?;
    write_text_el(&mut w, "company", &network.app_info.company)?;
    write_text_el(&mut w, "product", &network.app_info.product)?;
    write_text_el(&mut w, "version", &network.app_info.version)?;
    write_text_el(&mut w, "build", &network.app_info.build)?;
    write_text_el(&mut w, "user", &network.app_info.user)?;
    w.write_event(Event::End(BytesEnd::new("applicationInformation")))
        .map_err(xml_err)?;

    write_text_el(&mut w, "backgroundRGB", &network.background_rgb.to_string())?;
    write_text_el(&mut w, "hostCounter", &network.host_counter.to_string())?;
    write_text_el(
        &mut w,
        "router2600Counter",
        &network.router2600_counter.to_string(),
    )?;
    write_text_el(
        &mut w,
        "switch1900Counter",
        &network.switch1900_counter.to_string(),
    )?;
    write_text_el(
        &mut w,
        "switch2950Counter",
        &network.switch2950_counter.to_string(),
    )?;
    write_text_el(
        &mut w,
        "switch3550Counter",
        &network.switch3550_counter.to_string(),
    )?;
    write_text_el(
        &mut w,
        "switch4000Counter",
        &network.switch4000_counter.to_string(),
    )?;
    write_text_el(
        &mut w,
        "netConnectCounter",
        &network.net_connect_counter.to_string(),
    )?;

    w.write_event(Event::Start(BytesStart::new("devices")))
        .map_err(xml_err)?;
    for dev in &network.devices {
        write_device(&mut w, dev)?;
    }
    w.write_event(Event::End(BytesEnd::new("devices")))
        .map_err(xml_err)?;

    w.write_event(Event::Start(BytesStart::new("connections")))
        .map_err(xml_err)?;
    for conn in &network.connections {
        let mut el = BytesStart::new("connection");
        el.push_attribute(("color", conn.color.as_str()));
        el.push_attribute(("name", conn.name.as_str()));
        w.write_event(Event::Start(el)).map_err(xml_err)?;
        if let Some(cs) = &conn.clock_side {
            write_text_el(&mut w, "clockSide", cs)?;
        }
        let mut init = BytesStart::new("initiatingDevice");
        init.push_attribute(("id", conn.initiating.id.as_str()));
        init.push_attribute(("interface", conn.initiating.interface.as_str()));
        init.push_attribute(("type", conn.initiating.kind.display_type()));
        w.write_event(Event::Empty(init)).map_err(xml_err)?;

        let mut dest = BytesStart::new("destinationDevice");
        dest.push_attribute(("id", conn.destination.id.as_str()));
        dest.push_attribute(("interface", conn.destination.interface.as_str()));
        dest.push_attribute(("type", conn.destination.kind.display_type()));
        w.write_event(Event::Empty(dest)).map_err(xml_err)?;

        w.write_event(Event::End(BytesEnd::new("connection")))
            .map_err(xml_err)?;
    }
    w.write_event(Event::End(BytesEnd::new("connections")))
        .map_err(xml_err)?;

    w.write_event(Event::End(BytesEnd::new("network")))
        .map_err(xml_err)?;

    let bytes = w.into_inner().into_inner();
    String::from_utf8(bytes).map_err(|e| CodecError(e.to_string()))
}

fn write_device(w: &mut Writer<Cursor<Vec<u8>>>, dev: &Device) -> Result<(), CodecError> {
    let tag = dev.kind.xml_tag();
    let mut el = BytesStart::new(tag);
    el.push_attribute(("id", dev.id.as_str()));
    el.push_attribute(("type", dev.kind.display_type()));
    w.write_event(Event::Start(el)).map_err(xml_err)?;

    if let Some(dim) = dev.dimension {
        let mut d = BytesStart::new("dimension");
        let h = dim.height.to_string();
        let wi = dim.width.to_string();
        d.push_attribute(("height", h.as_str()));
        d.push_attribute(("width", wi.as_str()));
        w.write_event(Event::Empty(d)).map_err(xml_err)?;
    }

    let mut pt = BytesStart::new("point");
    let xs = dev.point.x.to_string();
    let ys = dev.point.y.to_string();
    pt.push_attribute(("x", xs.as_str()));
    pt.push_attribute(("y", ys.as_str()));
    w.write_event(Event::Empty(pt)).map_err(xml_err)?;

    if dev.ping_errors.is_empty() {
        w.write_event(Event::Empty(BytesStart::new("pingErrors")))
            .map_err(xml_err)?;
    } else {
        w.write_event(Event::Start(BytesStart::new("pingErrors")))
            .map_err(xml_err)?;
        for item in &dev.ping_errors {
            write_text_el(w, "item", item)?;
        }
        w.write_event(Event::End(BytesEnd::new("pingErrors")))
            .map_err(xml_err)?;
    }

    write_text_el(w, "changed", if dev.changed { "true" } else { "false" })?;
    if !dev.mac_address.is_empty() {
        write_text_el(w, "macAddress", &dev.mac_address)?;
    }

    write_config(w, "runningConfig", &dev.running_config)?;
    write_interfaces(w, "runningInterfaces", &dev.running_interfaces)?;

    if let Some(sc) = &dev.startup_config {
        write_config(w, "startupConfig", sc)?;
    }
    if let Some(si) = &dev.startup_interfaces {
        write_interfaces(w, "startupInterfaces", si)?;
    }

    w.write_event(Event::End(BytesEnd::new(tag)))
        .map_err(xml_err)?;
    Ok(())
}

fn write_config(
    w: &mut Writer<Cursor<Vec<u8>>>,
    tag: &str,
    cfg: &DeviceConfig,
) -> Result<(), CodecError> {
    w.write_event(Event::Start(BytesStart::new(tag)))
        .map_err(xml_err)?;

    if !cfg.parms.is_empty() {
        w.write_event(Event::Start(BytesStart::new("parms")))
            .map_err(xml_err)?;
        for (name, val) in &cfg.parms {
            let mut p = BytesStart::new("parm");
            p.push_attribute(("name", name.as_str()));
            p.push_attribute(("type", val.type_name()));
            w.write_event(Event::Start(p)).map_err(xml_err)?;
            w.write_event(Event::Text(BytesText::new(&val.as_xml_text())))
                .map_err(xml_err)?;
            w.write_event(Event::End(BytesEnd::new("parm")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("parms")))
            .map_err(xml_err)?;
    }

    write_protocols(w, cfg)?;

    if !cfg.routing_table.is_empty() {
        w.write_event(Event::Start(BytesStart::new("routingTable")))
            .map_err(xml_err)?;
        for r in &cfg.routing_table {
            let mut re = BytesStart::new("route");
            re.push_attribute(("key", r.key.as_str()));
            if r.source == RouteSource::Rip {
                re.push_attribute(("rip", "true"));
            }
            w.write_event(Event::Start(re)).map_err(xml_err)?;
            write_text_el(w, "destinationNetwork", &r.destination_network)?;
            write_text_el(w, "destinationSubnet", &r.destination_subnet)?;
            if let Some(nh) = &r.next_hop {
                write_text_el(w, "nextHop", nh)?;
            }
            write_text_el(w, "administrativeDistance", &r.admin_distance.to_string())?;
            write_text_el(w, "metric", &r.metric.to_string())?;
            w.write_event(Event::End(BytesEnd::new("route")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("routingTable")))
            .map_err(xml_err)?;
    }

    if !cfg.access_lists.is_empty() {
        w.write_event(Event::Start(BytesStart::new("accessLists")))
            .map_err(xml_err)?;
        for acl in cfg.access_lists.values() {
            let mut ae = BytesStart::new("accessList");
            ae.push_attribute(("id", acl.id.as_str()));
            let ts = acl.acl_type.to_string();
            ae.push_attribute(("type", ts.as_str()));
            w.write_event(Event::Start(ae)).map_err(xml_err)?;
            for entry in &acl.entries {
                let mut ee = BytesStart::new("accessListEntry");
                ee.push_attribute(("isPermit", if entry.is_permit { "true" } else { "false" }));
                w.write_event(Event::Start(ee)).map_err(xml_err)?;
                if let Some(src) = &entry.source_address {
                    write_text_el(w, "sourceAddress", src)?;
                }
                if let Some(dst) = &entry.destination_address {
                    write_text_el(w, "destinationAddress", dst)?;
                }
                if let Some(sm) = &entry.source_wildcard {
                    write_text_el(w, "subnetMask", sm)?;
                }
                if let Some(dm) = &entry.destination_wildcard {
                    write_text_el(w, "destinationSubnetMask", dm)?;
                }
                if let Some(pr) = &entry.protocol {
                    write_text_el(w, "protocol", pr)?;
                }
                write_text_el(w, "isHost", if entry.is_host { "true" } else { "false" })?;
                if let Some(pt) = &entry.port {
                    write_text_el(w, "port", pt)?;
                }
                w.write_event(Event::End(BytesEnd::new("accessListEntry")))
                    .map_err(xml_err)?;
            }
            w.write_event(Event::End(BytesEnd::new("accessList")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("accessLists")))
            .map_err(xml_err)?;
    }

    if !cfg.vlans.is_empty() {
        w.write_event(Event::Start(BytesStart::new("vlans")))
            .map_err(xml_err)?;
        for v in cfg.vlans.values() {
            let mut ve = BytesStart::new("vlan");
            let id_s = v.id.to_string();
            ve.push_attribute(("id", id_s.as_str()));
            ve.push_attribute(("name", v.name.as_str()));
            if v.ip_config.is_empty() {
                w.write_event(Event::Empty(ve)).map_err(xml_err)?;
            } else {
                w.write_event(Event::Start(ve)).map_err(xml_err)?;
                write_ip_config(w, "ipConfig", &v.ip_config)?;
                w.write_event(Event::End(BytesEnd::new("vlan")))
                    .map_err(xml_err)?;
            }
        }
        w.write_event(Event::End(BytesEnd::new("vlans")))
            .map_err(xml_err)?;
    }

    if !cfg.switch_ip.is_empty() {
        write_ip_config(w, "ipConfig", &cfg.switch_ip)?;
    }

    if !cfg.mac_table.is_empty() {
        w.write_event(Event::Start(BytesStart::new("macAddressTable")))
            .map_err(xml_err)?;
        for e in cfg.mac_table.values() {
            let mut me = BytesStart::new("macAddressTableEntry");
            me.push_attribute(("key", e.mac_address.as_str()));
            w.write_event(Event::Start(me)).map_err(xml_err)?;
            write_text_el(w, "macAddress", &e.mac_address)?;
            write_text_el(w, "type", &(e.entry_type as u8).to_string())?;
            write_text_el(w, "vlanId", &e.vlan_id.to_string())?;
            write_text_el(w, "port", &e.port)?;
            w.write_event(Event::End(BytesEnd::new("macAddressTableEntry")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("macAddressTable")))
            .map_err(xml_err)?;
    }

    w.write_event(Event::End(BytesEnd::new(tag)))
        .map_err(xml_err)?;
    Ok(())
}

fn write_protocols(w: &mut Writer<Cursor<Vec<u8>>>, cfg: &DeviceConfig) -> Result<(), CodecError> {
    let p = &cfg.protocols;
    let has_any = p.rip.is_some()
        || !p.igrps.is_empty()
        || !p.eigrps.is_empty()
        || !p.ospfs.is_empty()
        || p.isis.is_some()
        || p.bgp.is_some();
    if !has_any {
        return Ok(());
    }
    w.write_event(Event::Start(BytesStart::new("protocols")))
        .map_err(xml_err)?;

    if let Some(rip) = &p.rip {
        w.write_event(Event::Start(BytesStart::new("rip")))
            .map_err(xml_err)?;
        write_network_map(w, &rip.networks)?;
        write_text_el(
            w,
            "defaultInformationOriginate",
            if rip.default_information_originate {
                "true"
            } else {
                "false"
            },
        )?;
        w.write_event(Event::End(BytesEnd::new("rip")))
            .map_err(xml_err)?;
    }

    if !p.ospfs.is_empty() {
        w.write_event(Event::Start(BytesStart::new("ospfs")))
            .map_err(xml_err)?;
        for o in &p.ospfs {
            let mut oe = BytesStart::new("ospf");
            let pid = o.process_id.to_string();
            oe.push_attribute(("processId", pid.as_str()));
            w.write_event(Event::Start(oe)).map_err(xml_err)?;
            w.write_event(Event::Start(BytesStart::new("networkMap")))
                .map_err(xml_err)?;
            for n in &o.networks {
                let mut me = BytesStart::new("map");
                me.push_attribute(("key", n.key.as_str()));
                w.write_event(Event::Start(me)).map_err(xml_err)?;
                write_text_el(w, "networkAddress", &n.network_address)?;
                write_text_el(w, "wildcardAddress", &n.wildcard_address)?;
                write_text_el(w, "areaNumber", &n.area_number.to_string())?;
                w.write_event(Event::End(BytesEnd::new("map")))
                    .map_err(xml_err)?;
            }
            w.write_event(Event::End(BytesEnd::new("networkMap")))
                .map_err(xml_err)?;
            w.write_event(Event::End(BytesEnd::new("ospf")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("ospfs")))
            .map_err(xml_err)?;
    }

    if !p.eigrps.is_empty() {
        w.write_event(Event::Start(BytesStart::new("eigrps")))
            .map_err(xml_err)?;
        for eg in &p.eigrps {
            let mut ee = BytesStart::new("eigrp");
            let as_s = eg.admin_sys.to_string();
            ee.push_attribute(("adminSys", as_s.as_str()));
            w.write_event(Event::Start(ee)).map_err(xml_err)?;
            write_network_map(w, &eg.networks)?;
            w.write_event(Event::End(BytesEnd::new("eigrp")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("eigrps")))
            .map_err(xml_err)?;
    }

    if !p.igrps.is_empty() {
        w.write_event(Event::Start(BytesStart::new("igrps")))
            .map_err(xml_err)?;
        for ig in &p.igrps {
            let mut ie = BytesStart::new("igrp");
            let as_s = ig.admin_sys.to_string();
            ie.push_attribute(("adminSys", as_s.as_str()));
            w.write_event(Event::Start(ie)).map_err(xml_err)?;
            write_network_map(w, &ig.networks)?;
            w.write_event(Event::End(BytesEnd::new("igrp")))
                .map_err(xml_err)?;
        }
        w.write_event(Event::End(BytesEnd::new("igrps")))
            .map_err(xml_err)?;
    }

    w.write_event(Event::End(BytesEnd::new("protocols")))
        .map_err(xml_err)?;
    Ok(())
}

fn write_network_map(
    w: &mut Writer<Cursor<Vec<u8>>>,
    map: &BTreeMap<String, String>,
) -> Result<(), CodecError> {
    w.write_event(Event::Start(BytesStart::new("networkMap")))
        .map_err(xml_err)?;
    for (k, v) in map {
        let mut me = BytesStart::new("map");
        me.push_attribute(("key", k.as_str()));
        w.write_event(Event::Start(me)).map_err(xml_err)?;
        w.write_event(Event::Text(BytesText::new(v)))
            .map_err(xml_err)?;
        w.write_event(Event::End(BytesEnd::new("map")))
            .map_err(xml_err)?;
    }
    w.write_event(Event::End(BytesEnd::new("networkMap")))
        .map_err(xml_err)?;
    Ok(())
}

fn write_interfaces(
    w: &mut Writer<Cursor<Vec<u8>>>,
    tag: &str,
    ifaces: &BTreeMap<String, InterfaceConfig>,
) -> Result<(), CodecError> {
    w.write_event(Event::Start(BytesStart::new(tag)))
        .map_err(xml_err)?;
    for ic in ifaces.values() {
        let itag = ic.kind.xml_tag();
        let mut el = BytesStart::new(itag);
        el.push_attribute(("cdpEnabled", if ic.cdp_enabled { "true" } else { "false" }));
        el.push_attribute(("isisEnabled", if ic.isis_enabled { "true" } else { "false" }));
        el.push_attribute(("shutdown", if ic.shutdown { "true" } else { "false" }));
        el.push_attribute(("type", ic.name.as_str()));
        w.write_event(Event::Start(el)).map_err(xml_err)?;

        if let Some(desc) = &ic.description {
            write_text_el(w, "description", desc)?;
        }
        write_ip_config(w, "primaryIpConfig", &ic.primary_ip)?;
        write_ip_config(w, "secondaryIpConfig", &ic.secondary_ip)?;
        if let Some(acl) = &ic.ip_in_acl {
            write_text_el(w, "ipInAccessList", acl)?;
        }
        if let Some(acl) = &ic.ip_out_acl {
            write_text_el(w, "ipOutAccessList", acl)?;
        }
        if let Some(ni) = ic.nat_inside {
            write_text_el(w, "natInside", if ni { "true" } else { "false" })?;
        }
        write_text_el(w, "keepalive", &ic.keepalive.to_string())?;

        match ic.kind {
            InterfaceKind::Ethernet => {
                write_text_el(w, "duplexMode", &ic.duplex_mode.to_string())?;
                if let Some(vid) = ic.vlan_id {
                    write_text_el(w, "vlanId", &vid.to_string())?;
                }
            }
            InterfaceKind::FastEthernet => {
                write_text_el(w, "duplexMode", &ic.duplex_mode.to_string())?;
                if let Some(vid) = ic.vlan_id {
                    write_text_el(w, "vlanId", &vid.to_string())?;
                }
                write_text_el(w, "speed", &ic.speed)?;
                write_text_el(w, "trunkMode", ic.trunk_mode.as_str())?;
                if let Some(enc) = ic.trunk_encapsulation {
                    write_text_el(w, "trunkEncapsulation", enc.as_str())?;
                }
                write_text_el(w, "portFast", if ic.port_fast { "true" } else { "false" })?;
            }
            InterfaceKind::Serial => {
                if let Some(cr) = ic.clock_rate {
                    write_text_el(w, "clockRate", &cr.to_string())?;
                }
                if let Some(bw) = ic.bandwidth {
                    write_text_el(w, "bandwidth", &bw.to_string())?;
                }
                write_text_el(w, "encapsulationProtocol", ic.encapsulation.as_str())?;
                write_text_el(
                    w,
                    "usingChapAuth",
                    if ic.using_chap_auth { "true" } else { "false" },
                )?;
                write_text_el(w, "lmiType", ic.lmi_type.as_str())?;
                write_text_el(w, "frameInterfaceType", ic.frame_interface_type.as_str())?;
                write_text_el(w, "hasClock", if ic.has_clock { "true" } else { "false" })?;
            }
            InterfaceKind::Loopback => {}
        }

        if !ic.sub_interfaces.is_empty() {
            w.write_event(Event::Start(BytesStart::new("subInterfaces")))
                .map_err(xml_err)?;
            for sub in ic.sub_interfaces.values() {
                let mut se = BytesStart::new("subInterface");
                se.push_attribute(("shutdown", if sub.shutdown { "true" } else { "false" }));
                se.push_attribute(("type", sub.name.as_str()));
                w.write_event(Event::Start(se)).map_err(xml_err)?;
                write_ip_config(w, "primaryIpConfig", &sub.primary_ip)?;
                if let Some(vid) = sub.vlan_id {
                    write_text_el(w, "vlanId", &vid.to_string())?;
                }
                if let Some(dlci) = sub.dlci {
                    write_text_el(w, "dlci", &dlci.to_string())?;
                }
                if let Some(enc) = sub.trunk_encapsulation {
                    write_text_el(w, "trunkEncapsulation", enc.as_str())?;
                }
                w.write_event(Event::End(BytesEnd::new("subInterface")))
                    .map_err(xml_err)?;
            }
            w.write_event(Event::End(BytesEnd::new("subInterfaces")))
                .map_err(xml_err)?;
        }

        w.write_event(Event::End(BytesEnd::new(itag)))
            .map_err(xml_err)?;
    }
    w.write_event(Event::End(BytesEnd::new(tag)))
        .map_err(xml_err)?;
    Ok(())
}

fn write_ip_config(
    w: &mut Writer<Cursor<Vec<u8>>>,
    tag: &str,
    ip: &IpConfig,
) -> Result<(), CodecError> {
    if ip.is_empty() {
        w.write_event(Event::Empty(BytesStart::new(tag)))
            .map_err(xml_err)?;
        return Ok(());
    }
    w.write_event(Event::Start(BytesStart::new(tag)))
        .map_err(xml_err)?;
    if let Some(a) = &ip.ip_address {
        write_text_el(w, "ipAddress", a)?;
    }
    if let Some(m) = &ip.subnet_mask {
        write_text_el(w, "subnetMask", m)?;
    }
    if let Some(g) = &ip.default_gateway {
        write_text_el(w, "defaultGateway", g)?;
    }
    w.write_event(Event::End(BytesEnd::new(tag)))
        .map_err(xml_err)?;
    Ok(())
}

fn write_text_el(
    w: &mut Writer<Cursor<Vec<u8>>>,
    tag: &str,
    text: &str,
) -> Result<(), CodecError> {
    w.write_event(Event::Start(BytesStart::new(tag)))
        .map_err(xml_err)?;
    w.write_event(Event::Text(BytesText::new(text)))
        .map_err(xml_err)?;
    w.write_event(Event::End(BytesEnd::new(tag)))
        .map_err(xml_err)?;
    Ok(())
}

fn xml_err(e: impl std::fmt::Display) -> CodecError {
    CodecError(format!("XML write error: {}", e))
}
