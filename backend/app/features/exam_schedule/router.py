"""Learner exam calendar: manual entry, AI reading of a timetable photo, "studied" marks and email reminders.

Every row belongs to the signed-in learner; nobody can read or change another account's calendar.
"""

import smtplib
import uuid
from datetime import date, datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.mailer import send_mail
from app.core.rate_limit import limiter
from app.features.accounts.models import User
from app.features.auth.deps import get_current_user
from app.features.courses.models import Subject
from app.features.exam_schedule import logic
from app.features.exam_schedule.ai_extract import extract_exams
from app.features.exam_schedule.models import ExamEvent
from app.features.exam_schedule.queries import question_totals
from app.features.exam_schedule.reminders import mail_ready, send_one
from app.features.integrations.service import ai_runtime, mail_runtime

router = APIRouter(prefix="/exam-events", tags=["exam-events"])
MAX_EVENTS = 60
MAX_BULK = 30


def _error(code: int, key: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"error": {"code": key, "message": message}})


class EventBase(BaseModel):
    subject_name: str = Field(min_length=1, max_length=200)
    subject_id: Optional[uuid.UUID] = None
    exam_date: date
    start_time: Optional[str] = None
    room: Optional[str] = Field(default=None, max_length=100)
    exam_form: Optional[str] = Field(default=None, max_length=100)
    note: Optional[str] = Field(default=None, max_length=500)
    email_reminder: bool = False
    remind_days: list[int] = Field(default_factory=lambda: list(logic.DEFAULT_REMIND_DAYS), max_length=10)

    @field_validator("subject_name")
    @classmethod
    def clean_name(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("Hãy nhập tên môn thi.")
        return value

    @field_validator("room", "exam_form", "note")
    @classmethod
    def blank_to_none(cls, value):
        return (value or "").strip() or None

    @field_validator("start_time")
    @classmethod
    def valid_time(cls, value):
        if not (value or "").strip():
            return None
        parsed = logic.parse_time(value)
        if parsed is None:
            raise ValueError("Giờ thi không hợp lệ (ví dụ 07:30).")
        return parsed

    @field_validator("remind_days")
    @classmethod
    def clean_days(cls, value):
        return logic.clean_remind_days(value)

    @field_validator("exam_date")
    @classmethod
    def sane_date(cls, value):
        gap = (value - logic.today_vn()).days
        if gap < -366 or gap > 800:
            raise ValueError("Ngày thi không hợp lệ.")
        return value


class EventIn(EventBase):
    source: Literal["manual", "ai"] = "manual"


class EventPatch(BaseModel):
    subject_name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    subject_id: Optional[uuid.UUID] = None
    exam_date: Optional[date] = None
    start_time: Optional[str] = None
    room: Optional[str] = Field(default=None, max_length=100)
    exam_form: Optional[str] = Field(default=None, max_length=100)
    note: Optional[str] = Field(default=None, max_length=500)
    email_reminder: Optional[bool] = None
    remind_days: Optional[list[int]] = Field(default=None, max_length=10)
    studied: Optional[bool] = None


class BulkIn(BaseModel):
    events: list[EventIn] = Field(min_length=1, max_length=MAX_BULK)


class ExtractIn(BaseModel):
    image: Optional[str] = None  # data:image/...;base64,...
    text: Optional[str] = None


async def _check_subject(db: AsyncSession, subject_id: Optional[uuid.UUID]) -> None:
    if subject_id and not (await db.execute(select(Subject.id).where(Subject.id == subject_id))).first():
        raise _error(status.HTTP_422_UNPROCESSABLE_ENTITY, "SUBJECT_NOT_FOUND", "Môn học không tồn tại.")


def _out(event: ExamEvent, today: date, totals: dict) -> dict:
    days = logic.days_left(event.exam_date, today)
    total = totals.get(event.subject_id, 0)
    return {
        "id": str(event.id), "subject_name": event.subject_name,
        "subject_id": str(event.subject_id) if event.subject_id else None,
        "exam_date": event.exam_date.isoformat(), "start_time": event.start_time, "room": event.room,
        "exam_form": event.exam_form, "note": event.note, "studied": bool(event.studied),
        "email_reminder": bool(event.email_reminder), "remind_days": event.remind_days or [],
        "reminders_sent": event.reminders_sent or [], "source": event.source,
        "days_left": days, "urgency": logic.urgency(days, bool(event.studied)),
        "question_total": total, "per_day": logic.per_day(total, days) if days >= 0 and not event.studied else 0,
    }


async def _own(db: AsyncSession, user: User, event_id: uuid.UUID) -> ExamEvent:
    event = (await db.execute(
        select(ExamEvent).where(ExamEvent.id == event_id, ExamEvent.user_id == user.id)
    )).scalar_one_or_none()
    if event is None:
        raise _error(status.HTTP_404_NOT_FOUND, "NOT_FOUND", "Không tìm thấy lịch thi.")
    return event


async def _count(db: AsyncSession, user: User) -> int:
    return (await db.execute(select(func.count()).select_from(ExamEvent).where(ExamEvent.user_id == user.id))).scalar_one()


def _new(user: User, data: EventIn) -> ExamEvent:
    return ExamEvent(
        user_id=user.id, subject_name=data.subject_name, subject_id=data.subject_id, exam_date=data.exam_date,
        start_time=data.start_time, room=data.room, exam_form=data.exam_form, note=data.note, studied=False,
        email_reminder=data.email_reminder, remind_days=data.remind_days, reminders_sent=[], source=data.source,
    )


@router.get("")
async def list_events(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    today = logic.today_vn()
    events = (await db.execute(
        select(ExamEvent).where(ExamEvent.user_id == user.id).order_by(ExamEvent.exam_date, ExamEvent.start_time)
    )).scalars().all()
    totals = await question_totals(db, [e.subject_id for e in events])
    items = [_out(e, today, totals) for e in events]
    upcoming = [i for i in items if i["days_left"] >= 0]
    mail_config, mail_password = await mail_runtime(db, decrypt=False)
    _, ai_key = await ai_runtime(db, decrypt=False)
    return {
        "today": today.isoformat(),
        "events": items,
        "summary": {
            "total": len(items),
            "upcoming": len(upcoming),
            "studied": sum(1 for i in upcoming if i["studied"]),
            "next": next((i for i in upcoming if not i["studied"]), None),
        },
        "email_available": mail_ready(mail_config, mail_password),
        "ai_available": bool(ai_key),
        "account_email": user.email,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_event(data: EventIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    limiter.check(("exam-create", str(user.id)), 60, 60)
    if await _count(db, user) >= MAX_EVENTS:
        raise _error(status.HTTP_409_CONFLICT, "TOO_MANY", f"Mỗi tài khoản lưu tối đa {MAX_EVENTS} lịch thi.")
    await _check_subject(db, data.subject_id)
    event = _new(user, data)
    db.add(event)
    await db.commit()
    return _out(event, logic.today_vn(), await question_totals(db, [event.subject_id]))


@router.post("/bulk", status_code=status.HTTP_201_CREATED)
async def create_events(data: BulkIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Save a batch. A subject the learner already has is updated (new date, time, room) instead of added twice."""
    limiter.check(("exam-create", str(user.id)), 60, 60)
    for item in data.events:
        await _check_subject(db, item.subject_id)
    existing = (await db.execute(
        select(ExamEvent).where(ExamEvent.user_id == user.id).order_by(ExamEvent.exam_date)
    )).scalars().all()
    by_key: dict[str, ExamEvent] = {}
    for event in existing:
        by_key.setdefault(logic.subject_key(event.subject_name), event)
    fresh = {logic.subject_key(item.subject_name) for item in data.events} - set(by_key)
    if len(existing) + len(fresh) > MAX_EVENTS:
        raise _error(status.HTTP_409_CONFLICT, "TOO_MANY", f"Mỗi tài khoản lưu tối đa {MAX_EVENTS} lịch thi.")
    created, touched, changed = 0, [], set()
    for item in data.events:
        key = logic.subject_key(item.subject_name)
        event = by_key.get(key) if key else None
        if event is None:
            event = _new(user, item)
            db.add(event)
            if key:
                by_key[key] = event
            created += 1
        else:
            if event.exam_date != item.exam_date:
                event.reminders_sent = []  # a new date needs its own reminders
            event.exam_date = item.exam_date
            event.start_time = item.start_time or event.start_time
            event.room = item.room or event.room
            event.exam_form = item.exam_form or event.exam_form
            event.note = item.note or event.note
            event.subject_id = event.subject_id or item.subject_id
            changed.add(event.id)
        if event not in touched:
            touched.append(event)
    await db.commit()
    totals = await question_totals(db, [e.subject_id for e in touched])
    today = logic.today_vn()
    return {"created": created, "updated": len(changed), "events": [_out(e, today, totals) for e in touched]}


@router.post("/extract")
async def extract(data: ExtractIn, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Read a timetable photo or pasted text. Nothing is saved: the learner reviews the draft first."""
    limiter.check(("exam-extract", str(user.id)), 6, 60)
    today = logic.today_vn()
    drafts = await extract_exams(db, image=data.image, text=data.text, today=today)
    subjects = [(s.id, s.name) for s in (await db.execute(select(Subject))).scalars().all()]
    exams = []
    for draft in drafts:
        subject_id = logic.match_subject(draft["subject_name"], subjects)
        exams.append({**draft, "exam_date": draft["exam_date"].isoformat(), "subject_id": str(subject_id) if subject_id else None})
    return {"exams": exams}


@router.patch("/{event_id}")
async def update_event(event_id: uuid.UUID, data: EventPatch, db: AsyncSession = Depends(get_db),
                       user: User = Depends(get_current_user)):
    event = await _own(db, user, event_id)
    fields = data.model_fields_set
    reset_reminders = False
    if "subject_name" in fields and data.subject_name is not None:
        event.subject_name = " ".join(data.subject_name.split())
    if "subject_id" in fields:
        await _check_subject(db, data.subject_id)
        event.subject_id = data.subject_id
    if "exam_date" in fields and data.exam_date is not None:
        gap = (data.exam_date - logic.today_vn()).days
        if gap < -366 or gap > 800:
            raise _error(status.HTTP_422_UNPROCESSABLE_ENTITY, "BAD_DATE", "Ngày thi không hợp lệ.")
        reset_reminders = reset_reminders or data.exam_date != event.exam_date
        event.exam_date = data.exam_date
    if "start_time" in fields:
        parsed = logic.parse_time(data.start_time) if (data.start_time or "").strip() else None
        if (data.start_time or "").strip() and parsed is None:
            raise _error(status.HTTP_422_UNPROCESSABLE_ENTITY, "BAD_TIME", "Giờ thi không hợp lệ (ví dụ 07:30).")
        event.start_time = parsed
    for name in ("room", "exam_form", "note"):
        if name in fields:
            setattr(event, name, (getattr(data, name) or "").strip() or None)
    if "remind_days" in fields and data.remind_days is not None:
        cleaned = logic.clean_remind_days(data.remind_days)
        reset_reminders = reset_reminders or cleaned != (event.remind_days or [])
        event.remind_days = cleaned
    if "email_reminder" in fields and data.email_reminder is not None:
        reset_reminders = reset_reminders or (data.email_reminder and not event.email_reminder)
        event.email_reminder = data.email_reminder
    if "studied" in fields and data.studied is not None:
        event.studied = data.studied
        event.studied_at = datetime.now(timezone.utc) if data.studied else None
    if reset_reminders:
        event.reminders_sent = []
    await db.commit()
    return _out(event, logic.today_vn(), await question_totals(db, [event.subject_id]))


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_event(event_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    event = await _own(db, user, event_id)
    await db.delete(event)
    await db.commit()


@router.post("/{event_id}/test-email")
async def test_email(event_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Send this exam's reminder to the learner's own address right now."""
    limiter.check(("exam-test-email", str(user.id)), 3, 60)
    event = await _own(db, user, event_id)
    config, password = await mail_runtime(db)
    if not mail_ready(config, password):
        raise _error(status.HTTP_503_SERVICE_UNAVAILABLE, "MAIL_OFF", "Hệ thống chưa cấu hình gửi email. Hãy nhờ quản trị viên.")
    days = max(logic.days_left(event.exam_date, logic.today_vn()), 0)
    totals = await question_totals(db, [event.subject_id])
    try:
        await send_one(db, config, password, user.email, event, days, totals)
    except (smtplib.SMTPException, OSError, ValueError):
        raise _error(status.HTTP_502_BAD_GATEWAY, "MAIL_FAILED", "Không gửi được email. Hãy thử lại sau.") from None
    return {"message": f"Đã gửi email thử tới {user.email}. Hãy kiểm tra cả thư rác."}
