use lw_contracts::{AssessmentReport, AssessmentReportItem, DeviceKind, Network};

/// Evaluates a student/test network against a Master network (RouterSim Net Assessment).
pub fn evaluate_networks(
    master: &Network,
    test: &Network,
    template_name: &str,
) -> AssessmentReport {
    let mut items = Vec::new();

    for mdev in &master.devices {
        let label = mdev.key().display_label();
        let Some(tdev) = test.find_device(&mdev.key()) else {
            items.push(AssessmentReportItem {
                device_label: label,
                item_name: "Device Presence".into(),
                expected: "Present".into(),
                actual: "Missing".into(),
                passed: false,
            });
            continue;
        };

        // Hostname
        let m_host = mdev.hostname();
        let t_host = tdev.hostname();
        items.push(AssessmentReportItem {
            device_label: label.clone(),
            item_name: "Hostname".into(),
            expected: m_host.clone(),
            actual: t_host.clone(),
            passed: m_host == t_host,
        });

        // Interfaces (IP, Mask, Gateway, Shutdown, Encapsulation, Clock Rate, VLAN)
        for (ifname, mic) in &mdev.running_interfaces {
            let tic = tdev.find_interface(ifname);
            if let Some(exp_ip) = &mic.primary_ip.ip_address {
                let act_ip = tic
                    .and_then(|i| i.primary_ip.ip_address.clone())
                    .unwrap_or_else(|| "<none>".into());
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("{} IP Address", ifname),
                    expected: exp_ip.clone(),
                    actual: act_ip.clone(),
                    passed: exp_ip == &act_ip,
                });
            }
            if let Some(exp_mask) = &mic.primary_ip.subnet_mask {
                let act_mask = tic
                    .and_then(|i| i.primary_ip.subnet_mask.clone())
                    .unwrap_or_else(|| "<none>".into());
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("{} Subnet Mask", ifname),
                    expected: exp_mask.clone(),
                    actual: act_mask.clone(),
                    passed: exp_mask == &act_mask,
                });
            }
            if let Some(exp_gw) = &mic.primary_ip.default_gateway {
                let act_gw = tic
                    .and_then(|i| i.primary_ip.default_gateway.clone())
                    .unwrap_or_else(|| "<none>".into());
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("{} Default Gateway", ifname),
                    expected: exp_gw.clone(),
                    actual: act_gw.clone(),
                    passed: exp_gw == &act_gw,
                });
            }
            if !mic.shutdown && mdev.kind == DeviceKind::Router2600 {
                let act_up = tic.map(|i| !i.shutdown).unwrap_or(false);
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("{} Status", ifname),
                    expected: "no shutdown".into(),
                    actual: if act_up { "no shutdown" } else { "shutdown" }.into(),
                    passed: act_up,
                });
            }
            if let Some(exp_clk) = mic.clock_rate {
                let act_clk = tic.and_then(|i| i.clock_rate).unwrap_or(0);
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("{} Clock Rate", ifname),
                    expected: exp_clk.to_string(),
                    actual: act_clk.to_string(),
                    passed: exp_clk == act_clk,
                });
            }
        }

        // Static routes
        for route in &mdev.running_config.routing_table {
            let found = tdev.running_config.routing_table.iter().any(|r| {
                r.destination_network == route.destination_network
                    && r.destination_subnet == route.destination_subnet
                    && r.next_hop == route.next_hop
            });
            items.push(AssessmentReportItem {
                device_label: label.clone(),
                item_name: format!(
                    "Static Route {} {}",
                    route.destination_network, route.destination_subnet
                ),
                expected: route.next_hop.clone().unwrap_or_else(|| "direct".into()),
                actual: if found { "Configured" } else { "Missing" }.into(),
                passed: found,
            });
        }

        // Routing protocols (RIP / OSPF / EIGRP / IGRP)
        if mdev.running_config.protocols.rip.is_some() {
            let ok = tdev.running_config.protocols.rip.is_some();
            items.push(AssessmentReportItem {
                device_label: label.clone(),
                item_name: "RIP Routing".into(),
                expected: "Enabled".into(),
                actual: if ok { "Enabled" } else { "Disabled" }.into(),
                passed: ok,
            });
        }
        for mo in &mdev.running_config.protocols.ospfs {
            let ok = tdev
                .running_config
                .protocols
                .ospfs
                .iter()
                .any(|o| o.process_id == mo.process_id);
            items.push(AssessmentReportItem {
                device_label: label.clone(),
                item_name: format!("OSPF Process {}", mo.process_id),
                expected: "Enabled".into(),
                actual: if ok { "Enabled" } else { "Missing" }.into(),
                passed: ok,
            });
        }
        for me in &mdev.running_config.protocols.eigrps {
            let ok = tdev
                .running_config
                .protocols
                .eigrps
                .iter()
                .any(|e| e.admin_sys == me.admin_sys);
            items.push(AssessmentReportItem {
                device_label: label.clone(),
                item_name: format!("EIGRP AS {}", me.admin_sys),
                expected: "Enabled".into(),
                actual: if ok { "Enabled" } else { "Missing" }.into(),
                passed: ok,
            });
        }

        // Switch VLANs (non-default)
        for (vid, mv) in &mdev.running_config.vlans {
            if *vid > 1 && *vid < 1002 {
                let tv = tdev.running_config.vlans.get(vid);
                let ok = tv.is_some();
                items.push(AssessmentReportItem {
                    device_label: label.clone(),
                    item_name: format!("VLAN {}", vid),
                    expected: mv.name.clone(),
                    actual: tv.map(|v| v.name.clone()).unwrap_or_else(|| "Missing".into()),
                    passed: ok,
                });
            }
        }
    }

    let total = items.len();
    let matched = items.iter().filter(|i| i.passed).count();
    let score_percent = if total == 0 {
        100.0
    } else {
        (matched as f64 / total as f64) * 100.0
    };

    AssessmentReport {
        master_name: master.name.clone(),
        test_name: test.name.clone(),
        template_name: template_name.to_string(),
        matched,
        total,
        score_percent,
        items,
    }
}

