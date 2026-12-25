use eframe::egui;

use crate::shared::theme::{
    green_pill_btn, toolbar_divider, toolbar_icon_btn, ROUTERSIM_BLUE_TEXT,
};
use crate::shared::{AppState, ReportFilter};

/// Matches original RouterSim Net Assessment (NetAssessS1.gif):
/// 4-icon toolbar + Master / Assessment Template / Assess / Reports group frames + glossy green pill buttons.
pub fn render_net_assessment_window(ctx: &egui::Context, state: &mut AppState) {
    let mut open = state.show_net_assessment;
    egui::Window::new(format!(
        "Net Assessment - {}",
        state
            .assessment
            .master_net
            .as_ref()
            .map(|n| n.name.as_str())
            .unwrap_or("Master")
    ))
    .open(&mut open)
    .collapsible(false)
    .constrain(true)
    .default_size([680.0, 520.0])
    .frame(egui::Frame::window(&ctx.style()).fill(egui::Color32::WHITE).inner_margin(0.0))
    .show(ctx, |ui| {
        // White Toolbar matching NetAssessS1.gif: open | save | newnetvis | clear
        egui::Frame::NONE
            .fill(egui::Color32::WHITE)
            .inner_margin(egui::Margin::symmetric(6, 4))
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    if toolbar_icon_btn(ui, &state.assets, "open", true, "Open Master Network (.rsm)", "Open").clicked() {
                        #[cfg(not(target_arch = "wasm32"))]
                        if let Some(p) = rfd::FileDialog::new()
                            .add_filter("RouterSim Network", &["rsm"])
                            .pick_file()
                        {
                            if let Ok(net) = lw_rsm_codec::load_rsm_file(&p) {
                                state.assessment.master_net = Some(net);
                                state.assessment.master_path = Some(p);
                                state.assessment.status_msg = "Master network loaded.".into();
                            }
                        }
                        #[cfg(target_arch = "wasm32")]
                        {
                            let q = state.web_events.clone();
                            crate::shared::web_io::pick_file_text(".rsm", ctx.clone(), move |name, xml| {
                                q.push(crate::shared::web_io::WebEvent::OpenMasterRsm { name, xml });
                            });
                        }
                    }
                    if toolbar_icon_btn(
                        ui,
                        &state.assets,
                        "save",
                        state.assessment.report.is_some(),
                        "Export HTML Report",
                        "Save",
                    )
                    .clicked()
                    {
                        if let Some(rep) = &state.assessment.report {
                            #[cfg(not(target_arch = "wasm32"))]
                            if let Some(path) = rfd::FileDialog::new()
                                .add_filter("HTML Report", &["html"])
                                .set_file_name("assessment_report.html")
                                .save_file()
                            {
                                let _ = std::fs::write(&path, lw_net_assessment::export_report_html(rep));
                                state.assessment.status_msg = format!("Exported {}", path.display());
                            }
                            #[cfg(target_arch = "wasm32")]
                            {
                                let html = lw_net_assessment::export_report_html(rep);
                                crate::shared::web_io::download_text_file(
                                    "assessment_report.html",
                                    &html,
                                    "text/html;charset=utf-8",
                                );
                                state.assessment.status_msg = "Downloaded assessment_report.html".into();
                            }
                        }
                    }
                    if toolbar_icon_btn(ui, &state.assets, "newnetvis", true, "Use Current Workspace as Master", "Use Current").clicked() {
                        state.assessment.master_net = Some(state.network.clone());
                        state.assessment.status_msg = "Current workspace set as Master network.".into();
                    }
                    toolbar_divider(ui);
                    if toolbar_icon_btn(ui, &state.assets, "clear", true, "Clear Assessment", "Clear").clicked() {
                        state.assessment.report = None;
                        state.assessment.test_net = None;
                    }
                });
            });

        ui.separator();

        egui::Frame::NONE
            .fill(egui::Color32::WHITE)
            .inner_margin(10.0)
            .show(ui, |ui| {
                // Master section
                group_box(ui, "Master", |ui| {
                    ui.horizontal(|ui| {
                        ui.label("Name:");
                        ui.label(
                            egui::RichText::new(
                                state
                                    .assessment
                                    .master_net
                                    .as_ref()
                                    .map(|n| n.name.as_str())
                                    .unwrap_or("<Click Open folder icon to select Master .rsm>"),
                            )
                            .strong(),
                        );
                    });
                });

                ui.add_space(6.0);

                // Two-column bottom section: Assess (left) & Reports (right)
                ui.columns(2, |cols| {
                    group_box(&mut cols[0], "Assess", |ui| {
                        ui.label("Select the Test network to compare against Master:");
                        ui.add_space(4.0);
                        ui.label(
                            egui::RichText::new(
                                state
                                    .assessment
                                    .test_net
                                    .as_ref()
                                    .map(|n| n.name.as_str())
                                    .unwrap_or("<No Test network loaded>"),
                            )
                            .strong(),
                        );
                        ui.add_space(6.0);
                        ui.horizontal(|ui| {
                            if green_pill_btn(ui, &state.assets, "add", true, "Add Test .rsm").clicked() {
                                #[cfg(not(target_arch = "wasm32"))]
                                if let Some(p) = rfd::FileDialog::new()
                                    .add_filter("RouterSim Network", &["rsm"])
                                    .pick_file()
                                {
                                    if let Ok(net) = lw_rsm_codec::load_rsm_file(&p) {
                                        state.assessment.test_net = Some(net);
                                        state.assessment.test_path = Some(p);
                                    }
                                }
                                #[cfg(target_arch = "wasm32")]
                                {
                                    let q = state.web_events.clone();
                                    crate::shared::web_io::pick_file_text(".rsm", ctx.clone(), move |name, xml| {
                                        q.push(crate::shared::web_io::WebEvent::OpenTestRsm { name, xml });
                                    });
                                }
                            }
                            if ui.button("Use Active").clicked() {
                                state.assessment.test_net = Some(state.network.clone());
                            }
                            let can_eval = state.assessment.master_net.is_some()
                                && state.assessment.test_net.is_some();
                            if green_pill_btn(ui, &state.assets, "assess", can_eval, "Assess").clicked() {
                                if let (Some(m), Some(t)) = (
                                    state.assessment.master_net.as_ref(),
                                    state.assessment.test_net.as_ref(),
                                ) {
                                    state.assessment.report =
                                        Some(lw_net_assessment::evaluate_networks(
                                            m,
                                            t,
                                            "Full Network (All items selected)",
                                        ));
                                    state.assessment.filter.get_or_insert(ReportFilter::Both);
                                }
                            }
                        });
                    });

                    group_box(&mut cols[1], "Reports", |ui| {
                        if let Some(rep) = &state.assessment.report {
                            ui.label(
                                egui::RichText::new(format!(
                                    "You matched {} out of {} and scored {:.1}%",
                                    rep.matched, rep.total, rep.score_percent
                                ))
                                .strong(),
                            );
                            let filter = state.assessment.filter.get_or_insert(ReportFilter::Both);
                            ui.horizontal(|ui| {
                                ui.radio_value(filter, ReportFilter::Both, "Both");
                                ui.radio_value(filter, ReportFilter::Correct, "Correct");
                                ui.radio_value(filter, ReportFilter::Incorrect, "Incorrect");
                            });
                        } else {
                            ui.label("Run Assess to generate comparison report.");
                        }
                    });
                });

                ui.add_space(6.0);

                // Detailed report table
                if let Some(rep) = &state.assessment.report {
                    let active_f = state.assessment.filter.unwrap_or(ReportFilter::Both);
                    let scroll_h = (ui.available_height() - 6.0).clamp(100.0, 260.0);
                    egui::ScrollArea::both()
                        .auto_shrink([false, false])
                        .min_scrolled_height(scroll_h)
                        .max_height(scroll_h)
                        .show(ui, |ui| {
                        egui::Grid::new("na_report_tbl")
                            .striped(true)
                            .min_col_width(90.0)
                            .show(ui, |ui| {
                                for h in ["Device", "Item", "Expected", "Your Answer", "Result"] {
                                    ui.label(egui::RichText::new(h).strong());
                                }
                                ui.end_row();
                                for item in &rep.items {
                                    let keep = match active_f {
                                        ReportFilter::Both => true,
                                        ReportFilter::Correct => item.passed,
                                        ReportFilter::Incorrect => !item.passed,
                                    };
                                    if !keep {
                                        continue;
                                    }
                                    ui.label(&item.device_label);
                                    ui.label(&item.item_name);
                                    ui.monospace(&item.expected);
                                    ui.monospace(&item.actual);
                                    if item.passed {
                                        ui.colored_label(
                                            egui::Color32::from_rgb(15, 145, 6),
                                            "Correct",
                                        );
                                    } else {
                                        ui.colored_label(
                                            egui::Color32::from_rgb(195, 25, 25),
                                            "Incorrect",
                                        );
                                    }
                                    ui.end_row();
                                }
                            });
                    });
                }
            });
    });
    state.show_net_assessment = open;
}

fn group_box(ui: &mut egui::Ui, title: &str, add_contents: impl FnOnce(&mut egui::Ui)) {
    egui::Frame::NONE
        .fill(egui::Color32::WHITE)
        .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(190, 195, 210)))
        .corner_radius(egui::CornerRadius::same(3))
        .inner_margin(8.0)
        .show(ui, |ui| {
            ui.label(egui::RichText::new(title).color(ROUTERSIM_BLUE_TEXT).strong());
            ui.add_space(2.0);
            add_contents(ui);
        });
}
