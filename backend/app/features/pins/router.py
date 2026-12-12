import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.accounts.models import User
from app.features.attempts.models import Attempt
from app.features.auth.deps import get_current_user
from app.features.pins.models import AttemptPin
from app.features.quizzes.models import QuizQuestion

router = APIRouter(prefix="/pins", tags=["pins"])

MAX_PINS = 500


class ImportItem(BaseModel):
    attempt_id: uuid.UUID
    question_ids: List[uuid.UUID] = Field(max_length=MAX_PINS)


class ImportRequest(BaseModel):
    items: List[ImportItem] = Field(max_length=100)


async def _own_attempt(db: AsyncSession, user: User, attempt_id: uuid.UUID) -> Attempt:
    attempt = (await db.execute(select(Attempt).where(Attempt.id == attempt_id, Attempt.user_id == user.id))).scalar_one_or_none()
    if attempt is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy lượt làm bài.")
    return attempt


async def _pinned(db: AsyncSession, attempt_id: uuid.UUID) -> list[uuid.UUID]:
    return list((await db.execute(select(AttemptPin.question_id).where(AttemptPin.attempt_id == attempt_id))).scalars().all())


async def _add(db: AsyncSession, attempt: Attempt, question_ids: list[uuid.UUID]) -> None:
    """Pin the questions that really belong to the attempt's quiz and are not pinned yet."""
    have = set(await _pinned(db, attempt.id))
    rows = await db.execute(select(QuizQuestion.question_id).where(
        QuizQuestion.quiz_id == attempt.quiz_id, QuizQuestion.question_id.in_(question_ids)))
    fresh = [q for q in dict.fromkeys(rows.scalars().all()) if q not in have]
    for question_id in fresh[: max(0, MAX_PINS - len(have))]:
        db.add(AttemptPin(attempt_id=attempt.id, question_id=question_id))


@router.get("/attempt/{attempt_id}", response_model=List[uuid.UUID])
async def pinned_ids(attempt_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    # Someone looking at another learner's result (a teacher) simply sees no pins.
    owned = (await db.execute(select(Attempt.id).where(Attempt.id == attempt_id, Attempt.user_id == user.id))).scalar_one_or_none()
    return await _pinned(db, attempt_id) if owned else []


@router.post("/import", status_code=204)
async def import_pins(data: ImportRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """Pins that were only kept in the browser, grouped by the attempt they were made in."""
    for item in data.items:
        attempt = (await db.execute(select(Attempt).where(Attempt.id == item.attempt_id, Attempt.user_id == user.id))).scalar_one_or_none()
        if attempt is not None and item.question_ids:
            await _add(db, attempt, item.question_ids)
            await db.flush()
    await db.commit()


@router.put("/attempt/{attempt_id}/{question_id}", status_code=204)
async def pin(attempt_id: uuid.UUID, question_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _add(db, await _own_attempt(db, user, attempt_id), [question_id])
    await db.commit()


@router.delete("/attempt/{attempt_id}/{question_id}", status_code=204)
async def unpin(attempt_id: uuid.UUID, question_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _own_attempt(db, user, attempt_id)
    await db.execute(delete(AttemptPin).where(AttemptPin.attempt_id == attempt_id, AttemptPin.question_id == question_id))
    await db.commit()
