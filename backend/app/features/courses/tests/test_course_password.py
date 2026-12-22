"""Course (subject) access passwords are enforced by the server.

Unit tests run everywhere. The end-to-end test needs a disposable PostgreSQL
database and runs only when TEST_POSTGRES_URL is set, e.g.:

    DATABASE_URL=postgresql+asyncpg://u:p@host/db \
    TEST_POSTGRES_URL=$DATABASE_URL pytest tests/test_course_password.py
"""
import os
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient

from app.features.courses import access as course_access
from app.core.security import get_password_hash, password_fingerprint
from app.features.accounts.models import UserRole


def test_unlock_is_bound_to_current_password_hash():
    old = SimpleNamespace(password_hash=get_password_hash("old-secret"))
    new = SimpleNamespace(password_hash=get_password_hash("new-secret"))
    unlock = SimpleNamespace(password_fp=password_fingerprint(old.password_hash))
    assert course_access.unlock_matches(unlock, old)
    assert not course_access.unlock_matches(unlock, new)
    assert not course_access.unlock_matches(None, old)
    assert course_access.unlock_matches(None, None)  # course without password


@pytest.mark.parametrize("password,code", [
    ("12345", "COURSE_PASSWORD_TOO_SHORT"),
    ("x" * 73, "COURSE_PASSWORD_TOO_LONG"),
    (" secret1", "COURSE_PASSWORD_WHITESPACE"),
])
def test_new_course_password_is_validated(password, code):
    with pytest.raises(HTTPException) as exc:
        course_access.validate_new_course_password(password)
    assert exc.value.detail["error"]["code"] == code


def test_only_administrators_open_every_course():
    assert course_access.is_admin(SimpleNamespace(role=UserRole.ADMIN))
    for role in (UserRole.TEACHER, UserRole.STUDENT):
        assert not course_access.is_admin(SimpleNamespace(role=role))


@pytest.mark.anyio
async def test_course_endpoints_require_login():
    from app.main import app
    sid = uuid.uuid4()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.post(f"/api/v1/subjects/{sid}/unlock", json={"password": "x"})).status_code == 401
        assert (await client.put(f"/api/v1/subjects/{sid}/access-password", json={"password": "secret1"})).status_code == 401


DB_URL = os.getenv("TEST_POSTGRES_URL")


