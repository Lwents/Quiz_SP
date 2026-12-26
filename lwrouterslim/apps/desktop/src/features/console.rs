use std::collections::VecDeque;
use std::time::Duration;

use eframe::egui;
use lw_contracts::{
    ConsoleMode, DeviceKey, DeviceKind, PacketRecord, PacketType, PendingAuth, SimulationOps,
};

use crate::shared::menus::{render_console_submenu, render_help_items, render_labs_submenu};
use crate::shared::theme::{toolbar_divider, toolbar_icon_btn};
use crate::shared::{
    ActiveConsoleJob, ActivePacketFlight, AppState, ConsoleStreamStep, ConsoleTab, TelnetComplete,
    UiAction,
};

/// Renders authentic floating RouterSim Console windows ("Console for <Device>"),
/// matching RouterSim CCNA 5.0 1:1:
/// - Host consoles use the classic pure-black Windows 2000 DOS screen (`C:\>_`)
/// - Router / Switch consoles use the crisp white IOS terminal (`Router>_`)
/// - Authentic Windows title bar (RouterSim globe icon + left-aligned title + min/max/close)
/// - Inline top-to-bottom prompt with thick underscore cursor `_` and zero vertical drift
/// - Real-time packet-by-packet streaming for ping / tracert / traceroute / telnet.
pub fn render_console_windows(ctx: &egui::Context, state: &mut AppState, sim: &dyn SimulationOps) {
    let now = ctx.input(|i| i.time);
    let keys: Vec<DeviceKey> = state.console_windows.keys().cloned().collect();
    let mut any_streaming = false;

    for (win_idx, key) in keys.into_iter().enumerate() {
        let Some(mut tab) = state.console_windows.remove(&key) else {
            continue;
        };
        if !tab.open {
            tab.active_job = None;
            state.console_windows.insert(key, tab);
            continue;
        }

        // Advance active packet-by-packet streaming job (ping / tracert / telnet)
        if tab.active_job.is_some() {
            advance_console_job(now, &mut tab, state);
            if tab.active_job.is_some() {
                any_streaming = true;
            }
        }

        let is_host_console = key.kind == DeviceKind::Host;
        let term_bg = if is_host_console {
            egui::Color32::BLACK
        } else {
            egui::Color32::WHITE
        };
        let term_fg = if is_host_console {
            egui::Color32::from_rgb(212, 212, 212)
        } else {
            egui::Color32::BLACK
        };
        let cursor_col = if is_host_console {
            egui::Color32::from_rgb(235, 235, 235)
        } else {
            egui::Color32::BLACK
        };

        let title = format!("Console for {}", key.display_label());
        let prompt = lw_ios_cli::format_prompt(&state.network, &tab.session);
        let mut keep_open = true;
        let mut open_detective = false;
        let mut open_host_cfg = false;

        let default_x = 96.0 + ((win_idx % 5) as f32) * 30.0;
        let default_y = 76.0 + ((win_idx % 5) as f32) * 26.0;
        let screen = ctx.screen_rect();

        let mut win = egui::Window::new(&title)
            .id(egui::Id::new(("console_win", key.short_label())))
            .title_bar(false)
            .collapsible(false)
            .movable(!tab.maximized)
            .constrain(true)
            .frame(
                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(95, 95, 95)))
                    .corner_radius(egui::CornerRadius::same(4))
                    .shadow(egui::Shadow {
                        offset: [0, 4],
                        blur: 14,
                        spread: 0,
                        color: egui::Color32::from_black_alpha(85),
                    })
                    .inner_margin(0.0),
            );

        if tab.minimized {
            win = win.resizable(false).fixed_size([290.0, 30.0]);
        } else if tab.maximized {
            let max_w = (screen.width() - 16.0).max(360.0);
            let max_h = (screen.height() - 96.0).max(260.0);
            win = win
                .resizable(false)
                .current_pos([8.0, 68.0])
                .fixed_size([max_w, max_h]);
        } else {
            win = win
                .resizable(true)
                .default_pos([default_x, default_y])
                .default_size([560.0, 420.0])
                .min_size([360.0, 260.0]);
        }

        win.show(ctx, |ui| {
            // Row 0: Authentic Windows Console Title Bar (RouterSim globe icon + left-aligned title + _ [] X)
            render_console_title_bar(ui, state, &title, &mut tab, &mut keep_open);

            if tab.minimized {
                return;
            }

            // Crisp 1px separator below title bar
            draw_h_divider(ui, egui::Color32::from_rgb(225, 225, 225));

            // Row 1: Exact Console Menu Bar (File Edit View Tools Help)
            egui::Frame::NONE
                .fill(egui::Color32::WHITE)
                .inner_margin(egui::Margin::symmetric(6, 2))
                .show(ui, |ui| {
                    egui::menu::bar(ui, |ui| {
                        ui.menu_button("File", |ui| {
                            if ui.button("Print...      Ctrl+P").clicked() {
                                ui.ctx().copy_text(tab.buffer.clone());
                                state.status_line = "Console output copied for printing.".into();
                                ui.close_menu();
                            }
                            ui.separator();
                            if ui.button("Close").clicked() {
                                tab.open = false;
                                ui.close_menu();
                            }
                        });
                        ui.menu_button("Edit", |ui| {
                            if ui.button("Copy          Ctrl+C").clicked() {
                                ui.ctx().copy_text(tab.buffer.clone());
                                state.status_line = "Console output copied to clipboard.".into();
                                ui.close_menu();
                            }
                            if ui.button("Paste         Ctrl+V").clicked() {
                                trigger_console_paste(ctx, state, &key);
                                ui.close_menu();
                            }
                            ui.separator();
                            if ui.button("Clear Screen").clicked() {
                                tab.buffer.clear();
                                ui.close_menu();
                            }
                        });
                        ui.menu_button("View", |ui| {
                            render_labs_submenu(ui, state);
                            render_console_submenu(ui, state);
                            ui.menu_button("Toolbars", |ui| {
                                ui.checkbox(&mut tab.show_tb_file, "File");
                                ui.checkbox(&mut tab.show_tb_edit, "Edit");
                                ui.checkbox(&mut tab.show_tb_tools, "Tools");
                            });
                            ui.separator();
                            if ui.button("Net Visualizer Screen").clicked() {
                                ui.close_menu();
                            }
                            if ui.button("Supported Commands").clicked() {
                                state.queue(UiAction::OpenSupportedCommands);
                                ui.close_menu();
                            }
                        });
                        ui.menu_button("Tools", |ui| {
                            if ui.button("Net Packet Monitor").clicked() {
                                state.show_net_packet = true;
                                ui.close_menu();
                            }
                            if ui.button("Net Detective").clicked() {
                                open_detective = true;
                                ui.close_menu();
                            }
                            if key.kind == DeviceKind::Host {
                                ui.separator();
                                if ui.button("Configure Host IP...").clicked() {
                                    open_host_cfg = true;
                                    ui.close_menu();
                                }
                            }
                        });
                        ui.menu_button("Help", |ui| {
                            render_help_items(ui, state);
                        });
                    });
                });

            draw_h_divider(ui, egui::Color32::from_rgb(200, 200, 200));

            // Row 2: Exact RouterSim Console Toolbar (printer | copy paste | netdetective netpacketmon)
            if tab.show_tb_file || tab.show_tb_edit || tab.show_tb_tools {
                egui::Frame::NONE
                    .fill(egui::Color32::WHITE)
                    .inner_margin(egui::Margin::symmetric(6, 4))
                    .show(ui, |ui| {
                        ui.horizontal(|ui| {
                            ui.spacing_mut().item_spacing.x = 4.0;
                            if tab.show_tb_file {
                                if toolbar_icon_btn(
                                    ui,
                                    &state.assets,
                                    "printer",
                                    true,
                                    "Print",
                                    "Print",
                                )
                                .clicked()
                                {
                                    ui.ctx().copy_text(tab.buffer.clone());
                                    state.status_line =
                                        "Console output copied for printing.".into();
                                }
                            }
                            if tab.show_tb_file && tab.show_tb_edit {
                                toolbar_divider(ui);
                            }
                            if tab.show_tb_edit {
                                if toolbar_icon_btn(
                                    ui,
                                    &state.assets,
                                    "copy",
                                    true,
                                    "Copy",
                                    "Copy",
                                )
                                .clicked()
                                {
                                    ui.ctx().copy_text(tab.buffer.clone());
                                    state.status_line =
                                        "Console output copied to clipboard.".into();
                                }
                                if toolbar_icon_btn(
                                    ui,
                                    &state.assets,
                                    "paste",
                                    true,
                                    "Paste",
                                    "Paste",
                                )
                                .clicked()
                                {
                                    trigger_console_paste(ctx, state, &key);
                                }
                            }
                            if (tab.show_tb_file || tab.show_tb_edit) && tab.show_tb_tools {
                                toolbar_divider(ui);
                            }
                            if tab.show_tb_tools {
                                if toolbar_icon_btn(
                                    ui,
                                    &state.assets,
                                    "netdetective",
                                    true,
                                    "Net Detective",
                                    "Detective",
                                )
                                .clicked()
                                {
                                    open_detective = true;
                                }
                                if toolbar_icon_btn(
                                    ui,
                                    &state.assets,
                                    "netpacketmon",
                                    true,
                                    "Net Packet Monitor",
                                    "Packets",
                                )
                                .clicked()
                                {
                                    state.show_net_packet = true;
                                }
                            }
                        });
                    });
            }

            draw_h_divider(ui, egui::Color32::from_rgb(128, 128, 128));

            // Row 3: Authentic Edge-to-Edge Terminal Body (Pure BLACK DOS for Host, WHITE for Router/Switch)
            // Layout height is clamped strictly inside this Frame so total height is always <= available_height
            // (mathematically preventing vertical drift/sliding on every frame).
            let input_id = ui.make_persistent_id(("con_input", key.short_label()));
            let mono_font = egui::FontId::monospace(13.5);

            egui::Frame::NONE
                .fill(term_bg)
                .inner_margin(egui::Margin::symmetric(6, 4))
                .show(ui, |ui| {
                    let scroll_h = (ui.available_height() - 2.0).max(100.0);
                    let mut run_now = false;
                    let mut ctrl_z_now = false;
                    let mut abort_now = false;
                    let is_streaming = tab.active_job.is_some();

                    if is_host_console {
                        ui.visuals_mut().selection.bg_fill = egui::Color32::from_rgb(200, 200, 200);
                        ui.visuals_mut().selection.stroke =
                            egui::Stroke::new(1.0_f32, egui::Color32::BLACK);
                    }
                    ui.visuals_mut().extreme_bg_color = term_bg;

                    egui::ScrollArea::vertical()
                        .id_salt(("con_scroll", key.short_label()))
                        .auto_shrink([false, false])
                        .scroll_bar_visibility(
                            egui::scroll_area::ScrollBarVisibility::VisibleWhenNeeded,
                        )
                        .min_scrolled_height(scroll_h)
                        .max_height(scroll_h)
                        .stick_to_bottom(true)
                        .show(ui, |ui| {
                            let scroll_start_y = ui.cursor().min.y;
                            ui.set_min_width(ui.available_width());
                            ui.spacing_mut().item_spacing = egui::vec2(0.0, 0.0);

                            // Terminal history lines (strictly top-aligned, flowing directly into active prompt!)
                            if !tab.buffer.is_empty() {
                                let display_buf = if is_streaming && !tab.buffer.ends_with('\n') {
                                    tab.buffer.as_str()
                                } else {
                                    tab.buffer.strip_suffix('\n').unwrap_or(&tab.buffer)
                                };
                                if !display_buf.is_empty() {
                                    let buf_resp = ui.add(
                                        egui::Label::new(
                                            egui::RichText::new(display_buf)
                                                .font(mono_font.clone())
                                                .color(term_fg),
                                        )
                                        .selectable(true),
                                    );
                                    buf_resp.context_menu(|ui| {
                                        render_console_context_menu(
                                            ui,
                                            ctx,
                                            state,
                                            &key,
                                            &tab.buffer,
                                            input_id,
                                            &mut open_detective,
                                        );
                                    });
                                }
                            }

                            // Active prompt row IMMEDIATELY below the last output line (matches Windows 2000 CMD & console3.gif!)
                            if is_streaming {
                                let char_w =
                                    ui.fonts(|f| f.glyph_width(&mono_font, 'W')).max(7.5);
                                let row_h = ui.fonts(|f| f.row_height(&mono_font)).max(15.0);
                                let (rect, _) = ui.allocate_exact_size(
                                    egui::vec2(char_w + 2.0, row_h),
                                    egui::Sense::hover(),
                                );
                                if ((now * 2.0) as i64) % 2 == 0 {
                                    let under = egui::Rect::from_min_max(
                                        egui::pos2(rect.min.x, rect.max.y - 2.5),
                                        egui::pos2(rect.min.x + char_w, rect.max.y),
                                    );
                                    ui.painter().rect_filled(under, 0.0, cursor_col);
                                }
                                if ui.input(|i| {
                                    (i.modifiers.ctrl && i.key_pressed(egui::Key::C))
                                        || (i.modifiers.ctrl
                                            && i.modifiers.shift
                                            && i.key_pressed(egui::Key::Num6))
                                        || i.key_pressed(egui::Key::Escape)
                                }) {
                                    abort_now = true;
                                }
                            } else {
                                ui.horizontal(|ui| {
                                    ui.spacing_mut().item_spacing = egui::vec2(0.0, 0.0);
                                    ui.label(
                                        egui::RichText::new(&prompt)
                                            .font(mono_font.clone())
                                            .color(term_fg),
                                    );

                                    // Hide thin I-beam caret inside TextEdit and paint classic Windows 2000 thick `_` block cursor
                                    let prev_cursor = ui.visuals().text_cursor.clone();
                                    ui.visuals_mut().text_cursor.stroke = egui::Stroke::NONE;
                                    let edit_out = egui::TextEdit::singleline(&mut tab.input)
                                        .id(input_id)
                                        .frame(false)
                                        .margin(egui::Margin::ZERO)
                                        .font(mono_font.clone())
                                        .text_color(term_fg)
                                        .background_color(term_bg)
                                        .desired_width((ui.available_width() - 4.0).max(40.0))
                                        .lock_focus(true)
                                        .show(ui);
                                    ui.visuals_mut().text_cursor = prev_cursor;

                                    let resp = edit_out.response;
                                    if tab.needs_initial_focus {
                                        resp.request_focus();
                                        tab.needs_initial_focus = false;
                                    }

                                    let focused = resp.has_focus();
                                    let blink_on = !focused || (((now * 2.0) as i64) % 2 == 0);
                                    if focused {
                                        ctx.request_repaint_after(Duration::from_millis(450));
                                    }
                                    if blink_on {
                                        let cursor_x = if let Some(cr) = edit_out.cursor_range {
                                            edit_out
                                                .galley
                                                .pos_from_ccursor(cr.primary.ccursor)
                                                .min
                                                .x
                                                + edit_out.galley_pos.x
                                        } else {
                                            edit_out.galley_pos.x + edit_out.galley.size().x
                                        };
                                        let char_w = ui
                                            .fonts(|f| f.glyph_width(&mono_font, 'W'))
                                            .max(7.5);
                                        let row_h = ui
                                            .fonts(|f| f.row_height(&mono_font))
                                            .max(edit_out.galley.size().y)
                                            .max(15.0);
                                        let base_y = edit_out.galley_pos.y + row_h;
                                        let under_rect = egui::Rect::from_min_max(
                                            egui::pos2(cursor_x, base_y - 2.5),
                                            egui::pos2(cursor_x + char_w, base_y),
                                        );
                                        ui.painter().rect_filled(under_rect, 0.0, cursor_col);
                                    }

                                    if focused {
                                        if ui.input(|i| i.key_pressed(egui::Key::Tab)) {
                                            tab.input = lw_ios_cli::tab_complete(
                                                &state.network,
                                                &tab.session,
                                                &tab.input,
                                            );
                                        }
                                        if ui.input(|i| {
                                            i.modifiers.ctrl && i.key_pressed(egui::Key::Z)
                                        }) && is_cisco_config_mode(&tab.session.mode)
                                        {
                                            ctrl_z_now = true;
                                        }
                                        if ui.input(|i| i.key_pressed(egui::Key::ArrowUp))
                                            && !tab.session.history.is_empty()
                                        {
                                            let idx = match tab.history_cursor {
                                                None => tab.session.history.len() - 1,
                                                Some(0) => 0,
                                                Some(i) => i - 1,
                                            };
                                            tab.history_cursor = Some(idx);
                                            tab.input = tab.session.history[idx].clone();
                                        }
                                        if ui.input(|i| i.key_pressed(egui::Key::ArrowDown)) {
                                            if let Some(cur) = tab.history_cursor {
                                                if cur + 1 < tab.session.history.len() {
                                                    tab.history_cursor = Some(cur + 1);
                                                    tab.input =
                                                        tab.session.history[cur + 1].clone();
                                                } else {
                                                    tab.history_cursor = None;
                                                    tab.input.clear();
                                                }
                                            }
                                        }
                                    }
                                    if resp.lost_focus()
                                        && ui.input(|i| i.key_pressed(egui::Key::Enter))
                                    {
                                        run_now = true;
                                        resp.request_focus();
                                    }
                                });
                            }

                            // Clickable empty terminal space below the active prompt (keeps height == scroll_h -> zero spurious scrollbar!)
                            let used_h = ui.cursor().min.y - scroll_start_y;
                            let rem_h = (scroll_h - used_h).max(0.0);
                            if rem_h > 0.5 {
                                let (_, empty_resp) = ui.allocate_exact_size(
                                    egui::vec2(ui.available_width().max(40.0), rem_h),
                                    egui::Sense::click(),
                                );
                                if empty_resp.clicked() {
                                    ui.memory_mut(|m| m.request_focus(input_id));
                                }
                                empty_resp.context_menu(|ui| {
                                    render_console_context_menu(
                                        ui,
                                        ctx,
                                        state,
                                        &key,
                                        &tab.buffer,
                                        input_id,
                                        &mut open_detective,
                                    );
                                });
                            }
                        });

                    if abort_now {
                        if let Some(job) = tab.active_job.take() {
                            if !job.abort_text.is_empty() {
                                tab.buffer.push_str(&job.abort_text);
                            }
                            tab.needs_initial_focus = true;
                        }
                    }

                    if ctrl_z_now {
                        tab.input.clear();
                        tab.buffer.push_str(&format!("{}^Z\n", prompt));
                        let out = lw_ios_cli::execute_line(
                            &mut state.network,
                            &mut tab.session,
                            "end",
                            sim,
                        );
                        if !out.text.is_empty() {
                            tab.buffer.push_str(&out.text);
                        }
                        if !out.packets.is_empty() {
                            state.packets.extend(out.packets);
                        }
                        if out.network_mutated {
                            state.dirty = true;
                        }
                    }

                    if run_now {
                        let cmd = tab.input.clone();
                        tab.input.clear();
                        tab.history_cursor = None;
                        dispatch_console_command(now, &prompt, &cmd, &mut tab, state, sim);
                        if tab.active_job.is_some() {
                            any_streaming = true;
                        }
                    }
                });
        });

        if !keep_open {
            tab.open = false;
            tab.active_job = None;
        }
        if open_detective {
            state.net_detective_target = Some(key.clone());
            state.show_net_detective = true;
        }
        if open_host_cfg {
            state.open_host_config_for(key.clone());
        }
        state.console_windows.insert(key, tab);
    }

    if any_streaming {
        ctx.request_repaint_after(Duration::from_millis(33));
    }
}

