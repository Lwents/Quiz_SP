from sqlalchemy import Column, String, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.models.base import UUIDMixin, TimestampMixin


class SubjectAccess(Base, UUIDMixin, TimestampMixin):
    """Optional access password of a course (subject). Only the bcrypt hash is stored."""
    __tablename__ = "subject_access"

    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, unique=True)
    password_hash = Column(String(255), nullable=False)


class SubjectUnlock(Base, UUIDMixin, TimestampMixin):
    """A student's successful unlock, bound to the password that was current at the time.

    password_fp is an HMAC of the password hash, so changing or removing the course
    password invalidates every earlier unlock without trusting any client state.
    """
    __tablename__ = "subject_unlocks"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False)
    password_fp = Column(String(64), nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "subject_id", name="uq_subject_unlock_user_subject"),
    )
