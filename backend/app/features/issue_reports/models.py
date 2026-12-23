"""User-submitted bug and content issue reports."""

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class IssueReport(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "issue_reports"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(32), nullable=False)
    message = Column(Text, nullable=False)
    page_path = Column(String(300), nullable=False, default="")
    context_label = Column(String(255), nullable=True)
    question_id = Column(UUID(as_uuid=True), nullable=True)
    lesson_id = Column(UUID(as_uuid=True), nullable=True)
    quiz_id = Column(UUID(as_uuid=True), nullable=True)
    device_info = Column(String(200), nullable=True)
    screenshot_data = Column(Text, nullable=True)
    status = Column(String(24), nullable=False, default="OPEN")
    admin_note = Column(Text, nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
