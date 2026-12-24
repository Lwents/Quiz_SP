from sqlalchemy import (
    Column,
    String,
    Text,
    Integer,
    Boolean,
    ForeignKey,
    DateTime,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.core.model_base import UUIDMixin, TimestampMixin


class Subject(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "subjects"

    name = Column(String(255), unique=True, nullable=False)
    code = Column(String(50), unique=True, nullable=False)
    description = Column(Text, nullable=True)

    topics = relationship("Topic", back_populates="subject", cascade="all, delete-orphan", order_by="Topic.order")
    quizzes = relationship("Quiz", back_populates="subject")


class Topic(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "topics"

    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    slide_url = Column(String(500), nullable=True)
    order = Column(Integer, default=0, nullable=False)

    subject = relationship("Subject", back_populates="topics")
    quizzes = relationship("Quiz", back_populates="topic")
    lessons = relationship("Lesson", back_populates="topic", cascade="all, delete-orphan", order_by="Lesson.order")


class Lesson(Base, UUIDMixin, TimestampMixin):
    __tablename__ = 'lessons'

    topic_id = Column(UUID(as_uuid=True), ForeignKey('topics.id', ondelete='CASCADE'), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    content = Column(Text, nullable=False)
    video_url = Column(String(500), nullable=True)
    slide_url = Column(String(500), nullable=True)
    duration_minutes = Column(Integer, default=15, nullable=False)
    order = Column(Integer, default=0, nullable=False)
    quiz_id = Column(UUID(as_uuid=True), ForeignKey('quizzes.id', ondelete='SET NULL'), nullable=True)
    view_count = Column(Integer, default=0, nullable=False)

    topic = relationship('Topic', back_populates='lessons')
    quiz = relationship('Quiz')
    progress = relationship('UserLessonProgress', back_populates='lesson', cascade='all, delete-orphan')


class UserLessonProgress(Base, UUIDMixin, TimestampMixin):
    __tablename__ = 'user_lesson_progress'

    user_id = Column(UUID(as_uuid=True), ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    lesson_id = Column(UUID(as_uuid=True), ForeignKey('lessons.id', ondelete='CASCADE'), nullable=False)
    completed = Column(Boolean, default=True, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        UniqueConstraint('user_id', 'lesson_id', name='uq_user_lesson_progress'),
    )

    lesson = relationship('Lesson', back_populates='progress')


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
