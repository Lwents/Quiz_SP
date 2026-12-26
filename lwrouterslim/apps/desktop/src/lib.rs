pub mod app;
pub mod features;
pub mod shared;

#[cfg(target_arch = "wasm32")]
mod web_entry {
    use wasm_bindgen::prelude::*;
    use wasm_bindgen::JsCast;

    use crate::app::LwRouterSlimApp;

    #[wasm_bindgen]
    pub struct WebHandle {
        runner: eframe::WebRunner,
        controls: crate::app::mobile::Controls,
    }

    #[wasm_bindgen]
    impl WebHandle {
        #[wasm_bindgen]
        pub fn control(&self, action: String, value: String) {
            self.controls.send(action, value);
        }

        pub fn destroy(&self) {
            self.runner.destroy();
        }
    }

    #[wasm_bindgen]
    pub async fn start_lwrouterslim(canvas_id: String, user_id: Option<String>, notify: Option<js_sys::Function>) -> Result<WebHandle, JsValue> {
        console_error_panic_hook::set_once();

        let document = web_sys::window()
            .ok_or_else(|| JsValue::from_str("No window"))?
            .document()
            .ok_or_else(|| JsValue::from_str("No document"))?;
        let canvas = document
            .get_element_by_id(&canvas_id)
            .ok_or_else(|| JsValue::from_str("Canvas element not found"))?
            .dyn_into::<web_sys::HtmlCanvasElement>()
            .map_err(|_| JsValue::from_str("Element is not an HTMLCanvasElement"))?;

        let uid = user_id.unwrap_or_else(|| "guest".to_string());
        let runner = eframe::WebRunner::new();
        let web_options = eframe::WebOptions::default();
        let controls = crate::app::mobile::Controls::default();
        let bridge = controls.clone();
        runner
            .start(
                canvas,
                web_options,
                Box::new(move |cc| {
                    let mut app = LwRouterSlimApp::new_for_user(cc, uid);
                    app.mobile.connect(bridge, notify, &cc.egui_ctx);
                    Ok(Box::new(app))
                }),
            )
            .await?;

        Ok(WebHandle { runner, controls })
    }
}
