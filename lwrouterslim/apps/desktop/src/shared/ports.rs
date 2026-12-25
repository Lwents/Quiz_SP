use eframe::egui;
use lw_contracts::{normalize_iface_key, DeviceKind};

#[derive(Debug, Clone)]
pub struct PortHitbox {
    pub name: &'static str,
    pub rect: egui::Rect, // in large-image native pixels
    pub is_serial: bool,
}

pub fn small_native_size(kind: DeviceKind) -> egui::Vec2 {
    match kind {
        DeviceKind::Router2600 => egui::vec2(134.0, 22.0),
        DeviceKind::Switch1900 => egui::vec2(150.0, 15.0),
        DeviceKind::Switch2950 => egui::vec2(150.0, 15.0),
        DeviceKind::Switch3550 => egui::vec2(134.0, 22.0),
        DeviceKind::Switch4000 => egui::vec2(134.0, 82.0),
        DeviceKind::Host => egui::vec2(42.0, 38.0),
        DeviceKind::NetConnect => egui::vec2(45.0, 45.0),
    }
}

pub fn large_native_size(kind: DeviceKind) -> egui::Vec2 {
    match kind {
        DeviceKind::Router2600 => egui::vec2(547.0, 89.0),
        DeviceKind::Switch1900 => egui::vec2(558.0, 57.0),
        DeviceKind::Switch2950 => egui::vec2(557.0, 55.0),
        DeviceKind::Switch3550 => egui::vec2(557.0, 55.0),
        DeviceKind::Switch4000 => egui::vec2(600.0, 86.0),
        DeviceKind::Host => egui::vec2(285.0, 70.0),
        DeviceKind::NetConnect => egui::vec2(315.0, 70.0),
    }
}

pub fn large_close_button_rect(kind: DeviceKind) -> egui::Rect {
    match kind {
        DeviceKind::Router2600 => egui::Rect::from_min_max(egui::pos2(9.0, 53.0), egui::pos2(57.0, 75.0)),
        DeviceKind::Switch1900 => egui::Rect::from_min_max(egui::pos2(7.0, 30.0), egui::pos2(55.0, 52.0)),
        DeviceKind::Switch2950 | DeviceKind::Switch3550 => {
            egui::Rect::from_min_max(egui::pos2(7.0, 27.0), egui::pos2(55.0, 49.0))
        }
        DeviceKind::Switch4000 => egui::Rect::from_min_max(egui::pos2(10.0, 54.0), egui::pos2(58.0, 76.0)),
        DeviceKind::Host | DeviceKind::NetConnect => {
            egui::Rect::from_min_max(egui::pos2(14.0, 37.0), egui::pos2(61.0, 59.0))
        }
    }
}

pub fn large_configs_button_rect(kind: DeviceKind) -> Option<egui::Rect> {
    match kind {
        DeviceKind::Host => Some(egui::Rect::from_min_max(
            egui::pos2(200.0, 37.0),
            egui::pos2(270.0, 59.0),
        )),
        DeviceKind::NetConnect => Some(egui::Rect::from_min_max(
            egui::pos2(230.0, 37.0),
            egui::pos2(301.0, 59.0),
        )),
        _ => None,
    }
}

pub fn large_console_port_rect(kind: DeviceKind) -> Option<egui::Rect> {
    match kind {
        DeviceKind::Router2600 => Some(egui::Rect::from_min_max(
            egui::pos2(325.0, 44.0),
            egui::pos2(356.0, 73.0),
        )),
        _ => None,
    }
}