fn draw_h_divider(ui: &mut egui::Ui, color: egui::Color32) {
    let w = ui.available_width().max(1.0);
    let (r, _) = ui.allocate_exact_size(egui::vec2(w, 1.0), egui::Sense::hover());
    ui.painter().rect_filled(r, 0.0, color);
}

fn render_console_title_bar(
    ui: &mut egui::Ui,
    state: &AppState,
    title: &str,
    tab: &mut ConsoleTab,
    keep_open: &mut bool,
) {
    const BAR_H: f32 = 30.0;
    const BTN_W: f32 = 36.0;

    let full_w = ui.available_width().max(180.0);
    let (bar_rect, _) = ui.allocate_exact_size(egui::vec2(full_w, BAR_H), egui::Sense::hover());
    ui.painter().rect_filled(
        bar_rect,
        egui::CornerRadius {
            nw: 4,
            ne: 4,
            sw: 0,
            se: 0,
        },
        egui::Color32::WHITE,
    );

    // Left: RouterSim purple globe icon + left-aligned title text (matches Console for Host A screenshot)
    let mut text_x = bar_rect.min.x + 8.0;
    if let Some(icon) = &state.assets.app_icon {
        let icon_rect = egui::Rect::from_min_size(
            egui::pos2(text_x, bar_rect.center().y - 8.0),
            egui::vec2(16.0, 16.0),
        );
        ui.painter().image(
            icon.id(),
            icon_rect,
            egui::Rect::from_min_max(egui::pos2(0.0, 0.0), egui::pos2(1.0, 1.0)),
            egui::Color32::WHITE,
        );
        text_x += 22.0;
    }
    let max_title_x = bar_rect.max.x - BTN_W * 3.0 - 8.0;
    let title_clip = egui::Rect::from_min_max(
        egui::pos2(text_x, bar_rect.min.y),
        egui::pos2(max_title_x.max(text_x + 20.0), bar_rect.max.y),
    );
    ui.painter().with_clip_rect(title_clip).text(
        egui::pos2(text_x, bar_rect.center().y),
        egui::Align2::LEFT_CENTER,
        title,
        egui::FontId::proportional(12.5),
        egui::Color32::from_rgb(20, 20, 20),
    );

    // Right: Crisp Windows Minimize (_), Maximize/Restore ([]), Close (X) caption buttons
    let close_rect = egui::Rect::from_min_max(
        egui::pos2(bar_rect.max.x - BTN_W, bar_rect.min.y),
        egui::pos2(bar_rect.max.x, bar_rect.max.y),
    );
    let max_rect = egui::Rect::from_min_max(
        egui::pos2(bar_rect.max.x - BTN_W * 2.0, bar_rect.min.y),
        egui::pos2(bar_rect.max.x - BTN_W, bar_rect.max.y),
    );
    let min_rect = egui::Rect::from_min_max(
        egui::pos2(bar_rect.max.x - BTN_W * 3.0, bar_rect.min.y),
        egui::pos2(bar_rect.max.x - BTN_W * 2.0, bar_rect.max.y),
    );

    let min_resp = ui.interact(
        min_rect,
        ui.make_persistent_id(("con_min", title)),
        egui::Sense::click(),
    );
    if min_resp.hovered() {
        ui.painter()
            .rect_filled(min_rect, 0.0, egui::Color32::from_rgb(229, 229, 229));
    }
    let mc = min_rect.center();
    ui.painter().line_segment(
        [egui::pos2(mc.x - 5.0, mc.y + 0.5), egui::pos2(mc.x + 5.0, mc.y + 0.5)],
        egui::Stroke::new(1.1_f32, egui::Color32::from_rgb(30, 30, 30)),
    );
    if min_resp.clicked() {
        tab.minimized = !tab.minimized;
        if tab.minimized {
            tab.maximized = false;
        }
    }

    let max_resp = ui.interact(
        max_rect,
        ui.make_persistent_id(("con_max", title)),
        egui::Sense::click(),
    );
    if max_resp.hovered() {
        ui.painter()
            .rect_filled(max_rect, 0.0, egui::Color32::from_rgb(229, 229, 229));
    }
    let xc = max_rect.center();
    let box_stroke = egui::Stroke::new(1.1_f32, egui::Color32::from_rgb(30, 30, 30));
    if tab.maximized {
        let back = egui::Rect::from_center_size(egui::pos2(xc.x + 1.5, xc.y - 1.5), egui::vec2(8.0, 8.0));
        let front = egui::Rect::from_center_size(egui::pos2(xc.x - 1.5, xc.y + 1.5), egui::vec2(8.0, 8.0));
        ui.painter()
            .rect_stroke(back, 0.0, box_stroke, egui::StrokeKind::Inside);
        ui.painter().rect_filled(
            front,
            0.0,
            if max_resp.hovered() {
                egui::Color32::from_rgb(229, 229, 229)
            } else {
                egui::Color32::WHITE
            },
        );
        ui.painter()
            .rect_stroke(front, 0.0, box_stroke, egui::StrokeKind::Inside);
    } else {
        let sq = egui::Rect::from_center_size(xc, egui::vec2(9.0, 9.0));
        ui.painter()
            .rect_stroke(sq, 0.0, box_stroke, egui::StrokeKind::Inside);
    }
    if max_resp.clicked() {
        tab.minimized = false;
        tab.maximized = !tab.maximized;
    }

    let close_resp = ui.interact(
        close_rect,
        ui.make_persistent_id(("con_close", title)),
        egui::Sense::click(),
    );
    let close_fg = if close_resp.hovered() {
        ui.painter().rect_filled(
            close_rect,
            egui::CornerRadius {
                nw: 0,
                ne: 4,
                sw: 0,
                se: 0,
            },
            egui::Color32::from_rgb(232, 17, 35),
        );
        egui::Color32::WHITE
    } else {
        egui::Color32::from_rgb(30, 30, 30)
    };
    let cc = close_rect.center();
    let x_stroke = egui::Stroke::new(1.2_f32, close_fg);
    ui.painter().line_segment(
        [egui::pos2(cc.x - 4.5, cc.y - 4.5), egui::pos2(cc.x + 4.5, cc.y + 4.5)],
        x_stroke,
    );
    ui.painter().line_segment(
        [egui::pos2(cc.x + 4.5, cc.y - 4.5), egui::pos2(cc.x - 4.5, cc.y + 4.5)],
        x_stroke,
    );
    if close_resp.clicked() {
        *keep_open = false;
    }
}

