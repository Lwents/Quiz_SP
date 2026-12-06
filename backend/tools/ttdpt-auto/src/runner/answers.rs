use crate::{
    integrations::model,
    storage::{App, list, read_default, text},
};
use anyhow::{Context, Result, bail};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use std::{
    collections::{BTreeSet, HashMap},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use unicode_normalization::{UnicodeNormalization, char::is_combining_mark};

fn spaced(input: &str) -> String {
    input
        .nfc()
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn normalized(input: &str) -> String {
    spaced(input)
        .to_lowercase()
        .nfd()
        .filter(|c| !is_combining_mark(*c))
        .map(|c| {
            if c == 'đ' {
                'd'
            } else if c.is_alphanumeric() {
                c
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn strings(value: &Value) -> Vec<&str> {
    list(value).iter().filter_map(Value::as_str).collect()
}
fn one_label(needle: &str, options: &[&str]) -> Option<String> {
    if let Some(label) = options.iter().find(|s| spaced(s) == spaced(needle)) {
        return Some((*label).into());
    }
    let target = normalized(needle);
    if target.is_empty() {
        return None;
    }
    let exact: Vec<_> = options.iter().filter(|s| normalized(s) == target).collect();
    if exact.len() == 1 {
        return Some((**exact[0]).into());
    }
    let nearby: Vec<_> = options
        .iter()
        .filter(|s| {
            let label = normalized(s);
            !label.is_empty() && (label.contains(&target) || target.contains(&label))
        })
        .collect();
    (nearby.len() == 1).then(|| (**nearby[0]).into())
}

fn choice_options(q: &Value) -> Vec<&str> {
    list(&q["options"])
        .iter()
        .map(|o| text(&o["text"]))
        .collect()
}
fn choice(q: &Value, selected: &[&str]) -> Option<Value> {
    let options = choice_options(q);
    let selected: Vec<_> = selected
        .iter()
        .map(|s| one_label(s, &options))
        .collect::<Option<_>>()?;
    if selected.is_empty()
        || (selected.len() > 1 && list(&q["options"]).iter().any(|o| o["type"] == "radio"))
    {
        return None;
    }
    Some(json!({"kind":"choice","selected":selected}))
}
fn sorted_items(q: &Value, order: &[&str]) -> Option<Value> {
    let items = strings(&q["items"]);
    if items.len() != order.len() || items.is_empty() {
        return None;
    }
    let order: Vec<_> = order
        .iter()
        .map(|s| one_label(s, &items))
        .collect::<Option<_>>()?;
    if order.iter().collect::<BTreeSet<_>>().len() != items.len() {
        return None;
    }
    Some(json!({"kind":"ordering","order":order}))
}

fn label_and_text(s: &str) -> (&str, &str) {
    if let Some((label, body)) = s.split_once(['.', ')'])
        && (label.chars().all(|c| c.is_ascii_digit())
            || label.len() == 1 && label.chars().all(|c| c.is_ascii_alphabetic()))
    {
        return (label, body.trim());
    }
    ("", s.trim())
}
fn left_row<'a>(q: &'a Value, pick: &Value, idx: usize) -> Option<&'a Value> {
    let row = text(&pick["row"]).trim_end_matches(['.', ')']);
    let rows = list(&q["matchRows"]);
    rows.iter()
        .find(|item| {
            label_and_text(text(&item["left"]))
                .0
                .eq_ignore_ascii_case(row)
        })
        .or_else(|| rows.get(idx))
}
pub fn semantic(q: &Value, answer: &Value) -> Option<Value> {
    if answer["kind"] != "matching" {
        return (!answer.is_null()).then(|| answer.clone());
    }
    let picks = list(&q["selects"]);
    let selected = strings(&answer["selects"]);
    if selected.len() != picks.len() || picks.is_empty() {
        return None;
    }
    let pairs: Vec<Value> = picks
        .iter()
        .enumerate()
        .map(|(idx, pick)| {
            let left = label_and_text(text(&left_row(q, pick, idx)?["left"])).1;
            let right = list(&q["matchRows"]).iter().find_map(|row| {
                let (label, right) = label_and_text(text(&row["right"]));
                (label == selected[idx]).then_some(right)
            })?;
            Some(json!({"left":left,"right":right}))
        })
        .collect::<Option<_>>()?;
    Some(json!({"kind":"matching_pairs","pairs":pairs}))
}
fn matching(q: &Value, pairs: &[Value]) -> Option<Value> {
    let selected: Vec<&str> = list(&q["selects"])
        .iter()
        .enumerate()
        .map(|(idx, pick)| {
            let left = label_and_text(text(&left_row(q, pick, idx)?["left"])).1;
            let pair = pairs.iter().find(|pair| {
                normalized(label_and_text(text(&pair["left"])).1) == normalized(left)
            })?;
            let right = normalized(label_and_text(text(&pair["right"])).1);
            list(&q["matchRows"]).iter().find_map(|row| {
                let (label, label_text) = label_and_text(text(&row["right"]));
                (!label.is_empty() && normalized(label_text) == right).then_some(label)
            })
        })
        .collect::<Option<_>>()?;
    (!selected.is_empty()).then(|| json!({"kind":"matching","selects":selected}))
}

pub fn recorded(answer: &Value) -> Value {
    match text(&answer["kind"]) {
        "choice" => answer["selected"].clone(),
        "fill_blank" => json!([answer["value"]]),
        "matching" => answer["selects"].clone(),
        "ordering" => answer["order"].clone(),
        _ => json!([]),
    }
}
fn key(answer: &Value) -> String {
    let kind = text(&answer["kind"]);
    let value = match kind {
        "fill_blank" => spaced(text(&answer["value"])),
        "choice" => strings(&answer["selected"])
            .into_iter()
            .map(normalized)
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect::<Vec<_>>()
            .join("|"),
        "ordering" => strings(&answer["order"])
            .into_iter()
            .map(normalized)
            .collect::<Vec<_>>()
            .join("|"),
        "matching_pairs" => list(&answer["pairs"])
            .iter()
            .map(|pair| {
                format!(
                    "{}=>{}",
                    normalized(text(&pair["left"])),
                    normalized(text(&pair["right"]))
                )
            })
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect::<Vec<_>>()
            .join("|"),
        _ => answer.to_string(),
    };
    format!("{kind}:{value}")
}

fn history_answer(q: &Value, record: &Value) -> Option<Value> {
    let values = strings(&record["tra_loi"]);
    match text(&q["kind"]) {
        "fill_blank" if !values.is_empty() => {
            Some(json!({"kind":"fill_blank","value":values.join(" ")}))
        }
        "choice" if !values.is_empty() => Some(json!({"kind":"choice","selected":values})),
        "ordering" if !values.is_empty() => Some(json!({"kind":"ordering","order":values})),
        "matching" if record["tra_loi_semantic"]["kind"] == "matching_pairs" => {
            Some(record["tra_loi_semantic"].clone())
        }
        _ => None,
    }
}
fn reject_history(q: &Value, bank: &Value, state: &Value) -> Vec<Value> {
    let id = text(&q["id"]);
    let mut answers = list(&state["wrong_answers"][id]).to_vec();
    answers.extend(
        list(&bank["cau_hoi"][id]["lich_su"])
            .iter()
            .filter(|h| h["ket_qua"] == "SAI")
            .filter_map(|h| history_answer(q, h)),
    );
    let mut seen = BTreeSet::new();
    answers.retain(|answer| seen.insert(key(answer)));
    answers
}
fn already_rejected(q: &Value, candidate: &Value, history: &[Value]) -> bool {
    let candidate = semantic(q, candidate).unwrap_or_else(|| candidate.clone());
    let candidate = key(&candidate);
    history.iter().any(|wrong| key(wrong) == candidate)
}
fn adapt(q: &Value, answer: &Value) -> Option<Value> {
    match (text(&q["kind"]), text(&answer["kind"])) {
        ("choice", "choice") => choice(q, &strings(&answer["selected"])),
        ("fill_blank", "fill_blank") if !text(&answer["value"]).trim().is_empty() => {
            Some(answer.clone())
        }
        ("matching", "matching_pairs") => matching(q, list(&answer["pairs"])),
        ("ordering", "ordering") => sorted_items(q, &strings(&answer["order"])),
        _ => None,
    }
}

#[derive(Deserialize)]
struct ImportedAnswer {
    id: Option<String>,
    prompt: String,
    kind: String,
    #[serde(default)]
    images: Vec<String>,
    correct: Vec<Value>,
    wrong: Vec<Value>,
}

pub struct References {
    legacy: HashMap<String, Value>,
    imported: Vec<ImportedAnswer>,
}

impl References {
    fn imported_for(&self, question: &Value) -> Option<&ImportedAnswer> {
        let id = text(&question["id"]);
        let prompt = spaced(text(&question["prompt"])).to_lowercase();
        let kind = text(&question["kind"]);
        let images: BTreeSet<&str> = list(&question["images"])
            .iter()
            .filter_map(|image| image["url"].as_str())
            .collect();
        let matching = self.imported.iter().filter(|entry| {
            entry.prompt == prompt
                && entry.kind == kind
                && entry
                    .images
                    .iter()
                    .map(String::as_str)
                    .collect::<BTreeSet<_>>()
                    == images
        });
        if let Some(entry) = matching
            .clone()
            .find(|entry| entry.id.as_deref() == Some(id))
        {
            return Some(entry);
        }
        let mut unbound = matching.filter(|entry| entry.id.is_none());
        let candidate = unbound.next()?;
        unbound.next().is_none().then_some(candidate)
    }
}

fn adapt_imported(q: &Value, answer: &Value) -> Option<Value> {
    let kind = text(&answer["kind"]);
    let field = match kind {
        "choice" => "selected",
        "ordering" => "order",
        _ => return adapt(q, answer),
    };
    let available = if kind == "choice" {
        choice_options(q)
    } else {
        strings(&q["items"])
    };
    let labels: Vec<_> = strings(&answer[field])
        .iter()
        .map(|wanted| {
            let wanted = spaced(wanted).to_lowercase();
            let mut matches = available
                .iter()
                .copied()
                .filter(|label| spaced(label).to_lowercase() == wanted);
            let found = matches.next()?;
            matches.next().is_none().then_some(found)
        })
        .collect::<Option<_>>()?;
    if labels.iter().collect::<BTreeSet<_>>().len() != labels.len() {
        return None;
    }
    if kind == "choice" {
        choice(q, &labels)
    } else {
        sorted_items(q, &labels)
    }
}

pub fn reference_data(app: &App) -> Result<References> {
    let source: Value = read_default(&app.reference, || json!([]))?;
    let mut records: Vec<Value> = match source {
        Value::Array(rows) => rows,
        Value::Object(rows) => rows.into_values().collect(),
        _ => Vec::new(),
    };
    if app.course == "8" && app.topic_id == "31" {
        records.extend(serde_json::from_str::<Vec<Value>>(include_str!(
            "../../assets/references/tong_quan.json"
        ))?);
    }
    let legacy = records
        .into_iter()
        .filter_map(|record| {
            let id = &record["config"]["source_qid"];
            if id.is_null() {
                None
            } else {
                let id = id
                    .as_str()
                    .map(str::to_owned)
                    .unwrap_or_else(|| id.to_string());
                Some((id, record))
            }
        })
        .collect();
    let mut imported = Vec::<ImportedAnswer>::new();
    if app.course == "8" {
        let data: Value =
            serde_json::from_str(include_str!("../../assets/references/comp228.json"))?;
        if let Some(topic) = data["topics"].get(&app.topic_id) {
            imported = serde_json::from_value(topic.clone())?;
            for entry in &mut imported {
                entry.prompt = spaced(&entry.prompt).to_lowercase();
            }
        }
    }
    Ok(References { legacy, imported })
}

fn from_reference(q: &Value, reference: &Value, history: &[Value]) -> Option<Value> {
    let config = &reference["config"];
    let answer = match text(&q["kind"]) {
        "fill_blank" => strings(&config["accepted_answers"])
            .into_iter()
            .chain(reference["val"].as_str())
            .filter(|v| !v.trim().is_empty())
            .map(|value| json!({"kind":"fill_blank","value":value}))
            .find(|a| !already_rejected(q, a, history)),
        "choice" => {
            let correct = if config["correct"].is_array() {
                list(&config["correct"]).to_vec()
            } else {
                vec![config["correct"].clone()]
            };
            let mut labels: Vec<_> = correct
                .iter()
                .filter_map(|id| {
                    list(&config["options"])
                        .iter()
                        .find(|option| option["id"] == *id)?
                        .get("text")?
                        .as_str()
                })
                .collect();
            if labels.is_empty() {
                labels = strings(&reference["texts"]);
            }
            choice(q, &labels)
        }
        "ordering" => sorted_items(q, &strings(&config["correct_order"])),
        "matching" => matching(q, list(&config["pairs"])),
        _ => None,
    }?;
    (!already_rejected(q, &answer, history)).then_some(answer)
}

pub fn manual(q: &Value, input: &str) -> Result<Value> {
    let lines: Vec<&str> = input
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect();
    let all_exact = |options: &[&str]| {
        !lines.is_empty()
            && lines.iter().all(|line| {
                let entered = spaced(line);
                options
                    .iter()
                    .filter(|option| spaced(option) == entered)
                    .count()
                    == 1
            })
    };
    let answer = match text(&q["kind"]) {
        "fill_blank" => Some(json!({"kind":"fill_blank", "value":input.trim()})),
        "choice" if all_exact(&choice_options(q)) => choice(q, &lines),
        "ordering" if all_exact(&strings(&q["items"])) => sorted_items(q, &lines),
        "matching" => {
            let pairs: Vec<_> = lines
                .iter()
                .filter_map(|line| {
                    let (left, right) = line.split_once("=>")?;
                    Some(json!({"left":left.trim(),"right":right.trim()}))
                })
                .collect();
            let rows = list(&q["matchRows"]);
            let exact = pairs.len() == lines.len()
                && pairs.len() == list(&q["selects"]).len()
                && pairs.iter().all(|pair| {
                    ["left", "right"].iter().all(|column| {
                        let entered = spaced(text(&pair[*column]));
                        rows.iter()
                            .filter(|row| spaced(label_and_text(text(&row[*column])).1) == entered)
                            .count()
                            == 1
                    })
                });
            if exact { matching(q, &pairs) } else { None }
        }
        _ => None,
    };
    answer.context("Đáp án nhập không khớp với lựa chọn hoặc định dạng câu.")
}

fn from_model(q: &Value, answer: &Value) -> Option<Value> {
    match text(&q["kind"]) {
        "fill_blank" => {
            let numeric;
            let value = if answer["value"].is_number() {
                numeric = answer["value"].to_string();
                numeric.as_str()
            } else {
                answer["value"].as_str()?.trim()
            };
            (!value.is_empty()).then(|| json!({"kind":"fill_blank","value":value}))
        }
        "choice" => choice(q, &strings(&answer["selected"])),
        "ordering" => sorted_items(q, &strings(&answer["order"])),
        "matching" => {
            let numbers = strings(&answer["selects"]);
            let picks = list(&q["selects"]);
            if numbers.len() != picks.len() || numbers.is_empty() {
                return None;
            }
            for (pick, value) in picks.iter().zip(&numbers) {
                if !list(&pick["options"])
                    .iter()
                    .any(|opt| opt["label"] == *value || opt["value"] == *value)
                {
                    return None;
                }
            }
            Some(json!({"kind":"matching","selects":numbers}))
        }
        _ => None,
    }
}
fn alternatives(q: &Value, history: &[Value]) -> Option<Value> {
    match text(&q["kind"]) {
        "choice" => {
            let options = choice_options(q);
            if list(&q["options"]).iter().all(|o| o["type"] == "checkbox") {
                for past in history.iter().rev() {
                    let selected = strings(&past["selected"]);
                    for label in &options {
                        let mut modified = selected.clone();
                        if modified.contains(label) {
                            modified.retain(|item| item != label);
                        } else {
                            modified.push(label);
                        }
                        if let Some(answer) = choice(q, &modified)
                            && !already_rejected(q, &answer, history)
                        {
                            return Some(answer);
                        }
                    }
                }
            }
            options
                .into_iter()
                .filter_map(|s| choice(q, &[s]))
                .find(|a| !already_rejected(q, a, history))
        }
        "fill_blank" => history
            .iter()
            .rev()
            .flat_map(|a| {
                let value = text(&a["value"]);
                [
                    value.to_lowercase(),
                    normalized(value),
                    value.chars().take(1).collect::<String>().to_uppercase()
                        + value.chars().skip(1).collect::<String>().as_str(),
                ]
            })
            .filter(|s| !s.is_empty())
            .map(|v| json!({"kind":"fill_blank","value":v}))
            .find(|a| !already_rejected(q, a, history)),
        _ => None,
    }
}
pub fn solve(
    app: &App,
    questions: &[Value],
    bank: &Value,
    state: &mut Value,
    references: &References,
    supplied: Option<(&str, Value)>,
    stop: &AtomicBool,
) -> Result<Map<String, Value>> {
    let mut results = Map::new();
    let mut unknown = Vec::new();
    for q in questions {
        let id = text(&q["id"]);
        if let Some((target, answer)) = &supplied
            && id == *target
        {
            results.insert(id.into(), answer.clone());
            continue;
        }
        let imported = references.imported_for(q);
        let mut history = reject_history(q, bank, state);
        if let Some(entry) = imported {
            let mut seen: BTreeSet<_> = history.iter().map(key).collect();
            history.splice(
                0..0,
                entry
                    .wrong
                    .iter()
                    .filter_map(|wrong| adapt_imported(q, wrong))
                    .filter_map(|wrong| semantic(q, &wrong))
                    .filter(|wrong| seen.insert(key(wrong))),
            );
        }
        let saved = list(&bank["cau_hoi"][id]["lich_su"]);
        let verified = std::iter::once(&state["known_correct"][id])
            .filter_map(|answer| adapt(q, answer))
            .chain(
                saved
                    .iter()
                    .rev()
                    .filter(|h| h["ket_qua"] == "ĐÚNG")
                    .filter_map(|h| history_answer(q, h))
                    .filter_map(|answer| adapt(q, &answer)),
            )
            .find(|answer| !already_rejected(q, answer, &history));
        let imported_correct = || {
            imported
                .into_iter()
                .flat_map(|entry| &entry.correct)
                .filter_map(|answer| adapt_imported(q, answer))
                .find(|answer| !already_rejected(q, answer, &history))
        };
        if let Some(answer) = verified.or_else(imported_correct).or_else(|| {
            references
                .legacy
                .get(id)
                .and_then(|reference| from_reference(q, reference, &history))
        }) {
            results.insert(id.into(), answer);
        } else if let Some(answer) = adapt(q, &state["ungraded_drafts"][id]["answer"])
            && state["ungraded_drafts"][id]["fingerprint"] == fingerprint(q)
            && !already_rejected(q, &answer, &history)
        {
            results.insert(id.into(), answer);
        } else {
            unknown.push((q, history));
        }
    }
    if !results.is_empty() {
        app.log(format!("Đã lấy đáp án sẵn có cho {} câu.", results.len()));
    }
    if !unknown.is_empty() {
        app.log(format!(
            "AI đang suy luận {} câu chưa có đáp án phù hợp.",
            unknown.len()
        ));
    }
    let client = reqwest::blocking::Client::builder().build()?;
    for (q, history) in unknown {
        if stop.load(Ordering::Relaxed) {
            break;
        }
        let id = text(&q["id"]);
        let content = match model::question_content(&client, q, &history) {
            Ok(content) => content,
            Err(error) => {
                app.log(format!("Câu {id}: {error}"));
                continue;
            }
        };
        let mut answer = None;
        let mut mode = model::RequestMode::Structured;
        for attempt in 0_u64..3 {
            if stop.load(Ordering::Relaxed) {
                return Ok(results);
            }
            let started = Instant::now();
            app.log(format!("Câu {id}: gửi model, lần {}/3.", attempt + 1));
            let response = model::query(app, &client, &content, mode).and_then(|model_answer| {
                from_model(q, &model_answer).context("Model trả đáp án không khớp dạng câu.")
            });
            let truncated = response
                .as_ref()
                .is_err_and(|error| error.is::<model::TruncatedAnswer>());
            match response {
                Ok(candidate) if !already_rejected(q, &candidate, &history) => {
                    app.log(format!(
                        "Câu {id}: nhận đáp án từ model sau {:.1} giây.",
                        started.elapsed().as_secs_f64()
                    ));
                    if let Some(draft) = semantic(q, &candidate) {
                        state["ungraded_drafts"][id] =
                            json!({"fingerprint":fingerprint(q),"answer":draft});
                    }
                    answer = Some(candidate);
                    break;
                }
                Ok(_) => app.log(format!("Câu {id}: model lặp lại đáp án đã sai.")),
                Err(error) => {
                    if let Some(limited) = error.downcast_ref::<model::RateLimited>() {
                        if attempt == 2 {
                            return Err(error);
                        }
                        app.log(format!("Câu {id}: {limited} Đang giữ đề hiện tại."));
                        if !wait_or_stop(limited.0, stop) {
                            return Ok(results);
                        }
                        continue;
                    }
                    app.log(format!("Câu {id}: {error}"));
                    if error.is::<model::EndpointError>() {
                        return Err(error);
                    }
                }
            }
            mode = mode.next(truncated);
            if attempt < 2 && !wait_or_stop(Duration::from_secs(1 + attempt), stop) {
                return Ok(results);
            }
        }
        if let Some(answer) = answer.or_else(|| alternatives(q, &history)) {
            results.insert(id.into(), answer);
        }
    }
    Ok(results)
}

pub(super) fn wait_or_stop(delay: Duration, stop: &AtomicBool) -> bool {
    let start = std::time::Instant::now();
    while let Some(remaining) = delay.checked_sub(start.elapsed()) {
        if stop.load(Ordering::Relaxed) {
            return false;
        }
        std::thread::sleep(remaining.min(Duration::from_millis(200)));
    }
    !stop.load(Ordering::Relaxed)
}

fn fingerprint(q: &Value) -> Value {
    let images: BTreeSet<_> = list(&q["images"])
        .iter()
        .filter_map(|image| image["url"].as_str())
        .collect();
    json!([normalized(text(&q["prompt"])), images])
}

pub fn with_verified_history(questions: &[Value], bank: &Value, previous: &Value) -> Value {
    let mut combined = bank.clone();
    for q in questions {
        let id = text(&q["id"]);
        let record = &previous["cau_hoi"][id];
        let old_images: BTreeSet<_> = strings(&record["hinh"]).into_iter().collect();
        let expected = json!([normalized(text(&record["cau_hoi"])), old_images]);
        if record.is_null() || expected != fingerprint(q) {
            continue;
        }
        let history = &mut combined["cau_hoi"][id]["lich_su"];
        if !history.is_array() {
            *history = json!([]);
        }
        let known = list(&record["lich_su"])
            .iter()
            .filter(|answer| answer["ket_qua"] == "ĐÚNG");
        history.as_array_mut().unwrap().splice(0..0, known.cloned());
    }
    combined
}

fn prompt_key(input: &str) -> String {
    spaced(input).to_lowercase()
}

fn image_name(input: &str) -> &str {
    let without_query = input.split(['?', '#']).next().unwrap_or(input);
    without_query.rsplit('/').next().unwrap_or(without_query)
}

pub fn same_prompt(left: &str, right: &str) -> bool {
    prompt_key(left) == prompt_key(right)
}

pub fn matching_image_url(question: &Value, expected_image_url: &str) -> Option<String> {
    let expected = image_name(expected_image_url);
    if expected.is_empty() {
        return None;
    }
    list(&question["images"])
        .iter()
        .filter_map(|image| image["url"].as_str())
        .find(|url| image_name(url) == expected)
        .map(str::to_owned)
}

/// Find a question within the current practice sheet by its text.
///
/// Attempt question IDs are never used to find a new verification target.
/// Repeated prompts are disambiguated by the reference image so a same-text
/// question with a different diagram is not submitted accidentally.
pub fn target<'a>(
    questions: &'a [Value],
    query: &str,
    expected_image_url: &str,
) -> Result<Option<&'a Value>> {
    // Compatibility for a verification already running when the worker is updated.
    if query.bytes().all(|byte| byte.is_ascii_digit()) {
        if let Some(question) = questions.iter().find(|question| question["id"] == query) {
            return Ok(Some(question));
        }
        return Ok(None);
    }

    let needle = prompt_key(query);
    if needle.is_empty() {
        return Ok(None);
    }
    let candidates: Vec<_> = questions
        .iter()
        .filter(|question| prompt_key(text(&question["prompt"])) == needle)
        .collect();
    if candidates.is_empty() {
        return Ok(None);
    }

    if !expected_image_url.is_empty() {
        return Ok(candidates
            .into_iter()
            .find(|question| matching_image_url(question, expected_image_url).is_some()));
    }
    if candidates.len() == 1 {
        return Ok(candidates.first().copied());
    }
    bail!("Nhiều câu trùng nội dung trong đề; không thể xác định câu cần kiểm chứng an toàn.")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn manual_answer_does_not_expand_a_partial_option() {
        let question = json!({"kind":"choice","options":[
            {"text":"Cách mà thông tin có thể được chia sẻ","type":"radio"},
            {"text":"Chỉ phần âm thanh","type":"radio"}
        ]});
        assert!(manual(&question, "thông tin").is_err());
        assert_eq!(
            recorded(&manual(&question, "Chỉ phần âm thanh").unwrap()),
            json!(["Chỉ phần âm thanh"])
        );
    }

    #[test]
    fn certified_choice_does_not_select_a_substring_option() {
        let question = json!({"kind":"choice","options":[
            {"text":"Thông tin","type":"checkbox"},
            {"text":"Cách mà thông tin có thể được chia sẻ","type":"checkbox"},
        ]});
        let answer = choice(&question, &["Cách mà thông tin có thể được chia sẻ"]).unwrap();
        assert_eq!(
            answer["selected"],
            json!(["Cách mà thông tin có thể được chia sẻ"])
        );
    }

    #[test]
    fn matching_answers_follow_labels_after_shuffle() {
        let original = json!({"matchRows":[{"left":"a. Trái A","right":"1. Phải A"},{"left":"b. Trái B","right":"2. Phải B"}],
            "selects":[{"row":"a"},{"row":"b"}]});
        let shuffled = json!({"matchRows":[{"left":"a. Trái A","right":"1. Phải B"},{"left":"b. Trái B","right":"2. Phải A"}],
            "selects":[{"row":"a"},{"row":"b"}]});
        let answer = json!({"kind":"matching","selects":["1","2"]});
        let stable = semantic(&original, &answer).unwrap();
        assert_eq!(
            matching(&shuffled, list(&stable["pairs"])).unwrap()["selects"],
            json!(["2", "1"])
        );
    }

    #[test]
    fn fill_blank_history_preserves_accents() {
        let accented = json!({"kind":"fill_blank","value":"đám mây"});
        let plain = json!({"kind":"fill_blank","value":"dam may"});
        assert_ne!(key(&accented), key(&plain));
    }

    #[test]
    fn target_finds_text_across_attempt_ids_and_uses_image_to_disambiguate() {
        let questions = [
            json!({"id":"attempt_41","prompt":"  Câu hỏi   giống nhau? ",
                "images":[{"url":"https://www.learning2ne1.com/images/wrong.png"}]}),
            json!({"id":"attempt_42","prompt":"Câu hỏi giống nhau?",
                "images":[{"url":"https://cdn.learning2ne1.com/images/target.png?size=large"}]}),
        ];
        assert_eq!(
            target(
                &questions,
                "Câu hỏi giống nhau?",
                "https://www.learning2ne1.com/images/target.png"
            )
            .unwrap()
            .unwrap()["id"],
            "attempt_42"
        );
        assert!(
            target(
                &questions,
                "Câu hỏi giống nhau?",
                "https://www.learning2ne1.com/images/missing.png"
            )
            .unwrap()
            .is_none()
        );
    }

    #[test]
    fn target_matches_unique_prompt_when_the_attempt_id_changes() {
        let questions =
            [json!({"id":"attempt_77","prompt":"  Kích thước   gói tin là bao nhiêu? "})];
        assert_eq!(
            target(&questions, "Kích thước gói tin là bao nhiêu?", "")
                .unwrap()
                .unwrap()["id"],
            "attempt_77"
        );
        assert!(
            target(&questions, "Kích thước gói tin", "")
                .unwrap()
                .is_none()
        );
    }
}