/// Exact pixel hitboxes for every physical port jack on the large device backplate PNGs.
pub fn large_port_hitboxes(kind: DeviceKind) -> Vec<PortHitbox> {
    match kind {
        DeviceKind::Router2600 => vec![
            PortHitbox {
                name: "S0/1",
                rect: egui::Rect::from_min_max(egui::pos2(83.0, 10.0), egui::pos2(137.0, 30.0)),
                is_serial: true,
            },
            PortHitbox {
                name: "S0/0",
                rect: egui::Rect::from_min_max(egui::pos2(241.0, 10.0), egui::pos2(295.0, 30.0)),
                is_serial: true,
            },
            PortHitbox {
                name: "F0/1",
                rect: egui::Rect::from_min_max(egui::pos2(119.0, 45.0), egui::pos2(152.0, 73.0)),
                is_serial: false,
            },
            PortHitbox {
                name: "F0/0",
                rect: egui::Rect::from_min_max(egui::pos2(209.0, 45.0), egui::pos2(242.0, 73.0)),
                is_serial: false,
            },
        ],
        DeviceKind::Switch1900 => {
            let xs = [
                ("E0/1", 67.0, 95.0),
                ("E0/2", 100.0, 128.0),
                ("E0/3", 133.0, 161.0),
                ("E0/4", 165.0, 193.0),
                ("E0/5", 200.0, 228.0),
                ("E0/6", 232.0, 260.0),
                ("E0/7", 264.0, 291.0),
                ("E0/8", 295.0, 323.0),
                ("E0/9", 327.0, 355.0),
                ("E0/10", 359.0, 387.0),
                ("E0/11", 391.0, 419.0),
                ("E0/12", 422.0, 450.0),
                ("F0/26", 489.0, 517.0),
                ("F0/27", 521.0, 549.0),
            ];
            xs.into_iter()
                .map(|(n, x0, x1)| PortHitbox {
                    name: n,
                    rect: egui::Rect::from_min_max(egui::pos2(x0, 26.0), egui::pos2(x1, 51.0)),
                    is_serial: false,
                })
                .collect()
        }
        DeviceKind::Switch2950 => {
            let xs = [
                ("F0/1", 68.0, 96.0),
                ("F0/2", 100.0, 128.0),
                ("F0/3", 132.0, 160.0),
                ("F0/4", 165.0, 193.0),
                ("F0/5", 197.0, 225.0),
                ("F0/6", 230.0, 258.0),
                ("F0/7", 262.0, 290.0),
                ("F0/8", 295.0, 323.0),
                ("F0/9", 327.0, 355.0),
                ("F0/10", 359.0, 387.0),
                ("F0/11", 391.0, 419.0),
                ("F0/12", 423.0, 451.0),
            ];
            xs.into_iter()
                .map(|(n, x0, x1)| PortHitbox {
                    name: n,
                    rect: egui::Rect::from_min_max(egui::pos2(x0, 24.0), egui::pos2(x1, 49.0)),
                    is_serial: false,
                })
                .collect()
        }
        DeviceKind::Switch3550 => {
            let xs = [
                ("F0/1", 68.0, 96.0),
                ("F0/2", 100.0, 128.0),
                ("F0/3", 132.0, 160.0),
                ("F0/4", 165.0, 193.0),
                ("F0/5", 197.0, 225.0),
                ("F0/6", 230.0, 258.0),
                ("F0/7", 262.0, 290.0),
                ("F0/8", 295.0, 323.0),
                ("F0/9", 327.0, 355.0),
                ("F0/10", 359.0, 387.0),
            ];
            xs.into_iter()
                .map(|(n, x0, x1)| PortHitbox {
                    name: n,
                    rect: egui::Rect::from_min_max(egui::pos2(x0, 24.0), egui::pos2(x1, 49.0)),
                    is_serial: false,
                })
                .collect()
        }
        DeviceKind::Switch4000 => {
            let mut out = Vec::new();
            let names = [
                "F0/1", "F0/2", "F0/3", "F0/4", "F0/5", "F0/6", "F0/7", "F0/8",
                "F0/9", "F0/10", "F0/11", "F0/12", "F0/13", "F0/14", "F0/15", "F0/16",
            ];
            for (i, n) in names.iter().enumerate() {
                let x0 = 66.0 + (i as f32) * 32.0;
                out.push(PortHitbox {
                    name: n,
                    rect: egui::Rect::from_min_max(egui::pos2(x0, 34.0), egui::pos2(x0 + 26.0, 62.0)),
                    is_serial: false,
                });
            }
            out
        }
        DeviceKind::Host => vec![PortHitbox {
            name: "E0/0",
            rect: egui::Rect::from_min_max(egui::pos2(133.0, 34.0), egui::pos2(162.0, 61.0)),
            is_serial: false,
        }],
        DeviceKind::NetConnect => vec![
            PortHitbox {
                name: "F0/0",
                rect: egui::Rect::from_min_max(egui::pos2(132.0, 34.0), egui::pos2(161.0, 61.0)),
                is_serial: false,
            },
            PortHitbox {
                name: "S0/0",
                rect: egui::Rect::from_min_max(egui::pos2(168.0, 37.0), egui::pos2(222.0, 58.0)),
                is_serial: true,
            },
        ],
    }
}

/// Computes the exact anchor point (in device-rect space) where a cable attaches to `port_name`.
pub fn port_anchor_in_rect(
    kind: DeviceKind,
    port_name: &str,
    dev_rect: egui::Rect,
    is_expanded: bool,
) -> egui::Pos2 {
    if !is_expanded && matches!(kind, DeviceKind::Host | DeviceKind::NetConnect) {
        return egui::pos2(dev_rect.center().x, dev_rect.min.y + dev_rect.height() * 0.72);
    }
    let norm = normalize_iface_key(port_name);
    let large_sz = large_native_size(kind);
    for hb in large_port_hitboxes(kind) {
        if normalize_iface_key(hb.name) == norm {
            let rx = hb.rect.center().x / large_sz.x;
            let ry = hb.rect.center().y / large_sz.y;
            return egui::pos2(
                dev_rect.min.x + rx * dev_rect.width(),
                dev_rect.min.y + ry * dev_rect.height(),
            );
        }
    }
    dev_rect.center()
}