fn render_console_context_menu(
    ui: &mut egui::Ui,
    ctx: &egui::Context,
    state: &mut AppState,
    key: &DeviceKey,
    buffer: &str,
    input_id: egui::Id,
    open_detective: &mut bool,
) {
    if ui.button("Print...").clicked() {
        ui.ctx().copy_text(buffer.to_string());
        ui.close_menu();
    }
    ui.separator();
    if ui.button("Copy").clicked() {
        ui.ctx().copy_text(buffer.to_string());
        ui.close_menu();
    }
    if ui.button("Paste").clicked() {
        trigger_console_paste(ctx, state, key);
        ui.memory_mut(|m| m.request_focus(input_id));
        ui.close_menu();
    }
    ui.separator();
    render_labs_submenu(ui, state);
    render_console_submenu(ui, state);
    if ui.button("Net Visualizer Screen").clicked() {
        ui.close_menu();
    }
    if ui.button("Supported Commands").clicked() {
        state.queue(UiAction::OpenSupportedCommands);
        ui.close_menu();
    }
    ui.separator();
    if ui.button("Net Detective").clicked() {
        *open_detective = true;
        ui.close_menu();
    }
    if ui.button("Net Packet Monitor").clicked() {
        state.show_net_packet = true;
        ui.close_menu();
    }
    ui.separator();
    ui.menu_button("Help", |ui| render_help_items(ui, state));
}

