"""Database reads shared by the API and the reminder worker."""

import uuid
from typing import Iterable

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.quizzes.models import Quiz, QuizQuestion, QuizStatus


async def question_totals(db: AsyncSession, subject_ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Distinct questions in the published quizzes of each subject."""
    ids = {i for i in subject_ids if i}
    if not ids:
        return {}
    rows = await db.execute(
        select(Quiz.subject_id, func.count(func.distinct(QuizQuestion.question_id)))
        .join(QuizQuestion, QuizQuestion.quiz_id == Quiz.id)
        .where(Quiz.subject_id.in_(ids), Quiz.status == QuizStatus.PUBLISHED)
        .group_by(Quiz.subject_id)
    )
    return {subject_id: count for subject_id, count in rows.all()}
