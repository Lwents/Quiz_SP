"""Tests for administrator analytics and authentication audit boundaries."""

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.features.auth.router import login
from app.core.security import get_password_hash
from app.features.admin.models import AuditLog
from app.features.accounts.schemas import AdminUserUpdate
from app.features.auth.schemas import LoginRequest
from app.features.accounts.models import UserRole


def test_audit_log_schema_never_persists_credentials_or_network_identity():
    columns = set(AuditLog.__table__.columns.keys())
    assert {"user_id", "action", "email", "occurred_at"}.issubset(columns)
    assert not {"password", "hashed_password", "access_token", "refresh_token", "request_body", "ip_address"}.intersection(columns)


def test_admin_can_assign_every_role_but_not_an_unknown_one():
    assert AdminUserUpdate(role="TEACHER").role == UserRole.TEACHER
    with pytest.raises(ValueError):
        AdminUserUpdate(role="OWNER")


@pytest.mark.anyio
async def test_failed_login_creates_minimal_audit_event():
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    db = MagicMock()
    counts = MagicMock()
    counts.scalar.return_value = 0
    db.execute = AsyncMock(side_effect=[result, result, counts, counts])
    db.commit = AsyncMock()

    with pytest.raises(HTTPException) as failure:
        await login(LoginRequest(email="audit@example.com", password="wrong123"), db)

    assert failure.value.status_code == 401
    event = db.add.call_args.args[0]
    assert isinstance(event, AuditLog)
    assert event.action == "login_failed"
    assert event.email == "audit@example.com"
    assert not hasattr(event, "password")
    db.commit.assert_awaited_once()


@pytest.mark.anyio
async def test_successful_login_creates_success_audit_event():
    user = SimpleNamespace(
        id=uuid.uuid4(),
        email="audit@example.com",
        is_active=True,
        hashed_password=get_password_hash("right123"),
    )
    result = MagicMock()
    result.scalar_one_or_none.return_value = user
    db = MagicMock()
    no_policy = MagicMock()
    no_policy.scalar_one_or_none.return_value = None
    counts = MagicMock()
    counts.scalar.return_value = 0
    db.execute = AsyncMock(side_effect=[result, no_policy, counts, no_policy])
    db.commit = AsyncMock()

    response = await login(LoginRequest(email=user.email, password="right123"), db)

    event = db.add.call_args.args[0]
    assert isinstance(event, AuditLog)
    assert event.user_id == user.id
    assert event.action == "login_success"
    assert "access_token" in response
    db.commit.assert_awaited_once()
