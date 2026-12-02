"""Server deadlines work without a browser, preserve saved work and serialize grading."""
import asyncio
import os
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy import select, func
from sqlalchemy.dialects import postgresql

from app.features.attempts import lifecycle as service
from app.features.attempts.models import Attempt, AttemptAnswer, AttemptStatus
from app.features.quizzes.models import Question, QuestionType, QuizQuestion
from app.features.quizzes.models import Quiz
from app.features.accounts.models import User


def attempt(*, duration=30, elapsed=60, extra=0):
    q = SimpleNamespace(id=uuid.uuid4(), type=QuestionType.SINGLE_CHOICE,
                        config={'correct': 'A'}, points=1)
    answer = SimpleNamespace(question_id=q.id, answer='A')
    return SimpleNamespace(id=uuid.uuid4(), quiz=SimpleNamespace(duration_minutes=duration,
        quiz_questions=[SimpleNamespace(question=q, points_override=None)]),
        answers=[answer], extra_minutes=extra, submitted_at=None,
        started_at=datetime.now(timezone.utc)-timedelta(minutes=elapsed),
        status=AttemptStatus.IN_PROGRESS, duration_seconds=0)


def db_with_attempt(row):
    result = MagicMock()
    result.scalar_one.return_value = row
    return MagicMock(execute=AsyncMock(return_value=result), commit=AsyncMock(), refresh=AsyncMock())


@pytest.mark.asyncio
async def test_expired_attempt_is_graded_from_saved_answers_at_deadline_once():
    row = attempt(extra=5)
    db = db_with_attempt(row)
    await service.grade_and_finalize_attempt(row, db, only_if_expired=True)
    assert row.status == AttemptStatus.GRADED
    assert row.score == row.max_score == 1
    assert row.submitted_at == row.started_at + timedelta(minutes=35)
    assert row.duration_seconds == 35*60
    assert row.answers[0].answer == 'A'
    assert row.answers[0].is_correct == 'true'
    await service.grade_and_finalize_attempt(row, db, only_if_expired=True)
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize('duration,elapsed,extra', [(0,10000,0), (30,25,0), (30,35,10)])
async def test_untimed_active_and_extended_attempts_are_left_open(duration,elapsed,extra):
    row = attempt(duration=duration, elapsed=elapsed, extra=extra)
    db = db_with_attempt(row)
    await service.grade_and_finalize_attempt(row, db, only_if_expired=True)
    assert row.status == AttemptStatus.IN_PROGRESS and row.submitted_at is None
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_expired_unanswered_attempt_is_submitted_with_zero_score():
    row = attempt()
    row.answers = []
    db = db_with_attempt(row)
    await service.grade_and_finalize_attempt(row, db, only_if_expired=True)
    assert row.status == AttemptStatus.GRADED and row.score == 0 and row.max_score == 1
    answer = db.add.call_args.args[0]
    assert answer.answer is None and answer.is_correct == 'false'


@pytest.mark.asyncio
async def test_sweep_is_bounded_and_continues_after_one_failure(monkeypatch):
    ids = [uuid.uuid4(), uuid.uuid4()]
    result = MagicMock()
    result.scalars.return_value.all.return_value = ids
    db = SimpleNamespace(execute=AsyncMock(return_value=result), rollback=AsyncMock())
    grade = AsyncMock(side_effect=[RuntimeError('test grading failure'), SimpleNamespace(status=AttemptStatus.GRADED)])
    monkeypatch.setattr(service, 'finalize_attempt_by_id', grade)
    assert await service.expire_due_attempts(db, limit=20) == 1
    db.rollback.assert_awaited_once()
    assert grade.await_count == 2
    sql = str(db.execute.call_args.args[0].compile(dialect=postgresql.dialect()))
    assert 'quizzes.duration_minutes >' in sql and 'attempts.extra_minutes' in sql
    assert 'LIMIT' in sql and 'IN_PROGRESS' in db.execute.call_args.args[0].compile().params.values()


@pytest.mark.asyncio
async def test_worker_runs_immediately_and_exits_on_shutdown(monkeypatch):
    sweep = AsyncMock()
    manager = MagicMock()
    manager.__aenter__ = AsyncMock(return_value=object())
    manager.__aexit__ = AsyncMock(return_value=False)
    monkeypatch.setattr(service, 'AsyncSessionLocal', lambda: manager)
    monkeypatch.setattr(service, 'expire_due_attempts', sweep)
    sleep = AsyncMock(side_effect=asyncio.CancelledError)
    monkeypatch.setattr(service.asyncio, 'sleep', sleep)
    with pytest.raises(asyncio.CancelledError):
        await service.expiry_worker()
    sweep.assert_awaited_once()
    sleep.assert_awaited_once_with(5)
    manager.__aexit__.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.skipif(not os.environ.get('TEST_POSTGRES_URL'), reason='requires isolated test PostgreSQL')
async def test_postgres_expiry_and_concurrent_workers_preserve_answers():
    from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
    from app import db_models  # noqa: F401
    from app.core.database import Base
    engine = create_async_engine(os.environ['TEST_POSTGRES_URL'])
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    try:
        async with sessions() as db:
            user = User(email='expiry@example.com', full_name='Expiry test', hashed_password='unused-test-hash')
            timed = Quiz(title='Timed test', slug='timed-test', duration_minutes=30)
            untimed = Quiz(title='Untimed test', slug='untimed-test', duration_minutes=0)
            q = Question(content='Test', type=QuestionType.SINGLE_CHOICE, points=1, config={'correct':'A'})
            db.add_all([user,timed,untimed,q]); await db.flush()
            db.add(QuizQuestion(quiz_id=timed.id, question_id=q.id, order=0))
            start = datetime.now(timezone.utc)-timedelta(hours=3)
            expired = Attempt(user_id=user.id, quiz_id=timed.id, started_at=start)
            open_untimed = Attempt(user_id=user.id, quiz_id=untimed.id, started_at=start)
            extended = Attempt(user_id=user.id, quiz_id=timed.id, started_at=start, extra_minutes=300)
            db.add_all([expired,open_untimed,extended]); await db.flush()
            db.add(AttemptAnswer(attempt_id=expired.id, question_id=q.id, answer='A'))
            await db.commit()
            expired_id,untimed_id,extended_id=expired.id,open_untimed.id,extended.id
        async def run_sweep():
            async with sessions() as db:
                await service.expire_due_attempts(db)
        await asyncio.gather(run_sweep(),run_sweep())
        async with sessions() as db:
            graded = await db.get(Attempt,expired_id)
            assert graded.status==AttemptStatus.GRADED and graded.score==graded.max_score==1
            assert graded.duration_seconds==1800 and graded.submitted_at==start+timedelta(minutes=30)
            assert (await db.get(Attempt,untimed_id)).status==AttemptStatus.IN_PROGRESS
            assert (await db.get(Attempt,extended_id)).status==AttemptStatus.IN_PROGRESS
            answers=(await db.execute(select(AttemptAnswer).where(AttemptAnswer.attempt_id==expired_id))).scalars().all()
            assert len(answers)==1 and answers[0].answer=='A' and answers[0].score==1
            assert await service.expire_due_attempts(db)==0
    finally:
        await engine.dispose()
