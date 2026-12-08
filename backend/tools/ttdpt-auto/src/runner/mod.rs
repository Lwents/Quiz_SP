mod answers;
mod archive;
pub mod pass;

use crate::{
    integrations::chrome::{Browser, DialogOpened},
    storage::{App, now, read_json, text, unique, write_json},
};
use anyhow::{Result, bail};
use archive::{archive, commit, pending_id};
use serde_json::{Value, json};
use std::{
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};
use url::Url;

const SNAPSHOT: &str = include_str!("../../assets/site/snapshot.js");
const APPLY: &str = include_str!("../../assets/site/apply.js");
const SUBMIT_READY: &str =
    "typeof finishPractice === 'function' && document.querySelectorAll('.form-ques').length > 0";

fn page_state(browser: &mut Browser) -> String {
    browser
        .eval(
            r#"({path:location.pathname, forms:document.querySelectorAll('.form-ques').length,
                 submit:!!document.querySelector('#nopBaiQuiz'), ready:document.readyState})"#,
        )
        .map(|result| result.to_string())
        .unwrap_or_else(|_| "không đọc được trạng thái Chrome".into())
}

#[derive(Default)]
pub struct Options {
    pub limit: u64,
    pub headed: bool,
    pub reset: bool,
    pub check: bool,
}

fn topic_url(app: &App) -> Result<Url> {
    Ok(app.site.join(&format!("/view/chude_{}.html", app.course))?)
}

fn login(app: &App, browser: &mut Browser) -> Result<()> {
    let url = topic_url(app)?;
    browser.navigate(&url)?;
    if browser.eval("!!document.querySelector('input[name=username]') && !!document.querySelector('input[name=password]')")? != true {
        return Ok(());
    }
    let username = text(&app.config["username"]);
    let password = text(&app.config["password"]);
    if username.is_empty() || password.is_empty() {
        bail!("Trang yêu cầu tài khoản trong cấu hình.");
    }
    if browser.eval("location.origin")?.as_str()
        != Some(app.site.origin().ascii_serialization().as_str())
    {
        bail!("Trang đăng nhập nằm ngoài địa chỉ đã cấu hình.");
    }
    let accepted = browser
        .eval(&format!(
            r#"(([user, pass]) => {{
      const form = document.querySelector('input[name=password]').form;
      if (!form || new URL(form.action, location.href).origin !== location.origin) return false;
      const set = (name, value) => {{
        const element = document.querySelector('input[name=' + name + ']');
        element.value = value;
        element.dispatchEvent(new Event('input', {{bubbles:true}}));
      }};
      set('username', user); set('password', pass);
      const submit = form.querySelector('button:not([type=button]),input[type=submit]');
      setTimeout(() => submit ? submit.click() : form.requestSubmit(), 0);
      return true;
    }})({})"#,
            json!([username, password])
        ))
        .map_err(|_| anyhow::anyhow!("Không gửi được biểu mẫu đăng nhập."))?;
    if accepted != true {
        bail!("Biểu mẫu đăng nhập nằm ngoài địa chỉ đã cấu hình.");
    }
    let status = browser.wait_for(
        r#"(() => {
          if (document.readyState === 'loading') return false;
          const alerts = [...document.querySelectorAll('.alert,.alert-danger,.error,.text-danger,[role="alert"]')];
          const loginText = /tài khoản|mật khẩu|đăng nhập|username|password|credentials|login/iu;
          const failure = /sai|không đúng|không hợp lệ|thất bại|không tồn tại|invalid|incorrect|failed/iu;
          if (alerts.some(node => loginText.test(node.textContent) && failure.test(node.textContent))) return 'rejected';
          if (!document.querySelector('input[name=password]')) return 'signed_in';
          return false;
        })()"#,
        Duration::from_secs(35),
    ).map_err(|error| {
        if error.is::<DialogOpened>() {
            return error.context("Trang học hiện hộp thoại khi đăng nhập. Hãy kiểm tra lại tài khoản và mật khẩu Learning2ne1.");
        }
        error.context("Trang học chưa xác nhận đăng nhập sau 35 giây. Vui lòng thử lại.")
    })?;
    if status == "rejected" {
        bail!("Trang học từ chối đăng nhập. Hãy kiểm tra lại tài khoản và mật khẩu Learning2ne1.");
    }
    Ok(())
}

