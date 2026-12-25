use std::collections::HashMap;
use std::path::{Path, PathBuf};

use eframe::egui;
use lw_contracts::DeviceKind;

include!(concat!(env!("OUT_DIR"), "/embedded_assets.rs"));

#[derive(Clone)]
pub struct ButtonSprites {
    pub enabled: egui::TextureHandle,
    pub rollover: Option<egui::TextureHandle>,
    pub pressed: Option<egui::TextureHandle>,
    pub disabled: Option<egui::TextureHandle>,
    pub size: egui::Vec2,
}

pub struct UiAssets {
    pub device_small: HashMap<DeviceKind, egui::TextureHandle>,
    pub device_large: HashMap<DeviceKind, egui::TextureHandle>,
    pub toolbar: HashMap<&'static str, ButtonSprites>,
    pub green_btns: HashMap<&'static str, ButtonSprites>,
    pub main_bg: Option<egui::TextureHandle>,
    pub console_indicator: Option<egui::TextureHandle>,
    pub occupied_port: Option<egui::TextureHandle>,
    pub close_serial: Option<egui::TextureHandle>,
    pub netconfig_device: Option<egui::TextureHandle>,
    pub netvis_icon: Option<egui::TextureHandle>,
    pub app_icon: Option<egui::TextureHandle>,
    pub line_icons: [Option<egui::TextureHandle>; 3],
}

