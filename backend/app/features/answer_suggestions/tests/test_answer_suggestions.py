import uuid
from unittest.mock import MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.features.accounts.models import User, UserRole
from app.features.answer_suggestions import logic
from app.features.auth.deps import get_current_user, get_db
from app.main import app

MC = {"options": [{"id": "A", "text": "x"}, {"id": "B", "text": "y"}, {"id": "C", "text": "z"}], "answer_source": "unverified"}
MATCH = {"left_items": ["1", "2"], "right_items": ["a", "b"], "pairs": [], "answer_source": "unverified"}


def test_open_only_when_unverified():
    assert logic.is_open({"answer_source": "unverified"})
    assert not logic.is_open({"answer_source": "saved_learning_results"})
    assert not logic.is_open(None)


def test_normalize_multiple_choice_keeps_option_order_and_rejects_unknown():
    assert logic.normalize_answer("multiple_choice", MC, ["C", "A"]) == ["A", "C"]
    for bad in ([], ["D"], ["A", "A"]):
        with pytest.raises(ValueError):
            logic.normalize_answer("multiple_choice", MC, bad)


def test_normalize_single_choice_and_text():
    assert logic.normalize_answer("single_choice", MC, "B") == "B"
    with pytest.raises(ValueError):
        logic.normalize_answer("single_choice", MC, "Q")
    assert logic.normalize_answer("fill_blank", {}, "  5G ") == "5G"
    with pytest.raises(ValueError):
        logic.normalize_answer("fill_blank", {}, "   ")
    with pytest.raises(ValueError):
        logic.normalize_answer("fill_blank", {}, "x" * (logic.MAX_TEXT + 1))


def test_normalize_matching_requires_every_left_item():
    assert logic.normalize_answer("matching", MATCH, {"2": "a", "1": "b"}) == {"1": "b", "2": "a"}
    for bad in ({"1": "a"}, {"1": "a", "2": "c"}, ["1", "a"]):
        with pytest.raises(ValueError):
            logic.normalize_answer("matching", MATCH, bad)
    with pytest.raises(ValueError):
        logic.normalize_answer("ordering", {}, ["a"])


def test_apply_answer_writes_key_and_closes_question():
    mc = logic.apply_answer("multiple_choice", MC, ["A", "C"])
    assert mc["correct"] == ["A", "C"] and not logic.is_open(mc)
    assert MC["answer_source"] == "unverified"  # original untouched
    fill = logic.apply_answer("fill_blank", {"accepted_answers": ["Media"], "answer_source": "unverified"}, "media")
    assert fill["accepted_answers"] == ["Media"]
    fill = logic.apply_answer("fill_blank", {"answer_source": "unverified"}, "Hypermedia")
    assert fill["accepted_answers"] == ["Hypermedia"]
    match = logic.apply_answer("matching", MATCH, {"1": "b", "2": "a"})
    assert match["pairs"] == [{"left": "1", "right": "b"}, {"left": "2", "right": "a"}]
    assert logic.apply_answer("single_choice", MC, "B")["correct"] == "B"


def test_describe_answer_uses_option_text():
    assert logic.describe_answer("multiple_choice", MC, ["A", "C"]) == "x | z"
    assert logic.describe_answer("single_choice", MC, "B") == "y"
    assert logic.describe_answer("matching", MATCH, {"1": "b"}) == "1 → b"


def _user(role):
    u = MagicMock(spec=User)
    u.id, u.role, u.is_active = uuid.uuid4(), role, True
    return u


async def _db():
    yield MagicMock()


@pytest.fixture(autouse=True)
def clean_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


@pytest.mark.anyio
async def test_students_cannot_list_or_review_suggestions():
    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_current_user] = lambda: _user(UserRole.STUDENT)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get("/api/v1/answer-suggestions")).status_code == 403
        sid = uuid.uuid4()
        assert (await client.post(f"/api/v1/answer-suggestions/{sid}/accept")).status_code == 403
        assert (await client.post(f"/api/v1/answer-suggestions/{sid}/reject")).status_code == 403


def test_accepted_explanation_replaces_unverified_note_only():
    assert logic.accepted_explanation("Chưa có đáp án đã xác nhận. Các đáp án đã thử: 1; 2") == logic.ACCEPTED_NOTE
    assert logic.accepted_explanation(None) == logic.ACCEPTED_NOTE
    assert logic.accepted_explanation("Giải thích gốc") == "Giải thích gốc\n\n" + logic.ACCEPTED_NOTE
