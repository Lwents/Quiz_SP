pub mod acl_nat;
pub mod forwarding;
pub mod link;
pub mod routing;

use lw_contracts::{
    CdpNeighbor, DeviceKey, Network, PacketRecord, PingResult, RouteEntry, SimulationOps,
    TracerouteResult,
};

#[derive(Debug, Default, Clone)]
pub struct SimEngine;

impl SimEngine {
    pub fn new() -> Self {
        Self
    }
}

impl SimulationOps for SimEngine {
    fn compute_routing_table(&self, network: &Network, device: &DeviceKey) -> Vec<RouteEntry> {
        routing::compute_all_routing_tables(network)
            .remove(device)
            .unwrap_or_default()
    }

    fn recompute_all(&self, network: &mut Network) -> Vec<PacketRecord> {
        routing::recompute_network_state(network)
    }

    fn ping(
        &self,
        network: &mut Network,
        source: &DeviceKey,
        target_ip: &str,
        count: u32,
    ) -> PingResult {
        forwarding::execute_ping(network, source, target_ip, count)
    }

    fn traceroute(
        &self,
        network: &mut Network,
        source: &DeviceKey,
        target_ip: &str,
    ) -> TracerouteResult {
        forwarding::execute_traceroute(network, source, target_ip)
    }

    fn can_telnet(
        &self,
        network: &mut Network,
        source: &DeviceKey,
        target_ip: &str,
    ) -> Result<DeviceKey, Vec<String>> {
        forwarding::check_telnet_reachability(network, source, target_ip)
    }

    fn cdp_neighbors(&self, network: &Network, device: &DeviceKey) -> Vec<CdpNeighbor> {
        link::discover_cdp_neighbors(network, device)
    }

    fn request_dhcp(
        &self,
        network: &mut Network,
        host: &DeviceKey,
    ) -> Result<(String, String, String), String> {
        acl_nat::request_dhcp_lease(network, host)
    }

    fn diagnose_device(&self, network: &Network, device: &DeviceKey) -> Vec<String> {
        network
            .find_device(device)
            .map(|d| d.ping_errors.clone())
            .unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use lw_contracts::{CableColor, Connection, DeviceInterfaceRef, DeviceKind, Point};

    #[test]
    fn test_two_hosts_via_switch_and_router_ping() {
        let mut net = Network::default();
        let mut h1 = lw_core::allocate_device(&mut net, DeviceKind::Host, Point { x: 10, y: 10 });
        let mut h2 = lw_core::allocate_device(&mut net, DeviceKind::Host, Point { x: 200, y: 10 });
        let mut r1 = lw_core::allocate_device(&mut net, DeviceKind::Router2600, Point { x: 100, y: 100 });

        let h1_if = h1.find_interface_mut("E0/0").unwrap();
        h1_if.primary_ip.ip_address = Some("192.168.1.2".into());
        h1_if.primary_ip.subnet_mask = Some("255.255.255.0".into());
        h1_if.primary_ip.default_gateway = Some("192.168.1.1".into());

        let h2_if = h2.find_interface_mut("E0/0").unwrap();
        h2_if.primary_ip.ip_address = Some("10.0.0.2".into());
        h2_if.primary_ip.subnet_mask = Some("255.255.255.0".into());
        h2_if.primary_ip.default_gateway = Some("10.0.0.1".into());

        let rf0 = r1.find_interface_mut("F0/0").unwrap();
        rf0.shutdown = false;
        rf0.primary_ip.ip_address = Some("192.168.1.1".into());
        rf0.primary_ip.subnet_mask = Some("255.255.255.0".into());

        let rf1 = r1.find_interface_mut("F0/1").unwrap();
        rf1.shutdown = false;
        rf1.primary_ip.ip_address = Some("10.0.0.1".into());
        rf1.primary_ip.subnet_mask = Some("255.255.255.0".into());

        let h1_key = h1.key();
        let h2_key = h2.key();
        let r1_key = r1.key();
        net.devices.extend([h1, h2, r1]);
        net.connections.push(Connection {
            name: "c1".into(),
            color: CableColor::White,
            clock_side: None,
            initiating: DeviceInterfaceRef {
                id: h1_key.id.clone(),
                kind: h1_key.kind,
                interface: "E0/0".into(),
            },
            destination: DeviceInterfaceRef {
                id: r1_key.id.clone(),
                kind: r1_key.kind,
                interface: "F0/0".into(),
            },
        });
        net.connections.push(Connection {
            name: "c2".into(),
            color: CableColor::White,
            clock_side: None,
            initiating: DeviceInterfaceRef {
                id: h2_key.id.clone(),
                kind: h2_key.kind,
                interface: "E0/0".into(),
            },
            destination: DeviceInterfaceRef {
                id: r1_key.id.clone(),
                kind: r1_key.kind,
                interface: "F0/1".into(),
            },
        });

        let sim = SimEngine::new();
        let res = sim.ping(&mut net, &h1_key, "10.0.0.2", 4);
        assert_eq!(res.received, 4, "Expected 4 replies, diagnostics: {:?}", res.diagnostics);
        let tr = sim.traceroute(&mut net, &h1_key, "10.0.0.2");
        assert!(tr.reached);
        assert_eq!(tr.hops.len(), 2);
    }
}
