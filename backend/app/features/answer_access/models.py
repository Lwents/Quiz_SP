"""A student the admin allowed to read the answers of one quiz without taking it."""

from sqlalchemy import Column, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class QuizAnswerAccess(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "quiz_answer_access"
    __table_args__ = (UniqueConstraint("quiz_id", "user_id", name="uq_quiz_answer_access_quiz_user"),)

    quiz_id = Column(UUID(as_uuid=True), ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    granted_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
