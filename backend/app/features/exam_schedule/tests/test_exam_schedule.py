import asyncio
import uuid
from datetime import date, datetime, timezone
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.features.exam_schedule import ai_extract, logic, reminders
from app.features.exam_schedule.emails import reminder_email
from app.features.exam_schedule.router import EventIn

TODAY = date(2026, 12, 6)


def test_urgency_levels():
    assert logic.urgency(-1, False) == "past"
    assert logic.urgency(0, False) == "today"
    assert logic.urgency(2, False) == "urgent"
    assert logic.urgency(7, False) == "soon"
    assert logic.urgency(8, False) == "later"
    assert logic.urgency(0, True) == "done"  # a studied exam is never flagged as urgent


def test_clean_remind_days_dedupes_limits_and_defaults():
    assert logic.clean_remind_days([1, 7, 3, 3]) == [7, 3, 1]
    assert logic.clean_remind_days([99, -5, "x", None]) == [7, 3, 1]
    assert logic.clean_remind_days([]) == [7, 3, 1]
    assert logic.clean_remind_days(list(range(1, 20))) == [19, 18, 17, 16, 15]
    assert logic.clean_remind_days([0]) == [0]


def test_due_offsets_send_each_milestone_once():
    assert logic.due_offsets([7, 3, 1], [], 10) == []
    assert logic.due_offsets([7, 3, 1], [], 7) == [7]
    assert logic.due_offsets([7, 3, 1], [7], 6) == []
    assert logic.due_offsets([7, 3, 1], [7], 3) == [3]
    # An exam added late catches up with one email covering every offset already reached.
    assert logic.due_offsets([7, 3, 1], [], 2) == [7, 3]
    assert logic.due_offsets([7, 3, 1], [7, 3, 1], 0) == []
    assert logic.due_offsets([7, 3, 1], [], -1) == []


def test_daily_reminder_sends_one_email_each_day_in_the_last_two_weeks():
    daily = [logic.DAILY]
    assert logic.clean_remind_days([logic.DAILY, 3]) == [3, logic.DAILY]
    assert logic.due_offsets(daily, [], 20) == []  # outside the window
    assert logic.due_offsets(daily, [], 14) == [14]
    assert logic.due_offsets(daily, [14], 13) == [13]
    assert logic.due_offsets(daily, [14, 13], 13) == []  # not twice on the same day
    assert logic.due_offsets(daily, [], 0) == [0]
    assert logic.due_offsets(daily, [], -1) == []
    # Mixed with milestones: one email per day, covering every offset reached.
    assert logic.due_offsets([20, logic.DAILY], [], 20) == [20]
    assert logic.due_offsets([20, logic.DAILY], [20], 14) == [14]


def test_per_day_covers_the_whole_bank():
    assert logic.per_day(218, 5) == 44
    assert logic.per_day(10, 0) == 10
    assert logic.per_day(0, 5) == 0


def test_parse_date_and_time_formats():
    assert logic.parse_date("2026-12-20", TODAY) == date(2026, 12, 20)
    assert logic.parse_date("20/12/2026", TODAY) == date(2026, 12, 20)
    assert logic.parse_date("5-1-27", TODAY) == date(2027, 1, 5)
    assert logic.parse_date("20/12", TODAY) == date(2026, 12, 20)
    assert logic.parse_date("05/01", TODAY) == date(2027, 1, 5)  # no year: the next such day
    assert logic.parse_date("31/02/2026", TODAY) is None
    assert logic.parse_date("hôm qua", TODAY) is None
    assert logic.parse_time("7h30") == "07:30"
    assert logic.parse_time("13:05") == "13:05"
    assert logic.parse_time("7h") == "07:00"
    assert logic.parse_time("25:00") is None
    assert logic.parse_time(None) is None


def test_parse_ai_exams_accepts_fenced_json_and_drops_bad_rows():
    reply = """```json
{"exams": [
  {"subject": "Truyền thông đa phương tiện", "date": "2026-12-22", "time": "7h30", "room": "P.301", "form": "Trắc nghiệm"},
  {"subject": "Toán rời rạc", "date": "23/12/2026", "time": null, "room": null, "form": null},
  {"subject": "", "date": "2026-12-24"},
  {"subject": "Không có ngày", "date": null},
  "rác"
]}
```"""
    exams = logic.parse_ai_exams(reply, TODAY)
    assert [e["subject_name"] for e in exams] == ["Truyền thông đa phương tiện", "Toán rời rạc"]
    assert exams[0]["exam_date"] == date(2026, 12, 22) and exams[0]["start_time"] == "07:30"
    assert exams[0]["room"] == "P.301" and exams[1]["start_time"] is None and exams[1]["room"] is None
    assert logic.parse_ai_exams("xin lỗi, tôi không đọc được", TODAY) == []
    assert logic.parse_ai_exams('[{"subject": "A", "date": "2026-12-30"}]', TODAY)[0]["subject_name"] == "A"


