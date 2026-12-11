"""A pinned question carries the answer key only after the learner has been shown it."""
import uuid
from types import SimpleNamespace

from app.features.pins.router import pin_item

QUESTION = SimpleNamespace(
    id=uuid.uuid4(), type="MULTIPLE_CHOICE", content="Câu hỏi?", explanation="LOIGIAI",
    config={"options": [{"id": "A", "text": "Một"}, {"id": "B", "text": "Hai"}], "correct": ["B"], "note": "RIENGTU"},
)
PIN = SimpleNamespace(created_at=None)
QUIZ = SimpleNamespace(id=uuid.uuid4(), title="Đề")


def test_answer_stays_hidden_until_it_has_been_shown():
    item = pin_item(PIN, QUESTION, QUIZ, False)
    assert "correct" not in item["config"] and item["explanation"] is None


def test_revealed_pin_includes_the_key_but_no_private_notes():
    item = pin_item(PIN, QUESTION, QUIZ, True)
    assert item["config"]["correct"] == ["B"] and item["explanation"] == "LOIGIAI"
    assert "note" not in item["config"]