@pytest.mark.anyio
@pytest.mark.skipif(not DB_URL, reason="needs a disposable PostgreSQL (TEST_POSTGRES_URL)")
async def test_locked_course_end_to_end():
    from app.features.auth.deps import get_current_user
    from app.core.database import AsyncSessionLocal, Base, engine
    from app.core.rate_limit import limiter
    from app.main import app
    from app.features.courses.models import Lesson, Subject, Topic
    from app.features.quizzes.models import Quiz, QuizStatus
    from app.features.accounts.models import User
    from app.features.teaching.models import SubjectTeacher

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    tag = uuid.uuid4().hex[:8]
    async with AsyncSessionLocal() as db:
        student = User(email=f"s{tag}@example.test", hashed_password=get_password_hash("pw-123456"),
                       full_name="Student", role=UserRole.STUDENT, is_active=True)
        other = User(email=f"o{tag}@example.test", hashed_password=get_password_hash("pw-123456"),
                     full_name="Other", role=UserRole.STUDENT, is_active=True)
        teacher = User(email=f"t{tag}@example.test", hashed_password=get_password_hash("pw-123456"),
                       full_name="Teacher", role=UserRole.TEACHER, is_active=True)
        subject = Subject(name=f"Locked {tag}", code=f"L{tag}")
        db.add_all([student, other, teacher, subject])
        await db.flush()
        db.add(SubjectTeacher(subject_id=subject.id, user_id=teacher.id))
        topic = Topic(subject_id=subject.id, name="T1")
        db.add(topic)
        await db.flush()
        lesson = Lesson(topic_id=topic.id, title="L1", content="secret content")
        quiz = Quiz(title="Q1", slug=f"q-{tag}", subject_id=subject.id, topic_id=topic.id,
                    status=QuizStatus.PUBLISHED, created_by=teacher.id)
        db.add_all([lesson, quiz])
        await db.commit()
        ids = SimpleNamespace(student=student, other=other, teacher=teacher,
                              subject=subject.id, lesson=lesson.id, quiz=quiz.id)

    current = {}
    app.dependency_overrides[get_current_user] = lambda: current["user"]
    limiter.entries.clear()
    s = ids.subject
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            def as_(user):
                current["user"] = user

            async def blocked(path, method="get"):
                r = await getattr(c, method)(path)
                assert r.status_code == 403, (path, r.text)
                assert r.json()["detail"]["error"]["code"] == "COURSE_LOCKED"

            # Students cannot set passwords.
            as_(ids.student)
            assert (await c.put(f"/api/v1/subjects/{s}/access-password", json={"password": "secret1"})).status_code == 403

            as_(ids.teacher)
            r = await c.put(f"/api/v1/subjects/{s}/access-password", json={"password": "secret1"})
            assert r.status_code == 200 and r.json()["is_locked"] is True
            assert "password" not in r.text.lower().replace("access-password", "")
            # The teacher of the course keeps full access to it.
            assert (await c.get(f"/api/v1/lessons/subject/{s}")).status_code == 200

            as_(ids.student)
            listed = {x["id"]: x for x in (await c.get("/api/v1/subjects")).json()}
            assert listed[str(s)]["is_locked"] is True and listed[str(s)]["has_access"] is False
            await blocked(f"/api/v1/lessons/subject/{s}")
            await blocked(f"/api/v1/lessons/{ids.lesson}")
            await blocked(f"/api/v1/lessons/{ids.lesson}/toggle-complete", "post")
            await blocked(f"/api/v1/subjects/{s}/topics")
            await blocked(f"/api/v1/quizzes/{ids.quiz}")
            await blocked(f"/api/v1/attempts/quiz/{ids.quiz}", "post")
            assert str(ids.quiz) not in (await c.get("/api/v1/quizzes")).text

            wrong = await c.post(f"/api/v1/subjects/{s}/unlock", json={"password": "wrong-pass"})
            assert wrong.status_code == 403
            assert wrong.json()["detail"]["error"]["code"] == "COURSE_PASSWORD_INVALID"

            ok = await c.post(f"/api/v1/subjects/{s}/unlock", json={"password": "secret1"})
            assert ok.status_code == 200 and ok.json()["has_access"] is True
            assert "secret content" in (await c.get(f"/api/v1/lessons/{ids.lesson}")).text
            assert (await c.get(f"/api/v1/quizzes/{ids.quiz}")).status_code == 200
            assert str(ids.quiz) in (await c.get("/api/v1/quizzes")).text

            # An unlock belongs to one account only.
            as_(ids.other)
            await blocked(f"/api/v1/lessons/{ids.lesson}")

            # Changing the password revokes earlier unlocks.
            as_(ids.teacher)
            assert (await c.put(f"/api/v1/subjects/{s}/access-password", json={"password": "secret2"})).status_code == 200
            as_(ids.student)
            await blocked(f"/api/v1/lessons/{ids.lesson}")

            # Brute force is rate limited (5 tries per course per 5 minutes).
            limiter.entries.clear()
            codes = [(await c.post(f"/api/v1/subjects/{s}/unlock", json={"password": f"guess{i}"})).status_code
                     for i in range(6)]
            assert codes == [403] * 5 + [429]
            # Even the correct password is refused while limited.
            assert (await c.post(f"/api/v1/subjects/{s}/unlock", json={"password": "secret2"})).status_code == 429

            # Removing the password opens the course for everyone again.
            as_(ids.teacher)
            r = await c.put(f"/api/v1/subjects/{s}/access-password", json={"password": None})
            assert r.status_code == 200 and r.json()["is_locked"] is False
            as_(ids.other)
            assert (await c.get(f"/api/v1/lessons/{ids.lesson}")).status_code == 200
    finally:
        app.dependency_overrides.clear()
        limiter.entries.clear()
        await engine.dispose()
