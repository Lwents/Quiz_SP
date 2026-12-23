"""Admin counts and lists must agree on who can actually sign in."""
import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest

pytestmark = pytest.mark.skipif(not os.environ.get('TEST_POSTGRES_URL'), reason='requires isolated test PostgreSQL')


@pytest.mark.asyncio
async def test_counts_and_filters_exclude_locked_and_unverified_accounts():
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
    from app.features.stats import router as stats
    from app.features.accounts import router as users
    from app import db_models  # noqa: F401  (registers every table)
    from app.core.database import Base
    from app.features.auth.models import EmailVerification
    from app.features.accounts.models import User, UserRole
    from app.features.courses.models import Subject, Topic
    from app.features.quizzes.models import Quiz
    from app.features.attempts.models import Attempt, AttemptStatus

    engine = create_async_engine(os.environ['TEST_POSTGRES_URL'])
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)
    try:
        now = datetime.now(timezone.utc)

        def account(name, *, active=True, role=UserRole.STUDENT):
            return User(email=f'{name}@example.com', full_name=name, hashed_password='unused-test-hash',
                        is_active=active, role=role)

        def verification(user, *, verified):
            return EmailVerification(user_id=user.id, token_hash=uuid.uuid4().hex + uuid.uuid4().hex[:32],
                                     sent_at=now, expires_at=now + timedelta(hours=24),
                                     verified_at=now if verified else None)

        async with sessions() as db:
            admin = account('admin', role=UserRole.ADMIN)
            verified = account('verified')
            legacy = account('legacy')            # created before verification existed: no row
            pending = account('pending')          # waiting for the email link
            locked = account('locked', active=False)
            locked_pending = account('locked-pending', active=False)
            db.add_all([admin, verified, legacy, pending, locked, locked_pending])
            await db.flush()
            db.add_all([verification(verified, verified=True),
                        verification(pending, verified=False),
                        verification(locked_pending, verified=False)])
            subject = Subject(code="NET", name="Mạng máy tính")
            topic = Topic(subject=subject, name="Wi-Fi")
            scoped = Quiz(title="Wi-Fi", slug="wifi", topic=topic)
            unassigned = Quiz(title="Khác", slug="other")
            db.add_all([scoped, unassigned])
            await db.flush()
            for actor, quiz, status, age in [
                (verified, scoped, AttemptStatus.GRADED, 1),
                (legacy, unassigned, AttemptStatus.SUBMITTED, 1),
                (admin, scoped, AttemptStatus.GRADED, 1),
                (verified, scoped, AttemptStatus.IN_PROGRESS, 1),
                (legacy, scoped, AttemptStatus.GRADED, 20),
            ]:
                db.add(Attempt(user_id=actor.id, quiz_id=quiz.id, status=status,
                               submitted_at=now - timedelta(days=age)))
            await db.commit()

        async with sessions() as db:
            overview = await stats.get_admin_overview(days=14, db=db, current_user=admin)
            learning = overview['learning']
            assert learning['total_quizzes'] == 2
            assert len(learning['daily']) == 14
            assert sum(day['new_quizzes'] for day in learning['daily']) == 2
            assert sum(day['submissions'] for day in learning['daily']) == 2
            assert learning['subjects'] == [{'name': subject.name, 'count': 1}]
            totals = overview['users']
            assert totals['total'] == 6
            assert totals['active'] == 3            # admin, verified, legacy
            assert totals['inactive'] == 2          # locked by an admin
            assert totals['pending_verification'] == 1   # waiting for email and not locked
            assert totals['no_access'] == 3         # locked, locked+pending, pending: each counted once
            assert totals['active'] + totals['inactive'] + totals['pending_verification'] == totals['total']

            async def listed(access):
                rows = await users.list_users_for_admin(search='', role=None, active=None, access=access,
                                                       limit=50, offset=0, db=db, current_user=admin)
                return {row['email'].split('@')[0] for row in rows}

            assert await listed('with') == {'admin', 'verified', 'legacy'}
            assert await listed('without') == {'pending', 'locked', 'locked-pending'}
            assert len(await listed(None)) == 6
    finally:
        await engine.dispose()
