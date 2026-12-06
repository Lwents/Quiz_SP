"""Background worker that emails exam reminders once per configured day offset."""

import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.mailer import send_mail
from app.features.accounts.models import User
from app.features.exam_schedule import logic
from app.features.exam_schedule.emails import reminder_email
from app.features.exam_schedule.models import ExamEvent
from app.features.exam_schedule.queries import question_totals
from app.features.integrations.service import mail_runtime

logger = logging.getLogger(__name__)
POLL_SECONDS = 900
SEND_FROM_HOUR = 7  # Vietnam time: reminders arrive in the morning, not at midnight.


def mail_ready(config, password) -> bool:
    return bool(config.host and config.from_email and (not config.username or password))


def exam_link(event: ExamEvent) -> str:
    base = settings.PUBLIC_APP_URL.rstrip("/")
    return f"{base}/practice?subject={event.subject_id}" if event.subject_id else f"{base}/exam-schedule"


async def send_one(db, config, password, recipient: str, event: ExamEvent, days: int, totals: dict) -> None:
    total = totals.get(event.subject_id, 0)
    subject, text, html_body = reminder_email(
        subject_name=event.subject_name, exam_date=event.exam_date, days=days, start_time=event.start_time,
        room=event.room, exam_form=event.exam_form, link=exam_link(event),
        per_day=logic.per_day(total, days), question_total=total,
    )
    await asyncio.to_thread(send_mail, config, password, recipient, subject=subject, body=text, html_body=html_body)


async def run_once(now: Optional[datetime] = None) -> int:
    """Send every due reminder. Returns how many emails were sent."""
    now = now or datetime.now(timezone.utc)
    local = now.astimezone(logic.VN)
    if local.hour < SEND_FROM_HOUR:
        return 0
    today = local.date()
    sent = 0
    async with AsyncSessionLocal() as db:
        config, password = await mail_runtime(db)
        if not mail_ready(config, password):
            return 0
        rows = (await db.execute(
            select(ExamEvent, User.email)
            .join(User, User.id == ExamEvent.user_id)
            .where(ExamEvent.email_reminder.is_(True), ExamEvent.studied.is_(False),
                   ExamEvent.exam_date >= today, User.is_active.is_(True))
            .with_for_update(of=ExamEvent, skip_locked=True)
        )).all()
        totals = await question_totals(db, [e.subject_id for e, _ in rows])
        for event, email in rows:
            days = logic.days_left(event.exam_date, today)
            due = logic.due_offsets(event.remind_days or [], event.reminders_sent or [], days)
            if not due:
                continue
            try:
                await send_one(db, config, password, email, event, days, totals)
            except Exception:  # SMTP down: try again at the next poll
                logger.warning("Không gửi được email nhắc lịch thi %s", event.id, exc_info=True)
                continue
            event.reminders_sent = sorted(set(event.reminders_sent or []) | set(due), reverse=True)
            sent += 1
            await db.commit()
        await db.commit()
    return sent


async def reminder_worker() -> None:
    while True:
        try:
            await run_once()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Tiến trình nhắc lịch thi gặp lỗi")
        await asyncio.sleep(POLL_SECONDS)
