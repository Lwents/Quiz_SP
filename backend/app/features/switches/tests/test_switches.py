import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.features.accounts.models import UserRole
from app.features.admin.models import AdminSetting, AuditLog
from app.features.auth.deps import get_current_user
from app.main import app


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


async def call(method, path, role, stored=None, body=None):
    found = MagicMock()
    found.scalar_one_or_none.return_value = stored
    db = MagicMock(execute=AsyncMock(return_value=found), commit=AsyncMock())

    async def override_db():
        yield db
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=uuid.uuid4(), email="a@example.com", role=role)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, "/api/v1" + path, json=body), db


@pytest.mark.anyio
async def test_classes_are_hidden_until_an_administrator_shows_them():
    response, _ = await call("GET", "/features", UserRole.STUDENT)
    assert response.json() == {"classes": False, "exam_schedule": True, "chatbot": True, "tools": True, "answer_suggestions": True, "auto_subject_art": False}
    response, _ = await call("GET", "/features", UserRole.STUDENT, stored={"classes": True, "removed_feature": True})
    assert response.json()["classes"] is True and "removed_feature" not in response.json()


@pytest.mark.anyio
@pytest.mark.parametrize("role", [UserRole.STUDENT, UserRole.TEACHER])
async def test_only_administrators_change_features(role):
    response, db = await call("PUT", "/admin/features", role, body={"classes": True})
    assert response.status_code == 403
    db.commit.assert_not_called()


@pytest.mark.anyio
async def test_saving_stores_the_choice_and_logs_it():
    response, db = await call("PUT", "/admin/features", UserRole.ADMIN, body={"classes": True, "chatbot": False, "auto_subject_art": True})
    assert response.status_code == 200
    setting, log = (c.args[0] for c in db.add.call_args_list)
    assert isinstance(setting, AdminSetting) and setting.value["classes"] is True and setting.value["chatbot"] is False
    assert setting.value["auto_subject_art"] is True
    assert isinstance(log, AuditLog) and log.action == "features_updated"
    db.commit.assert_awaited_once()

    row = AdminSetting(key="learner_features", value={"classes": True})
    await call("PUT", "/admin/features", UserRole.ADMIN, stored=row, body={"classes": False})
    assert row.value["classes"] is False


@pytest.mark.anyio
async def test_unclear_values_are_refused():
    response, db = await call("PUT", "/admin/features", UserRole.ADMIN, body={"classes": "maybe"})
    assert response.status_code == 422
    db.commit.assert_not_called()