fn practice(app: &App, browser: &mut Browser) -> Result<Vec<Value>> {
    let topic = topic_url(app)?;
    browser.navigate(&topic)?;
    let topic_id = json!(app.topic_id);
    let link = browser.wait_for(
        &format!(
            r#"(() => [...document.querySelectorAll('a[href]')].find(a =>
      new URL(a.href).searchParams.get('id_learning_bit_khoa_hoc') === {topic_id}
    )?.href || false)()"#
        ),
        Duration::from_secs(35),
    )?;
    let url = topic.join(text(&link))?;
    open_practice(app, browser, &url)
}

fn open_practice(app: &App, browser: &mut Browser, url: &Url) -> Result<Vec<Value>> {
    if url.origin() != app.site.origin() {
        bail!("Đường dẫn luyện tập không thuộc trang đã cấu hình.");
    }
    browser.navigate(url)?;
    browser.wait_for(
        "document.querySelectorAll('.form-ques').length > 0",
        Duration::from_secs(55),
    )?;
    let questions: Vec<Value> = serde_json::from_value(browser.eval(SNAPSHOT)?)?;
    if questions.is_empty() {
        bail!("Đề chưa có câu hỏi.");
    }
    Ok(questions)
}

fn result(browser: &mut Browser, check_only: bool) -> Result<(String, Option<f64>)> {
    let script = format!(
        r#"((checkOnly) => {{
      if (window.__ttdptSubmitError) return {{error: window.__ttdptSubmitError}};
      if (!/\/(?:show_score_lt|score_luyen_tap)\.html$/.test(location.pathname)) return false;
      const link = document.querySelector('a[href*="question_feedback.php?id_de_luyen_tap="]');
      const score = document.body?.innerText.match(/Điểm của bạn:\s*([\d.,]+)\s*%/i);
      if (!link || (!checkOnly && !score)) return false;
      return {{id: new URL(link.href).searchParams.get('id_de_luyen_tap'), score: score ? Number(score[1].replace(',','.')) : null}};
    }})({check_only})"#
    );
    let value = browser
        .wait_for(&script, Duration::from_secs(110))
        .map_err(|error| {
            anyhow::anyhow!("{error}. Trạng thái sau khi gửi: {}", page_state(browser))
        })?;
    if let Some(error) = value["error"].as_str() {
        bail!("Trang báo lỗi khi nộp: {error}");
    }
    let id = text(&value["id"]);
    if id.is_empty()
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    {
        bail!("Trang điểm chưa có mã lượt hợp lệ.");
    }
    let score = value["score"].as_f64();
    if score.is_none() && !check_only {
        bail!("Trang điểm chưa có điểm.");
    }
    if score.is_some_and(|score| !(0.0..=100.0).contains(&score)) {
        bail!("Điểm nằm ngoài khoảng 0–100%.");
    }
    Ok((id.into(), score))
}

struct PreparedRound<'a> {
    questions: &'a [Value],
    answers: serde_json::Map<String, Value>,
    question_check: Option<Value>,
    score_optional: bool,
}