fn trigger_console_paste(ctx: &egui::Context, state: &mut AppState, key: &DeviceKey) {
    #[cfg(target_arch = "wasm32")]
    {
        crate::shared::web_io::read_clipboard_for_console(
            key.clone(),
            state.web_events.clone(),
            ctx.clone(),
        );
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let _ = (ctx, key);
        state.status_line = "Focus the command prompt and press Ctrl+V to paste.".into();
    }
}

fn is_cisco_config_mode(mode: &ConsoleMode) -> bool {
    !matches!(
        mode,
        ConsoleMode::Host
            | ConsoleMode::UserExec
            | ConsoleMode::PrivilegedExec
            | ConsoleMode::RomMonitor
            | ConsoleMode::Switch1900Menu
    )
}

pub(crate) fn advance_console_job(now: f64, tab: &mut ConsoleTab, state: &mut AppState) {
    let mut completed = false;
    let mut telnet_done: Option<TelnetComplete> = None;

    if let Some(job) = tab.active_job.as_mut() {
        while now >= job.next_at {
            if let Some(step) = job.steps.pop_front() {
                if !step.append_text.is_empty() {
                    tab.buffer.push_str(&step.append_text);
                }
                if !step.emit_packets.is_empty() {
                    let ts = lw_core::current_time_string();
                    for mut p in step.emit_packets {
                        p.timestamp = ts.clone();
                        state.packets.push(p);
                    }
                }
                if let Some((links, ptype, dur, failed_at)) = step.launch_flight {
                    state.active_flights.push(ActivePacketFlight {
                        links,
                        packet_type: ptype,
                        started_at: now,
                        duration: dur,
                        failed_at,
                    });
                }
                job.next_at = now + step.delay_secs;
                if step.delay_secs > 0.001 {
                    break;
                }
            } else {
                if !job.finish_text.is_empty() {
                    tab.buffer.push_str(&job.finish_text);
                }
                telnet_done = job.on_complete_telnet.take();
                completed = true;
                break;
            }
        }
    }

    if completed {
        tab.active_job = None;
        tab.needs_initial_focus = true;
        if let Some(tc) = telnet_done {
            if tc.needs_vty_pw {
                tab.session.pending_password = Some(PendingAuth::TelnetPassword {
                    target: tc.target_key,
                });
            } else {
                let prev = tab.session.device_key.clone();
                tab.session.telnet_stack.push(prev);
                tab.session.device_key = tc.target_key;
                tab.session.mode = ConsoleMode::UserExec;
            }
        }
    }
}

