"""Answers that learners propose for questions whose answer key is not verified yet."""

import enum

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class SuggestionStatus(str, enum.Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class AnswerSuggestion(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "answer_suggestions"
    __table_args__ = (UniqueConstraint("question_id", "user_id", name="uq_answer_suggestion_question_user"),)

    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    # Same shape as an attempt answer: option ids, text, or {left: right}.
    answer = Column(JSONB, nullable=False)
    note = Column(Text, nullable=True)
    status = Column(Enum(SuggestionStatus), default=SuggestionStatus.PENDING, nullable=False, index=True)
    reviewed_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
