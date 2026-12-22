"""Teacher scope and classes, checked over HTTP against a real PostgreSQL.

Runs only when TEST_POSTGRES_URL points at a disposable database (see ARCHITECTURE.md).
"""
import os
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from app.features.accounts.models import UserRole
from app.features.attempts.models import AttemptStatus
from app.features.teaching.results import summarize

NOW = datetime(2026, 1, 10, tzinfo=timezone.utc)


def attempt(start, submit=None, score=0.0, status=AttemptStatus.GRADED):
    return SimpleNamespace(id=uuid.uuid4(), started_at=NOW + timedelta(hours=start), score=score, max_score=10.0, status=status,
                           submitted_at=None if submit is None else NOW + timedelta(hours=submit))


def test_summary_takes_best_score_and_first_submission():
    work = SimpleNamespace(created_at=NOW, due_at=NOW + timedelta(hours=5))
    result = summarize(work, [attempt(1, 2, 4), attempt(6, 7, 9), attempt(-3, -2, 10)])
    assert (result["percentage"], result["attempts"], result["late"]) == (90.0, 2, False)
    assert summarize(work, [attempt(6, 7, 9)])["late"] is True
    assert summarize(work, [attempt(-3, -2, 10)])["status"] == "NOT_STARTED"
    assert summarize(work, [attempt(1, status=AttemptStatus.IN_PROGRESS)])["status"] == "IN_PROGRESS"