fn record_history(tab: &mut ConsoleTab, trimmed: &str) {
    if !trimmed.is_empty() && tab.session.pending_password.is_none() {
        tab.session.history.push(trimmed.to_string());
        if tab.session.history.len() > tab.session.history_limit {
            tab.session.history.remove(0);
        }
    }
}

pub(crate) fn dispatch_console_command(
    now: f64,
    prompt: &str,
    cmd: &str,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let trimmed = cmd.trim();
    tab.buffer.push_str(&format!("{}{}\n", prompt, cmd));

    // Host `cls` / `clear` clears the terminal buffer immediately like Windows CMD
    if tab.session.mode == ConsoleMode::Host
        && (trimmed.eq_ignore_ascii_case("cls") || trimmed.eq_ignore_ascii_case("clear"))
    {
        tab.buffer.clear();
        return;
    }

    // Intercept live connectivity tests so they stream packet-by-packet with canvas animation!
    if tab.session.pending_password.is_none() && !trimmed.is_empty() {
        if try_start_streaming_command(now, trimmed, tab, state, sim) {
            return;
        }
    }

    let out = lw_ios_cli::execute_line(&mut state.network, &mut tab.session, cmd, sim);
    if !out.text.is_empty() {
        tab.buffer.push_str(&out.text);
    }
    if !out.packets.is_empty() {
        state.packets.extend(out.packets);
    }
    if out.network_mutated {
        state.dirty = true;
    }
    if out.close_console {
        tab.open = false;
    }
}

