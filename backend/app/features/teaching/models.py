"""Who teaches which course, and the classes teachers run inside those courses."""

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base
from app.core.model_base import TimestampMixin, UUIDMixin


class SubjectTeacher(Base, UUIDMixin, TimestampMixin):
    """A course an administrator handed to a teacher."""
    __tablename__ = "subject_teachers"
    __table_args__ = (UniqueConstraint("subject_id", "user_id", name="uq_subject_teacher"),)

    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class Classroom(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "classrooms"

    name = Column(String(160), nullable=False)
    description = Column(Text, nullable=True)
    subject_id = Column(UUID(as_uuid=True), ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    join_code = Column(String(16), nullable=False, unique=True)
    is_archived = Column(Boolean, nullable=False, default=False)


class ClassroomMember(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "classroom_members"
    __table_args__ = (UniqueConstraint("classroom_id", "user_id", name="uq_classroom_member"),)

    classroom_id = Column(UUID(as_uuid=True), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)


class ClassroomAssignment(Base, UUIDMixin, TimestampMixin):
    """A quiz given to a class. Only attempts started after created_at count for it."""
    __tablename__ = "classroom_assignments"
    __table_args__ = (UniqueConstraint("classroom_id", "quiz_id", name="uq_classroom_assignment"),)

    classroom_id = Column(UUID(as_uuid=True), ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False)
    quiz_id = Column(UUID(as_uuid=True), ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    due_at = Column(DateTime(timezone=True), nullable=True)
    assigned_by = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