pub fn export_report_html(report: &AssessmentReport) -> String {
    let mut html = format!(
        "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Net Assessment Report</title>\
         <style>body{{font-family:Segoe UI,Arial,sans-serif;margin:24px}}table{{border-collapse:collapse;width:100%}}\
         th,td{{border:1px solid #ccc;padding:6px 10px;text-align:left}}th{{background:#0f9106;color:#fff}}\
         .pass{{color:#0f9106;font-weight:bold}}.fail{{color:#c62828;font-weight:bold}}</style></head><body>\
         <h1>Net Assessment Report</h1>\
         <p><strong>Master Network:</strong> {} | <strong>Test Network:</strong> {} | <strong>Template:</strong> {}</p>\
         <p>You matched <strong>{}</strong> out of <strong>{}</strong> and scored <strong>{:.1}%</strong></p>\
         <table><tr><th>Device</th><th>Item</th><th>Expected Answer</th><th>Your Answer</th><th>Result</th></tr>",
        report.master_name,
        report.test_name,
        report.template_name,
        report.matched,
        report.total,
        report.score_percent
    );
    for item in &report.items {
        let cls = if item.passed { "pass" } else { "fail" };
        let res = if item.passed { "Correct" } else { "Incorrect" };
        html.push_str(&format!(
            "<tr><td>{}</td><td>{}</td><td>{}</td><td>{}</td><td class='{}'>{}</td></tr>",
            item.device_label, item.item_name, item.expected, item.actual, cls, res
        ));
    }
    html.push_str("</table></body></html>");
    html
}

#[cfg(test)]
mod tests {
    use super::*;
    use lw_contracts::Point;

    #[test]
    fn test_self_assessment_is_100_percent() {
        let mut net = Network::default();
        net.name = "Lab1".into();
        let mut r = lw_core::allocate_device(&mut net, DeviceKind::Router2600, Point { x: 10, y: 10 });
        r.running_config.set_string("HOSTNAME", "R1");
        net.devices.push(r);
        let rep = evaluate_networks(&net, &net, "Full Network");
        assert_eq!(rep.matched, rep.total);
        assert!((rep.score_percent - 100.0).abs() < 0.01);
        assert!(export_report_html(&rep).contains("100.0%"));
    }
}