fn submit_round(
    app: &App,
    browser: &mut Browser,
    round: PreparedRound<'_>,
    bank: &mut Value,
    state: &mut Value,
    stop: &AtomicBool,
) -> Result<Option<(Value, Value)>> {
    let PreparedRound {
        questions,
        answers,
        question_check,
        score_optional,
    } = round;
    let rows: Vec<Value> = questions
        .iter()
        .filter_map(|q| {
            let id = text(&q["id"]);
            let mut row = answers.get(id)?.clone();
            row["id"] = json!(id);
            Some(row)
        })
        .collect();
    let de_html = browser.eval("document.documentElement.outerHTML")?;
    browser.eval(&format!("{APPLY}({})", json!(rows)))?;
    if question_check.as_ref().is_some_and(|check| check["verify"] == true)
        && browser.eval(&format!(
            r#"((rows) => {{
              const clean = value => value.normalize('NFC').replace(/\s+/g, ' ').trim();
              return rows.every(row => {{
                const form = [...document.querySelectorAll('.form-ques')].find(q =>
                  q.querySelector('input[type=hidden][name^=id]')?.value === row.id);
                if (!form) return false;
                if (row.kind === 'fill_blank') {{
                  const inputs = [...form.querySelectorAll('input[type=text],textarea')];
                  return inputs.length === 1 && inputs[0].value === row.value;
                }}
                if (row.kind === 'choice') {{
                  const actual = [...form.querySelectorAll('input[type=radio]:checked,input[type=checkbox]:checked')].map(input => {{
                    const label = input.closest('label') || input.parentElement;
                    return clean(label.innerText || label.textContent);
                  }}).sort();
                  return JSON.stringify(actual) === JSON.stringify(row.selected.map(clean).sort());
                }}
                return false;
              }});
            }})({})"#,
            json!(rows),
        ))? != true
    {
        bail!("Không xác nhận được đáp án đã điền chính xác vào biểu mẫu.");
    }
    let checked = browser.eval(&format!(
        r#"((ids, answerIds) => {{
      const forms = [...document.querySelectorAll('.form-ques')];
      if (forms.length !== ids.length || typeof finishPractice !== 'function') return false;
      return forms.every((q, position) => {{
        const own = s => [...q.querySelectorAll(s)].filter(el => el.closest('.form-ques') === q);
        const id = own('input[type=hidden][name^=id]')[0]?.value;
        if (id !== ids[position]) return false;
        if (!answerIds.includes(id)) return true;
        const blanks = own('input[type=text],textarea');
        const selects = own('select');
        if (blanks.length) return blanks.every(b => !!b.value.trim());
        if (selects.length) return selects.every(s => !!s.value && s.value !== '0');
        return own('input:checked').length > 0 || own('ul.sortable li').length > 0;
      }});
    }})({},{})"#,
        json!(questions.iter().map(|q| &q["id"]).collect::<Vec<_>>()),
        json!(rows.iter().map(|q| &q["id"]).collect::<Vec<_>>()),
    ))?;
    if checked != true {
        app.log(format!(
            "Bỏ qua đề vì trang đã đổi hoặc chưa điền đủ ô: {}",
            page_state(browser)
        ));
        return Ok(None);
    }
    if stop.load(Ordering::Relaxed) {
        return Ok(None);
    }
    let practice_id =
        browser.eval("document.querySelector('input[name=id_de_luyen_tap]')?.value || null")?;
    let mut pending = json!({"created_at":now(),"questionSnapshots":questions,"solutions":answers,"deHtml":de_html,"questionCheck":question_check,"practiceId":practice_id});
    write_json(&app.pending(), &pending)?;
    if let Some(id) = pending["questionCheck"]["questionId"].as_str() {
        app.log(format!(
            "Đã nhận diện câu theo nội dung (mã trong lượt này: {id}). Đang nộp đề."
        ));
    } else {
        app.log(format!("Đã điền {} câu. Đang nộp đề.", rows.len()));
    }
    browser.eval(
        r#"(() => {
          window.confirm = () => true;
          setTimeout(() => {
            try {
              const button = document.getElementById('nopBaiQuiz');
              if (button && !button.disabled) button.click();
              else if (!button) finishPractice();
              else window.__ttdptSubmitError = 'Nút nộp bị khóa.';
            } catch (error) {
              window.__ttdptSubmitError = String(error);
            }
          }, 0);
          return true;
        })()"#,
    )?;
    match result(browser, score_optional) {
        Ok((id, score)) => {
            pending["id"] = json!(id);
            pending["score"] = json!(score);
            write_json(&app.pending(), &pending)?;
        }
        Err(error) if pending_id(&pending).is_some() => {
            app.log(format!(
                "Chưa nhận được trang điểm: {error}. Đang đối chiếu đúng mã lượt ở trang chi tiết."
            ));
        }
        Err(error) => return Err(error),
    }
    let info = archive(app, browser, &mut pending, bank, state)?;
    Ok(Some((pending, info)))
}

