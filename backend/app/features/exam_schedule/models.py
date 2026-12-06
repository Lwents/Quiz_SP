"""A learner's own exam calendar: when each subject is examined and whether it has been revised."""

from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class ExamEvent(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "exam_events"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_name = Column(String(200), nullable=False)
    # Optional link to a subject on the platform, used for the "Ôn ngay" shortcut and study suggestions.
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    exam_date = Column(Date, nullable=False, index=True)
    start_time = Column(String(5), nullable=True)  # "HH:MM"
    room = Column(String(100), nullable=True)
    exam_form = Column(String(100), nullable=True)
    note = Column(Text, nullable=True)
    studied = Column(Boolean, nullable=False, default=False)
    studied_at = Column(DateTime(timezone=True), nullable=True)
    email_reminder = Column(Boolean, nullable=False, default=False)
    # Days before the exam on which an email is sent, e.g. [7, 3, 1].
    remind_days = Column(JSONB, nullable=False, default=lambda: [7, 3, 1])
    # Offsets already emailed, so each reminder is sent once.
    reminders_sent = Column(JSONB, nullable=False, default=list)
    source = Column(String(10), nullable=False, default="manual")  # manual | ai
