#[cfg(not(target_arch = "wasm32"))]
use std::sync::Arc;

use eframe::egui;

use crate::shared::assets::{ButtonSprites, UiAssets};

/// Exact RouterSim CCNA 5.0 visual constants (extracted from nv.properties & original screenshots).
pub const ROUTERSIM_NAVY: egui::Color32 = egui::Color32::from_rgb(0, 0, 102); // #000066
pub const ROUTERSIM_GREEN: egui::Color32 = egui::Color32::from_rgb(15, 145, 6); // #0F9106
pub const ROUTERSIM_BLUE_TEXT: egui::Color32 = egui::Color32::from_rgb(0, 51, 153);
pub const ROUTERSIM_STRIPE_DARK: egui::Color32 = egui::Color32::from_rgb(0, 28, 118);
pub const ROUTERSIM_STRIPE_LIGHT: egui::Color32 = egui::Color32::from_rgb(0, 62, 168);
pub const ROUTERSIM_TABLE_HDR: egui::Color32 = egui::Color32::from_rgb(236, 233, 216);

pub fn apply_routersim_visuals(ctx: &egui::Context) {
    // Load crisp native Windows fonts (Tahoma for UI matching original MS Sans Serif, Courier New / Consolas for Console)
    install_native_windows_fonts(ctx);

    let mut visuals = egui::Visuals::light();
    visuals.panel_fill = egui::Color32::WHITE;
    visuals.window_fill = egui::Color32::from_rgb(240, 240, 240);
    visuals.window_stroke = egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(100, 120, 160));
    visuals.window_corner_radius = egui::CornerRadius::same(2);
    visuals.menu_corner_radius = egui::CornerRadius::same(0);

    // Classic RouterSim green hover/selection highlight (matches nv_edit_menu.gif & Console menu bar)
    visuals.selection.bg_fill = ROUTERSIM_GREEN;
    visuals.selection.stroke = egui::Stroke::new(1.0_f32, egui::Color32::WHITE);
    visuals.widgets.hovered.bg_fill = ROUTERSIM_GREEN;
    visuals.widgets.hovered.weak_bg_fill = ROUTERSIM_GREEN;
    visuals.widgets.hovered.fg_stroke = egui::Stroke::new(1.0_f32, egui::Color32::WHITE);
    visuals.widgets.open.bg_fill = ROUTERSIM_GREEN;
    visuals.widgets.open.weak_bg_fill = ROUTERSIM_GREEN;
    visuals.widgets.open.fg_stroke = egui::Stroke::new(1.0_f32, egui::Color32::WHITE);
    visuals.widgets.inactive.bg_fill = egui::Color32::from_rgb(236, 233, 216);
    visuals.widgets.inactive.fg_stroke = egui::Stroke::new(1.0_f32, egui::Color32::BLACK);
    visuals.widgets.noninteractive.fg_stroke = egui::Stroke::new(1.0_f32, egui::Color32::BLACK);
    visuals.extreme_bg_color = egui::Color32::WHITE;

    ctx.set_visuals(visuals);

    let mut style = (*ctx.style()).clone();
    style.spacing.item_spacing = egui::vec2(4.0, 3.0);
    style.spacing.button_padding = egui::vec2(5.0, 2.0);
    style.spacing.scroll = egui::style::ScrollStyle::solid();
    ctx.set_style(style);
}

#[cfg(not(target_arch = "wasm32"))]
fn install_native_windows_fonts(ctx: &egui::Context) {
    let mut fonts = egui::FontDefinitions::default();
    let prop_candidates = [
        r"C:\Windows\Fonts\tahoma.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arial.ttf",
    ];
    for path in prop_candidates {
        if let Ok(bytes) = std::fs::read(path) {
            fonts.font_data.insert(
                "win_ui".to_owned(),
                Arc::new(egui::FontData::from_owned(bytes)),
            );
            fonts
                .families
                .entry(egui::FontFamily::Proportional)
                .or_default()
                .insert(0, "win_ui".to_owned());
            break;
        }
    }

    let mono_candidates = [
        r"C:\Windows\Fonts\cour.ttf",
        r"C:\Windows\Fonts\consola.ttf",
        r"C:\Windows\Fonts\lucon.ttf",
    ];
    for path in mono_candidates {
        if let Ok(bytes) = std::fs::read(path) {
            fonts.font_data.insert(
                "win_mono".to_owned(),
                Arc::new(egui::FontData::from_owned(bytes)),
            );
            fonts
                .families
                .entry(egui::FontFamily::Monospace)
                .or_default()
                .insert(0, "win_mono".to_owned());
            break;
        }
    }

    ctx.set_fonts(fonts);
}

#[cfg(target_arch = "wasm32")]
fn install_native_windows_fonts(_ctx: &egui::Context) {}

/// Converts a native pixel size to exact 1:1 physical-pixel egui points (crisp at 100%, 125%, 150% DPI!).
pub fn native_px_to_points(ctx: &egui::Context, px: egui::Vec2) -> egui::Vec2 {
    let ppp = ctx.pixels_per_point().max(1.0);
    px / ppp
}