fn try_start_streaming_command(
    now: f64,
    trimmed: &str,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) -> bool {
    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    if parts.is_empty() {
        return false;
    }
    let first = parts[0].to_ascii_lowercase();

    match tab.session.mode {
        ConsoleMode::Host => {
            if first == "ping" && parts.len() >= 2 {
                record_history(tab, trimmed);
                start_host_ping(now, parts[1], tab, state, sim);
                return true;
            }
            if (first == "tracert" || first == "traceroute") && parts.len() >= 2 {
                record_history(tab, trimmed);
                start_traceroute(now, parts[1], true, tab, state, sim);
                return true;
            }
            if first == "telnet" && parts.len() >= 2 {
                record_history(tab, trimmed);
                start_telnet(now, parts[1], tab, state, sim);
                return true;
            }
        }
        ConsoleMode::UserExec | ConsoleMode::PrivilegedExec => {
            if "ping".starts_with(&first) && first.len() >= 2 {
                let target = match parts.as_slice() {
                    [_, ip] => Some(*ip),
                    [_, proto, ip] if proto.eq_ignore_ascii_case("ip") => Some(*ip),
                    _ => None,
                };
                if let Some(ip) = target {
                    record_history(tab, trimmed);
                    start_ios_ping(now, ip, tab, state, sim);
                    return true;
                }
            }
            if "traceroute".starts_with(&first) && first.len() >= 5 {
                let target = parts.get(2).or_else(|| parts.get(1)).copied();
                if let Some(ip) = target {
                    record_history(tab, trimmed);
                    start_traceroute(now, ip, false, tab, state, sim);
                    return true;
                }
            }
            if "telnet".starts_with(&first) && first.len() >= 3 && parts.len() >= 2 {
                record_history(tab, trimmed);
                start_telnet(now, parts[1], tab, state, sim);
                return true;
            }
        }
        _ => {}
    }

    false
}

fn split_ping_packets(packets: &[PacketRecord]) -> (Vec<PacketRecord>, Vec<PacketRecord>) {
    let mut req = Vec::new();
    let mut rep = Vec::new();
    for p in packets {
        if p.packet_type == PacketType::EchoReply {
            rep.push(p.clone());
        } else {
            req.push(p.clone());
        }
    }
    (req, rep)
}

