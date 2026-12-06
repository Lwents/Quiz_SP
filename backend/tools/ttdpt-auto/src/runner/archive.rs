use super::answers;
use crate::{
    integrations::chrome::Browser,
    storage::{App, Kpi, list, now, number, read_json, text, unique, write_json},
};
use anyhow::{Context, Result, bail};
use regex::Regex;
use serde_json::{Value, json};
use std::{collections::HashMap, fs, path::Path, thread, time::Duration};
use url::Url;
use uuid::Uuid;
const DETAIL: &str = include_str!("../../assets/site/detail.js");

pub(super) fn pending_id(pending: &Value) -> Option<String> {
    for key in ["id", "practiceId"] {
        if let Some(value) = pending[key].as_str().filter(|value| !value.is_empty()) {
            return Some(value.into());
        }
    }
    let html = pending["deHtml"].as_str()?;
    let input = Regex::new(r#"(?is)<input\b[^>]*\bname\s*=\s*["']id_de_luyen_tap["'][^>]*>"#)
        .ok()?
        .find(html)?;
    let value = Regex::new(r#"(?i)\bvalue\s*=\s*["']([a-z0-9_-]+)["']"#)
        .ok()?
        .captures(input.as_str())?;
    Some(value.get(1)?.as_str().into())
}

fn detail_url(app: &App, id: &str) -> Result<Url> {
    if id.is_empty()
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        bail!("Checkpoint thiếu mã lượt hợp lệ.");
    }
    Ok(app
        .site
        .join(&format!("/view/chi_tiet_bai_luyen_tap_{id}.html"))?)
}

fn load_detail(browser: &mut Browser, url: &Url, count: usize) -> Result<Vec<Value>> {
    let ready = format!(
        r#"(() => {{
      const qs = [...document.querySelectorAll('.form-ques')];
      return qs.length === {count} && qs.every(q => [...q.querySelectorAll('h5 span[style*="background"]')]
        .some(s => s.closest('.form-ques') === q && /ĐÚNG|SAI/.test(s.textContent.normalize('NFC'))));
    }})()"#
    );
    for attempt in 1..=3 {
        let load = browser
            .navigate(url)
            .and_then(|_| browser.wait_for(&ready, Duration::from_secs(60)));
        match load {
            Ok(_) => return Ok(serde_json::from_value(browser.eval(DETAIL)?)?),
            Err(error) if attempt == 3 => return Err(error.context("Không tải đủ trang chi tiết")),
            Err(_) => thread::sleep(Duration::from_secs(2 * attempt)),
        }
    }
    unreachable!()
}

