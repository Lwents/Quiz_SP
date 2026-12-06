"""Pure helpers: which questions are open, validating a proposed answer, describing it and applying it."""

from copy import deepcopy
from typing import Any, Optional

UNVERIFIED = "unverified"
SUGGESTED = "learner_suggestion_reviewed"
MAX_TEXT = 300
CHOICE_TYPES = ("multiple_choice", "single_choice", "true_false", "dropdown")
TEXT_TYPES = ("fill_blank", "short_answer")


def kind_of(question_type) -> str:
    return getattr(question_type, "value", question_type)


def is_open(config: Optional[dict]) -> bool:
    """A question is open for suggestions while its answer key is unverified."""
    return (config or {}).get("answer_source") == UNVERIFIED


def matching_sides(config: dict) -> tuple[list, list]:
    pairs = config.get("pairs") or []
    left = config.get("left_items") or [p["left"] for p in pairs if "left" in p]
    right = config.get("right_items") or [p["right"] for p in pairs if "right" in p]
    return list(left), list(right)


def option_ids(config: dict) -> list:
    return [o.get("id") for o in config.get("options") or [] if isinstance(o, dict)]


def normalize_answer(question_type, config: dict, answer: Any) -> Any:
    """Return a clean answer or raise ValueError with a Vietnamese message."""
    kind = kind_of(question_type)
    config = config or {}
    if kind == "multiple_choice":
        ids = option_ids(config)
        values = answer if isinstance(answer, list) else [answer]
        chosen = [str(v) for v in values if v is not None]
        if not chosen:
            raise ValueError("Hãy chọn ít nhất một phương án.")
        if any(v not in ids for v in chosen) or len(set(chosen)) != len(chosen):
            raise ValueError("Phương án không hợp lệ.")
        return [i for i in ids if i in chosen]
    if kind in ("single_choice", "true_false", "dropdown"):
        value = answer[0] if isinstance(answer, list) and len(answer) == 1 else answer
        if str(value) not in option_ids(config):
            raise ValueError("Hãy chọn một phương án.")
        return str(value)
    if kind in TEXT_TYPES:
        text = str(answer or "").strip()
        if not text:
            raise ValueError("Hãy nhập đáp án.")
        if len(text) > MAX_TEXT:
            raise ValueError(f"Đáp án dài tối đa {MAX_TEXT} ký tự.")
        return text
    if kind == "matching":
        left, right = matching_sides(config)
        if not isinstance(answer, dict) or set(answer) != set(left):
            raise ValueError("Hãy ghép đủ mọi mục.")
        if any(v not in right for v in answer.values()):
            raise ValueError("Mục ghép không hợp lệ.")
        return {k: answer[k] for k in left}
    raise ValueError("Loại câu này chưa hỗ trợ đề xuất đáp án.")


def describe_answer(question_type, config: dict, answer: Any) -> str:
    kind = kind_of(question_type)
    config = config or {}
    texts = {o.get("id"): o.get("text") for o in config.get("options") or [] if isinstance(o, dict)}
    if kind == "multiple_choice":
        return " | ".join(str(texts.get(i, i)) for i in (answer or []))
    if kind in ("single_choice", "true_false", "dropdown"):
        return str(texts.get(answer, answer))
    if kind == "matching" and isinstance(answer, dict):
        return " ; ".join(f"{k} → {v}" for k, v in answer.items())
    return str(answer)


UNVERIFIED_NOTE = "Chưa có đáp án đã xác nhận."
ACCEPTED_NOTE = "Đáp án do học viên đề xuất và đã được giáo viên kiểm tra."


def accepted_explanation(explanation: Optional[str], note: str = ACCEPTED_NOTE) -> str:
    """Replace the 'no verified answer' note; keep any other explanation text."""
    text = (explanation or "").strip()
    if not text or text.startswith(UNVERIFIED_NOTE):
        return note
    return f"{text}\n\n{note}"


def apply_answer(question_type, config: dict, answer: Any) -> dict:
    """Write an accepted answer into a copy of the question config."""
    kind = kind_of(question_type)
    new = deepcopy(config or {})
    if kind == "multiple_choice":
        new["correct"] = list(answer)
    elif kind in ("single_choice", "true_false", "dropdown"):
        new["correct"] = answer
    elif kind in TEXT_TYPES:
        accepted = [a for a in new.get("accepted_answers") or [] if isinstance(a, str)]
        if answer.lower() not in [a.lower() for a in accepted]:
            accepted.append(answer)
        new["accepted_answers"] = accepted
    elif kind == "matching":
        left, right = matching_sides(new)
        new["left_items"], new["right_items"] = left, right
        new["pairs"] = [{"left": k, "right": v} for k, v in answer.items()]
    else:
        raise ValueError("Loại câu này chưa hỗ trợ.")
    new["answer_source"] = SUGGESTED
    return new