fn run_session(
    app: &App,
    options: Options,
    stop: &AtomicBool,
    job: &mut Option<Value>,
) -> Result<()> {
    let kpi = app.kpi()?;
    let mut bank = app.bank()?;
    let mut state = app.state()?;
    let streak = if options.reset { 0 } else { kpi.streak(&state) };
    state["perfect_zero_new_streak"] = json!(streak);
    state["kpi_revision"] = json!(kpi.revision);
    if !state["known_correct"].is_object() {
        state["known_correct"] = json!({});
    }
    if !state["wrong_answers"].is_object() {
        state["wrong_answers"] = json!({});
    }
    let achieved = || {
        app.log(format!(
            "ĐẠT KPI. Đủ {} lượt liên tiếp theo điều kiện đã lưu. Dừng.",
            kpi.consecutive_rounds
        ))
    };
    if job.is_none() && !app.pending().exists() && kpi.reached(&state, unique(&bank)) {
        achieved();
        return Ok(());
    }
    let refs = answers::reference_data(app)?;
    let mut browser = Browser::launch(app, options.headed)?;
    login(app, &mut browser)?;
    if app.pending().exists() {
        let mut pending: Value = read_json(&app.pending())?;
        if pending_id(&pending).is_none() {
            bail!("Checkpoint chưa có mã lượt. Kiểm tra lượt vừa nộp trước khi chạy tiếp.");
        }
        app.log("Khôi phục lượt đã nộp đang chờ lưu.");
        let info = archive(app, &mut browser, &mut pending, &mut bank, &mut state)?;
        commit(app, &kpi, &mut state, &pending, &info)?;
    }
    let mut scanned = 0;
    let mut submitted = 0;
    let max_search = job
        .as_ref()
        .and_then(|job| job["maxRounds"].as_u64())
        .filter(|max| *max > 0);
    while !stop.load(Ordering::Relaxed) {
        if job.is_none() && kpi.reached(&state, unique(&bank)) {
            achieved();
            return Ok(());
        }
        if options.limit != 0 && submitted >= options.limit {
            app.log(format!("Đã hết giới hạn {} lượt nộp.", options.limit));
            return Ok(());
        }
        if max_search.is_some_and(|max| scanned >= max) {
            break;
        }
        let questions = practice(app, &mut browser)?;
        scanned += 1;
        let mut supplied = None;
        let mut target_id = None;
        let mut target_image_url = None;
        if let Some(job) = job {
            job["scanned"] = json!(scanned);
            write_json(&app.check_path(), job)?;
            let query = text(&job["query"]);
            let expected_image = text(&job["expectedImageUrl"]);
            let Some(target) = answers::target(&questions, query, expected_image)? else {
                if questions
                    .iter()
                    .any(|question| answers::same_prompt(text(&question["prompt"]), query))
                    && !expected_image.is_empty()
                {
                    app.log(format!(
                        "Đề {scanned} có câu cùng nội dung nhưng ảnh khác; bỏ qua để tránh chấm nhầm."
                    ));
                } else {
                    app.log(format!("Đề {scanned} chưa có câu cần tìm."));
                }
                if max_search.is_some_and(|max| scanned >= max) || stop.load(Ordering::Relaxed) {
                    break;
                }
                thread::sleep(Duration::from_millis(1200));
                continue;
            };
            let id = text(&target["id"]);
            target_id = Some(id);
            target_image_url = answers::matching_image_url(target, expected_image);
            if let Some(expected) = job["expectedPrompt"].as_str()
                && !answers::same_prompt(expected, text(&target["prompt"]))
            {
                bail!("Nội dung câu trên Learning2ne1 khác với câu trên QuizSP.");
            }
            if let Some(input) = job["answer"].as_str().filter(|s| !s.is_empty()) {
                supplied = Some((id, answers::manual(target, input)?));
            }
        }
        if browser
            .wait_for(SUBMIT_READY, Duration::from_secs(15))
            .is_err()
        {
            let page = page_state(&mut browser);
            if job.is_some() {
                bail!("Trang luyện tập chưa sẵn sàng nộp: {page}");
            }
            app.log(format!("Bỏ qua đề vì trang chưa sẵn sàng nộp: {page}"));
            thread::sleep(Duration::from_secs(2));
            continue;
        }
        let questions_to_answer = target_id
            .and_then(|id| questions.iter().find(|question| question["id"] == id))
            .map_or(questions.as_slice(), std::slice::from_ref);
        let answers = answers::solve(
            app,
            questions_to_answer,
            &bank,
            &mut state,
            &refs,
            supplied,
            stop,
        )?;
        if stop.load(Ordering::Relaxed) {
            break;
        }
        if answers.len() != questions_to_answer.len() {
            let missing: Vec<_> = questions_to_answer
                .iter()
                .map(|q| text(&q["id"]))
                .filter(|id| !answers.contains_key(*id))
                .collect();
            if job.is_some() {
                bail!(
                    "Chưa có đáp án cho các câu {}. Chưa nộp đề.",
                    missing.join(", ")
                );
            }
            app.log(format!(
                "Bỏ qua đề vì chưa có đáp án đầy đủ cho {}.",
                missing.join(", ")
            ));
            thread::sleep(Duration::from_secs(2));
            continue;
        }

        let question_check = target_id.map(|id| {
            let job = job.as_ref().unwrap();
            json!({"jobId":job["id"],"questionId":id,
                "sourceQuestionId":job["sourceQuestionId"],
                "expectedImageUrl":job["expectedImageUrl"],
                "matchedImageUrl":target_image_url,
                "verify":job["expectedPrompt"].is_string()})
        });
        let round = PreparedRound {
            questions: &questions,
            answers,
            question_check,
            score_optional: job.is_some(),
        };
        let Some((pending, info)) =
            submit_round(app, &mut browser, round, &mut bank, &mut state, stop)?
        else {
            if stop.load(Ordering::Relaxed) {
                break;
            }
            if job.is_some() {
                bail!("Một số ô chưa điền được. Chưa nộp đề.");
            }
            thread::sleep(Duration::from_secs(2));
            continue;
        };
        commit(app, &kpi, &mut state, &pending, &info)?;
        submitted += 1;
        if job.is_some() {
            return Ok(());
        }
    }
    let stopped = stop.load(Ordering::Relaxed);
    if let Some(job) = job {
        job["status"] = json!(if stopped { "stopped" } else { "not_found" });
        write_json(&app.check_path(), job)?;
    }
    if stopped {
        app.log("Đã dừng an toàn.");
    }
    Ok(())
}

pub fn run(app: &App, options: Options, stop: &AtomicBool) -> Result<()> {
    let mut job = if options.check {
        Some(read_json::<Value>(&app.check_path())?)
    } else {
        None
    };
    let outcome = run_session(app, options, stop, &mut job);
    if let Err(error) = &outcome
        && let Some(mut job) = job
    {
        job["status"] = json!("error");
        job["message"] = json!(error.to_string());
        write_json(&app.check_path(), &job)?;
    }
    outcome
}

pub fn run_verification(mut app: App, credentials: pass::Request, stop: &AtomicBool) -> Result<()> {
    let profile = pass::Profile::create()?;
    app.profile = profile.0.clone();
    credentials.use_credentials(&mut app);
    run(
        &app,
        Options {
            check: true,
            ..Options::default()
        },
        stop,
    )
}