fn static_html(app: &App, html: &str) -> Result<String> {
    let scripts = Regex::new(r"(?is)<script\b[^>]*>.*?</script>")?;
    let head = Regex::new(r"(?i)<head[^>]*>")?;
    let base = app.site.join("/view/")?;
    let scriptless = scripts.replace_all(html, "");
    let mount =
        format!(r#"<base href="{base}"><style>.form-ques{{display:block!important}}</style>"#);
    if let Some(tag) = head.find(&scriptless) {
        Ok(format!(
            "{}{mount}{}",
            &scriptless[..tag.end()],
            &scriptless[tag.end()..]
        ))
    } else {
        Ok(format!("{mount}{scriptless}"))
    }
}

fn folder(round: u64, score: f64) -> String {
    format!("Lượt {round} - {score}%")
}

fn next_round(app: &App) -> Result<u64> {
    let mut max = 0;
    for entry in fs::read_dir(&app.results)?.flatten() {
        let name = entry.file_name();
        if let Some(rest) = name.to_str().and_then(|n| n.strip_prefix("Lượt "))
            && let Some(n) = rest
                .split_whitespace()
                .next()
                .and_then(|v| v.parse::<u64>().ok())
        {
            max = max.max(n);
        }
    }
    Ok(max + 1)
}

fn save_source_images(client: &reqwest::blocking::Client, root: &Path, q: &Value) -> Vec<Value> {
    let mut files = Vec::new();
    for (index, image) in list(&q["images"]).iter().enumerate() {
        let Ok(url) = Url::parse(text(&image["url"])) else {
            continue;
        };
        if !matches!(url.scheme(), "https" | "http") {
            continue;
        }
        let Ok(response) = client.get(url.clone()).send() else {
            continue;
        };
        if !response.status().is_success() {
            continue;
        }
        let suffix = url
            .path()
            .rsplit('.')
            .next()
            .filter(|ext| ["png", "jpg", "jpeg", "gif", "webp", "svg"].contains(ext))
            .unwrap_or("png");
        let Ok(bytes) = response.bytes() else {
            continue;
        };
        if bytes.len() > 20 * 1024 * 1024 {
            continue;
        }
        let path = format!(
            "Ảnh đề gốc/cau_{:02}_{}.{suffix}",
            number(&q["index"]),
            index + 1
        );
        if fs::create_dir_all(root.join("Ảnh đề gốc")).is_ok()
            && fs::write(root.join(&path), bytes).is_ok()
        {
            files.push(json!(path));
        }
    }
    files
}

pub(super) fn archive(
    app: &App,
    browser: &mut Browser,
    pending: &mut Value,
    bank: &mut Value,
    state: &mut Value,
) -> Result<Value> {
    let id = pending_id(pending).context("Checkpoint thiếu mã lượt.")?;
    let detail = detail_url(app, &id)?;
    if let Some(saved) = list(&bank["cac_luot"]).iter().find(|r| r["id"] == id) {
        let score = saved["diem"].as_f64().context("Lượt đã lưu thiếu điểm.")?;
        let dir = app.results.join(folder(number(&saved["luot"]), score));
        let info = read_json::<Value>(&dir.join("Bài làm/ket_qua.json"))
            .or_else(|_| read_json::<Value>(&dir.join("bai_lam.json")))?;
        return Ok(info);
    }
    let snapshots = list(&pending["questionSnapshots"]).to_vec();
    if snapshots.is_empty() {
        bail!("Checkpoint thiếu câu hỏi.");
    }
    let mut questions = load_detail(browser, &detail, snapshots.len())?;
    let by_id: HashMap<_, _> = snapshots.iter().map(|q| (text(&q["id"]), q)).collect();
    if questions.iter().any(|q| {
        !by_id.contains_key(text(&q["id"])) || !matches!(text(&q["ket_qua"]), "ĐÚNG" | "SAI")
    }) {
        bail!("Trang chi tiết trả về câu hỏi khác với đề đã nộp.");
    }
    let (score, source) = match pending["score"].as_f64() {
        Some(score) => (
            score,
            pending["scoreSource"].as_str().unwrap_or("score_page"),
        ),
        None => {
            let count = questions.iter().filter(|q| q["ket_qua"] == "ĐÚNG").count();
            (
                100.0 * count as f64 / questions.len() as f64,
                "detail_count",
            )
        }
    };
    let source = source.to_owned();
    pending["id"] = json!(id);
    pending["score"] = json!(score);
    pending["scoreSource"] = json!(source);
    write_json(&app.pending(), pending)?;
    let number_saved = if let Some(stored) = pending["roundNumber"].as_u64() {
        stored
    } else {
        let n = next_round(app)?;
        pending["roundNumber"] = json!(n);
        write_json(&app.pending(), pending)?;
        n
    };
    let name = folder(number_saved, score);
    let final_dir = app.results.join(&name);
    let staging = app.results.join(format!(".ttdpt-{}", Uuid::new_v4()));
    if final_dir.exists() {
        let info: Value = read_json(&final_dir.join("Bài làm/ket_qua.json"))?;
        if info["id_de_luyen_tap"] != id {
            bail!("Thư mục lượt đã thuộc một lần nộp khác.");
        }
        questions = list(&info["cau"]).to_vec();
    } else {
        let storage = (|| -> Result<()> {
            for dir in ["Bài làm", "Ảnh tổng quan", "Ảnh từng câu"] {
                fs::create_dir_all(staging.join(dir))?;
            }
            let image_map: serde_json::Map<_, _> = snapshots
                .iter()
                .filter(|q| !list(&q["images"]).is_empty())
                .map(|q| (text(&q["id"]).into(), q["images"].clone()))
                .collect();
            browser.eval(&format!(
                r#"((images) => {{
              for (const q of document.querySelectorAll('.form-ques')) {{
                q.style.display = 'block';
                const id = q.querySelector('input[type=hidden][name^=id]')?.value;
                const heading = q.querySelector('h5');
                if (!heading) continue;
                const existing = new Set([...q.querySelectorAll('img')].map(img => img.src));
                for (const {{url}} of images[id] || []) {{
                  if (existing.has(url)) continue;
                  const img = document.createElement('img');
                  img.src = url; img.style.maxWidth = '100%'; heading.after(img); existing.add(url);
                }}
              }}
            }})({image_map})"#,
                image_map = Value::Object(image_map)
            ))?;
            let _ = browser.wait_for(
                "[...document.images].every(img => img.complete)",
                Duration::from_secs(16),
            );
            let html = browser.eval("document.documentElement.outerHTML")?;
            fs::write(
                staging.join("Bài làm/chi_tiet.html"),
                static_html(app, text(&html))?,
            )?;
            if let Some(html) = pending["deHtml"].as_str().filter(|s| !s.is_empty()) {
                fs::write(
                    staging.join("Bài làm/de_luc_lam.html"),
                    static_html(app, html)?,
                )?;
            }
            browser.screenshot(&staging.join("Ảnh tổng quan/toan_trang.png"), None)?;
            let client = reqwest::blocking::Client::builder()
                .timeout(Duration::from_secs(10))
                .build()?;
            for (idx, question) in questions.iter_mut().enumerate() {
                let suffix = if question["ket_qua"] == "ĐÚNG" {
                    "dung"
                } else {
                    "sai"
                };
                let image = format!("Ảnh từng câu/cau_{:02}_{suffix}.png", idx + 1);
                let clip = browser.eval(&format!(
                    r#"(() => {{
                  const element = document.querySelectorAll('.form-ques')[{idx}];
                  element.scrollIntoView({{block:'start',behavior:'instant'}});
                  const rect = element.getBoundingClientRect();
                  return {{x:Math.max(0,rect.left+scrollX),y:Math.max(0,rect.top+scrollY),
                    width:Math.max(1,rect.width),height:Math.max(1,rect.height),scale:1}};
                }})()"#
                ))?;
                browser.screenshot(&staging.join(&image), Some(clip))?;
                question["anh"] = json!(image);
                question["hinh_file"] = json!(save_source_images(
                    &client,
                    &staging,
                    by_id[text(&question["id"])]
                ));
            }
            Ok(())
        })();
        if let Err(error) = storage {
            let _ = fs::remove_dir_all(&staging);
            return Err(error);
        }
    }

    if !bank["cau_hoi"].is_object() {
        bank["cau_hoi"] = json!({});
    }
    if !bank["cac_luot"].is_array() {
        bank["cac_luot"] = json!([]);
    }
    let mut new = 0;
    let mut correct = 0;
    for question in &mut questions {
        let qid = text(&question["id"]).to_owned();
        let is_correct = question["ket_qua"] == "ĐÚNG";
        if is_correct {
            correct += 1;
        }
        let answer = &pending["solutions"][&qid];
        let semantic = answers::semantic(by_id[qid.as_str()], answer);
        let record = &mut bank["cau_hoi"][&qid];
        if record.is_null() {
            new += 1;
            *record = json!({"id":qid,"cau_hoi":question["cau_hoi"],"hinh":question["hinh"],"lua_chon":list(&question["lua_chon"]).iter().map(|o| o["noi_dung"].clone()).collect::<Vec<_>>(),"lan_gap":0,"lan_dung":0,"lan_sai":0,"lich_su":[]});
        }
        if !list(&question["hinh_file"]).is_empty() && list(&record["hinh_file"]).is_empty() {
            record["hinh_file"] = json!(
                list(&question["hinh_file"])
                    .iter()
                    .map(|f| format!("{name}/{}", text(f)))
                    .collect::<Vec<_>>()
            );
        }
        record["lan_gap"] = json!(number(&record["lan_gap"]) + 1);
        let flag = if is_correct { "lan_dung" } else { "lan_sai" };
        record[flag] = json!(number(&record[flag]) + 1);
        if !record["lich_su"].is_array() {
            record["lich_su"] = json!([]);
        }
        let mut history = json!({"luot":number_saved,"ket_qua":question["ket_qua"],"anh":format!("{name}/{}",text(&question["anh"])),"tra_loi":answers::recorded(answer)});
        if let Some(answer) = semantic {
            if answer["kind"] == "matching_pairs" {
                history["tra_loi_semantic"] = answer.clone();
            }
            if is_correct {
                state["known_correct"][&qid] = answer;
            } else {
                let wrong = &mut state["wrong_answers"][&qid];
                if !wrong.is_array() {
                    *wrong = json!([]);
                }
                let list = wrong.as_array_mut().unwrap();
                if !list.contains(&answer) {
                    list.push(answer);
                }
            }
        }
        record["lich_su"].as_array_mut().unwrap().push(history);
        question["solution"] = answer.clone();
    }
    let info = json!({"id_de_luyen_tap":id,"chu_de":app.topic,"luot":number_saved,"diem":score,"so_cau":questions.len(),
        "so_dung":correct,"so_sai":questions.len()-correct,"so_cau_moi":new,"tong_cau_ngan_hang":unique(bank),
        "thoi_diem_luu":now(),"link_chi_tiet":detail.as_str(),"nguon_diem":source,"cau":questions});
    if !final_dir.exists() {
        write_json(&staging.join("Bài làm/ket_qua.json"), &info)?;
        fs::rename(&staging, &final_dir)?;
    }
    bank["cac_luot"]
        .as_array_mut()
        .unwrap()
        .push(json!({"luot":number_saved,"id":id,"diem":score,"nguon_diem":source,"so_cau_moi":new,"thoi_diem":now()}));
    write_json(&app.bank_path(), bank)?;
    Ok(info)
}

