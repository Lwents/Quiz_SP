from datetime import datetime, timedelta, timezone
import os
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import SecretStr
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app import db_models  # noqa: F401
from app.core.database import Base
from app.features.accounts.models import User, UserRole
from app.features.admin.router import inbox
from app.features.answer_suggestions import verification
from app.features.answer_suggestions.models import AnswerSuggestion, AnswerVerification, SuggestionStatus
from app.features.answer_suggestions import router as suggestions_router
from app.features.attempts.lifecycle import question_in_attempt
from app.features.courses.models import Subject
from app.features.quizzes.models import Question, QuestionType, Quiz, QuizQuestion, QuizStatus


@pytest.mark.asyncio
@pytest.mark.parametrize("extra", [{}, {"username": "learner", "password": "learner-password"}])
async def test_verification_uses_only_server_account(monkeypatch, extra):
    monkeypatch.setattr(verification.settings, "TTDPT_VERIFICATION_USERNAME", "server-fixture")
    monkeypatch.setattr(verification.settings, "TTDPT_VERIFICATION_PASSWORD", SecretStr("server-password"))
    user = SimpleNamespace(id=uuid4())
    question = SimpleNamespace(id=uuid4(), type=QuestionType.FILL_BLANK)
    db = SimpleNamespace(scalar=AsyncMock(return_value=None), flush=AsyncMock(), add=MagicMock(), commit=AsyncMock())
    request = SimpleNamespace(json=AsyncMock(return_value={"answer": "14", **extra}))
    monkeypatch.setattr(verification, "enabled", lambda: True)
    monkeypatch.setattr(suggestions_router, "_question_for_suggestion", AsyncMock(return_value=(question, None)))
    monkeypatch.setattr(suggestions_router, "_save_suggestion", AsyncMock(return_value=SimpleNamespace(id=uuid4(), answer="14")))
    monkeypatch.setattr(verification, "source_for", lambda *args: {
        "topicId": "34", "sourceQuestionId": "1673", "prompt": "Câu thử", "requiresImage": False,
    })
    call = AsyncMock()
    monkeypatch.setattr(verification.worker, "call", call)

    job = await suggestions_router.verify_answer(question.id, request, db, user)
    assert set(job) == {"id", "status", "scanned", "max_rounds", "message"}
    assert call.await_args.args[1:] == ("POST", "/api/verify")
    payload = call.await_args.kwargs["json"]
    assert (payload["username"], payload["password"], payload["answer"]) == ("server-fixture", "server-password", "14")
    assert payload["sourceQuestionId"] == "1673"
    assert payload["prompt"] == "Câu thử"


@pytest.mark.asyncio
async def test_automatic_verification_requires_a_configured_server_account(monkeypatch):
    monkeypatch.setattr(verification, "enabled", lambda: True)
    monkeypatch.setattr(verification.settings, "TTDPT_VERIFICATION_USERNAME", "server-fixture")
    monkeypatch.setattr(verification.settings, "TTDPT_VERIFICATION_PASSWORD", SecretStr(""))
    with pytest.raises(HTTPException) as error:
        await suggestions_router.verify_answer(uuid4(), request=None, db=None, user=None)
    assert error.value.status_code == 503


def test_receipt_checks_text_and_image_while_allowing_attempt_question_id_to_change():
    job = SimpleNamespace(id=uuid4(), source={"sourceQuestionId": "1673", "requiresImage": True,
        "prompt": "Câu hỏi", "values": ["14"]})
    proof = {"id": str(job.id), "status": "graded", "sourceQuestionId": "1673", "questionId": "attempt_41",
             "question": "  Câu   hỏi ", "expectedPrompt": "Câu hỏi",
             "expectedImageUrl": "https://learning2ne1.test/images/target.png",
             "matchedImageUrl": "https://learning2ne1.test/images/target.png?size=large",
             "gradedAttemptId": "round_1", "submittedAnswer": ["14"], "verdict": "ĐÚNG"}
    assert verification.matched_receipt(job, proof)
    for field, value in {"sourceQuestionId": "1674", "submittedAnswer": ["15"], "gradedAttemptId": None,
                         "status": "not_found", "expectedPrompt": "Câu khác", "question": "Câu khác",
                         "matchedImageUrl": "https://learning2ne1.test/images/wrong.png"}.items():
        assert not verification.matched_receipt(job, {**proof, field: value})