pub fn resolve_assets_dir() -> PathBuf {
    if let Ok(env_dir) = std::env::var("LW_ROUTERSLIM_ASSETS_DIR") {
        let p = PathBuf::from(env_dir);
        if p.exists() {
            return p;
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        for anc in exe.ancestors() {
            let cand = anc.join("assets");
            if cand.join("images").exists() {
                return cand;
            }
        }
    }
    let cwd = PathBuf::from("assets");
    if cwd.exists() {
        return cwd;
    }
    PathBuf::from(r"D:\lwrouterslim\assets")
}

pub fn load_window_icon(assets_dir: &Path) -> Option<egui::IconData> {
    let ico_path = assets_dir.join("RouterSim.ico");
    let fallback = assets_dir.join("images").join("routersim100.png");
    let img = image::open(&ico_path)
        .or_else(|_| image::open(&fallback))
        .ok()?
        .to_rgba8();
    Some(egui::IconData {
        rgba: img.as_raw().clone(),
        width: img.width(),
        height: img.height(),
    })
}

fn load_tex(ctx: &egui::Context, path: &Path, id: &str) -> Option<egui::TextureHandle> {
    let dynamic = {
        #[cfg(target_arch = "wasm32")]
        {
            let name = path.file_name()?.to_str()?;
            let bytes = embedded_image(name)?;
            image::load_from_memory(bytes).ok()?
        }
        #[cfg(not(target_arch = "wasm32"))]
        {
            if let Ok(img) = image::open(path) {
                img
            } else {
                let name = path.file_name()?.to_str()?;
                let bytes = embedded_image(name)?;
                image::load_from_memory(bytes).ok()?
            }
        }
    };
    let img = dynamic.to_rgba8();
    let size = [img.width() as usize, img.height() as usize];
    let color_img = egui::ColorImage::from_rgba_unmultiplied(size, img.as_raw());
    Some(ctx.load_texture(id, color_img, egui::TextureOptions::LINEAR))
}

fn load_toolbar_set(ctx: &egui::Context, dir: &Path, stem: &str) -> Option<ButtonSprites> {
    let enabled = load_tex(
        ctx,
        &dir.join(format!("{}_enabled.png", stem)),
        &format!("tb_{}_en", stem),
    )?;
    let size = enabled.size_vec2();
    let rollover = load_tex(
        ctx,
        &dir.join(format!("{}_rollover.png", stem)),
        &format!("tb_{}_ro", stem),
    );
    let pressed = load_tex(
        ctx,
        &dir.join(format!("{}_pressed.png", stem)),
        &format!("tb_{}_pr", stem),
    );
    let disabled = load_tex(
        ctx,
        &dir.join(format!("{}_disabled.png", stem)),
        &format!("tb_{}_di", stem),
    );
    Some(ButtonSprites {
        enabled,
        rollover,
        pressed,
        disabled,
        size,
    })
}

fn load_green_btn(ctx: &egui::Context, dir: &Path, stem: &str, ext: &str) -> Option<ButtonSprites> {
    let enabled = load_tex(
        ctx,
        &dir.join(format!("en_btn_enabled_{}.{}", stem, ext)),
        &format!("gb_{}_en", stem),
    )?;
    let size = enabled.size_vec2();
    let rollover = load_tex(
        ctx,
        &dir.join(format!("en_btn_rollover_{}.{}", stem, ext)),
        &format!("gb_{}_ro", stem),
    );
    let pressed = load_tex(
        ctx,
        &dir.join(format!("en_btn_pressed_{}.{}", stem, ext)),
        &format!("gb_{}_pr", stem),
    );
    let disabled = load_tex(
        ctx,
        &dir.join(format!("en_btn_disabled_{}.{}", stem, ext)),
        &format!("gb_{}_di", stem),
    );
    Some(ButtonSprites {
        enabled,
        rollover,
        pressed,
        disabled,
        size,
    })
}

impl UiAssets {
    pub fn load(ctx: &egui::Context, assets_dir: &Path) -> Self {
        let dir = assets_dir.join("images");

        let mut device_small = HashMap::new();
        for (kind, file) in [
            (DeviceKind::Router2600, "2621router.png"),
            (DeviceKind::Switch1900, "1900switch.png"),
            (DeviceKind::Switch2950, "2950switch.png"),
            (DeviceKind::Switch3550, "3550switch.png"),
            (DeviceKind::Switch4000, "4000switch_small.gif"),
            (DeviceKind::Host, "host.gif"),
            (DeviceKind::NetConnect, "netconnect_notconnected.png"),
        ] {
            if let Some(t) = load_tex(ctx, &dir.join(file), &format!("dev_sm_{:?}", kind)) {
                device_small.insert(kind, t);
            }
        }

        let mut device_large = HashMap::new();
        for (kind, file) in [
            (DeviceKind::Router2600, "2621router_large.png"),
            (DeviceKind::Switch1900, "1900switch_large.png"),
            (DeviceKind::Switch2950, "2950switch_large.png"),
            (DeviceKind::Switch3550, "3550switch_large.png"),
            (DeviceKind::Switch4000, "4000switch_large.gif"),
            (DeviceKind::Host, "host_large.png"),
            (DeviceKind::NetConnect, "netconnect_large.png"),
        ] {
            if let Some(t) = load_tex(ctx, &dir.join(file), &format!("dev_lg_{:?}", kind)) {
                device_large.insert(kind, t);
            }
        }

        let mut toolbar = HashMap::new();
        for stem in [
            "newnetvis",
            "open",
            "save",
            "printer",
            "clear",
            "file",
            "host",
            "netconnect",
            "router2600",
            "switch1900",
            "switch2950",
            "switch3550",
            "netassessment",
            "netconfigs",
            "netconnectmgr",
            "netpacketmon",
            "copy",
            "paste",
            "netdetective",
        ] {
            if let Some(set) = load_toolbar_set(ctx, &dir, stem) {
                toolbar.insert(stem, set);
            }
        }

        let mut green_btns = HashMap::new();
        for (stem, ext) in [
            ("ok", "png"),
            ("cancel", "png"),
            ("close", "png"),
            ("dce", "png"),
            ("dte", "png"),
            ("yes", "png"),
            ("no", "png"),
            ("add", "png"),
            ("edit", "png"),
            ("remove", "png"),
            ("editvalues", "png"),
            ("createtest", "png"),
            ("assess", "png"),
            ("view", "png"),
            ("clear", "png"),
            ("save", "png"),
            ("default", "png"),
            ("other", "png"),
            ("netvis", "jpg"),
            ("help", "jpg"),
            ("exit", "jpg"),
        ] {
            if let Some(set) = load_green_btn(ctx, &dir, stem, ext) {
                green_btns.insert(stem, set);
            }
        }

        Self {
            device_small,
            device_large,
            toolbar,
            green_btns,
            main_bg: load_tex(ctx, &dir.join("routersimccna_main_background.jpg"), "main_bg"),
            console_indicator: load_tex(ctx, &dir.join("consoleindicator.gif"), "console_ind"),
            occupied_port: load_tex(ctx, &dir.join("occupiedport.gif"), "occ_port"),
            close_serial: load_tex(ctx, &dir.join("closeserial.gif"), "close_serial"),
            netconfig_device: load_tex(ctx, &dir.join("netconfig_device.gif"), "nc_dev"),
            netvis_icon: load_tex(ctx, &dir.join("netvisicon.gif"), "nv_icon"),
            app_icon: load_tex(ctx, &dir.join("routersim24.gif"), "app_icon"),
            line_icons: [
                load_tex(ctx, &dir.join("line1.gif"), "line1"),
                load_tex(ctx, &dir.join("line2.gif"), "line2"),
                load_tex(ctx, &dir.join("line3.gif"), "line3"),
            ],
        }
    }
}
