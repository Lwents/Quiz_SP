"""The one place that decides what a teacher may manage.

Administrators manage everything. A teacher manages the courses an administrator
assigned to them, and sees work only from students in their own classes of those
courses. Routers call these helpers; none of them compares roles on its own.
"""

import uuid
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.accounts.models import User, UserRole
from app.features.attempts.models import Attempt
from app.features.courses.models import Topic
from app.features.quizzes.models import Question, Quiz, QuizQuestion
from app.features.teaching.models import Classroom, ClassroomMember, SubjectTeacher


def forbidden(code: str, message: str) -> HTTPException:
    return HTTPException(status.HTTP_403_FORBIDDEN, detail={"error": {"code": code, "message": message}})


def assigned_subjects(user: User):
    """Subquery with the ids of the courses assigned to this teacher."""
    return select(SubjectTeacher.subject_id).where(SubjectTeacher.user_id == user.id)


# A quiz belongs to its own course, or to the course of its topic when only that is set.
_topic_subject = select(Topic.subject_id).where(Topic.id == Quiz.topic_id).correlate(Quiz).scalar_subquery()
QUIZ_SUBJECT = func.coalesce(Quiz.subject_id, _topic_subject)


def managed_quiz_filter(user: User):
    """Condition on Quiz; None when the user manages every quiz."""
    if user.role == UserRole.ADMIN:
        return None
    return QUIZ_SUBJECT.in_(assigned_subjects(user))


async def quiz_subject_id(db: AsyncSession, quiz: Quiz) -> Optional[uuid.UUID]:
    if quiz.subject_id is not None:
        return quiz.subject_id
    if quiz.topic_id is not None:
        topic = await db.get(Topic, quiz.topic_id)
        return topic.subject_id if topic else None
    return None


async def managed_subject_ids(db: AsyncSession, user: User) -> set:
    """Courses assigned to a teacher; empty for students. Administrators need no lookup."""
    if user.role != UserRole.TEACHER:
        return set()
    return set((await db.execute(assigned_subjects(user))).scalars().all())


async def manages_subject(db: AsyncSession, user: User, subject_id: Optional[uuid.UUID]) -> bool:
    if user.role == UserRole.ADMIN:
        return True
    if user.role != UserRole.TEACHER or subject_id is None:
        return False
    return subject_id in await managed_subject_ids(db, user)


async def ensure_manages_subject(db: AsyncSession, user: User, subject_id: Optional[uuid.UUID]) -> None:
    if not await manages_subject(db, user, subject_id):
        raise forbidden("SUBJECT_NOT_ASSIGNED", "Bạn chưa được giao phụ trách môn học này.")


async def ensure_manages_quiz(db: AsyncSession, user: User, quiz: Quiz) -> None:
    if user.role != UserRole.ADMIN:
        await ensure_manages_subject(db, user, await quiz_subject_id(db, quiz))


def _question_subjects(question_id):
    return (select(QUIZ_SUBJECT).select_from(QuizQuestion).join(Quiz, Quiz.id == QuizQuestion.quiz_id)
            .where(QuizQuestion.question_id == question_id))


def visible_question_filter(user: User):
    """Questions a teacher may read: their own, and those used in their courses."""
    if user.role == UserRole.ADMIN:
        return None
    used = (select(QuizQuestion.question_id).join(Quiz, Quiz.id == QuizQuestion.quiz_id)
            .where(managed_quiz_filter(user)))
    return or_(Question.created_by == user.id, Question.id.in_(used))


async def ensure_reads_question(db: AsyncSession, user: User, question: Question) -> None:
    condition = visible_question_filter(user)
    if condition is None:
        return
    if (await db.execute(select(Question.id).where(Question.id == question.id, condition))).first() is None:
        raise forbidden("QUESTION_NOT_ASSIGNED", "Câu hỏi này không thuộc môn bạn phụ trách.")


async def ensure_edits_question(db: AsyncSession, user: User, question: Question) -> None:
    """Editing changes the question everywhere, so every quiz using it must be the teacher's."""
    if user.role == UserRole.ADMIN:
        return
    subjects = set((await db.execute(_question_subjects(question.id))).scalars().all())
    if not subjects and question.created_by == user.id:
        return
    if not subjects or not subjects <= await managed_subject_ids(db, user):
        raise forbidden("QUESTION_NOT_ASSIGNED", "Câu hỏi này đang thuộc môn bạn không phụ trách nên không sửa được.")


def own_classes(user: User):
    """Condition on Classroom: classes this teacher runs in a course still assigned to them."""
    return and_(Classroom.teacher_id == user.id, Classroom.subject_id.in_(assigned_subjects(user)))


def taught_students(user: User, subject_id: Optional[uuid.UUID] = None):
    """Subquery with the ids of the students in the teacher's classes."""
    query = (select(ClassroomMember.user_id).join(Classroom, Classroom.id == ClassroomMember.classroom_id)
             .where(own_classes(user)))
    return query.where(Classroom.subject_id == subject_id) if subject_id is not None else query


def reviewable_attempt_filter(user: User):
    """Condition for a query joining Attempt and Quiz; None when every attempt is visible."""
    if user.role == UserRole.ADMIN:
        return None
    in_class = (select(ClassroomMember.id).join(Classroom, Classroom.id == ClassroomMember.classroom_id)
                .where(own_classes(user), ClassroomMember.user_id == Attempt.user_id,
                       Classroom.subject_id == QUIZ_SUBJECT)
                .correlate(Attempt, Quiz))
    return in_class.exists()


async def can_review_attempt(db: AsyncSession, user: User, attempt: Attempt) -> bool:
    """Whether the user may read somebody else's attempt as its teacher or as administrator."""
    if user.role == UserRole.ADMIN:
        return True
    if user.role != UserRole.TEACHER:
        return False
    return (await db.execute(select(Attempt.id).join(Quiz, Quiz.id == Attempt.quiz_id)
                             .where(Attempt.id == attempt.id, reviewable_attempt_filter(user)))).first() is not None


async def class_subject_ids(db: AsyncSession, user: User) -> set:
    """Courses a student reaches through an active class, without the course password."""
    rows = await db.execute(select(Classroom.subject_id).join(ClassroomMember, ClassroomMember.classroom_id == Classroom.id)
                            .where(ClassroomMember.user_id == user.id, Classroom.is_archived.is_(False)))
    return set(rows.scalars().all())