@pytest.mark.anyio
@pytest.mark.skipif(not os.getenv("TEST_POSTGRES_URL"), reason="needs a disposable PostgreSQL (TEST_POSTGRES_URL)")
async def test_teacher_scope_end_to_end():
    from app.core.database import AsyncSessionLocal, Base, engine
    from app.core.rate_limit import limiter
    from app.core.security import get_password_hash
    from app.features.accounts.models import User
    from app.features.answer_access.models import QuizAnswerAccess
    from app.features.attempts.models import Attempt
    from app.features.auth.deps import get_current_user
    from app.features.courses.models import Lesson, Subject, Topic
    from app.features.quizzes.models import Question, QuestionType, Quiz, QuizQuestion, QuizStatus
    from app.main import app

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    tag = uuid.uuid4().hex[:8]
    hashed = get_password_hash("pw-123456")

    def person(name, role):
        return User(email=f"{name}.{tag}@example.com", hashed_password=hashed, full_name=name, role=role, is_active=True)

    async with AsyncSessionLocal() as db:
        admin, an, binh = person("admin", UserRole.ADMIN), person("an", UserRole.TEACHER), person("binh", UserRole.TEACHER)
        s1, s2 = person("s1", UserRole.STUDENT), person("s2", UserRole.STUDENT)
        mine, other = Subject(name=f"A {tag}", code=f"A{tag}"), Subject(name=f"B {tag}", code=f"B{tag}")
        db.add_all([admin, an, binh, s1, s2, mine, other])
        await db.flush()
        t1, t2 = Topic(subject_id=mine.id, name="T"), Topic(subject_id=other.id, name="T")
        db.add_all([t1, t2])
        await db.flush()
        l1, l2 = Lesson(topic_id=t1.id, title="L", content="x"), Lesson(topic_id=t2.id, title="L", content="x")
        q1 = Quiz(title="Q1", slug=f"q1{tag}", subject_id=mine.id, topic_id=t1.id, status=QuizStatus.PUBLISHED)
        q2 = Quiz(title="Q2", slug=f"q2{tag}", subject_id=other.id, topic_id=t2.id, status=QuizStatus.PUBLISHED)
        draft = Quiz(title="D", slug=f"d{tag}", subject_id=mine.id, status=QuizStatus.DRAFT)
        k1, k2, shared = (Question(type=QuestionType.SHORT_ANSWER, content=c, config={}, points=1) for c in ("k1", "k2", "both"))
        db.add_all([l1, l2, q1, q2, draft, k1, k2, shared])
        await db.flush()
        db.add_all([QuizQuestion(quiz_id=q.id, question_id=k.id, order=i)
                    for i, (q, k) in enumerate([(q1, k1), (q2, k2), (q1, shared), (q2, shared)])])
        await db.commit()

    async def add_attempt(user, quiz, score):
        async with AsyncSessionLocal() as db:
            now = datetime.now(timezone.utc)
            row = Attempt(quiz_id=quiz.id, user_id=user.id, status=AttemptStatus.GRADED, started_at=now, submitted_at=now,
                          score=score, max_score=10)
            db.add(row)
            await db.commit()
            return row.id

    current = {}
    app.dependency_overrides[get_current_user] = lambda: current["user"]
    limiter.entries.clear()
    api = "/api/v1"
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            async def call(user, method, path, expected, **json):
                current["user"] = user
                r = await c.request(method, api + path, **({"json": json} if json else {}))
                assert r.status_code == expected, (user.full_name, method, path, r.status_code, r.text)
                return r.json() if r.content else None

            # A teacher without courses sees nothing.
            assert await call(an, "GET", "/subjects", 200) == []
            assert await call(an, "GET", "/quizzes", 200) == []

            # Only the administrator hands out courses.
            await call(an, "PUT", f"/teaching/teachers/{an.id}/subjects", 403, subject_ids=[str(mine.id)])
            await call(admin, "PUT", f"/teaching/teachers/{s1.id}/subjects", 404, subject_ids=[str(mine.id)])
            await call(admin, "PUT", f"/teaching/teachers/{an.id}/subjects", 200, subject_ids=[str(mine.id)])
            await call(admin, "PUT", f"/teaching/teachers/{binh.id}/subjects", 200, subject_ids=[str(mine.id), str(other.id)])

            # Reading and editing stay inside the assigned course.
            assert [s["id"] for s in await call(an, "GET", "/subjects", 200)] == [str(mine.id)]
            assert {q["id"] for q in await call(an, "GET", "/quizzes", 200)} == {str(q1.id), str(draft.id)}
            for path in (f"/quizzes/{q2.id}", f"/lessons/{l2.id}", f"/lessons/subject/{other.id}", f"/subjects/{other.id}/topics",
                         f"/questions/{k2.id}", f"/answer-access/quiz/{q2.id}/answers", f"/answer-access/quiz/{q2.id}"):
                await call(an, "GET", path, 403)
            for path in (f"/quizzes/{q1.id}", f"/lessons/{l1.id}", f"/questions/{k1.id}", f"/questions/{shared.id}"):
                await call(an, "GET", path, 200)
            await call(an, "PATCH", f"/quizzes/{q2.id}", 403, title="hack")
            await call(an, "PATCH", f"/quizzes/{q1.id}", 200, title="Q1 mới")
            await call(an, "PATCH", f"/quizzes/{q1.id}", 403, subject_id=str(other.id), topic_id=str(t2.id))
            await call(an, "DELETE", f"/quizzes/{q2.id}", 403)
            await call(an, "DELETE", f"/quizzes/{q2.id}/questions/{k2.id}", 403)
            await call(an, "POST", f"/subjects/{other.id}/topics", 403, name="x", subject_id=str(other.id))
            await call(an, "POST", f"/subjects/{mine.id}/topics", 201, name="x", subject_id=str(mine.id))
            await call(an, "PUT", f"/subjects/{other.id}/access-password", 403, password="secret1")
            await call(an, "PATCH", f"/lessons/{l2.id}", 403, title="x")
            await call(an, "PATCH", f"/lessons/{l1.id}", 403, quiz_id=str(q2.id))
            await call(an, "PATCH", f"/lessons/{l1.id}", 200, title="Bài 1")
            await call(an, "DELETE", f"/lessons/{l2.id}", 403)
            # A question also used by a foreign course is read-only.
            await call(an, "PATCH", f"/questions/{shared.id}", 403, content="x")
            await call(an, "PATCH", f"/questions/{k1.id}", 200, content="k1 mới")
            assert str(k2.id) not in str(await call(an, "GET", "/questions", 200))
            # Courses themselves, accounts, integrations and backups are the administrator's.
            await call(an, "POST", "/subjects", 403, name="N", code="N")
            await call(an, "DELETE", f"/subjects/{mine.id}", 403)
            await call(an, "GET", "/users/admin", 403)
            await call(an, "GET", "/backups/status", 403)

            # An administrator hands out courses but has no part in what is taught.
            assert {str(mine.id), str(other.id)} <= {s["id"] for s in await call(admin, "GET", "/subjects", 200)}
            assert await call(admin, "GET", "/quizzes", 200) == []
            for path in ("/questions", "/classrooms", "/answer-suggestions", "/answer-access/students", "/stats/teacher/overview",
                         f"/quizzes/{q1.id}", f"/lessons/{l1.id}", f"/lessons/subject/{mine.id}", f"/subjects/{mine.id}/topics",
                         f"/questions/{k1.id}", f"/answer-access/quiz/{q1.id}", f"/answer-access/quiz/{q1.id}/answers"):
                await call(admin, "GET", path, 403)
            await call(admin, "PATCH", f"/quizzes/{q1.id}", 403, title="x")
            await call(admin, "PATCH", f"/questions/{k1.id}", 403, content="x")
            await call(admin, "DELETE", f"/lessons/{l1.id}", 403)
            await call(admin, "POST", f"/subjects/{mine.id}/topics", 403, name="x", subject_id=str(mine.id))
            await call(admin, "PUT", f"/subjects/{mine.id}/access-password", 403, password="secret1")
            await call(admin, "POST", "/classrooms", 403, name="K", subject_id=str(mine.id))
            await call(admin, "POST", f"/attempts/quiz/{q1.id}", 403)

            # Classes.
            await call(an, "POST", "/classrooms", 403, name="K", subject_id=str(other.id))
            room = await call(an, "POST", "/classrooms", 201, name="K72", subject_id=str(mine.id))
            path = f"/classrooms/{room['id']}"
            assert await call(binh, "GET", "/classrooms", 200) == []
            await call(binh, "GET", path, 404)
            await call(s1, "GET", path, 403)
            added = await call(an, "POST", path + "/members", 200, emails=[s1.email.upper(), "ai@example.com", binh.email])
            assert added["added"] == [s1.email] and added["not_found"] == ["ai@example.com", binh.email]
            await call(an, "POST", path + "/assignments", 400, quiz_id=str(q2.id))
            await call(an, "POST", path + "/assignments", 400, quiz_id=str(draft.id))
            early = await add_attempt(s1, q1, 10)
            due = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
            work = await call(an, "POST", path + "/assignments", 201, quiz_id=str(q1.id), due_at=due)
            await call(an, "POST", path + "/assignments", 409, quiz_id=str(q1.id))
            assert (await call(s1, "GET", "/classrooms/mine", 200))[0]["assignments"][0]["result"]["status"] == "NOT_STARTED"
            graded, outsider = await add_attempt(s1, q1, 7), await add_attempt(s2, q1, 5)
            member = (await call(an, "GET", path, 200))["members"][0]
            assert member["results"][work["id"]]["percentage"] == 70.0

            # Only work of the teacher's own students can be opened.
            await call(an, "GET", f"/attempts/{graded}/result", 200)
            await call(an, "GET", f"/attempts/{early}/result", 200)
            await call(an, "GET", f"/attempts/{outsider}/result", 403)
            await call(binh, "GET", f"/attempts/{graded}/result", 403)
            await call(admin, "GET", f"/attempts/{graded}/result", 403)
            stats = await call(an, "GET", "/stats/teacher/overview", 200)
            assert (stats["total_quizzes"], stats["total_students"], stats["total_attempts"]) == (2, 1, 2)

            # Answer grants: own students only, other people's grants survive.
            async with AsyncSessionLocal() as db:
                db.add(QuizAnswerAccess(quiz_id=q1.id, user_id=s2.id))
                await db.commit()
            await call(an, "PUT", f"/answer-access/quiz/{q1.id}", 200, user_ids=[str(s1.id)])
            for student in (s1, s2):
                await call(student, "GET", f"/answer-access/quiz/{q1.id}/answers", 200)
            assert (await call(an, "GET", f"/answer-access/quiz/{q1.id}", 200))["user_ids"] == [str(s1.id)]

            # Joining by code also opens a password-protected course, until the student leaves.
            await call(an, "PUT", f"/subjects/{mine.id}/access-password", 200, password="secret1")
            await call(s1, "GET", f"/lessons/{l1.id}", 200)
            await call(s2, "GET", f"/lessons/{l1.id}", 403)
            await call(an, "POST", "/classrooms/join", 403, code=room["join_code"])
            await call(s2, "POST", "/classrooms/join", 404, code="ZZZZZZZZ")
            await call(s2, "POST", "/classrooms/join", 200, code=" " + room["join_code"].lower())
            await call(s2, "POST", "/classrooms/join", 200, code=room["join_code"])
            await call(s2, "GET", f"/lessons/{l1.id}", 200)
            await call(s2, "DELETE", path + "/membership", 204)
            await call(s2, "GET", f"/lessons/{l1.id}", 403)
            fresh = await call(an, "POST", path + "/join-code", 200)
            assert fresh["join_code"] != room["join_code"]
            await call(s2, "POST", "/classrooms/join", 404, code=room["join_code"])

            # A class that loses its teacher goes to the other teachers of the course.
            await call(an, "PATCH", path, 403, teacher_id=str(binh.id))
            await call(binh, "PATCH", path, 404, teacher_id=str(binh.id))
            await call(admin, "PUT", f"/teaching/teachers/{an.id}/subjects", 200, subject_ids=[])
            assert await call(an, "GET", "/subjects", 200) == []
            await call(an, "GET", path, 404)
            assert (await call(binh, "GET", path, 200))["teacher"]["id"] == str(an.id)
            await call(binh, "GET", f"/attempts/{graded}/result", 200)
            await call(binh, "PATCH", path, 403, teacher_id=str(s1.id))
            assert (await call(binh, "PATCH", path, 200, teacher_id=str(binh.id)))["teacher"]["id"] == str(binh.id)
            await call(admin, "PUT", f"/teaching/teachers/{an.id}/subjects", 200, subject_ids=[str(mine.id)])
            await call(an, "GET", path, 404)
            await call(binh, "PATCH", path, 200, is_archived=True)
            await call(binh, "POST", path + "/members", 409, emails=[s2.email])
            assert await call(s1, "GET", "/classrooms/mine", 200) == []
            await call(binh, "DELETE", path, 204)
            await call(s1, "GET", f"/attempts/{graded}/result", 200)
    finally:
        app.dependency_overrides.clear()
        limiter.entries.clear()
        await engine.dispose()