@pytest.mark.skipif(not os.environ.get("TEST_POSTGRES_URL"), reason="needs a disposable PostgreSQL")
@pytest.mark.asyncio
async def test_verified_contribution_updates_published_quiz_and_notifies_its_author():
    engine = create_async_engine(os.environ["TEST_POSTGRES_URL"])
    schema = f"verify_test_{uuid4().hex}"
    try:
        async with engine.begin() as connection:
            await connection.execute(text(f"CREATE SCHEMA {schema}"))
            await connection.execute(text(f"SET LOCAL search_path TO {schema}"))
            await connection.run_sync(Base.metadata.create_all)
            async with AsyncSession(bind=connection, expire_on_commit=False) as db:
                student = User(email="student@example.test", full_name="Student", hashed_password="fixture", role=UserRole.STUDENT)
                other = User(email="other@example.test", full_name="Other", hashed_password="fixture", role=UserRole.STUDENT)
                subject = Subject(name="COMP228 test", code="COMP228")
                db.add_all([student, other, subject])
                await db.flush()
                draft = Quiz(title="Chưa xác nhận", slug="ttdpt-xu-ly-du-lieu-chua-co-dap-an", subject=subject)
                target = Quiz(title="Xử lý dữ liệu", slug="ttdpt-xu-ly-du-lieu", subject_id=subject.id, status=QuizStatus.PUBLISHED)
                question = Question(type=QuestionType.FILL_BLANK, content="Câu hỏi số", config={
                    "source_l2_key": "xldl:1673", "answer_source": "unverified", "accepted_answers": [],
                })
                db.add_all([draft, target, question])
                await db.flush()
                db.add(QuizQuestion(quiz_id=draft.id, question_id=question.id, order=1))
                suggestion = AnswerSuggestion(question_id=question.id, user_id=student.id, answer="35")
                db.add(suggestion)
                await db.flush()
                source = verification.source_for(question, draft)

                async def check(value, verdict):
                    suggestion.answer = value
                    suggestion.status = SuggestionStatus.PENDING
                    job = AnswerVerification(suggestion_id=suggestion.id, user_id=student.id, answer=value,
                                             source={**source, "values": [value]})
                    db.add(job)
                    await db.flush()
                    await verification.apply_receipt(db, job, {"id": str(job.id), "status": "graded",
                        "sourceQuestionId": "1673", "questionId": "attempt_1", "question": "Câu hỏi số",
                        "expectedPrompt": "Câu hỏi số", "submittedAnswer": [value],
                        "gradedAttemptId": "round_1", "verdict": verdict})
                    await db.flush()
                    return job

                wrong = await check("35", "SAI")
                assert wrong.status == "wrong"
                assert suggestion.status == SuggestionStatus.REJECTED
                assert question.config["answer_source"] == "unverified"
                assert await db.scalar(select(QuizQuestion).where(QuizQuestion.quiz_id == target.id)) is None
                assert await inbox(db, student) == []

                accepted = await check("14", "ĐÚNG")
                assert accepted.status == "accepted"
                assert suggestion.status == SuggestionStatus.ACCEPTED
                assert question.config["accepted_answers"] == ["14"]
                link = await db.scalar(select(QuizQuestion).where(QuizQuestion.quiz_id == target.id))
                assert link.question_id == question.id
                assert not question_in_attempt(question, SimpleNamespace(quiz_id=target.id, started_at=accepted.finished_at - timedelta(minutes=1)))
                assert question_in_attempt(question, SimpleNamespace(quiz_id=target.id, started_at=datetime.now(timezone.utc)))
                assert (await inbox(db, student))[0]["id"] == accepted.id
                assert await inbox(db, other) == []
            await connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
    finally:
        await engine.dispose()
