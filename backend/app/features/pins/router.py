import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.accounts.models import User
from app.features.ai.tutor import timed_exam_running
from app.features.attempts.models import Attempt, AttemptStatus
from app.features.auth.deps import get_current_user
from app.features.courses.access import blocked_subject_ids
from app.features.pins.models import QuestionPin
from app.features.quizzes.models import Question, Quiz, QuizQuestion
from app.features.quizzes.student_view import student_question_config

router = APIRouter(prefix="/pins", tags=["pins"])

MAX_PINS = 500
ANSWER_FIELDS = ("correct", "accepted_answers", "pairs", "correct_order")


class PinRequest(BaseModel):
    quiz_id: uuid.UUID


class ImportItem(BaseModel):
    attempt_id: uuid.UUID
    question_ids: List[uuid.UUID] = Field(max_length=MAX_PINS)


class ImportRequest(BaseModel):
    items: List[ImportItem] = Field(max_length=100)


async def _pinned_ids(db: AsyncSession, user: User) -> list[uuid.UUID]:
    rows = await db.execute(select(QuestionPin.question_id).where(QuestionPin.user_id == user.id))
    return list(rows.scalars().all())


async def _add(db: AsyncSession, user: User, quiz_id: uuid.UUID, question_ids: list[uuid.UUID]) -> None:
    """Pin the questions that really belong to this quiz and are not pinned yet."""
    have = set(await _pinned_ids(db, user))
    rows = await db.execute(select(QuizQuestion.question_id).where(
        QuizQuestion.quiz_id == quiz_id, QuizQuestion.question_id.in_(question_ids)))
    fresh = [q for q in dict.fromkeys(rows.scalars().all()) if q not in have]
    for question_id in fresh[: max(0, MAX_PINS - len(have))]:
        db.add(QuestionPin(user_id=user.id, quiz_id=quiz_id, question_id=question_id))


async def _has_attempt(db: AsyncSession, user: User, quiz_id: uuid.UUID) -> bool:
    row = await db.execute(select(Attempt.id).where(Attempt.user_id == user.id, Attempt.quiz_id == quiz_id).limit(1))
    return row.scalar_one_or_none() is not None


@router.get("/ids", response_model=List[uuid.UUID])
async def pinned_ids(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await _pinned_ids(db, user)


def pin_item(pin: QuestionPin, question: Question, quiz: Quiz, revealed: bool) -> dict:
    """The pinned question. The answer key is included only once the learner has already been shown it."""
    config = student_question_config(question.type, question.config, question.id)
    if revealed:
        config.update({k: question.config[k] for k in ANSWER_FIELDS if k in (question.config or {})})
    return {
        "question_id": question.id,
        "quiz_id": quiz.id,
        "quiz_title": quiz.title,
        "pinned_at": pin.created_at,
        "type": getattr(question.type, "value", question.type),
        "content": question.content,
        "config": config,
        "answer_revealed": revealed,
        "explanation": question.explanation if revealed else None,
    }


@router.get("")
async def list_pins(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    blocked = await blocked_subject_ids(db, user)
    rows = (await db.execute(
        select(QuestionPin, Question, Quiz)
        .join(Question, Question.id == QuestionPin.question_id)
        .join(Quiz, Quiz.id == QuestionPin.quiz_id)
        .where(QuestionPin.user_id == user.id)
        .order_by(Quiz.title, QuestionPin.created_at)
    )).all()
    rows = [row for row in rows if row[2].subject_id not in blocked]
    if not rows:
        return []
    seen: set = set()
    if not await timed_exam_running(db, user):
        seen = set((await db.execute(
            select(QuizQuestion.question_id)
            .join(Attempt, Attempt.quiz_id == QuizQuestion.quiz_id)
            .join(Quiz, Quiz.id == Attempt.quiz_id)
            .where(Attempt.user_id == user.id, Attempt.status != AttemptStatus.IN_PROGRESS,
                   Quiz.show_answer_after_submit.is_(True),
                   QuizQuestion.question_id.in_([row[1].id for row in rows]))
        )).scalars().all())
    return [pin_item(pin, question, quiz, question.id in seen) for pin, question, quiz in rows]


@router.post("/import", response_model=List[uuid.UUID])
async def import_pins(data: ImportRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Pins that were only kept in the browser, grouped by the attempt they were made in."""
    for item in data.items:
        quiz_id = (await db.execute(select(Attempt.quiz_id).where(
            Attempt.id == item.attempt_id, Attempt.user_id == user.id))).scalar_one_or_none()
        if quiz_id is not None and item.question_ids:
            await _add(db, user, quiz_id, item.question_ids)
            await db.flush()
    await db.commit()
    return await _pinned_ids(db, user)


@router.put("/{question_id}", status_code=204)
async def pin(question_id: uuid.UUID, data: PinRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    if not await _has_attempt(db, user, data.quiz_id):
        raise HTTPException(status_code=404, detail="Bạn chưa làm đề này nên chưa ghim được.")
    await _add(db, user, data.quiz_id, [question_id])
    await db.commit()


@router.delete("/{question_id}", status_code=204)
async def unpin(question_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await db.execute(delete(QuestionPin).where(QuestionPin.user_id == user.id, QuestionPin.question_id == question_id))
    await db.commit()