/// Snaps a position to the nearest physical pixel grid so bitmap sprites render razor-sharp.
pub fn snap_to_pixel(ctx: &egui::Context, pos: egui::Pos2) -> egui::Pos2 {
    let ppp = ctx.pixels_per_point().max(1.0);
    egui::pos2((pos.x * ppp).round() / ppp, (pos.y * ppp).round() / ppp)
}

/// Renders an authentic RouterSim toolbar icon button at crisp 1:1 physical pixels.
pub fn toolbar_icon_btn(
    ui: &mut egui::Ui,
    assets: &UiAssets,
    key: &str,
    enabled: bool,
    tooltip: &str,
    fallback_label: &str,
) -> egui::Response {
    if let Some(sprites) = assets.toolbar.get(key) {
        sprite_button(ui, sprites, enabled, tooltip)
    } else {
        ui.add_enabled(enabled, egui::Button::new(fallback_label))
            .on_hover_text(tooltip)
    }
}

/// Renders an authentic glossy green RouterSim pill button (`OK`, `Cancel`, `DCE`, `DTE`, `Assess`, ...).
pub fn green_pill_btn(
    ui: &mut egui::Ui,
    assets: &UiAssets,
    key: &str,
    enabled: bool,
    fallback_label: &str,
) -> egui::Response {
    if let Some(sprites) = assets.green_btns.get(key) {
        sprite_button(ui, sprites, enabled, fallback_label)
    } else {
        ui.add_enabled(enabled, egui::Button::new(fallback_label))
    }
}

fn sprite_button(
    ui: &mut egui::Ui,
    sprites: &ButtonSprites,
    enabled: bool,
    tooltip: &str,
) -> egui::Response {
    let sense = if enabled {
        egui::Sense::click()
    } else {
        egui::Sense::hover()
    };
    let pt_size = native_px_to_points(ui.ctx(), sprites.size);
    let (raw_rect, resp) = ui.allocate_exact_size(pt_size, sense);
    let min = snap_to_pixel(ui.ctx(), raw_rect.min);
    let rect = egui::Rect::from_min_size(min, pt_size);

    if enabled && resp.hovered() {
        ui.ctx().set_cursor_icon(egui::CursorIcon::PointingHand);
    }

    let tex = if !enabled {
        sprites.disabled.as_ref().unwrap_or(&sprites.enabled)
    } else if resp.is_pointer_button_down_on() {
        sprites.pressed.as_ref().unwrap_or(&sprites.enabled)
    } else if resp.hovered() {
        sprites.rollover.as_ref().unwrap_or(&sprites.enabled)
    } else {
        &sprites.enabled
    };
    let tint = if !enabled && sprites.disabled.is_none() {
        egui::Color32::from_rgba_unmultiplied(180, 180, 180, 160)
    } else {
        egui::Color32::WHITE
    };
    ui.painter().image(
        tex.id(),
        rect,
        egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
        tint,
    );
    resp.on_hover_text(tooltip)
}

/// Vertical crisp divider matching RouterSim's white toolbar group separators.
pub fn toolbar_divider(ui: &mut egui::Ui) {
    let h = native_px_to_points(ui.ctx(), egui::vec2(6.0, 34.0));
    let (rect, _) = ui.allocate_exact_size(h, egui::Sense::hover());
    let x = snap_to_pixel(ui.ctx(), rect.center()).x;
    ui.painter().line_segment(
        [egui::pos2(x, rect.min.y + 3.0), egui::pos2(x, rect.max.y - 3.0)],
        egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(172, 168, 153)),
    );
}

/// Paints the classic horizontal blue-striped RouterSim dialog background strictly inside `rect`.
pub fn blue_striped_shapes(rect: egui::Rect) -> egui::Shape {
    let mut shapes = Vec::new();
    shapes.push(egui::Shape::rect_filled(rect, 0.0, ROUTERSIM_STRIPE_DARK));
    let mut y = rect.min.y;
    while y < rect.max.y {
        shapes.push(egui::Shape::line_segment(
            [egui::pos2(rect.min.x, y), egui::pos2(rect.max.x, y)],
            egui::Stroke::new(1.0_f32, ROUTERSIM_STRIPE_LIGHT),
        ));
        y += 3.0;
    }
    egui::Shape::Vec(shapes)
}

/// Renders content inside a tightly-fitted RouterSim blue-striped panel (zero overflow!).
pub fn blue_striped_panel(
    ui: &mut egui::Ui,
    margin: f32,
    add_contents: impl FnOnce(&mut egui::Ui),
) {
    let bg_idx = ui.painter().add(egui::Shape::Noop);
    let resp = egui::Frame::NONE
        .inner_margin(margin)
        .show(ui, add_contents);
    ui.painter()
        .set(bg_idx, blue_striped_shapes(resp.response.rect));
}