fn start_host_ping(
    now: f64,
    target: &str,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let res = sim.ping(&mut state.network, &tab.session.device_key, target, 4);
    if res.sent == 0 {
        tab.buffer.push_str(&format!(
            "Ping request could not find host {}. Please check the name and try again.\n",
            target
        ));
        return;
    }

    let count = res.sent.max(4);
    let reachable = res.received > 0;
    let (req_pkts, rep_pkts) = split_ping_packets(&res.packets);
    let hop_count = res.forward_links.len().max(1);
    let req_dur = (0.24 + (hop_count as f64) * 0.08).clamp(0.28, 0.56);
    let rep_dur = (0.22 + (hop_count as f64) * 0.07).clamp(0.26, 0.52);

    tab.buffer.push_str(&format!(
        "\nPinging {} with 32 bytes of data:\n\n",
        res.target_ip
    ));

    let base_rtt = (hop_count as u32 * 5 + 12).clamp(12, 68);
    let jitters = [0_u32, 1, 0, 2];
    let mut steps = VecDeque::new();
    let mut min_rtt = u32::MAX;
    let mut max_rtt = 0_u32;
    let mut sum_rtt = 0_u32;

    for i in 0..count {
        if reachable {
            let rtt = base_rtt + jitters[(i as usize) % jitters.len()];
            min_rtt = min_rtt.min(rtt);
            max_rtt = max_rtt.max(rtt);
            sum_rtt += rtt;

            // Phase A: Send Echo Request gliding along cables
            steps.push_back(ConsoleStreamStep {
                delay_secs: req_dur,
                append_text: String::new(),
                emit_packets: req_pkts.clone(),
                launch_flight: if res.forward_links.is_empty() {
                    None
                } else {
                    Some((res.forward_links.clone(), PacketType::EchoRequest, req_dur, None))
                },
            });
            // Phase B: Echo Reply gliding back
            steps.push_back(ConsoleStreamStep {
                delay_secs: rep_dur,
                append_text: String::new(),
                emit_packets: rep_pkts.clone(),
                launch_flight: if res.reply_links.is_empty() {
                    None
                } else {
                    Some((res.reply_links.clone(), PacketType::EchoReply, rep_dur, None))
                },
            });
            // Phase C: Print Reply line, then pause briefly before next probe
            steps.push_back(ConsoleStreamStep {
                delay_secs: if i + 1 < count { 0.22 } else { 0.12 },
                append_text: format!(
                    "Reply from {} : bytes=32 time={}ms TTL=254\n",
                    res.target_ip, rtt
                ),
                emit_packets: Vec::new(),
                launch_flight: None,
            });
        } else {
            // Phase A: Send Echo Request until failure node (shows red X pulse!)
            steps.push_back(ConsoleStreamStep {
                delay_secs: 0.82,
                append_text: String::new(),
                emit_packets: req_pkts.clone(),
                launch_flight: Some((
                    res.forward_links.clone(),
                    PacketType::EchoRequest,
                    req_dur,
                    res.failed_at.clone(),
                )),
            });
            // Phase B: Print Request timed out.
            steps.push_back(ConsoleStreamStep {
                delay_secs: if i + 1 < count { 0.18 } else { 0.10 },
                append_text: "Request timed out.\n".into(),
                emit_packets: Vec::new(),
                launch_flight: None,
            });
        }
    }

    let finish_text = if reachable {
        let avg = sum_rtt / count.max(1);
        format!(
            "\nPing Statistics for {}:\n    Packets: Sent = {}, Received = {}, Lost = 0 (0% loss),\nApproximate round trip times in milli-seconds:\n    Minimum = {}ms, Maximum = {}ms, Average = {}ms\n",
            res.target_ip, count, count, min_rtt, max_rtt, avg
        )
    } else {
        format!(
            "\nPing Statistics for {}:\n    Packets: Sent = {}, Received = 0, Lost = {} (100% loss),\nApproximate round trip times in milli-seconds:\n    Minimum = 0ms, Maximum = 0ms, Average = 0ms\n",
            res.target_ip, count, count
        )
    };

    tab.active_job = Some(ActiveConsoleJob {
        next_at: now + 0.08,
        steps,
        finish_text,
        abort_text: "\n^C\nPing aborted by user.\n".into(),
        on_complete_telnet: None,
    });
}

fn start_ios_ping(
    now: f64,
    target: &str,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let res = sim.ping(&mut state.network, &tab.session.device_key, target, 5);
    if res.sent == 0 {
        tab.buffer
            .push_str("% Unrecognized host or address, or protocol not running.\n");
        return;
    }

    let count = res.sent.max(5);
    let reachable = res.received > 0;
    let (req_pkts, rep_pkts) = split_ping_packets(&res.packets);
    let hop_count = res.forward_links.len().max(1);
    let req_dur = (0.20 + (hop_count as f64) * 0.06).clamp(0.22, 0.48);
    let rep_dur = (0.18 + (hop_count as f64) * 0.06).clamp(0.20, 0.44);

    tab.buffer.push_str(&format!(
        "\nType escape sequence to abort.\nSending {}, 100-byte ICMP Echos to {}, timeout is 2 seconds:\n",
        count, res.target_ip
    ));

    let sym_chars: Vec<char> = res.symbols.chars().collect();
    let mut steps = VecDeque::new();

    for i in 0..count {
        let ch = sym_chars
            .get(i as usize)
            .copied()
            .unwrap_or(if reachable { '!' } else { '.' });

        if reachable && ch == '!' {
            steps.push_back(ConsoleStreamStep {
                delay_secs: req_dur,
                append_text: String::new(),
                emit_packets: req_pkts.clone(),
                launch_flight: if res.forward_links.is_empty() {
                    None
                } else {
                    Some((res.forward_links.clone(), PacketType::EchoRequest, req_dur, None))
                },
            });
            steps.push_back(ConsoleStreamStep {
                delay_secs: rep_dur,
                append_text: String::new(),
                emit_packets: rep_pkts.clone(),
                launch_flight: if res.reply_links.is_empty() {
                    None
                } else {
                    Some((res.reply_links.clone(), PacketType::EchoReply, rep_dur, None))
                },
            });
            steps.push_back(ConsoleStreamStep {
                delay_secs: if i + 1 < count { 0.14 } else { 0.08 },
                append_text: ch.to_string(),
                emit_packets: Vec::new(),
                launch_flight: None,
            });
        } else {
            steps.push_back(ConsoleStreamStep {
                delay_secs: 0.68,
                append_text: String::new(),
                emit_packets: req_pkts.clone(),
                launch_flight: Some((
                    res.forward_links.clone(),
                    PacketType::EchoRequest,
                    req_dur,
                    res.failed_at.clone(),
                )),
            });
            steps.push_back(ConsoleStreamStep {
                delay_secs: if i + 1 < count { 0.12 } else { 0.08 },
                append_text: ch.to_string(),
                emit_packets: Vec::new(),
                launch_flight: None,
            });
        }
    }

    let pct = (res.received * 100) / count.max(1);
    let finish_text = if res.received > 0 {
        format!(
            "\nSuccess rate is {} percent ({}/{}), round-trip min/avg/max = 4/4/4 ms\n",
            pct, res.received, count
        )
    } else {
        format!(
            "\nSuccess rate is 0 percent (0/{}), round-trip min/avg/max = 0/0/0 ms\n",
            count
        )
    };

    tab.active_job = Some(ActiveConsoleJob {
        next_at: now + 0.08,
        steps,
        finish_text,
        abort_text: "\nSuccess rate is 0 percent (aborted)\n".into(),
        on_complete_telnet: None,
    });
}

