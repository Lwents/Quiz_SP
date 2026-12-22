"""Staff grants (teachers: only to students of their own classes); a granted student reads the answer key of that quiz without an attempt."""

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import and_, delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.features.accounts.models import User, UserRole
from app.features.answer_access.models import QuizAnswerAccess
from app.features.auth.deps import get_current_user, require_role
from app.features.courses.access import ensure_quiz_access
from app.features.quizzes.models import Quiz, QuizQuestion, QuizStatus
from app.features.teaching.access import ensure_manages_quiz, quiz_subject_id, taught_students

router = APIRouter(prefix="/answer-access", tags=["answer-access"])

MAX_GRANTS = 5000
# The only config keys that describe the right answer; internal import notes stay on the server.
ANSWER_KEYS = ("image_url", "options", "correct", "accepted_answers", "correct_order", "items", "pairs", "tolerance")


class GrantList(BaseModel):
    user_ids: List[uuid.UUID] = Field(max_length=MAX_GRANTS)


async def _quiz(db: AsyncSession, quiz_id: uuid.UUID) -> Quiz:
    quiz = (await db.execute(select(Quiz).where(Quiz.id == quiz_id))).scalar_one_or_none()
    if quiz is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề.")
    return quiz


async def _grantable(db: AsyncSession, staff: User, quiz: Optional[Quiz]):
    """Condition on User: the students this person may give answers to."""
    students = User.role == UserRole.STUDENT
    if staff.role == UserRole.ADMIN:
        return students
    subject_id = await quiz_subject_id(db, quiz) if quiz is not None else None
    return and_(students, User.id.in_(taught_students(staff, subject_id)))


@router.get("/students")
async def list_students(quiz_id: Optional[uuid.UUID] = None, db: AsyncSession = Depends(get_db), staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))):
    quiz = await _quiz(db, quiz_id) if quiz_id is not None else None
    if quiz is not None:
        await ensure_manages_quiz(db, staff, quiz)
    rows = await db.execute(
        select(User).where(await _grantable(db, staff, quiz), User.is_active.is_(True)).order_by(User.full_name).limit(MAX_GRANTS)
    )
    return [{"id": str(u.id), "email": u.email, "full_name": u.full_name} for u in rows.scalars().all()]


@router.get("/mine")
async def my_granted_quizzes(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    rows = await db.execute(select(QuizAnswerAccess.quiz_id).where(QuizAnswerAccess.user_id == user.id))
    return {"quiz_ids": [str(q) for q in rows.scalars().all()]}


@router.get("/quiz/{quiz_id}")
async def quiz_grants(quiz_id: uuid.UUID, db: AsyncSession = Depends(get_db), staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))):
    quiz = await _quiz(db, quiz_id)
    await ensure_manages_quiz(db, staff, quiz)
    rows = await db.execute(select(QuizAnswerAccess.user_id).join(User, User.id == QuizAnswerAccess.user_id)
                            .where(QuizAnswerAccess.quiz_id == quiz_id, await _grantable(db, staff, quiz)))
    return {"user_ids": [str(u) for u in rows.scalars().all()]}


@router.put("/quiz/{quiz_id}")
async def set_quiz_grants(
    quiz_id: uuid.UUID,
    body: GrantList,
    db: AsyncSession = Depends(get_db),
    staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN)),
):
    """Replace the grants of the students this person is responsible for; other grants stay."""
    quiz = await _quiz(db, quiz_id)
    await ensure_manages_quiz(db, staff, quiz)
    grantable = await _grantable(db, staff, quiz)
    wanted = list(dict.fromkeys(body.user_ids))
    students: set = set()
    if wanted:
        students = set((await db.execute(select(User.id).where(User.id.in_(wanted), grantable))).scalars().all())
    have = set((await db.execute(select(QuizAnswerAccess.user_id).join(User, User.id == QuizAnswerAccess.user_id)
                                 .where(QuizAnswerAccess.quiz_id == quiz_id, grantable))).scalars().all())
    drop = have - students
    if drop:
        await db.execute(delete(QuizAnswerAccess).where(QuizAnswerAccess.quiz_id == quiz_id, QuizAnswerAccess.user_id.in_(drop)))
    for uid in students - have:
        db.add(QuizAnswerAccess(quiz_id=quiz_id, user_id=uid, granted_by=staff.id))
    await db.commit()
    return {"user_ids": [str(u) for u in students]}


@router.get("/quiz/{quiz_id}/answers")
async def read_answers(quiz_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    quiz = (
        await db.execute(
            select(Quiz).where(Quiz.id == quiz_id).options(selectinload(Quiz.quiz_questions).selectinload(QuizQuestion.question))
        )
    ).scalar_one_or_none()
    if quiz is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề.")
    if user.role == UserRole.STUDENT:
        granted = (
            await db.execute(
                select(QuizAnswerAccess.id).where(QuizAnswerAccess.quiz_id == quiz_id, QuizAnswerAccess.user_id == user.id)
            )
        ).first()
        if granted is None or quiz.status != QuizStatus.PUBLISHED:
            raise HTTPException(status_code=403, detail="Bạn chưa được cấp quyền xem đáp án của đề này.")
    await ensure_quiz_access(db, user, quiz)
    questions = []
    for qq in sorted(quiz.quiz_questions, key=lambda x: x.order):
        q = qq.question
        config = q.config or {}
        questions.append(
            {
                "id": str(q.id),
                "type": q.type.value if hasattr(q.type, "value") else str(q.type),
                "content": q.content,
                "explanation": q.explanation,
                "config": {k: config[k] for k in ANSWER_KEYS if k in config},
            }
        )
    return {"id": str(quiz.id), "title": quiz.title, "questions": questions}
