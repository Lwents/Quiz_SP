#!/usr/bin/env python3
"""Exercise the compiled binary with Chrome and isolated practice/model fixtures."""
import base64
import io
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen

BINARY = Path(sys.argv.pop(1) if len(sys.argv) > 1 else "target/release/ttdpt-auto").resolve()
CHROME = os.environ.get("TTDPT_TEST_CHROME") or shutil.which("google-chrome") or shutil.which("chromium")
QUESTION = "Thủ đô Việt Nam là gì?"
ANSWER = "Hà Nội"
COMP228_PRACTICE = {
    1649: ("Để biểu diễn 10 giá trị cần ít nhất bao nhiêu mức tín hiệu? (Nhập đáp án trả lời dạng số)", "10"),
    1673: ("Một hệ thống truyền tin theo phương thức truyền song công giữa A và B. A có 22 gói tin. "
           "B có 13 gói tin. Hỏi cần ít nhất bao nhiêu gói tin được truyền khi A và B trao đổi xong dữ liệu? "
           "(Nhập đáp án dạng số)", "14"),
}


class Practice(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, body, status=200, content_type="text/html; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if path == "/view/chude_8.html":
            return self.reply('<a href="/practice?id_learning_bit_khoa_hoc=31">Luyện</a>')
        if path == "/practice":
            self.server.opened += 1
            question_id, prompt = ("111", "Câu khác") if self.server.opened <= self.server.skip_target else ("222", QUESTION)
            extra = ('<div class="form-ques"><h5>Câu khác trong đề</h5>'
                     '<input name="id2" value="333" type="hidden"><input id="other" type="text"></div>'
                     if self.server.extra_question else "")
            return self.reply(f"""
                <div class="form-ques"><h5>{prompt}</h5>
                <input name="id1" value="{question_id}" type="hidden"><input id="answer" type="text"></div>
                {extra}
                <script>
                function finishPractice() {{
                    const other = document.getElementById('other')?.value ?? '';
                    location.href='/show_score_lt.html?answer='+encodeURIComponent(document.getElementById('answer').value)+'&other='+encodeURIComponent(other);
                }}
                </script>
            """)
        if path == "/show_score_lt.html":
            fields = parse_qs(parsed.query, keep_blank_values=True)
            answer = fields["answer"][0]
            self.server.other_answers.append(fields["other"][0])
            self.server.submitted.append(answer)
            number = str(len(self.server.submitted))
            self.server.grades[number] = answer
            score = (50 if self.server.extra_question else 100) if answer == ANSWER else 0
            points = "" if self.server.extra_question else f"Điểm của bạn: {score}%"
            return self.reply(f'{points} <a href="/question_feedback.php?id_de_luyen_tap={number}">Feedback</a>')
        if path.startswith("/view/chi_tiet_bai_luyen_tap_"):
            if self.server.detail_gate:
                self.server.detail_gate.wait(timeout=10)
            number = path.removeprefix("/view/chi_tiet_bai_luyen_tap_").removesuffix(".html")
            answer = self.server.grades.get(number, "")
            label = "ĐÚNG" if answer == ANSWER else "SAI"
            extra = ('<div class="form-ques"><h5>Câu khác trong đề <span style="background:red">SAI</span></h5>'
                     '<input name="id2" value="333" type="hidden"><input type="text"></div>'
                     if self.server.extra_question else "")
            return self.reply(f'<div class="form-ques"><h5>{QUESTION}<span style="background:green">{label}</span></h5>'
                              f'<input name="id1" value="222" type="hidden"><input type="text" value="{answer}"></div>{extra}')
        if path.startswith("/question_feedback.php"):
            self.server.forbidden += 1
        return self.reply("", 404)

    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", "0")))
        self.server.model_calls += 1
        output = "" if self.server.model_calls == 1 else json.dumps({"value": ANSWER})
        self.reply(json.dumps({"choices": [{"message": {"content": output}}]}),
                   content_type="application/json")


class PassPractice(Practice):
    def questions(self):
        if self.server.comp228_fixture:
            return COMP228_PRACTICE
        return {qid: (f"Câu hỏi {qid}", ANSWER) for qid in range(201, 206)}

    @staticmethod
    def login_page(message=""):
        return f'{message}<form action="/fixture-login" method="post">' \
               '<input name="username"><input name="password" type="password"><button>Đăng nhập</button></form>'

    def do_GET(self):
        if not self.server.pass_fixture:
            return super().do_GET()
        parsed = urlparse(self.path)
        path = parsed.path
        if "pass_session=yes" not in self.headers.get("Cookie", ""):
            return self.reply(self.login_page())
        if path == "/view/chude_8.html":
            cards = []
            for topic, title, passed in [(31, "Tổng quan", True), (34, "Xử lý dữ liệu", self.server.pass_marker)]:
                label = "Đã đạt" if passed else "Chưa đạt"
                icon = "passicon.png" if passed else "failicon.png"
                cards.append(
                    f'<div class="learning-bit-box"><h3>{title}</h3><p>Tỷ lệ đạt: 80%</p>'
                    f'<img src="/images/{icon}" alt="{label}">'
                    f'<a href="/practice?id_khoa_hoc=8&id_learning_bit_khoa_hoc={topic}&mode=BASIC">LUYỆN TẬP LẠI</a>'
                    f'<a href="/question_feedback.php?id_learning_bit_khoa_hoc={topic}">Đóng góp</a></div>'
                )
            return self.reply("".join(cards))
        if path == "/practice":
            topic = parse_qs(parsed.query)["id_learning_bit_khoa_hoc"][0]
            self.server.pass_opened.append(topic)
            rows = "".join(f'<div class="form-ques"><h5>{prompt}</h5><input type="hidden" name="id{i}" value="{qid}">'
                           f'<input type="text" name="answer{qid}"></div>'
                           for i, (qid, (prompt, _)) in enumerate(self.questions().items()))
            return self.reply(f'<form action="/show_score_lt.html">{rows}</form>'
                              '<script>function finishPractice(){document.querySelector("form").submit()}</script>')
        if path == "/show_score_lt.html":
            fields = parse_qs(parsed.query)
            grades = [fields.get(f"answer{qid}", [""])[0] == answer
                      for qid, (_, answer) in self.questions().items()]
            self.server.pass_grades.append(grades)
            score = sum(grades) * 100 // len(grades)
            if score >= self.server.pass_score:
                self.server.pass_marker = True
            attempt = len(self.server.pass_grades)
            return self.reply(f'Điểm của bạn: {score}% <a href="/question_feedback.php?id_de_luyen_tap=pass_{attempt}">Feedback</a>')
        if path.startswith("/view/chi_tiet_bai_luyen_tap_pass_"):
            index = int(path.removesuffix(".html").rsplit("_", 1)[1]) - 1
            rows = []
            for i, ((qid, (prompt, _)), ok) in enumerate(zip(self.questions().items(), self.server.pass_grades[index])):
                label = "ĐÚNG" if ok else "SAI"
                rows.append(f'<div class="form-ques"><h5>{prompt}<span style="background:green">{label}</span></h5>'
                            f'<input type="hidden" name="id{i}" value="{qid}"></div>')
            return self.reply("".join(rows))
        return super().do_GET()

    def do_POST(self):
        if not self.server.pass_fixture:
            return super().do_POST()
        body = self.rfile.read(int(self.headers.get("Content-Length", "0"))).decode()
        if self.path == "/fixture-login":
            fields = parse_qs(body)
            self.server.login_order.append(fields.get("username", [""])[0])
            if self.server.login_gate:
                self.server.login_gate.wait(timeout=10)
            if fields.get("username") == ["test-account"] and fields.get("password") == ["test:password"]:
                self.send_response(303)
                self.send_header("Location", "/view/chude_8.html")
                self.send_header("Set-Cookie", "pass_session=yes; HttpOnly; Path=/")
                self.end_headers()
                return
            if self.server.bad_login_dialog:
                return self.reply(self.login_page('<script>alert("Thông tin đăng nhập không hợp lệ.")</script>'))
            return self.reply(self.login_page('<p class="alert-danger">Mật khẩu không đúng.</p>'))
        self.server.model_calls += 1
        self.server.model_timestamps.append(time.monotonic())
        request = json.loads(body)
        self.server.model_requests.append(request)
        if self.server.model_calls <= self.server.rate_limited_calls:
            self.send_response(429)
            if self.server.retry_after is not None:
                self.send_header("Retry-After", self.server.retry_after)
            self.end_headers()
            return
        if self.server.model_calls <= self.server.truncated_calls:
            return self.reply(json.dumps({"choices": [{
                "finish_reason": "length", "message": {"content": '{"value":"Hà'},
            }]}), content_type="application/json")
        prompt = request["messages"][0]["content"]
        wrong_first = '"id":"205"' in prompt and all(
            grades[-1] for grades in self.server.pass_grades
        )
        output = json.dumps({"value": ("35" if self.server.model_calls == 1 else "14")
                             if self.server.comp228_fixture else ("Huế" if wrong_first else ANSWER)})
        return self.reply(json.dumps({"choices": [{"message": {"content": output}}]}),
                          content_type="application/json")


class EndToEnd(unittest.TestCase):
    def setUp(self):
        self.assertTrue(BINARY.is_file(), f"Missing binary: {BINARY}")
        self.assertTrue(CHROME, "Set TTDPT_TEST_CHROME to a Chrome/Chromium executable.")
        temp = tempfile.TemporaryDirectory(prefix="ttdpt-rust-test-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.site = ThreadingHTTPServer(("127.0.0.1", 0), PassPractice)
        self.site.opened = self.site.forbidden = self.site.model_calls = 0
        self.site.submitted, self.site.grades = [], {}
        self.site.extra_question, self.site.skip_target, self.site.other_answers = False, 0, []
        self.site.detail_gate = None
        self.site.pass_fixture, self.site.pass_marker = False, False
        self.site.comp228_fixture = False
        self.site.bad_login_dialog = False
        self.site.pass_score = 81
        self.site.login_gate, self.site.login_order = None, []
        self.site.pass_opened, self.site.pass_grades = [], []
        self.site.rate_limited_calls, self.site.retry_after, self.site.model_timestamps = 0, "1", []
        self.site.model_requests, self.site.truncated_calls = [], 0
        threading.Thread(target=self.site.serve_forever, daemon=True).start()
        self.addCleanup(self.site.server_close)
        self.addCleanup(self.site.shutdown)
        self.site_url = f"http://127.0.0.1:{self.site.server_port}"
        config = self.root / "config.json"
        config.write_text(json.dumps({
            "site": self.site_url, "out_dir": str(self.root),
            "topic_name": "Fixture", "expected_total_questions": 1,
            "user_data_dir": str(self.root / "chrome"), "browser_executable": CHROME,
            "reference_answers": str(self.root / "missing_references.json"),
        }))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.base = f"http://127.0.0.1:{port}"
        self.scoped = self._testMethodName.startswith("test_quizsp_")
        self.owner = "31c2a0eb-6586-4c52-b8ea-5d7fc0d75c60"
        password = "fixture-connection-password-32-chars"
        self.auth = f"Basic {base64.b64encode(f'tester:{password}'.encode()).decode()}"
        env = {**os.environ, "TTDPT_AUTO_CONFIG": str(config), "TTDPT_DASHBOARD_PORT": str(port),
               "TTDPT_DASHBOARD_HOST": "127.0.0.1", "TTDPT_DASHBOARD_USER": "tester",
               "TTDPT_DASHBOARD_PASSWORD": password, "TTDPT_AI_BASE_URL": self.site_url + "/v1",
               "TTDPT_AI_API_KEY": "fixture", "TTDPT_AI_MODEL": "deepseek-v4.1-flash"}
        self.log = self.root / "process.log"
        with self.log.open("w") as output:
            mode = "serve-quizsp" if self.scoped else "serve"
            self.process = subprocess.Popen([BINARY, mode], env=env, stdout=output, stderr=output)
        self.addCleanup(self.close_process)
        self.wait_until(lambda: self.get_status(), "dashboard startup")

    def close_process(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=12)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()

    def request(self, path, data=None, auth=True, expected=200, headers=None):
        req = Request(self.base + path, json.dumps(data).encode() if data is not None else None,
                      headers={**({"Authorization": self.auth} if auth else {}),
                               **({"X-QuizSP-User": self.owner} if self.scoped else {}),
                               **({"Content-Type": "application/json"} if data is not None else {}),
                               **(headers or {})})
        try:
            response = urlopen(req, timeout=5)
        except HTTPError as err:
            response = err
        with response:
            body = response.read()
            self.assertEqual(response.status, expected, body)
            if response.headers.get_content_type() == "application/json":
                return json.loads(body)
            return body

    def get_status(self):
        return self.request("/api/status")

    def wait_until(self, condition, label, timeout=35):
        start = time.monotonic()
        while time.monotonic() - start < timeout:
            try:
                result = condition()
                if result:
                    return result
            except OSError:
                pass
            if self.process.poll() is not None:
                break
            time.sleep(0.1)
        self.fail(f"Timed out: {label}\n{self.log.read_text()[-6500:]}")

    def wait_runner(self, condition, label):
        def check():
            result = self.get_status()
            if not result["running"] and result["lastExit"] == 1:
                self.fail(self.log.read_text()[-6500:])
            return result if condition(result) else None
        return self.wait_until(check, label)

    def test_full_workflow(self):
        self.request("/", auth=False, expected=401)
        self.assertIn(b'id="question-check"', self.request("/"))
        self.assertIn(b"refreshStatus", self.request("/client.js"))
        self.request("/api/files?path=..", expected=400)
        rules = {"consecutiveRounds": 2, "minScore": 100, "maxNewQuestions": 0, "minUniqueQuestions": 1}
        self.request("/api/kpi", {"kpi": {**rules, "minScore": 101}}, expected=400)
        self.request("/api/kpi", {"kpi": rules}, expected=403, headers={"Origin": "http://localhost:1"})
        saved = self.request("/api/kpi", {"kpi": rules})
        self.assertEqual(saved["kpi"]["consecutiveRounds"], 2)
        self.assertFalse(self.get_status()["running"])

        self.request("/api/start", {"maxRounds": 0}, expected=202)
        done = self.wait_runner(lambda x: x["kpiReached"] and not x["running"], "KPI reached")
        self.assertEqual((done["streak"], done["totalRounds"], len(self.site.submitted)), (2, 3, 3))
        self.assertGreaterEqual(self.site.model_calls, 2)
        self.assertEqual(len(self.site.submitted), 3)
        recent = done["rounds"][0]["folder"]
        evidence = self.request("/api/file?" + urlencode({"path": recent + "/Ảnh từng câu/cau_01_dung.png"}))
        self.assertEqual(evidence[:8], b"\x89PNG\r\n\x1a\n")
        archive = self.request("/api/archive?" + urlencode({"path": recent}))
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as entries:
            self.assertIn(recent + "/Bài làm/ket_qua.json", entries.getnames())

        self.request("/api/check-question", {"query": "222", "answer": "Huế", "maxRounds": 1}, expected=202)
        checked = self.wait_runner(lambda x: not x["running"] and x["questionCheck"]["status"] == "graded", "wrong grade returned")
        self.assertEqual(checked["questionCheck"]["verdict"], "SAI")
        self.assertEqual(checked["questionCheck"]["submittedAnswer"], ["Huế"])
        self.assertEqual(checked["streak"], 0)

        self.request("/api/check-question", {"query": "999", "answer": "", "maxRounds": 1}, expected=202)
        self.wait_runner(lambda x: not x["running"] and x["questionCheck"]["status"] == "not_found", "missing target")
        self.assertEqual(len(self.site.submitted), 4)

        self.request("/api/check-question", {"query": QUESTION, "answer": ANSWER, "maxRounds": 1}, expected=202)
        checked = self.wait_runner(
            lambda x: not x["running"] and x["questionCheck"]["status"] == "graded", "correct grade returned"
        )
        self.assertEqual(checked["questionCheck"]["verdict"], "ĐÚNG")
        self.assertEqual(checked["questionCheck"]["submittedAnswer"], [ANSWER])
        self.assertEqual(self.site.submitted[-2:], ["Huế", ANSWER])

        self.request("/api/kpi", {"kpi": {**rules, "consecutiveRounds": 1}})
        self.site.grades["recovered"] = ANSWER
        pending = self.root / "_cong_cu" / "ttdpt_pending.json"
        pending.write_text(json.dumps({
            "id": "recovered", "score": 100,
            "questionSnapshots": [{"id": "222", "index": 1, "images": [], "kind": "fill_blank"}],
            "solutions": {"222": {"kind": "fill_blank", "value": ANSWER}},
        }))
        self.request("/api/start", {}, expected=202)
        recovered = self.wait_runner(lambda x: x["kpiReached"] and not x["running"], "recover graded checkpoint")
        self.assertEqual((recovered["totalRounds"], recovered["streak"], len(self.site.submitted)), (6, 1, 5))
        self.assertFalse(pending.exists())
        self.assertEqual(self.site.forbidden, 0)

    def test_safe_stop_waits_until_the_submitted_round_is_saved(self):
        self.site.detail_gate = threading.Event()
        self.addCleanup(self.site.detail_gate.set)
        self.request("/api/start", {}, expected=202)
        self.wait_runner(lambda x: x["pending"] and x["running"], "pending submitted round")
        self.request("/api/stop", {}, expected=202)
        self.assertTrue(self.get_status()["stopping"])
        self.site.detail_gate.set()
        done = self.wait_runner(lambda x: not x["running"] and x["totalRounds"] == 1, "safe stop after archive")
        self.assertFalse(done["pending"])
        self.assertEqual(self.site.submitted, [ANSWER])
        self.assertEqual(self.site.forbidden, 0)

    def test_check_manual_answer_scans_and_fills_only_target(self):
        self.site.extra_question = True
        self.site.skip_target = 1
        for supplied, verdict in [("Huế", "SAI"), (ANSWER, "ĐÚNG")]:
            self.request("/api/check-question", {"query": QUESTION, "answer": supplied, "maxRounds": 3}, expected=202)
            result = self.wait_runner(
                lambda x: not x["running"] and x["questionCheck"]["status"] == "graded", "target-only grade"
            )["questionCheck"]
            self.assertEqual((result["verdict"], result["submittedAnswer"]), (verdict, [supplied]))
            self.assertEqual(result["scanned"], 2 if verdict == "SAI" else 1)
        self.assertEqual(self.site.submitted, ["Huế", ANSWER])
        self.assertEqual(self.site.other_answers, ["", ""])
        self.assertEqual(self.site.model_calls, 0)
        self.assertEqual(self.site.forbidden, 0)

    def test_search_defaults_to_twenty_and_stops_without_submitting(self):
        self.request("/api/check-question", {"query": "999", "answer": "Huế"}, expected=202)
        done = self.wait_runner(
            lambda x: not x["running"] and x["questionCheck"]["status"] == "not_found",
            "default limit of twenty",
        )
        self.assertEqual((done["questionCheck"]["maxRounds"], done["questionCheck"]["scanned"]), (20, 20))
        self.assertEqual(self.site.opened, 20)
        self.assertEqual(self.site.submitted, [])

    def test_unlimited_search_can_be_stopped_manually(self):
        self.request("/api/check-question/stop", {}, expected=409)
        self.request("/api/check-question", {"query": "999", "maxRounds": -1}, expected=400)
        self.request("/api/check-question", {"query": "999", "maxRounds": 0}, expected=202)
        self.wait_runner(
            lambda x: x["checking"] and x["questionCheck"]["scanned"] >= 2,
            "unlimited scan is in progress",
        )
        self.request("/api/check-question/stop", {}, expected=202)
        done = self.wait_runner(
            lambda x: not x["running"] and x["questionCheck"]["status"] == "stopped",
            "user stopped unlimited scan",
        )
        self.assertEqual(done["questionCheck"]["maxRounds"], 0)
        self.assertFalse(done["checking"])
        self.assertEqual(self.site.submitted, [])

    def test_recover_missing_score_page_without_counting_kpi(self):
        self.site.detail_gate = threading.Event()
        self.addCleanup(self.site.detail_gate.set)
        self.site.grades["recover-from-form"] = ANSWER
        pending = self.root / "_cong_cu" / "ttdpt_pending.json"
        pending.write_text(json.dumps({
            "deHtml": '<input type="hidden" name="id_de_luyen_tap" value="recover-from-form">',
            "questionSnapshots": [{"id": "222", "index": 1, "images": [], "kind": "fill_blank"}],
            "solutions": {"222": {"kind": "fill_blank", "value": ANSWER}},
        }))
        self.request("/api/start", {}, expected=202)
        self.wait_runner(lambda x: x["pending"] and x["running"], "pending recovery")
        self.request("/api/stop", {}, expected=202)
        self.site.detail_gate.set()
        saved = self.wait_runner(lambda x: not x["running"] and x["totalRounds"] == 1, "recovery from form ID")
        self.assertEqual(saved["lastRound"]["score_source"], "detail_count")
        self.assertEqual((saved["lastRound"]["score"], saved["streak"]), (100, 0))
        self.assertEqual(self.site.submitted, [])
        self.assertFalse(saved["pending"])

    def test_pass_mode_accepts_exactly_80_if_site_marks_passed(self):
        self.site.pass_fixture = True
        self.site.pass_score = 80
        self.request("/api/pass", {"credentials": "bad-format"}, expected=400)
        self.request("/api/pass", {"username": "test-account", "password": ""}, expected=400)
        self.request("/api/pass", {"username": " ", "password": "test:password"}, expected=400)
        self.request("/api/pass", {
            "username": "test-account", "password": "test:password", "maxRounds": 3,
        }, expected=202)
        result = self.wait_runner(lambda x: not x["running"] and x["passJob"]["status"] == "complete", "course pass")
        first, second = result["passJob"]["topics"]
        self.assertEqual((first["phase"], first["submitted"]), ("already_passed", 0))
        self.assertEqual((second["phase"], second["submitted"], second["best"]), ("passed", 1, 80))
        self.assertEqual(self.site.pass_opened, ["34"])
        self.assertEqual([sum(grades) for grades in self.site.pass_grades], [4])
        self.assertEqual(result["totalRounds"], 0)
        self.assertNotIn("test:password", json.dumps(result))
        self.assertNotIn("test:password", self.log.read_text())
        self.assertEqual(self.site.forbidden, 0)

    def test_pass_mode_reports_invalid_login_without_submitting(self):
        self.site.pass_fixture = True
        self.request("/api/pass", {"credentials": "test-account:wrong-password"}, expected=202)
        def finished():
            status = self.get_status()
            return status if not status["running"] else None
        done = self.wait_until(finished, "failed pass login")
        self.assertEqual(done["passJob"]["status"], "error")
        self.assertIn("từ chối đăng nhập", done["passJob"]["message"])
        self.assertNotIn("wrong-password", json.dumps(done))
        self.assertEqual(self.site.pass_opened, [])
        self.assertEqual(self.site.pass_grades, [])

    def test_pass_reports_native_login_dialog_promptly(self):
        self.site.pass_fixture = True
        self.site.bad_login_dialog = True
        self.request("/api/pass", {"username": "test-account", "password": "wrong-password"}, expected=202)
        def failed():
            status = self.get_status()
            return status if not status["running"] else None
        done = self.wait_until(failed, "native login dialog", timeout=12)
        self.assertEqual(done["passJob"]["status"], "error")
        self.assertIn("hộp thoại khi đăng nhập", done["passJob"]["message"])
        self.assertNotIn("wrong-password", json.dumps(done))
        self.assertEqual(self.site.pass_opened, [])

    def test_pass_reuses_confirmed_answers_and_waits_for_rate_limit(self):
        self.site.pass_fixture = True
        self.site.rate_limited_calls = 1
        reference = self.root / "Xử lý dữ liệu"
        reference.mkdir()
        bank = {"cau_hoi": {
            str(qid): {"cau_hoi": f"Câu hỏi {qid}", "hinh": [],
                       "lich_su": [{"ket_qua": "ĐÚNG", "tra_loi": [ANSWER]}]}
            for qid in range(201, 205)
        }}
        (reference / "ngan_hang_cau_hoi.json").write_text(json.dumps(bank))
        self.request("/api/pass", {"credentials": "test-account:test:password", "maxRounds": 3}, expected=202)
        done = self.wait_runner(
            lambda status: not status["running"] and status["passJob"]["status"] == "complete",
            "pass after 429",
        )
        self.assertEqual(self.site.model_calls, 3)
        self.assertGreaterEqual(self.site.model_timestamps[1] - self.site.model_timestamps[0], 1)
        self.assertEqual(done["passJob"]["topics"][1]["best"], 100)
        self.assertEqual([sum(grades) for grades in self.site.pass_grades], [4, 5])

    def test_pass_honors_proxy_cooldown_without_retry_header_and_can_stop(self):
        self.site.pass_fixture = True
        self.site.rate_limited_calls = 1
        self.site.retry_after = None
        self.request("/api/pass", {"username": "test-account", "password": "test:password"}, expected=202)
        self.wait_until(lambda: "Thử lại sau 60 giây" in self.log.read_text(), "proxy cooldown")
        time.sleep(6)
        self.assertEqual(self.site.model_calls, 1)
        self.request("/api/pass/stop", {}, expected=202)
        self.wait_runner(
            lambda status: not status["running"] and status["passJob"]["status"] == "stopped",
            "stop during proxy cooldown",
        )
        self.assertEqual(self.site.pass_opened, ["34"])
        self.assertEqual(self.site.pass_grades, [])

    def test_pass_opens_next_round_after_persistent_rate_limit(self):
        self.site.pass_fixture = True
        self.site.rate_limited_calls = 3
        self.request("/api/pass", {
            "username": "test-account", "password": "test:password", "maxRounds": 3,
        }, expected=202)
        done = self.wait_runner(
            lambda status: not status["running"] and status["passJob"]["status"] == "complete",
            "pass after skipping a round with repeated 429s",
        )
        self.assertIn("Bỏ qua đề 1. API model trả HTTP 429", self.log.read_text())
        self.assertGreaterEqual(self.site.model_timestamps[3] - self.site.model_timestamps[2], 1)
        self.assertEqual(self.site.pass_opened, ["34", "34", "34"])
        self.assertEqual([sum(grades) for grades in self.site.pass_grades], [4, 5])
        topic = done["passJob"]["topics"][1]
        self.assertEqual((topic["opened"], topic["submitted"], topic["best"]), (3, 2, 100))

    def test_pass_switches_request_format_when_deepseek_truncates_json(self):
        self.site.pass_fixture = True
        self.site.truncated_calls = 2
        self.request("/api/pass", {
            "username": "test-account", "password": "test:password", "maxRounds": 2,
        }, expected=202)
        done = self.wait_runner(
            lambda status: not status["running"] and status["passJob"]["status"] == "complete",
            "pass after model truncates JSON",
        )
        first, second, third = self.site.model_requests[:3]
        self.assertEqual(first["reasoning_effort"], "none")
        self.assertEqual(first["response_format"], {"type": "json_object"})
        self.assertEqual(second["reasoning_effort"], "low")
        self.assertNotIn("response_format", second)
        self.assertGreater(second["max_tokens"], first["max_tokens"])
        self.assertNotIn("reasoning_effort", third)
        self.assertEqual(first["messages"], third["messages"])
        self.assertIn("Model chạm giới hạn token", self.log.read_text())
        self.assertEqual(done["passJob"]["topics"][1]["best"], 100)

    def test_quizsp_students_have_separate_controls_and_results(self):
        self.site.pass_fixture = True
        other = {"X-QuizSP-User": "92599257-c47f-4c68-a138-d078759723cb"}
        self.request("/api/status", auth=False, expected=401)
        self.request("/api/status", headers={"X-QuizSP-User": "../other"}, expected=400)
        self.request("/", expected=404)
        form = {"username": "test-account", "password": "test:password", "maxRounds": 2}
        self.request("/api/pass", {**form, "maxRounds": 0}, expected=400)
        self.request("/api/pass", form, expected=202)
        self.request("/api/pass/stop", {}, headers=other, expected=409)
        other_status = self.request("/api/status", headers=other)
        self.assertFalse(other_status["running"])
        self.assertEqual(other_status["logs"], [])
        self.assertIsNone(other_status["passJob"])

        def completed():
            status = self.get_status()
            return status["passJob"] if (status["passJob"] or {}).get("status") == "complete" else None

        job = self.wait_until(completed, "isolated QuizSP practice")
        folder = "/api/files?" + urlencode({"path": job["folder"]})
        self.assertTrue(self.request(folder)["entries"])
        self.request(folder, headers=other, expected=404)
        archive = self.request("/api/archive?" + urlencode({"path": job["folder"]}))
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as pack:
            self.assertTrue(any(name.endswith(".png") for name in pack.getnames()))

    def test_quizsp_queue_advances_after_login_failure_and_supports_cancellation(self):
        self.site.pass_fixture = True
        self.site.login_gate = threading.Event()
        self.addCleanup(self.site.login_gate.set)
        second = {"X-QuizSP-User": "92599257-c47f-4c68-a138-d078759723cb"}
        third = {"X-QuizSP-User": "6efe45e0-c108-4bcf-a6eb-1ec6df843c41"}
        cancelled = {"X-QuizSP-User": "a3c1680d-7c7e-4fa5-a166-04ca5a030328"}
        form = {"username": "test-account", "password": "test:password", "maxRounds": 2}
        wrong = {"username": "wrong-first", "password": "wrong-password", "maxRounds": 2}

        self.assertIsNone(self.request("/api/pass", wrong, expected=202)["queuePosition"])
        self.assertEqual(self.request("/api/pass", form, headers=second, expected=202)["queuePosition"], 1)
        self.assertEqual(self.request("/api/pass", form, headers=cancelled, expected=202)["queuePosition"], 2)
        final_form = {**wrong, "username": "wrong-last"}
        self.assertEqual(self.request("/api/pass", final_form, headers=third, expected=202)["queuePosition"], 3)
        self.request("/api/pass", form, headers=second, expected=409)
        self.assertTrue(self.request("/api/pass/stop", {}, headers=cancelled, expected=202)["cancelled"])
        waiting = self.request("/api/status", headers=third)
        self.assertEqual(waiting["queuePosition"], 2)
        self.assertEqual(waiting["passJob"]["status"], "queued")
        self.assertFalse(waiting["running"])
        self.assertNotIn("wrong-password", json.dumps(waiting))

        self.site.login_gate.set()

        def last_failed():
            status = self.request("/api/status", headers=third)
            return status if status["passJob"]["status"] == "error" and not status["running"] else None

        last = self.wait_until(last_failed, "last queued user failed login after their turn")
        self.assertIn("từ chối đăng nhập", last["passJob"]["message"])
        first = self.get_status()
        self.assertEqual(first["passJob"]["status"], "error")
        self.assertIn("từ chối đăng nhập", first["passJob"]["message"])
        self.assertEqual(self.request("/api/status", headers=second)["passJob"]["status"], "complete")
        self.assertEqual(self.request("/api/status", headers=cancelled)["passJob"]["status"], "stopped")
        self.assertEqual(self.site.login_order, ["wrong-first", "test-account", "wrong-last"])

    def test_quizsp_reuses_comp228_answer_and_rejects_imported_wrong_value(self):
        self.site.pass_fixture = self.site.comp228_fixture = True
        self.request("/api/pass", {"username": "test-account", "password": "test:password", "maxRounds": 1}, expected=202)

        def completed():
            status = self.get_status()
            return status["passJob"] if (status["passJob"] or {}).get("status") == "complete" else None

        self.wait_until(completed, "reuse the COMP228 bank")
        self.assertEqual(self.site.pass_grades, [[True, True]])
        self.assertEqual(self.site.model_calls, 2)
        for request in self.site.model_requests:
            prompt = request["messages"][0]["content"]
            self.assertIn('"id":"1673"', prompt)
            self.assertIn('"35"', prompt.split("Câu hỏi:", 1)[0])
            self.assertNotIn('"id":"1649"', prompt)

    def test_quizsp_verification_uses_manual_answer_and_exact_grade(self):
        self.site.pass_fixture = self.site.comp228_fixture = True
        job_id = "19215924-f44b-424a-b59c-15601e00deef"
        prompt, answer = COMP228_PRACTICE[1673]
        self.request("/api/verify", {
            "jobId": job_id, "topicId": "34", "sourceQuestionId": "1673", "prompt": prompt,
            "answer": answer, "username": "test-account", "password": "test:password",
        }, expected=202)
        url = "/api/verify?" + urlencode({"path": job_id})

        def completed():
            job = self.request(url)
            return job if job["status"] != "searching" else None

        job = self.wait_until(completed, "official grade of submitted answer")
        self.assertEqual((job["status"], job["questionId"], job["verdict"]), ("graded", "1673", "ĐÚNG"))
        self.assertEqual(job["submittedAnswer"], [answer])
        self.assertEqual(job["gradedAttemptId"], "pass_1")
        self.assertLessEqual(job["scanned"], 20)
        self.assertNotIn("test:password", json.dumps(job))
        self.assertEqual(self.site.pass_grades, [[False, True]])
        self.assertEqual(self.site.model_calls, 0)
        self.request(url, headers={"X-QuizSP-User": "92599257-c47f-4c68-a138-d078759723cb"}, expected=404)

    def test_quizsp_verification_stops_after_one_wrong_answer(self):
        self.site.pass_fixture = self.site.comp228_fixture = True
        job_id = "19215924-f44b-424a-b59c-15601e00deef"
        prompt, _ = COMP228_PRACTICE[1673]
        self.request("/api/verify", {
            "jobId": job_id, "topicId": "34", "sourceQuestionId": "1673", "prompt": prompt,
            "answer": "35", "username": "test-account", "password": "test:password",
        }, expected=202)
        self.wait_until(lambda: not self.get_status()["running"], "stop after the first grade")
        job = self.request("/api/verify?" + urlencode({"path": job_id}))
        self.assertEqual((job["status"], job["verdict"], job["scanned"]), ("graded", "SAI", 1))
        self.assertEqual(job["submittedAnswer"], ["35"])
        self.assertEqual(self.site.pass_opened, ["34"])
        self.assertEqual(self.site.pass_grades, [[False, False]])
        self.assertEqual(self.site.model_calls, 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
