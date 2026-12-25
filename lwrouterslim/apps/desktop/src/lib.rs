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
    }

    #[wasm_bindgen]
    impl WebHandle {
        #[wasm_bindgen]
        pub fn destroy(&self) {
            self.runner.destroy();
        }
    }

    #[wasm_bindgen]
    pub async fn start_lwrouterslim(canvas_id: String, user_id: Option<String>) -> Result<WebHandle, JsValue> {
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
        runner
            .start(
                canvas,
                web_options,
                Box::new(move |cc| Ok(Box::new(LwRouterSlimApp::new_for_user(cc, uid)))),
            )
            .await?;

        Ok(WebHandle { runner })
    }
}
