from datetime import datetime, timezone

from sqlalchemy import Column, String, Text, DateTime, ForeignKey, UniqueConstraint, Index
from sqlalchemy.dialects.postgresql import UUID, JSONB

from app.core.database import Base
from app.core.model_base import UUIDMixin, TimestampMixin


class AdminSetting(Base, TimestampMixin):
    __tablename__ = "admin_settings"
    key = Column(String(80), primary_key=True)
    value = Column(JSONB, nullable=False)


class Announcement(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "announcements"
    title = Column(String(160), nullable=False)
    message = Column(String(4000), nullable=False)
    audience = Column(String(16), nullable=False, default="ALL")
    author_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class AnnouncementImage(Base):
    __tablename__ = "announcement_images"
    announcement_id = Column(UUID(as_uuid=True), ForeignKey("announcements.id", ondelete="CASCADE"), primary_key=True)
    extension = Column(String(5), nullable=False)
    data = Column(Text, nullable=False)


class AnnouncementRead(Base, UUIDMixin):
    __tablename__ = "announcement_reads"
    __table_args__ = (UniqueConstraint("announcement_id", "user_id"),)
    announcement_id = Column(UUID(as_uuid=True), ForeignKey("announcements.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    read_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class AuditLog(Base, UUIDMixin):
    """Minimal, privacy-conscious authentication audit trail.

    The table intentionally stores no password, token, request body, or raw
    network identifier. It is used by administrators to understand login
    activity without creating another source of sensitive data.
    """

    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_action_occurred_at", "action", "occurred_at"),
        Index("ix_audit_logs_user_occurred_at", "user_id", "occurred_at"),
    )

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(48), nullable=False, index=True)
    email = Column(String(255), nullable=True)
    occurred_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