def test_match_subject_ignores_accents_and_case():
    sid = uuid.uuid4()
    subjects = [(uuid.uuid4(), "Toán rời rạc"), (sid, "Truyền thông đa phương tiện")]
    assert logic.match_subject("TRUYEN THONG DA PHUONG TIEN", subjects) == sid
    assert logic.match_subject("Truyền thông đa phương tiện (COMP228)", subjects) == sid
    assert logic.match_subject("Giải tích 1", subjects) is None
    assert logic.match_subject("", subjects) is None


def test_event_validation_cleans_input():
    event = EventIn(subject_name="  Toán   rời rạc ", exam_date=logic.today_vn(), start_time="7h30",
                    remind_days=[1, 7, 7], room="  ")
    assert event.subject_name == "Toán rời rạc"
    assert event.start_time == "07:30" and event.room is None
    assert event.remind_days == [7, 1]
    with pytest.raises(ValidationError):
        EventIn(subject_name="   ", exam_date=logic.today_vn())
    with pytest.raises(ValidationError):
        EventIn(subject_name="A", exam_date=date(2020, 1, 1))
    with pytest.raises(ValidationError):
        EventIn(subject_name="A", exam_date=logic.today_vn(), start_time="99:99")


def test_extract_input_validation():
    with pytest.raises(HTTPException) as empty:
        ai_extract.validate_input(None, "   ")
    assert empty.value.status_code == 400
    with pytest.raises(HTTPException):
        ai_extract.validate_input("data:text/html;base64,AAAA", None)
    with pytest.raises(HTTPException):
        ai_extract.validate_input("data:image/png;base64," + "A" * ai_extract.MAX_IMAGE_CHARS, None)
    with pytest.raises(HTTPException):
        ai_extract.validate_input(None, "x" * (ai_extract.MAX_TEXT_CHARS + 1))
    ai_extract.validate_input("data:image/jpeg;base64,/9j/4AAQ", None)
    ai_extract.validate_input(None, "Toán 20/12")


class FakeResponse:
    def __init__(self, body, content_type="application/json"):
        self._body, self.headers, self.text = body, {"content-type": content_type}, str(body)

    def raise_for_status(self):
        pass

    def json(self):
        return self._body


def fake_client(captured, response):
    class Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, headers=None, json=None):
            captured.update(url=url, headers=headers, json=json)
            return response

    return Client


def run(coro):
    return asyncio.run(coro)


def test_extract_exams_sends_image_to_configured_ai(monkeypatch):
    async def runtime(db, **_):
        return SimpleNamespace(base_url="https://ai.example/v1", model="vision-1", vision_model=""), "secret-key"

    captured = {}
    reply = {"choices": [{"message": {"content": '{"exams":[{"subject":"Toán","date":"2026-12-25"}]}'}}]}
    monkeypatch.setattr(ai_extract, "ai_runtime", runtime)
    monkeypatch.setattr(ai_extract.httpx, "AsyncClient", fake_client(captured, FakeResponse(reply)))
    exams = run(ai_extract.extract_exams(None, image="data:image/png;base64,iVBORw0KGgo=", text=None, today=TODAY))
    assert exams[0]["subject_name"] == "Toán" and exams[0]["exam_date"] == date(2026, 12, 25)
    assert captured["url"] == "https://ai.example/v1/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer secret-key"
    content = captured["json"]["messages"][0]["content"]
    assert any(part["type"] == "image_url" for part in content)
    assert "2026-12-06" in content[0]["text"]  # the model is told today's date to infer the year


