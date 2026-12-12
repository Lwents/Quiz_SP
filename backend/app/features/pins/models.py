"""Questions a learner pinned during one attempt, to look at again on that attempt's result page."""

from sqlalchemy import Column, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class AttemptPin(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "attempt_pins"
    # Quizzes share questions, so a pin belongs to the attempt, never to the question itself.
    __table_args__ = (UniqueConstraint("attempt_id", "question_id", name="uq_attempt_pins_attempt_question"),)

    attempt_id = Column(UUID(as_uuid=True), ForeignKey("attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
