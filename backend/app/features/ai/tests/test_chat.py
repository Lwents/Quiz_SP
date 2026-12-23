"""The study assistant sends only a bounded conversation to the configured model."""
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.features.ai import router as ai


def user():
    return SimpleNamespace(id=uuid.uuid4())


def ask(*contents):
    roles = ["user", "assistant"]
    return ai.ChatRequest(messages=[{"role": roles[i % 2], "content": c} for i, c in enumerate(contents)])


class Reply:
    headers = {"content-type": "application/json"}

    def raise_for_status(self):
        pass

    def json(self):
        return {"choices": [{"message": {"content": "  Chào bạn!  "}}]}


def client(captured):
    class Client:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, url, json=None, headers=None):
            captured.update(url=url, json=json, headers=headers)
            return Reply()

    return Client


@pytest.mark.anyio
async def test_chat_adds_the_owl_instructions_and_returns_the_answer(monkeypatch):
    captured = {}
    monkeypatch.setattr(ai, "ai_runtime", AsyncMock(return_value=(SimpleNamespace(base_url="https://ai.example/v1", model="m"), "k")))
    monkeypatch.setattr(ai.httpx, "AsyncClient", client(captured))
    monkeypatch.setattr(ai, "build_context", AsyncMock(return_value=("hint", "CHẾ ĐỘ GỢI Ý")))
    result = await ai.chat(ask("Mã Hamming là gì?"), user(), None)
    assert result.answer == "Chào bạn!"
    sent = captured["json"]["messages"]
    assert sent[0]["role"] == "system" and "Claude" in sent[0]["content"] and "CHẾ ĐỘ GỢI Ý" in sent[0]["content"]
    assert result.mode == "hint"
    assert sent[-1] == {"role": "user", "content": "Mã Hamming là gì?"}
    assert captured["headers"]["Authorization"] == "Bearer k"


@pytest.mark.anyio
async def test_chat_rejects_bad_conversations_and_missing_key(monkeypatch):
    with pytest.raises(HTTPException) as last_not_user:
        await ai.chat(ask("hỏi", "trả lời"), user(), None)
    assert last_not_user.value.status_code == 422
    with pytest.raises(HTTPException) as too_long:
        await ai.chat(ask("x" * 4000, "y" * 4000, "z"), user(), None)
    assert too_long.value.status_code == 422
    monkeypatch.setattr(ai, "ai_runtime", AsyncMock(return_value=(SimpleNamespace(base_url="u", model="m"), "")))
    with pytest.raises(HTTPException) as no_key:
        await ai.chat(ask("xin chào"), user(), None)
    assert no_key.value.status_code == 503