pub(super) fn commit(
    app: &App,
    kpi: &Kpi,
    state: &mut Value,
    pending: &Value,
    info: &Value,
) -> Result<()> {
    let score = info["diem"].as_f64().context("Kết quả thiếu điểm.")?;
    let number_saved = number(&info["luot"]);
    let new = number(&info["so_cau_moi"]);
    let total = number(&info["tong_cau_ngan_hang"]);
    let correct = number(&info["so_dung"]);
    let count = number(&info["so_cau"]);
    let name = folder(number_saved, score);
    if state["last_round"]["id"] != info["id_de_luyen_tap"] {
        let qualified = info["nguon_diem"] != "detail_count"
            && score >= kpi.min_score
            && (kpi.min_score < 100.0 || correct == count)
            && new <= kpi.max_new_questions
            && total >= kpi.min_unique_questions;
        let streak = if qualified { kpi.streak(state) + 1 } else { 0 };
        state["perfect_zero_new_streak"] = json!(streak);
        state["total_rounds"] = json!(number(&state["total_rounds"]).max(number_saved));
        state["last_round"] = json!({"id":info["id_de_luyen_tap"],"score":score,"new_questions":new,
            "unique_questions":total,"all_questions_known":total>=kpi.min_unique_questions,"qualified":qualified,
            "detail_url":info["link_chi_tiet"],"saved_dir":app.results.join(&name),"score_source":info["nguon_diem"]});
        write_json(&app.state_path(), state)?;
    }
    if pending["questionCheck"].is_object() {
        let mut job: Value = read_json(&app.check_path())?;
        if job["id"] == pending["questionCheck"]["jobId"] {
            let target = &pending["questionCheck"]["questionId"];
            let q = list(&info["cau"])
                .iter()
                .find(|q| q["id"] == *target)
                .context("Không thấy câu cần chấm trong trang chi tiết.")?;
            job["status"] = json!("graded");
            job["questionId"] = target.clone();
            job["sourceQuestionId"] = pending["questionCheck"]["sourceQuestionId"].clone();
            job["expectedImageUrl"] = pending["questionCheck"]["expectedImageUrl"].clone();
            job["matchedImageUrl"] = pending["questionCheck"]["matchedImageUrl"].clone();
            job["question"] = q["cau_hoi"].clone();
            job["submittedAnswer"] = answers::recorded(&q["solution"]);
            job["verdict"] = q["ket_qua"].clone();
            job["round"] = json!(number_saved);
            job["gradedAttemptId"] = info["id_de_luyen_tap"].clone();
            job["imagePath"] = json!(format!("{name}/{}", text(&q["anh"])));
            write_json(&app.check_path(), &job)?;
        }
    }
    fs::remove_file(app.pending())?;
    let suffix = if info["nguon_diem"] == "detail_count" {
        " theo trang chi tiết"
    } else {
        ""
    };
    app.log(format!("Lượt {number_saved}: {score}%{suffix} ({correct}/{count}), {new} câu mới, ngân hàng {total} câu. KPI {}/{}.", kpi.streak(state), kpi.consecutive_rounds));
    Ok(())
}
