"""The assistant never receives the answer key for a question still being worked on, and stays out of timed exams."""
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.features.ai import tutor
from app.features.attempts.models import AttemptStatus

QUESTION = SimpleNamespace(
    id=uuid.uuid4(), type="multiple_choice", content="Đâu là đáp án? ![x](/media/a.png)", explanation="Vì DAPANBIMAT là đúng.",
    config={"options": [{"id": "A", "text": "Phương án một"}, {"id": "B", "text": "Phương án hai"}], "correct": ["B"], "accepted_answers": ["DAPANBIMAT"]},
)
USER = SimpleNamespace(id=uuid.uuid4())


def one(value):
    result = MagicMock()
    result.scalar_one_or_none.return_value = value
    return result


def attempt(status, reveal=True):
    return SimpleNamespace(id=uuid.uuid4(), quiz_id=uuid.uuid4(), status=status, score=1, max_score=2,
                           quiz=SimpleNamespace(title="Đề", show_answer_after_submit=reveal))


async def context(monkeypatch, att):
    monkeypatch.setattr(tutor, "timed_exam_running", AsyncMock(return_value=False))
    db = MagicMock(execute=AsyncMock(side_effect=[one(att), one(QUESTION), one(None)]))
    screen = tutor.ScreenContext(attempt_id=att.id, question_id=QUESTION.id)
    return await tutor.build_context(db, USER, screen)


@pytest.mark.anyio
async def test_while_working_only_the_visible_question_is_sent(monkeypatch):
    mode, text = await context(monkeypatch, attempt(AttemptStatus.IN_PROGRESS))
    assert mode == "hint" and "Phương án hai" in text and "[hình]" in text
    assert "DAPANBIMAT" not in text and "Đáp án đúng" not in text and "accepted_answers" not in text


@pytest.mark.anyio
async def test_after_submitting_the_key_is_used_to_explain(monkeypatch):
    mode, text = await context(monkeypatch, attempt(AttemptStatus.GRADED))
    assert mode == "review" and "Đáp án đúng" in text and "Phương án hai" in text and "DAPANBIMAT" in text


@pytest.mark.anyio
async def test_key_stays_hidden_when_the_quiz_does_not_show_answers(monkeypatch):
    mode, text = await context(monkeypatch, attempt(AttemptStatus.GRADED, reveal=False))
    assert mode == "hint" and "DAPANBIMAT" not in text


@pytest.mark.anyio
async def test_timed_exam_silences_the_assistant(monkeypatch):
    monkeypatch.setattr(tutor, "timed_exam_running", AsyncMock(return_value=True))
    with pytest.raises(HTTPException) as error:
        await tutor.build_context(MagicMock(), USER, None)
    assert error.value.status_code == 403


@pytest.mark.anyio
async def test_timed_exam_ends_when_its_time_is_over():
    now = datetime(2026, 12, 8, 10, 0, tzinfo=timezone.utc)
    def db(*rows):
        result = MagicMock()
        result.all.return_value = list(rows)
        return MagicMock(execute=AsyncMock(return_value=result))
    assert await tutor.timed_exam_running(db((now - timedelta(minutes=10), 30, 0)), USER, now)
    assert not await tutor.timed_exam_running(db((now - timedelta(minutes=40), 30, 0)), USER, now)
    assert await tutor.timed_exam_running(db((now - timedelta(minutes=40), 30, 15)), USER, now)
    assert not await tutor.timed_exam_running(db(), USER, now)
