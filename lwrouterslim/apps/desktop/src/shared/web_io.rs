use std::cell::RefCell;
use std::rc::Rc;

use eframe::egui;
use lw_contracts::DeviceKey;
use wasm_bindgen::closure::Closure;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;

#[derive(Debug, Clone)]
pub enum WebEvent {
    OpenWorkspaceRsm { name: String, xml: String },
    OpenMasterRsm { name: String, xml: String },
    OpenTestRsm { name: String, xml: String },
    PasteConsoleText { device_key: DeviceKey, text: String },
    StatusMessage(String),
}

#[derive(Clone, Default)]
pub struct WebEventQueue(pub Rc<RefCell<Vec<WebEvent>>>);

impl WebEventQueue {
    pub fn push(&self, event: WebEvent) {
        self.0.borrow_mut().push(event);
    }

    pub fn drain(&self) -> Vec<WebEvent> {
        self.0.borrow_mut().drain(..).collect()
    }
}

pub fn open_url(url: &str) {
    if let Some(win) = web_sys::window() {
        let _ = win.open_with_url_and_target(url, "_blank");
    }
}

pub fn load_storage(key: &str) -> Option<String> {
    let win = web_sys::window()?;
    let storage = win.local_storage().ok()??;
    storage.get_item(key).ok()?
}

pub fn save_storage(key: &str, value: &str) {
    if let Some(win) = web_sys::window() {
        if let Ok(Some(storage)) = win.local_storage() {
            let _ = storage.set_item(key, value);
        }
    }
}

pub fn download_text_file(filename: &str, content: &str, mime: &str) {
    let Some(win) = web_sys::window() else { return };
    let Some(doc) = win.document() else { return };

    let parts = js_sys::Array::new();
    parts.push(&wasm_bindgen::JsValue::from_str(content));
    let opts = web_sys::BlobPropertyBag::new();
    opts.set_type(mime);
    let Ok(blob) = web_sys::Blob::new_with_str_sequence_and_options(&parts, &opts) else {
        return;
    };
    let Ok(url) = web_sys::Url::create_object_url_with_blob(&blob) else {
        return;
    };
    if let Ok(el) = doc.create_element("a") {
        if let Ok(a) = el.dyn_into::<web_sys::HtmlAnchorElement>() {
            a.set_href(&url);
            a.set_download(filename);
            a.click();
        }
    }
    let _ = web_sys::Url::revoke_object_url(&url);
}

pub fn pick_file_text(
    accept: &str,
    ctx: egui::Context,
    on_loaded: impl FnOnce(String, String) + 'static,
) {
    let Some(win) = web_sys::window() else { return };
    let Some(doc) = win.document() else { return };
    let Ok(el) = doc.create_element("input") else { return };
    let Ok(input) = el.dyn_into::<web_sys::HtmlInputElement>() else {
        return;
    };
    input.set_type("file");
    input.set_accept(accept);

    let cb_cell = Rc::new(RefCell::new(Some(on_loaded)));
    let input_clone = input.clone();
    let onchange = Closure::<dyn FnMut(web_sys::Event)>::new(move |_ev: web_sys::Event| {
        let Some(files) = input_clone.files() else { return };
        let Some(file) = files.get(0) else { return };
        let filename = file.name();
        let Ok(reader) = web_sys::FileReader::new() else {
            return;
        };
        let reader_clone = reader.clone();
        let cb_inner = cb_cell.clone();
        let ctx_inner = ctx.clone();
        let onload = Closure::<dyn FnMut(web_sys::Event)>::new(move |_e: web_sys::Event| {
            if let Ok(res) = reader_clone.result() {
                if let Some(text) = res.as_string() {
                    if let Some(cb) = cb_inner.borrow_mut().take() {
                        cb(filename.clone(), text);
                        ctx_inner.request_repaint();
                    }
                }
            }
        });
        reader.set_onload(Some(onload.as_ref().unchecked_ref()));
        onload.forget();
        let _ = reader.read_as_text(&file);
    });
    input.set_onchange(Some(onchange.as_ref().unchecked_ref()));
    onchange.forget();
    input.click();
}

pub fn fetch_lab_rsm(rel_path: String, queue: WebEventQueue, ctx: egui::Context) {
    let encoded: String = rel_path
        .split('/')
        .map(|seg| js_sys::encode_uri_component(seg).as_string().unwrap_or_else(|| seg.to_string()))
        .collect::<Vec<_>>()
        .join("/");
    let url = format!("/lwrouterslim/networks/{}", encoded);

    wasm_bindgen_futures::spawn_local(async move {
        let result: Result<String, String> = async {
            let win = web_sys::window().ok_or_else(|| "No window".to_string())?;
            let resp_val = JsFuture::from(win.fetch_with_str(&url))
                .await
                .map_err(|_| format!("Network fetch failed: {}", rel_path))?;
            let resp: web_sys::Response = resp_val
                .dyn_into()
                .map_err(|_| "Invalid fetch response".to_string())?;
            if !resp.ok() {
                return Err(format!("Lab file not found (HTTP {}): {}", resp.status(), rel_path));
            }
            let text_promise = resp.text().map_err(|_| "Failed reading response text".to_string())?;
            let text_val = JsFuture::from(text_promise)
                .await
                .map_err(|_| "Failed decoding lab file".to_string())?;
            text_val
                .as_string()
                .ok_or_else(|| "Empty lab file".to_string())
        }
        .await;

        match result {
            Ok(xml) => queue.push(WebEvent::OpenWorkspaceRsm {
                name: rel_path,
                xml,
            }),
            Err(err) => queue.push(WebEvent::StatusMessage(err)),
        }
        ctx.request_repaint();
    });
}

pub fn read_clipboard_for_console(
    device_key: DeviceKey,
    queue: WebEventQueue,
    ctx: egui::Context,
) {
    wasm_bindgen_futures::spawn_local(async move {
        let res: Result<String, String> = async {
            let win = web_sys::window().ok_or_else(|| "No window".to_string())?;
            let clip = win.navigator().clipboard();
            let val = JsFuture::from(clip.read_text())
                .await
                .map_err(|_| "Clipboard access denied — focus prompt and press Ctrl+V.".to_string())?;
            Ok(val.as_string().unwrap_or_default())
        }
        .await;
        match res {
            Ok(text) if !text.is_empty() => {
                queue.push(WebEvent::PasteConsoleText { device_key, text });
            }
            Ok(_) => {
                queue.push(WebEvent::StatusMessage("Clipboard is empty.".into()));
            }
            Err(msg) => {
                queue.push(WebEvent::StatusMessage(msg));
            }
        }
        ctx.request_repaint();
    });
}
