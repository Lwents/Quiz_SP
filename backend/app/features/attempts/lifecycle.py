"""Grade attempts under a row lock and close timed attempts without a browser."""
import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import AsyncSessionLocal
from app.features.attempts.models import Attempt, AttemptAnswer, AttemptStatus
from app.features.quizzes.models import QuizQuestion
from app.features.quizzes.models import Quiz
from app.features.quizzes.scoring import score_question

logger = logging.getLogger(__name__)
EXPIRY_POLL_SECONDS = 5


def question_in_attempt(question, attempt: Attempt) -> bool:
    config = question.config or {}
    published_quiz = config.get("learning_published_quiz")
    if not published_quiz or published_quiz != str(attempt.quiz_id):
        return True
    try:
        published = datetime.fromisoformat(config["learning_published_at"])
        return published <= attempt.started_at
    except (KeyError, TypeError, ValueError):
        return True


async def grade_and_finalize_attempt(attempt: Attempt, db: AsyncSession, *, only_if_expired: bool = False) -> Attempt:
    return await finalize_attempt_by_id(attempt.id, db, only_if_expired=only_if_expired)


async def finalize_attempt_by_id(attempt_id: uuid.UUID, db: AsyncSession, *, only_if_expired: bool = False) -> Attempt:
    # Serialize grading and answer writes, then reload after acquiring the lock.
    locked = await db.execute(
        select(Attempt).where(Attempt.id == attempt_id).with_for_update()
        .execution_options(populate_existing=True)
        .options(
            selectinload(Attempt.quiz).selectinload(Quiz.quiz_questions).selectinload(QuizQuestion.question),
            selectinload(Attempt.answers),
        )
    )
    attempt = locked.scalar_one()
    if attempt.status in (AttemptStatus.SUBMITTED, AttemptStatus.GRADED):
        return attempt

    if only_if_expired:
        duration = attempt.quiz.duration_minutes
        deadline = attempt.started_at + timedelta(minutes=duration + attempt.extra_minutes)
        if duration <= 0 or datetime.now(timezone.utc) < deadline:
            return attempt

    quiz = attempt.quiz
    now = datetime.now(timezone.utc)
    submitted_at = now
    if quiz.duration_minutes > 0:
        deadline = attempt.started_at + timedelta(minutes=quiz.duration_minutes + attempt.extra_minutes)
        submitted_at = min(now, deadline)
    if not attempt.submitted_at:
        attempt.submitted_at = submitted_at
    delta = attempt.submitted_at - attempt.started_at
    attempt.duration_seconds = max(0, int(delta.total_seconds()))

    user_answers_map = {a.question_id: a for a in attempt.answers}

    total_score = 0.0
    max_total_score = 0.0

    for qq in quiz.quiz_questions:
        q = qq.question
        if not question_in_attempt(q, attempt):
            continue
        q_points = qq.points_override if qq.points_override is not None else q.points
        max_total_score += q_points

        att_ans = user_answers_map.get(q.id)
        user_val = att_ans.answer if att_ans else None

        if user_val is None or user_val == '' or user_val == [] or user_val == {}:
            is_correct_str = 'false'
            score_earned = 0.0
        else:
            score_result = score_question(
                q_type=q.type.value,
                config=q.config or {},
                user_answer=user_val,
                max_score=q_points
            )
            score_earned = score_result['score']
            if score_result['correct']:
                is_correct_str = 'true'
            elif score_earned > 0:
                is_correct_str = 'partial'
            else:
                is_correct_str = 'false'

        total_score += score_earned

        if not att_ans:
            att_ans = AttemptAnswer(
                attempt_id=attempt.id,
                question_id=q.id,
                answer=user_val,
                score=score_earned,
                max_score=q_points,
                is_correct=is_correct_str
            )
            db.add(att_ans)
        else:
            att_ans.score = score_earned
            att_ans.max_score = q_points
            att_ans.is_correct = is_correct_str

    attempt.score = round(total_score, 2)
    attempt.max_score = round(max_total_score, 2)
    attempt.status = AttemptStatus.GRADED

    await db.commit()
    await db.refresh(attempt)
    return attempt




async def expire_due_attempts(db: AsyncSession, *, limit: int = 100) -> int:
    # Select IDs only: a failed grading rollback must not expire ORM objects
    # belonging to the rest of the batch. Recheck each deadline under its lock.
    ids = (await db.execute(
        select(Attempt.id).join(Quiz, Attempt.quiz_id == Quiz.id)
        .where(Attempt.status == AttemptStatus.IN_PROGRESS, Quiz.duration_minutes > 0,
               Attempt.started_at + (Quiz.duration_minutes + Attempt.extra_minutes) * timedelta(minutes=1) <= func.now())
        .order_by(Attempt.started_at, Attempt.id).limit(limit)
    )).scalars().all()
    closed = 0
    for attempt_id in ids:
        try:
            attempt = await finalize_attempt_by_id(attempt_id, db, only_if_expired=True)
            if attempt.status == AttemptStatus.GRADED:
                closed += 1
        except Exception:
            await db.rollback()
            logger.exception("Unable to auto-submit expired attempt %s", attempt_id)
    return closed


async def expiry_worker():
    # Run immediately after startup to handle attempts left open before restart.
    while True:
        try:
            async with AsyncSessionLocal() as db:
                await expire_due_attempts(db)
        except Exception:
            logger.exception("Attempt expiry sweep failed; retrying on the next tick")
        await asyncio.sleep(EXPIRY_POLL_SECONDS)
