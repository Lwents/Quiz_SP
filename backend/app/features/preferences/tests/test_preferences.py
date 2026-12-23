import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.features.accounts.models import UserRole
from app.features.auth.deps import get_current_user
from app.main import app


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


async def call(method, stored=None, body=None, signed_in=True):
    found = MagicMock()
    found.scalar_one_or_none.return_value = stored
    db = MagicMock(execute=AsyncMock(return_value=found), commit=AsyncMock())

    async def override_db():
        yield db
    app.dependency_overrides[get_db] = override_db
    if signed_in:
        app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=uuid.uuid4(), role=UserRole.STUDENT)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, "/api/v1/preferences", json=body), db


@pytest.mark.anyio
@pytest.mark.parametrize("stored,shown", [(None, "garden"), ("train", "train"), ("removed_banner", "garden")])
async def test_the_garden_is_shown_until_another_banner_is_chosen(stored, shown):
    response, _ = await call("GET", stored=stored)
    assert response.json() == {"banner": shown}


@pytest.mark.anyio
async def test_choosing_a_banner_saves_it():
    response, db = await call("PUT", body={"banner": "city"})
    assert response.json() == {"banner": "city"}
    db.commit.assert_awaited_once()


@pytest.mark.anyio
@pytest.mark.parametrize("body", [{"banner": "unknown"}, {"banner": None}, {}])
async def test_unknown_banners_are_refused(body):
    response, db = await call("PUT", body=body)
    assert response.status_code == 422
    db.commit.assert_not_called()


@pytest.mark.anyio
async def test_a_visitor_has_no_preferences():
    response, _ = await call("GET", signed_in=False)
    assert response.status_code == 401
