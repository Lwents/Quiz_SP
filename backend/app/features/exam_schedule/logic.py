"""Pure helpers: dates, urgency, reminder timing, subject matching and reading the AI's answer."""

import json
import math
import re
import unicodedata
from datetime import date, datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import Any, Iterable, Optional

# Students sit exams in Vietnam; "today" and the morning reminder hour use this fixed offset.
VN = timezone(timedelta(hours=7))
DEFAULT_REMIND_DAYS = [7, 3, 1]
MAX_REMIND_DAYS = 5
MAX_OFFSET = 60
# A reminder offset of -1 means "every day" during the last DAILY_WINDOW days before the exam.
DAILY = -1
DAILY_WINDOW = 14


def today_vn(now: Optional[datetime] = None) -> date:
    return (now or datetime.now(timezone.utc)).astimezone(VN).date()


def days_left(exam_date: date, today: date) -> int:
    return (exam_date - today).days


def urgency(days: int, studied: bool) -> str:
    if studied:
        return "done"
    if days < 0:
        return "past"
    if days == 0:
        return "today"
    if days <= 3:
        return "urgent"
    if days <= 7:
        return "soon"
    return "later"


def clean_remind_days(values: Any) -> list[int]:
    """Unique offsets 0..60 (or DAILY), largest first, at most five; falls back to the default."""
    out: list[int] = []
    for value in values if isinstance(values, (list, tuple)) else []:
        try:
            number = int(value)
        except (TypeError, ValueError):
            continue
        if (0 <= number <= MAX_OFFSET or number == DAILY) and number not in out:
            out.append(number)
    out = sorted(out, reverse=True)[:MAX_REMIND_DAYS]
    return out or list(DEFAULT_REMIND_DAYS)


def due_offsets(remind_days: Iterable[int], sent: Iterable[int], days: int) -> list[int]:
    """Offsets that have been reached (days <= offset) and not emailed yet. Past exams never remind.

    With DAILY selected, every day of the last DAILY_WINDOW days is one more offset, so each
    morning produces exactly one email.
    """
    if days < 0:
        return []
    already = set(sent or [])
    chosen = list(remind_days or [])
    due = [o for o in chosen if o >= 0 and days <= o and o not in already]
    if DAILY in chosen and days <= DAILY_WINDOW and days not in already and days not in due:
        due.append(days)
    return sorted(due, reverse=True)


def per_day(total: int, days: int) -> int:
    """Questions to revise per day so that the whole bank is covered before the exam."""
    if total <= 0:
        return 0
    return math.ceil(total / max(days, 1))


def parse_time(value: Any) -> Optional[str]:
    match = re.search(r"(\d{1,2})\s*[:hH]\s*(\d{2})?", str(value or ""))
    if not match:
        return None
    hour, minute = int(match.group(1)), int(match.group(2) or 0)
    if hour > 23 or minute > 59:
        return None
    return f"{hour:02d}:{minute:02d}"


def parse_date(value: Any, today: date) -> Optional[date]:
    """Accept YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or DD/MM (the next such date from today)."""
    text = str(value or "").strip()
    if not text:
        return None
    iso = re.fullmatch(r"(\d{4})-(\d{1,2})-(\d{1,2})", text)
    dmy = re.fullmatch(r"(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})", text)
    short = re.fullmatch(r"(\d{1,2})[/.\-](\d{1,2})", text)
    try:
        if iso:
            return date(int(iso.group(1)), int(iso.group(2)), int(iso.group(3)))
        if dmy:
            year = int(dmy.group(3))
            return date(year + 2000 if year < 100 else year, int(dmy.group(2)), int(dmy.group(1)))
        if short:
            day, month = int(short.group(1)), int(short.group(2))
            candidate = date(today.year, month, day)
            return candidate if candidate >= today - timedelta(days=30) else date(today.year + 1, month, day)
    except ValueError:
        return None
    return None


def _json_block(text: str) -> Any:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip(), flags=re.IGNORECASE)
    for candidate in (cleaned, *re.findall(r"(\{.*\}|\[.*\])", cleaned, flags=re.DOTALL)):
        try:
            return json.loads(candidate)
        except (ValueError, TypeError):
            continue
    return None


def parse_ai_exams(text: str, today: date) -> list[dict]:
    """Turn the model's JSON into clean draft exams. Rows without a subject or a valid date are dropped."""
    data = _json_block(text)
    rows = data.get("exams") if isinstance(data, dict) else data
    out: list[dict] = []
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, dict):
            continue
        name = re.sub(r"\s+", " ", str(row.get("subject") or row.get("subject_name") or "")).strip()[:200]
        exam_date = parse_date(row.get("date"), today)
        if not name or exam_date is None:
            continue
        out.append({
            "subject_name": name,
            "exam_date": exam_date,
            "start_time": parse_time(row.get("time") or row.get("start_time")),
            "room": (str(row.get("room") or "").strip()[:100] or None),
            "exam_form": (str(row.get("form") or row.get("exam_form") or "").strip()[:100] or None),
        })
    return out[:40]


def _plain(value: str) -> str:
    value = unicodedata.normalize("NFD", (value or "").lower().replace("đ", "d"))
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", value)).strip()


# Timetables prefix the subject with its class code, e.g. "2611_COMP366_01-Truyền thông đa phương tiện".
_CLASS_CODE = re.compile(r"^\s*\d{2,4}[_-]?[A-Za-z]{2,6}\d{2,4}[_-]\d{1,3}\s*[-–:]\s*")


def subject_key(name: str) -> str:
    """The same subject written with or without class code, brackets, accents or capitals gives the same key."""
    return _plain(re.sub(r"\([^)]*\)", " ", _CLASS_CODE.sub("", name or "")))


def match_subject(name: str, subjects: Iterable[tuple[Any, str]]) -> Optional[Any]:
    """Id of the platform subject that best matches an exam's name, ignoring accents and case."""
    target = subject_key(name) or _plain(name)
    if not target:
        return None
    best, best_score = None, 0.0
    for subject_id, subject_name in subjects:
        candidate = _plain(subject_name)
        if not candidate:
            continue
        if candidate == target:
            return subject_id
        score = SequenceMatcher(None, target, candidate).ratio()
        if target in candidate or candidate in target:
            score = max(score, 0.9)
        if score > best_score:
            best, best_score = subject_id, score
    return best if best_score >= 0.8 else None
