"""How the attempts of one student count for one assignment."""

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.attempts.models import Attempt, AttemptStatus


def summarize(assignment, attempts) -> dict:
    """Best score among the attempts started after the quiz was assigned.

    Handing in on time once is enough: a later retry does not make the work late.
    """
    counted = [a for a in attempts if a.started_at >= assignment.created_at]
    done = [a for a in counted if a.status == AttemptStatus.GRADED and a.submitted_at is not None]
    if not done:
        return {"status": "IN_PROGRESS" if counted else "NOT_STARTED", "attempts": 0, "percentage": None,
                "best_attempt_id": None, "first_submitted_at": None, "late": False}

    def percentage(attempt):
        return round(attempt.score / attempt.max_score * 100, 1) if attempt.max_score else 0.0

    best = max(done, key=percentage)
    first = min(a.submitted_at for a in done)
    return {"status": "DONE", "attempts": len(done), "percentage": percentage(best), "best_attempt_id": str(best.id),
            "first_submitted_at": first, "late": assignment.due_at is not None and first > assignment.due_at}


async def attempts_by_student_and_quiz(db: AsyncSession, user_ids, quiz_ids) -> dict:
    grouped = defaultdict(list)
    if user_ids and quiz_ids:
        rows = await db.execute(select(Attempt).where(Attempt.user_id.in_(user_ids), Attempt.quiz_id.in_(quiz_ids)))
        for attempt in rows.scalars():
            grouped[(attempt.user_id, attempt.quiz_id)].append(attempt)
    return grouped