def test_extract_exams_reports_missing_key_and_ai_failure(monkeypatch):
    async def no_key(db, **_):
        return SimpleNamespace(base_url="https://ai.example/v1", model="m", vision_model=""), ""

    monkeypatch.setattr(ai_extract, "ai_runtime", no_key)
    with pytest.raises(HTTPException) as missing:
        run(ai_extract.extract_exams(None, image=None, text="Toán 20/12", today=TODAY))
    assert missing.value.status_code == 503

    async def with_key(db, **_):
        return SimpleNamespace(base_url="https://ai.example/v1", model="m", vision_model=""), "k"

    class Boom:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, *a, **k):
            raise httpx.ConnectError("down")

    monkeypatch.setattr(ai_extract, "ai_runtime", with_key)
    monkeypatch.setattr(ai_extract.httpx, "AsyncClient", Boom)
    with pytest.raises(HTTPException) as failed:
        run(ai_extract.extract_exams(None, image=None, text="Toán 20/12", today=TODAY))
    assert failed.value.status_code == 502


def test_reminder_email_mentions_exam_and_suggestion():
    subject, text, html = reminder_email(subject_name="Toán rời rạc", exam_date=date(2026, 12, 9), days=3,
                                         start_time="07:30", room="P.301", exam_form="Trắc nghiệm",
                                         link="https://www.lwent.cloud/practice?subject=1", per_day=44, question_total=218)
    assert "Toán rời rạc" in subject and "còn 3 ngày" in subject
    assert "Thứ Tư, 09/12/2026" in text and "07:30" in text and "P.301" in text and "44 câu" in text
    assert "https://www.lwent.cloud/practice?subject=1" in html
    assert "ngày mai" in reminder_email(subject_name="A", exam_date=TODAY, days=1, start_time=None, room=None,
                                        exam_form=None, link="x")[0]


def test_worker_waits_until_morning(monkeypatch):
    called = []

    async def runtime(*a, **k):
        called.append(1)

    monkeypatch.setattr(reminders, "mail_runtime", runtime)
    midnight_vn = datetime(2026, 12, 5, 17, 0, tzinfo=timezone.utc)  # 00:00 next day in Vietnam
    assert run(reminders.run_once(midnight_vn)) == 0
    assert called == []


def test_mail_ready_needs_host_sender_and_password():
    ok = SimpleNamespace(host="smtp.x", from_email="a@x", username="u")
    assert reminders.mail_ready(ok, "pw")
    assert not reminders.mail_ready(ok, "")
    assert not reminders.mail_ready(SimpleNamespace(host="", from_email="a@x", username=""), "")
    assert reminders.mail_ready(SimpleNamespace(host="smtp.x", from_email="a@x", username=""), "")


def test_image_uses_the_vision_model_but_text_keeps_the_text_model(monkeypatch):
    async def runtime(db, **_):
        return SimpleNamespace(base_url="https://ai.example/v1", model="text-1", vision_model="vision-1"), "secret-key"

    reply = {"choices": [{"message": {"content": '{"exams":[{"subject":"Toán","date":"2026-12-25"}]}'}}]}
    monkeypatch.setattr(ai_extract, "ai_runtime", runtime)
    with_image, with_text = {}, {}
    monkeypatch.setattr(ai_extract.httpx, "AsyncClient", fake_client(with_image, FakeResponse(reply)))
    run(ai_extract.extract_exams(None, image="data:image/png;base64,iVBORw0KGgo=", text=None, today=TODAY))
    monkeypatch.setattr(ai_extract.httpx, "AsyncClient", fake_client(with_text, FakeResponse(reply)))
    run(ai_extract.extract_exams(None, image=None, text="Toán 25/12", today=TODAY))
    assert with_image["json"]["model"] == "vision-1"
    assert with_text["json"]["model"] == "text-1"


def test_subject_key_ignores_class_code_accents_and_brackets():
    plain = logic.subject_key("Truyền thông đa phương tiện")
    assert logic.subject_key("2611_COMP366_01-Truyền thông đa phương tiện") == plain
    assert logic.subject_key("  TRUYEN THONG DA PHUONG TIEN (COMP366) ") == plain
    assert logic.subject_key("2611_COMP373_01-Học máy") == logic.subject_key("Học máy")
    assert logic.subject_key("Toán rời rạc") != logic.subject_key("Học máy")
    assert logic.subject_key("") == ""


def test_class_coded_name_still_matches_the_platform_subject():
    sid = uuid.uuid4()
    subjects = [(uuid.uuid4(), "Toán rời rạc"), (sid, "Truyền thông đa phương tiện")]
    assert logic.match_subject("2611_COMP366_01-Truyền thông đa phương tiện", subjects) == sid
