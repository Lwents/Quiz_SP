"""Questions a learner pinned to come back to, kept per account so they follow them across devices."""

from sqlalchemy import Column, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class QuestionPin(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "question_pins"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_question_pins_user_question"),)

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False)
    # The quiz it was pinned from, used for the title and the "do it again" link.
    quiz_id = Column(UUID(as_uuid=True), ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False)