fn start_traceroute(
    now: f64,
    target: &str,
    is_host: bool,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let tr = sim.traceroute(&mut state.network, &tab.session.device_key, target);
    if is_host {
        tab.buffer.push_str(&format!(
            "\nTracing route to {} over a maximum of 30 hops:\n\n",
            tr.target_ip
        ));
    } else {
        tab.buffer.push_str(&format!(
            "\nType escape sequence to abort.\nTracing the route to {}\n\n",
            tr.target_ip
        ));
    }

    let mut steps = VecDeque::new();
    let per_hop_pkts = if tr.hops.is_empty() {
        0
    } else {
        (tr.packets.len() / tr.hops.len()).max(1)
    };

    for (idx, hop) in tr.hops.iter().enumerate() {
        let links = tr.hop_links.get(idx).cloned().unwrap_or_default();
        let dur = (0.28 + (links.len() as f64) * 0.08).clamp(0.30, 0.62);
        let start_p = (idx * per_hop_pkts).min(tr.packets.len());
        let end_p = if idx + 1 == tr.hops.len() {
            tr.packets.len()
        } else {
            ((idx + 1) * per_hop_pkts).min(tr.packets.len())
        };
        let chunk = tr.packets[start_p..end_p].to_vec();

        // Launch probe packet for this hop
        steps.push_back(ConsoleStreamStep {
            delay_secs: if hop.timed_out { 0.72 } else { dur + 0.14 },
            append_text: String::new(),
            emit_packets: chunk,
            launch_flight: if links.is_empty() && !hop.timed_out {
                None
            } else {
                Some((
                    links,
                    PacketType::EchoRequest,
                    dur,
                    if hop.timed_out {
                        tr.failed_at.clone()
                    } else {
                        None
                    },
                ))
            },
        });

        let line = if hop.timed_out {
            format!(" {:2}  *  *  *\n", hop.hop_num)
        } else if is_host {
            format!(
                " {:2}  {:>3} ms  {:>3} ms  {:>3} ms  {}\n",
                hop.hop_num,
                hop.rtt_ms[0],
                hop.rtt_ms[1],
                hop.rtt_ms[2],
                hop.ip_address.as_deref().unwrap_or("?")
            )
        } else {
            format!(
                " {:2}  {} {} msec {} msec {} msec\n",
                hop.hop_num,
                hop.ip_address.as_deref().unwrap_or("?"),
                hop.rtt_ms[0],
                hop.rtt_ms[1],
                hop.rtt_ms[2]
            )
        };
        steps.push_back(ConsoleStreamStep {
            delay_secs: 0.14,
            append_text: line,
            emit_packets: Vec::new(),
            launch_flight: None,
        });
    }

    let finish_text = if is_host {
        "\nTrace complete.\n".into()
    } else {
        String::new()
    };

    tab.active_job = Some(ActiveConsoleJob {
        next_at: now + 0.08,
        steps,
        finish_text,
        abort_text: "\n^C\nTrace aborted.\n".into(),
        on_complete_telnet: None,
    });
}

fn start_telnet(
    now: f64,
    target: &str,
    tab: &mut ConsoleTab,
    state: &mut AppState,
    sim: &dyn SimulationOps,
) {
    let ping_probe = sim.ping(&mut state.network, &tab.session.device_key, target, 1);
    let telnet_res = sim.can_telnet(&mut state.network, &tab.session.device_key, target);

    tab.buffer.push_str(&format!("Trying {} ...", target));

    let hop_count = ping_probe.forward_links.len().max(1);
    let dur = (0.28 + (hop_count as f64) * 0.08).clamp(0.32, 0.58);
    let (mut req_pkts, mut rep_pkts) = split_ping_packets(&ping_probe.packets);
    for p in &mut req_pkts {
        p.packet_type = PacketType::TelnetRequest;
    }
    for p in &mut rep_pkts {
        p.packet_type = PacketType::TelnetReply;
    }

    let mut steps = VecDeque::new();
    match telnet_res {
        Ok(dest_key) => {
            tab.session.telnet_sessions.push(target.to_string());
            let needs_vty_pw = state
                .network
                .find_device(&dest_key)
                .map(|d| {
                    d.running_config.get_bool("LINE_VTY_LOGIN", true)
                        && d.running_config.get_string("LINE_VTY_PASSWORD").is_some()
                })
                .unwrap_or(false);

            steps.push_back(ConsoleStreamStep {
                delay_secs: dur,
                append_text: String::new(),
                emit_packets: req_pkts,
                launch_flight: if ping_probe.forward_links.is_empty() {
                    None
                } else {
                    Some((
                        ping_probe.forward_links,
                        PacketType::TelnetRequest,
                        dur,
                        None,
                    ))
                },
            });
            steps.push_back(ConsoleStreamStep {
                delay_secs: dur * 0.85,
                append_text: String::new(),
                emit_packets: rep_pkts,
                launch_flight: if ping_probe.reply_links.is_empty() {
                    None
                } else {
                    Some((
                        ping_probe.reply_links,
                        PacketType::TelnetReply,
                        dur * 0.85,
                        None,
                    ))
                },
            });

            let finish_text = if needs_vty_pw {
                "Open\n\nUser Access Verification\n".into()
            } else {
                "Open\n".into()
            };
            tab.active_job = Some(ActiveConsoleJob {
                next_at: now + 0.06,
                steps,
                finish_text,
                abort_text: "\n[Telnet aborted]\n".into(),
                on_complete_telnet: Some(TelnetComplete {
                    target_key: dest_key,
                    needs_vty_pw,
                }),
            });
        }
        Err(errs) => {
            steps.push_back(ConsoleStreamStep {
                delay_secs: 0.78,
                append_text: String::new(),
                emit_packets: req_pkts,
                launch_flight: Some((
                    ping_probe.forward_links,
                    PacketType::TelnetRequest,
                    dur,
                    ping_probe.failed_at,
                )),
            });
            let finish_text = format!(
                "\n% Connection timed out; remote host not responding\n{}\n",
                errs.join("\n")
            );
            tab.active_job = Some(ActiveConsoleJob {
                next_at: now + 0.06,
                steps,
                finish_text,
                abort_text: "\n[Telnet aborted]\n".into(),
                on_complete_telnet: None,
            });
        }
    }
}
